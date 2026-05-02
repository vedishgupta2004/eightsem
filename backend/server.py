from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends, WebSocket, WebSocketDisconnect
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
from jose import jwt
import json
import math
import random
import httpx
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field
from typing import List, Optional

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET')
JWT_ALGORITHM = "HS256"
GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY')
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ── FSSAI Rules ──
FSSAI_RULES = {
    "Veg": {"max_hours": 6, "hot_reduce": 0.5, "humid_reduce": 0.3},
    "Non-Veg": {"max_hours": 4, "hot_reduce": 0.5, "humid_reduce": 0.4},
    "Rice": {"max_hours": 4, "hot_reduce": 0.5, "humid_reduce": 0.4},
    "Dal": {"max_hours": 6, "hot_reduce": 0.4, "humid_reduce": 0.3},
    "Sabzi": {"max_hours": 6, "hot_reduce": 0.4, "humid_reduce": 0.3},
    "Bakery": {"max_hours": 8, "hot_reduce": 0.3, "humid_reduce": 0.3},
    "Fruits": {"max_hours": 8, "hot_reduce": 0.3, "humid_reduce": 0.2},
    "Mixed": {"max_hours": 4, "hot_reduce": 0.5, "humid_reduce": 0.4},
    "Dry": {"max_hours": 8, "hot_reduce": 0.2, "humid_reduce": 0.2},
}

# ── Auth ──
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(hours=24), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")

# ── Models ──
class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str
    password: str
    role: str

class LoginRequest(BaseModel):
    email: str
    password: str

class DonationCreate(BaseModel):
    food_name: str
    quantity: str
    food_type: str
    pickup_address: str
    latitude: float
    longitude: float
    cooking_time: str
    photos: List[str]
    ai_analysis: Optional[dict] = None
    initial_status: Optional[str] = "posted"
    is_reheated: bool = False
    is_refrigerated: bool = False

class AcceptDonation(BaseModel):
    pickup_time: str

class VerifyOTP(BaseModel):
    otp: str

class FeedbackRequest(BaseModel):
    quality_as_described: bool
    comment: Optional[str] = ""

class ToggleVerified(BaseModel):
    verified: bool

def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return R * 2 * math.asin(math.sqrt(a))

# ── Trust Score Logger ──
async def log_trust_change(user_id: str, delta: int, reason: str):
    current = await db.users.find_one({"id": user_id}, {"trust_score": 1})
    old_score = current.get("trust_score", 80) if current else 80
    new_score = max(0, min(100, old_score + delta))
    await db.users.update_one({"id": user_id}, {"$set": {"trust_score": new_score}})
    await db.trust_history.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "old_score": old_score,
        "new_score": new_score, "delta": delta, "reason": reason,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

# ── Weather (Open-Meteo) ──
async def fetch_weather(lat: float, lng: float) -> dict:
    try:
        async with httpx.AsyncClient(timeout=5) as client_http:
            resp = await client_http.get(
                "https://api.open-meteo.com/v1/forecast",
                params={"latitude": lat, "longitude": lng, "current": "temperature_2m,relative_humidity_2m"}
            )
            data = resp.json()
            current = data.get("current", {})
            return {
                "temperature": current.get("temperature_2m", 28),
                "humidity": current.get("relative_humidity_2m", 50),
                "fetched": True
            }
    except Exception as e:
        logger.warning(f"Weather fetch failed: {e}")
        return {"temperature": 28, "humidity": 50, "fetched": False}

# ── Rule-Based Safety Check ──
def check_food_safety_rules(food_type: str, cooking_time_str: str, weather: dict) -> dict:
    rules = FSSAI_RULES.get(food_type, FSSAI_RULES["Veg"])
    base_hours = rules["max_hours"]
    temp = weather.get("temperature", 28)
    humidity = weather.get("humidity", 50)

    adjusted_hours = base_hours
    weather_flags = []
    if temp > 30:
        reduction = rules["hot_reduce"]
        adjusted_hours *= (1 - reduction)
        weather_flags.append(f"High temp ({temp}C) reduces shelf life by {int(reduction*100)}%")
    if humidity > 70:
        reduction = rules["humid_reduce"]
        adjusted_hours *= (1 - reduction)
        weather_flags.append(f"High humidity ({humidity}%) reduces shelf life by {int(reduction*100)}%")
    adjusted_hours = max(adjusted_hours, 1)

    try:
        cooking_dt = datetime.fromisoformat(cooking_time_str.replace('Z', '+00:00'))
    except Exception:
        cooking_dt = datetime.now(timezone.utc)

    hours_since = (datetime.now(timezone.utc) - cooking_dt).total_seconds() / 3600
    time_remaining = adjusted_hours - hours_since

    flags = list(weather_flags)
    if hours_since > 8 and food_type not in ("Dry", "Bakery"):
        flags.append("Possible reheating: cooked >8hrs ago")
    if hours_since > adjusted_hours:
        flags.append(f"Expired: {round(hours_since,1)}h since cooking, limit is {round(adjusted_hours,1)}h")

    return {
        "passed": hours_since <= adjusted_hours,
        "base_hours": base_hours,
        "adjusted_hours": round(adjusted_hours, 1),
        "hours_since_cooking": round(hours_since, 1),
        "time_remaining_hours": round(max(time_remaining, 0), 1),
        "weather_flags": weather_flags,
        "flags": flags,
        "risk_level": "low" if time_remaining > 2 else ("medium" if time_remaining > 0 else "high")
    }

# ── WebSocket ──
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict = {}
    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket
    def disconnect(self, user_id: str):
        self.active_connections.pop(user_id, None)
    async def send_to_user(self, user_id: str, message: dict):
        ws = self.active_connections.get(user_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception:
                self.disconnect(user_id)

manager = ConnectionManager()

# ── Auth Routes ──
@api_router.post("/auth/register")
async def register(req: RegisterRequest):
    email = req.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user = {
        "id": user_id, "name": req.name, "email": email, "phone": req.phone,
        "password_hash": hash_password(req.password), "role": req.role,
        "verified": True, "trust_score": 100,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    if req.role == "ngo":
        user["latitude"] = 22.7196
        user["longitude"] = 75.8577
    await db.users.insert_one(user)
    token = create_access_token(user_id, email)
    result = {k: v for k, v in user.items() if k not in ("_id", "password_hash")}
    result["token"] = token
    return result

@api_router.post("/auth/login")
async def login(req: LoginRequest):
    email = req.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    result = {k: v for k, v in user.items() if k not in ("_id", "password_hash")}
    result["token"] = token
    return result

@api_router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    return user

# ══════════════════════════════════════════
# ── AI FOOD SAFETY ANALYSIS (Gemini only) ──
# ══════════════════════════════════════════
@api_router.post("/donations/analyze")
async def analyze_food(request: Request, user: dict = Depends(get_current_user)):
    body = await request.json()
    photos = body.get("photos", [])
    food_type = body.get("food_type", "")

    if not photos:
        raise HTTPException(status_code=400, detail="At least one photo is required")

    # Fetch weather for display only (does NOT affect AI decision)
    latitude = body.get("latitude", 22.7196)
    longitude = body.get("longitude", 75.8577)
    weather = await fetch_weather(latitude, longitude)

    # ── Gemini Vision AI (visual only) ──
    ai_result = {"status": "SAFE", "reason": "AI analysis skipped", "spoilage_signs": [], "is_ai_generated": False}
    import google.generativeai as genai
    genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
    model = genai.GenerativeModel("gemini-2.5-flash")

    prompt = f"""Analyze these {len(photos)} food image(s). Food type: {food_type}.

Task 1 - Is the food SAFE or SPOILED?
Look for: visible mold, unusual discoloration, wilting, slimy texture, bubbling, off-color patches, decomposition.

Task 2 - Is this a real photo or fake/AI-generated?
Look for: unnatural lighting, perfect symmetry, watermarks, stock photo feel, AI artifacts.

Return ONLY valid JSON (no markdown):
{{"status":"SAFE","reason":"one clear sentence","spoilage_signs":[],"is_ai_generated":false}}
- status: must be "SAFE" or "SPOILED"
- reason: short explanation
- spoilage_signs: list of issues found (empty if safe)
- is_ai_generated: true if image looks fake/stock/AI-generated"""

    try:
        image_parts = []
        for photo_b64 in photos[:3]:
            if "," in photo_b64:
                photo_b64 = photo_b64.split(",")[1]
            image_parts.append({"mime_type": "image/jpeg", "data": photo_b64})
        response = model.generate_content([prompt] + image_parts)
        result_text = response.text.strip()
        if "```json" in result_text:
            result_text = result_text.split("```json")[1].split("```")[0].strip()
        elif "```" in result_text:
            result_text = result_text.split("```")[1].split("```")[0].strip()
        ai_result = json.loads(result_text)
        if "spoilage_signs" not in ai_result:
            ai_result["spoilage_signs"] = []
        if "is_ai_generated" not in ai_result:
            ai_result["is_ai_generated"] = False
    except json.JSONDecodeError:
        logger.error("AI JSON parse error")
        ai_result = {"status": "SAFE", "reason": "AI response unclear, defaulting to safe", "spoilage_signs": [], "is_ai_generated": False}
    except Exception as e:
        logger.error(f"Gemini error: {e}")
        ai_result = {"status": "SAFE", "reason": "AI unavailable, defaulting to safe", "spoilage_signs": [], "is_ai_generated": False}

    # ── Final Decision: simple SAFE/SPOILED + fake check ──
    ai_safe = ai_result.get("status") == "SAFE"
    is_fake = ai_result.get("is_ai_generated", False)

    if is_fake:
        final_status = "REJECTED"
        final_reason = "Image appears to be AI-generated or a stock photo. Please upload real photos."
    elif ai_safe:
        final_status = "SAFE"
        final_reason = ai_result.get("reason", "Food looks safe for donation")
    else:
        final_status = "REJECTED"
        final_reason = ai_result.get("reason", "Food appears spoiled")

    # ── Admin flag notification ──
    if final_status == "FLAGGED":
        admins = await db.users.find({"role": "admin"}, {"_id": 0}).to_list(10)
        for admin in admins:
            await db.notifications.insert_one({
                "id": str(uuid.uuid4()), "user_id": admin["id"], "type": "admin_flag",
                "title": "Donation Flagged for Review",
                "message": f"{user.get('name')}'s donation flagged: {final_reason}",
                "read": False, "created_at": datetime.now(timezone.utc).isoformat()
            })

    return {
        "final_status": final_status,
        "final_reason": final_reason,
        "weather": {"temperature": weather.get("temperature"), "humidity": weather.get("humidity")},
        "ai_analysis": {
            "status": ai_result.get("status", "SAFE"),
            "reason": ai_result.get("reason", ""),
            "spoilage_signs": ai_result.get("spoilage_signs", []),
            "is_ai_generated": is_fake,
        },
    }

# ── Donation CRUD ──
@api_router.post("/donations")
async def create_donation(req: DonationCreate, user: dict = Depends(get_current_user)):
    if user["role"] != "donor":
        raise HTTPException(status_code=403, detail="Only donors can create donations")
    rules = FSSAI_RULES.get(req.food_type, FSSAI_RULES["Veg"])
    expiry_hours = rules["max_hours"]
    try:
        cooking_dt = datetime.fromisoformat(req.cooking_time.replace('Z', '+00:00'))
    except Exception:
        cooking_dt = datetime.now(timezone.utc)
    expiry_dt = cooking_dt + timedelta(hours=expiry_hours)
    if datetime.now(timezone.utc) > expiry_dt:
        raise HTTPException(status_code=400, detail="Food has already expired based on FSSAI guidelines")
    donation_id = str(uuid.uuid4())
    status = req.initial_status if req.initial_status in ("posted", "flagged") else "posted"
    donor_trust = user.get("trust_score", 100)
    donation = {
        "id": donation_id, "donor_id": user["id"], "donor_name": user["name"],
        "donor_trust_score": donor_trust, "is_reheated": req.is_reheated, "is_refrigerated": req.is_refrigerated,
        "food_name": req.food_name, "quantity": req.quantity, "food_type": req.food_type,
        "pickup_address": req.pickup_address, "latitude": req.latitude, "longitude": req.longitude,
        "cooking_time": req.cooking_time, "expiry_time": expiry_dt.isoformat(),
        "expiry_hours": expiry_hours, "photos": req.photos[:3],
        "status": status, "ai_analysis": req.ai_analysis,
        "accepted_by": None, "ngo_name": None, "pickup_time": None,
        "otp": None, "otp_created_at": None, "otp_attempts": 0, "otp_used": False,
        "feedback": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "timeline": [{"status": status, "timestamp": datetime.now(timezone.utc).isoformat(), "note": "Donation posted" if status == "posted" else "Flagged for admin review"}]
    }
    await db.donations.insert_one(donation)
    donation.pop("_id", None)
    if status == "posted":
        await notify_nearby_ngos(donation)
    return donation

@api_router.get("/donations")
async def list_donations(user: dict = Depends(get_current_user)):
    if user["role"] == "donor":
        donations = await db.donations.find({"donor_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    elif user["role"] == "ngo":
        donations = await db.donations.find(
            {"$or": [{"status": "posted"}, {"accepted_by": user["id"]}]}, {"_id": 0}
        ).sort("created_at", -1).to_list(100)
        for d in donations:
            d.pop("otp", None)
    else:
        donations = await db.donations.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return donations

@api_router.get("/donations/{donation_id}")
async def get_donation(donation_id: str, user: dict = Depends(get_current_user)):
    donation = await db.donations.find_one({"id": donation_id}, {"_id": 0})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    if user["role"] == "ngo":
        donation.pop("otp", None)
    if user["role"] == "donor" and donation.get("otp_created_at"):
        try:
            created_dt = datetime.fromisoformat(donation["otp_created_at"])
            expires_at = created_dt + timedelta(minutes=30)
            donation["otp_expires_at"] = expires_at.isoformat()
            donation["otp_expired"] = datetime.now(timezone.utc) > expires_at
        except (ValueError, TypeError):
            pass
    return donation

@api_router.get("/donations/map/available")
async def get_map_donations(user: dict = Depends(get_current_user)):
    return await db.donations.find({"status": "posted"}, {"_id": 0, "photos": 0}).sort("created_at", -1).to_list(50)

@api_router.post("/donations/{donation_id}/accept")
async def accept_donation(donation_id: str, req: AcceptDonation, user: dict = Depends(get_current_user)):
    if user["role"] != "ngo":
        raise HTTPException(status_code=403, detail="Only NGOs can accept donations")
    donation = await db.donations.find_one({"id": donation_id})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    if donation["status"] != "posted":
        raise HTTPException(status_code=400, detail="Donation is no longer available")
    otp = str(random.randint(100000, 999999))
    now = datetime.now(timezone.utc).isoformat()
    await db.donations.update_one(
        {"id": donation_id},
        {"$set": {"status": "accepted", "accepted_by": user["id"], "ngo_name": user["name"],
                  "pickup_time": req.pickup_time, "otp": otp,
                  "otp_created_at": now, "otp_attempts": 0, "otp_used": False},
         "$push": {"timeline": {"status": "accepted", "timestamp": now, "note": f"Accepted by {user['name']}"}}}
    )
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": donation["donor_id"], "type": "otp",
        "title": "Pickup OTP Generated",
        "message": f"Your OTP for '{donation['food_name']}' is: {otp}. Share with NGO volunteer during pickup.",
        "donation_id": donation_id, "otp": otp, "read": False, "created_at": now
    })
    await manager.send_to_user(donation["donor_id"], {"type": "otp_generated", "otp": otp, "donation_id": donation_id, "ngo_name": user["name"]})
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "type": "acceptance",
        "title": "Donation Accepted",
        "message": f"You accepted '{donation['food_name']}'. Pickup at {req.pickup_time}. Ask donor for OTP.",
        "donation_id": donation_id, "read": False, "created_at": now
    })
    return {"message": "Donation accepted", "pickup_time": req.pickup_time}

@api_router.post("/donations/{donation_id}/verify-otp")
async def verify_otp_route(donation_id: str, req: VerifyOTP, user: dict = Depends(get_current_user)):
    if user["role"] != "ngo":
        raise HTTPException(status_code=403, detail="Only NGO workers can verify pickup OTP")
    donation = await db.donations.find_one({"id": donation_id})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    if donation.get("accepted_by") != user["id"]:
        raise HTTPException(status_code=403, detail="Only the accepting NGO can verify OTP")
    if donation.get("otp_used"):
        raise HTTPException(status_code=400, detail="OTP has already been used")
    attempts = donation.get("otp_attempts", 0)
    if attempts >= 3:
        raise HTTPException(status_code=429, detail="Maximum OTP attempts exceeded.")
    otp_created = donation.get("otp_created_at")
    if otp_created:
        try:
            created_dt = datetime.fromisoformat(otp_created)
            if datetime.now(timezone.utc) > created_dt + timedelta(minutes=30):
                raise HTTPException(status_code=400, detail="OTP has expired.")
        except (ValueError, TypeError):
            pass
    await db.donations.update_one({"id": donation_id}, {"$inc": {"otp_attempts": 1}})
    if donation["otp"] != req.otp:
        remaining = 2 - attempts
        raise HTTPException(status_code=400, detail=f"Invalid OTP. {max(remaining, 0)} attempt(s) remaining.")
    now = datetime.now(timezone.utc).isoformat()
    await db.donations.update_one(
        {"id": donation_id},
        {"$set": {"status": "delivered", "otp_used": True},
         "$push": {"timeline": {"$each": [
             {"status": "collected", "timestamp": now, "note": f"Food collected - OTP verified by {user['name']}"},
             {"status": "delivered", "timestamp": now, "note": "Food delivered to beneficiaries"}
         ]}}}
    )
    # +10 trust score for donor on successful delivery — REMOVED per user request
    # Trust only changes via NGO feedback now
    for uid in [donation["donor_id"], donation.get("accepted_by")]:
        if uid:
            await db.notifications.insert_one({
                "id": str(uuid.uuid4()), "user_id": uid, "type": "delivered",
                "title": "Food Delivered!", "message": f"'{donation['food_name']}' has been collected and delivered.",
                "donation_id": donation_id, "read": False, "created_at": now
            })
            await manager.send_to_user(uid, {"type": "status_update", "donation_id": donation_id, "status": "delivered"})
    return {"message": "OTP verified, food collected!"}

# ── NGO Feedback ──
@api_router.post("/donations/{donation_id}/feedback")
async def submit_feedback(donation_id: str, req: FeedbackRequest, user: dict = Depends(get_current_user)):
    if user["role"] != "ngo":
        raise HTTPException(status_code=403, detail="Only NGOs can submit feedback")
    donation = await db.donations.find_one({"id": donation_id})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    if donation["status"] != "delivered":
        raise HTTPException(status_code=400, detail="Can only rate delivered donations")
    if donation.get("feedback"):
        raise HTTPException(status_code=400, detail="Feedback already submitted")
    feedback = {
        "quality_as_described": req.quality_as_described,
        "comment": req.comment, "by": user["id"], "by_name": user["name"],
        "at": datetime.now(timezone.utc).isoformat()
    }
    await db.donations.update_one({"id": donation_id}, {"$set": {"feedback": feedback}})
    # -5 trust if food quality was NOT as described
    trust_delta = 5 if req.quality_as_described else -5
    reason = "NGO confirmed food quality as described" if req.quality_as_described else "NGO reported food quality not as described"
    await log_trust_change(donation["donor_id"], trust_delta, reason)
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": donation["donor_id"], "type": "feedback",
        "title": "Delivery Feedback Received",
        "message": f"{'Food quality confirmed' if req.quality_as_described else 'Food quality issue reported'} by {user['name']}",
        "donation_id": donation_id, "read": False, "created_at": datetime.now(timezone.utc).isoformat()
    })
    return {"message": "Feedback submitted", "trust_delta": trust_delta}

# ── NGO Routes ──
@api_router.get("/ngos/nearby")
async def get_nearby_ngos(lat: float, lng: float, user: dict = Depends(get_current_user)):
    ngos = await db.users.find({"role": "ngo", "verified": True}, {"_id": 0, "password_hash": 0}).to_list(100)
    nearby = []
    for ngo in ngos:
        dist = haversine(lat, lng, ngo.get("latitude", 0), ngo.get("longitude", 0))
        if dist <= 20:
            ngo["distance_km"] = round(dist, 2)
            nearby.append(ngo)
    nearby.sort(key=lambda x: x["distance_km"])
    return nearby[:5]

# ── Reverse Geocode (Nominatim - free, no key) ──
@api_router.get("/geocode/reverse")
async def reverse_geocode(lat: float, lng: float):
    try:
        async with httpx.AsyncClient(timeout=5) as c:
            resp = await c.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"lat": lat, "lon": lng, "format": "json", "addressdetails": 1},
                headers={"User-Agent": "SmartFoodBridge/1.0"}
            )
            data = resp.json()
            addr = data.get("address", {})
            parts = [addr.get("road", ""), addr.get("neighbourhood", ""), addr.get("suburb", ""),
                     addr.get("city", addr.get("town", "")), addr.get("state", ""), addr.get("postcode", "")]
            display = ", ".join(p for p in parts if p)
            return {"address": display or data.get("display_name", ""), "latitude": lat, "longitude": lng}
    except Exception:
        return {"address": "", "latitude": lat, "longitude": lng}

# ── Trust Score History ──
@api_router.get("/trust-history")
async def get_trust_history(user: dict = Depends(get_current_user)):
    history = await db.trust_history.find(
        {"user_id": user["id"]}, {"_id": 0}
    ).sort("timestamp", 1).to_list(100)
    return history

# ── Admin: Flagged Donations Queue ──
@api_router.get("/admin/flagged")
async def admin_flagged_donations(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    flagged = await db.donations.find(
        {"status": "flagged"}, {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return flagged

@api_router.post("/admin/donations/{donation_id}/approve")
async def admin_approve(donation_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    donation = await db.donations.find_one({"id": donation_id})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    now = datetime.now(timezone.utc).isoformat()
    await db.donations.update_one(
        {"id": donation_id},
        {"$set": {"status": "posted"},
         "$push": {"timeline": {"status": "approved", "timestamp": now, "note": f"Approved by admin"}}}
    )
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": donation["donor_id"], "type": "approved",
        "title": "Donation Approved!", "message": f"Your donation '{donation['food_name']}' has been approved by admin and is now live.",
        "donation_id": donation_id, "read": False, "created_at": now
    })
    await notify_nearby_ngos(donation)
    return {"message": "Donation approved and now live"}

@api_router.post("/admin/donations/{donation_id}/reject")
async def admin_reject(donation_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    donation = await db.donations.find_one({"id": donation_id})
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    now = datetime.now(timezone.utc).isoformat()
    await db.donations.update_one(
        {"id": donation_id},
        {"$set": {"status": "rejected"},
         "$push": {"timeline": {"status": "rejected", "timestamp": now, "note": "Rejected by admin after review"}}}
    )
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": donation["donor_id"], "type": "rejected",
        "title": "Donation Rejected", "message": f"Your donation '{donation['food_name']}' did not pass admin review.",
        "donation_id": donation_id, "read": False, "created_at": now
    })
    # Reduce trust score
    await log_trust_change(donation["donor_id"], -15, "Donation rejected by admin")
    return {"message": "Donation rejected"}
@api_router.get("/notifications")
async def get_notifications(user: dict = Depends(get_current_user)):
    return await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)

@api_router.get("/notifications/unread-count")
async def unread_count(user: dict = Depends(get_current_user)):
    count = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return {"count": count}

@api_router.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": notif_id, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"message": "ok"}

@api_router.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"message": "ok"}

# ── Admin ──
@api_router.get("/admin/stats")
async def admin_stats(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    total = await db.donations.count_documents({})
    active = await db.donations.count_documents({"status": {"$in": ["posted", "accepted"]}})
    completed = await db.donations.count_documents({"status": "delivered"})
    donors = await db.users.count_documents({"role": "donor"})
    ngos = await db.users.count_documents({"role": "ngo"})
    flagged = await db.donations.count_documents({"ai_analysis.admin_flagged": True})
    return {"total_donations": total, "active_donations": active, "completed_donations": completed,
            "total_donors": donors, "total_ngos": ngos, "flagged_donations": flagged}

@api_router.get("/admin/donations")
async def admin_donations(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return await db.donations.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)

@api_router.get("/admin/users")
async def admin_users(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(200)

@api_router.patch("/admin/users/{user_id}/verified")
async def toggle_user_verified(user_id: str, req: ToggleVerified, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    result = await db.users.update_one({"id": user_id}, {"$set": {"verified": req.verified}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "Updated", "verified": req.verified}

@api_router.delete("/admin/users/{user_id}")
async def delete_user(user_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    target = await db.users.find_one({"id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target.get("role") == "admin":
        raise HTTPException(status_code=400, detail="Cannot delete admin accounts")
    await db.users.delete_one({"id": user_id})
    await db.notifications.delete_many({"user_id": user_id})
    return {"message": f"User '{target.get('name')}' deleted"}

class ResetPasswordRequest(BaseModel):
    new_password: str

@api_router.post("/admin/users/{user_id}/reset-password")
async def admin_reset_password(user_id: str, req: ResetPasswordRequest, user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    target = await db.users.find_one({"id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one({"id": user_id}, {"$set": {"password_hash": hash_password(req.new_password)}})
    return {"message": f"Password reset for '{target.get('name')}'"}

# ── WebSocket ──
@app.websocket("/api/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(websocket, user_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(user_id)

# ── Notify Nearby NGOs ──
async def notify_nearby_ngos(donation: dict):
    ngos = await db.users.find({"role": "ngo", "verified": True}, {"_id": 0}).to_list(100)
    for ngo in ngos:
        dist = haversine(donation["latitude"], donation["longitude"], ngo.get("latitude", 0), ngo.get("longitude", 0))
        if dist <= 20:
            await db.notifications.insert_one({
                "id": str(uuid.uuid4()), "user_id": ngo["id"], "type": "new_donation",
                "title": "New Donation Nearby!",
                "message": f"{donation['donor_name']} posted {donation['food_name']} ({donation['quantity']}) - {round(dist, 1)}km away",
                "donation_id": donation["id"], "read": False, "created_at": datetime.now(timezone.utc).isoformat()
            })
            await manager.send_to_user(ngo["id"], {"type": "new_donation", "donation_id": donation["id"]})

# ── Seed Data ──
async def seed_data():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@smartfoodbridge.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "name": "Admin", "email": admin_email, "phone": "+91-9999900000",
            "password_hash": hash_password(admin_password), "role": "admin", "verified": True, "trust_score": 100,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    # Ensure all users have trust_score
    await db.users.update_many({"trust_score": {"$exists": False}}, {"$set": {"trust_score": 80}})
    ngos = [
        {"name": "Feeding Indore Foundation", "email": "feeding@indore.org", "phone": "+91-7312500001", "lat": 22.7196, "lng": 75.8577},
        {"name": "Annapurna NGO", "email": "annapurna@ngo.org", "phone": "+91-7312500002", "lat": 22.7240, "lng": 75.8650},
        {"name": "GoGreen Volunteers", "email": "gogreen@vol.org", "phone": "+91-7312500003", "lat": 22.7100, "lng": 75.8500},
        {"name": "Hunger Free Madhya Pradesh", "email": "hungerfree@mp.org", "phone": "+91-7312500004", "lat": 22.7350, "lng": 75.8800},
        {"name": "Seva Kitchen Trust", "email": "seva@kitchen.org", "phone": "+91-7312500005", "lat": 22.7050, "lng": 75.8400},
    ]
    for n in ngos:
        if not await db.users.find_one({"email": n["email"]}):
            await db.users.insert_one({
                "id": str(uuid.uuid4()), "name": n["name"], "email": n["email"], "phone": n["phone"],
                "password_hash": hash_password("ngo12345"), "role": "ngo", "verified": True, "trust_score": 100,
                "latitude": n["lat"], "longitude": n["lng"], "created_at": datetime.now(timezone.utc).isoformat()
            })
    logger.info("Seed data complete")
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.donations.create_index("id", unique=True)
    await db.donations.create_index("donor_id")
    await db.notifications.create_index("user_id")
    await db.trust_history.create_index("user_id")
    creds_dir = Path("./memory")
    creds_dir.mkdir(exist_ok=True)
    with open(creds_dir / "test_credentials.md", "w") as f:
        f.write("# Test Credentials\n\n")
        f.write(f"## Admin\n- Email: {admin_email}\n- Password: {admin_password}\n\n")
        f.write("## NGO Accounts (password: ngo12345)\n")
        for n in ngos:
            f.write(f"- {n['name']}: {n['email']}\n")
        f.write("\n## Register a donor at /api/auth/register\n")

@app.on_event("startup")
async def startup():
    await seed_data()

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown():
    client.close()