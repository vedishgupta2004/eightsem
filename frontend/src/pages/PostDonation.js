import { useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Badge } from "../components/ui/badge";
import { Switch } from "../components/ui/switch";
import { Camera, X, Sparkles, Clock, AlertTriangle, CheckCircle, Loader2, ArrowLeft, ShieldCheck, ShieldAlert, ImageOff, Thermometer } from "lucide-react";
import { toast } from "sonner";

const FOOD_TYPES = ["Veg", "Non-Veg", "Mixed", "Bakery", "Fruits", "Rice", "Dal", "Sabzi", "Dry"];
const FSSAI_EXPIRY = { Veg: 6, "Non-Veg": 4, Rice: 4, Dal: 6, Sabzi: 6, Bakery: 8, Fruits: 8, Mixed: 4, Dry: 8 };
const COOKING_OPTIONS = [
  { label: "Just now (< 30 min)", value: "30min" },
  { label: "About 1 hour ago", value: "1h" },
  { label: "About 2 hours ago", value: "2h" },
  { label: "About 3 hours ago", value: "3h" },
  { label: "About 4 hours ago", value: "4h" },
  { label: "Custom time", value: "custom" },
];

function getCookingDateTime(selection, customTime) {
  const now = new Date();
  const offsets = { "30min": 30, "1h": 60, "2h": 120, "3h": 180, "4h": 240 };
  if (offsets[selection]) return new Date(now.getTime() - offsets[selection] * 60000).toISOString();
  if (selection === "custom" && customTime) return new Date(customTime).toISOString();
  return now.toISOString();
}

function AnalysisResultCard({ result }) {
  if (!result) return null;
  const isSafe = result.final_status === "SAFE";
  const ai = result.ai_analysis || {};
  const weather = result.weather || {};

  return (
    <div className="space-y-3 animate-slide-up" data-testid="analysis-result-card">
      <div className={`p-5 rounded-2xl border-2 ${isSafe ? "bg-[#2C5E43]/5 border-[#2C5E43]/30" : "bg-red-50 border-red-300"}`}>
        <div className="flex items-center gap-3 mb-2">
          {isSafe ? <ShieldCheck className="w-7 h-7 text-[#2C5E43]" /> : <ShieldAlert className="w-7 h-7 text-red-500" />}
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="heading-font text-lg font-bold text-[#2A312B]">
                {isSafe ? "Safe for Donation" : "Not Safe for Donation"}
              </span>
              <Badge className={isSafe ? "bg-[#2C5E43] text-white" : "bg-red-500 text-white"}>
                {isSafe ? "SAFE" : "SPOILED"}
              </Badge>
            </div>
            <p className="text-sm text-[#5C665F] mt-0.5">{result.final_reason}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`p-3 rounded-xl border ${ai.status === "SAFE" ? "bg-[#2C5E43]/5 border-[#7A9E7E]/30" : "bg-red-50 border-red-200"}`}>
          <p className="text-[10px] uppercase tracking-wider text-[#5C665F] font-semibold mb-2">Spoilage Check</p>
          <div className="flex items-center gap-1">
            {ai.status === "SAFE" ? <CheckCircle className="w-4 h-4 text-[#2C5E43]" /> : <AlertTriangle className="w-4 h-4 text-red-500" />}
            <span className={`text-xs font-semibold ${ai.status === "SAFE" ? "text-[#2C5E43]" : "text-red-600"}`}>
              {ai.status === "SAFE" ? "No spoilage detected" : "Spoilage detected"}
            </span>
          </div>
        </div>
        <div className={`p-3 rounded-xl border ${ai.is_ai_generated ? "bg-red-50 border-red-200" : "bg-[#2C5E43]/5 border-[#7A9E7E]/30"}`}>
          <p className="text-[10px] uppercase tracking-wider text-[#5C665F] font-semibold mb-2">Image Authenticity</p>
          <div className="flex items-center gap-1">
            {ai.is_ai_generated ? <ImageOff className="w-4 h-4 text-red-500" /> : <CheckCircle className="w-4 h-4 text-[#2C5E43]" />}
            <span className={`text-xs font-semibold ${ai.is_ai_generated ? "text-red-600" : "text-[#2C5E43]"}`}>
              {ai.is_ai_generated ? "Fake/AI Image Detected" : "Authentic Image"}
            </span>
          </div>
        </div>
        {weather.temperature != null && (
          <div className="p-3 rounded-xl border border-stone-200 bg-stone-50" data-testid="weather-temp-card">
            <p className="text-[10px] uppercase tracking-wider text-[#5C665F] font-semibold mb-2">Local Temperature</p>
            <div className="flex items-center gap-1">
              <Thermometer className={`w-4 h-4 ${weather.temperature > 30 ? "text-[#C86F5E]" : "text-blue-500"}`} />
              <span className="text-lg font-bold text-[#2A312B]">{weather.temperature}°C</span>
            </div>
          </div>
        )}
      </div>

      {ai.spoilage_signs?.length > 0 && (
        <div className="p-3 rounded-xl bg-red-50/50 border border-red-200/50">
          <p className="text-[10px] uppercase tracking-wider text-red-700 font-semibold mb-1.5">Spoilage Signs Found</p>
          <ul className="space-y-0.5">
            {ai.spoilage_signs.map((s, i) => (
              <li key={i} className="text-xs text-red-600 flex items-start gap-1">
                <ShieldAlert className="w-3 h-3 mt-0.5 flex-shrink-0" />{s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function PostDonation() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [form, setForm] = useState({
    food_name: "", quantity: "", food_type: "", pickup_address: "",
    cooking_selection: "", custom_time: "", is_reheated: false, is_refrigerated: false,
  });
  const [photos, setPhotos] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [posting, setPosting] = useState(false);

  const update = (key, val) => setForm(prev => ({ ...prev, [key]: val }));
  const expiryHours = FSSAI_EXPIRY[form.food_type] || null;
  const cookingTime = form.cooking_selection ? getCookingDateTime(form.cooking_selection, form.custom_time) : null;
  const expiryTime = cookingTime && expiryHours ? new Date(new Date(cookingTime).getTime() + expiryHours * 3600000) : null;
  const isExpired = expiryTime ? new Date() > expiryTime : false;

  const handlePhotos = useCallback((e) => {
    const files = Array.from(e.target.files).slice(0, 3 - photos.length);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => setPhotos(prev => prev.length < 3 ? [...prev, ev.target.result] : prev);
      reader.readAsDataURL(file);
    });
  }, [photos.length]);

  const removePhoto = (idx) => setPhotos(prev => prev.filter((_, i) => i !== idx));

  const handleAnalyzeAndPost = async () => {
    if (!form.food_name || !form.quantity || !form.food_type || !form.pickup_address || !form.cooking_selection || photos.length === 0) {
      toast.error("Please fill all fields and upload at least one photo");
      return;
    }
    if (isExpired) { toast.error("Food has expired based on FSSAI guidelines"); return; }

    setAnalyzing(true);
    setAnalysis(null);
    try {
      const { data: result } = await api.post("/donations/analyze", {
        photos, food_type: form.food_type,
      });
      setAnalysis(result);

      if (result.final_status === "SAFE") {
        setPosting(true);
        const { data: donation } = await api.post("/donations", {
          food_name: form.food_name, quantity: form.quantity, food_type: form.food_type,
          pickup_address: form.pickup_address, latitude: 22.7196, longitude: 75.8577,
          cooking_time: cookingTime, photos, ai_analysis: result, is_reheated: form.is_reheated, is_refrigerated: form.is_refrigerated,
        });
        toast.success("Donation posted! Nearby NGOs have been notified.");
        setTimeout(() => navigate(`/donation/${donation.id}`), 1500);
      } else if (result.final_status === "FLAGGED") {
        setPosting(true);
        await api.post("/donations", {
          food_name: form.food_name, quantity: form.quantity, food_type: form.food_type,
          pickup_address: form.pickup_address, latitude: 22.7196, longitude: 75.8577,
          cooking_time: cookingTime, photos, ai_analysis: result, initial_status: "flagged",
          is_reheated: form.is_reheated, is_refrigerated: form.is_refrigerated,
        });
        toast.warning("Donation flagged for admin review. You'll be notified once approved.");
      } else {
        toast.error(result.final_reason || "Food did not pass safety checks.");
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Analysis failed. Please try again.");
    } finally {
      setAnalyzing(false);
      setPosting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8" data-testid="post-donation-page">
      <button onClick={() => navigate("/donor")} className="flex items-center gap-1 text-sm text-[#5C665F] hover:text-[#2A312B] mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </button>

      <Card className="border-stone-200 shadow-none animate-fade-in">
        <CardHeader>
          <CardTitle className="heading-font text-2xl text-[#2A312B]">Post a Donation</CardTitle>
          <CardDescription className="text-[#5C665F]">AI checks food photos for spoilage and authenticity before posting</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-[#2A312B]">Food Name</Label>
              <Input value={form.food_name} onChange={e => update("food_name", e.target.value)}
                placeholder="e.g., Dal Chawal, Biryani" className="border-stone-200" data-testid="food-name-input" />
            </div>
            <div className="space-y-2">
              <Label className="text-[#2A312B]">Quantity</Label>
              <Input value={form.quantity} onChange={e => update("quantity", e.target.value)}
                placeholder="e.g., Serves 10 people" className="border-stone-200" data-testid="quantity-input" />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[#2A312B]">Food Type</Label>
            <Select value={form.food_type} onValueChange={v => update("food_type", v)}>
              <SelectTrigger className="border-stone-200" data-testid="food-type-trigger">
                <SelectValue placeholder="Select food type" />
              </SelectTrigger>
              <SelectContent>
                {FOOD_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            {expiryHours && (
              <p className="text-xs text-[#7A9E7E] flex items-center gap-1">
                <Clock className="w-3 h-3" /> FSSAI: {expiryHours}h shelf life for {form.food_type}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-[#2A312B]">Pickup Address</Label>
            <Textarea value={form.pickup_address} onChange={e => update("pickup_address", e.target.value)}
              placeholder="Full address for pickup (Indore)" rows={2} className="border-stone-200 resize-none" data-testid="address-input" />
          </div>

          <div className="space-y-2">
            <Label className="text-[#2A312B]">When was this food cooked?</Label>
            <Select value={form.cooking_selection} onValueChange={v => update("cooking_selection", v)}>
              <SelectTrigger className="border-stone-200" data-testid="cooking-time-trigger">
                <SelectValue placeholder="Select cooking time" />
              </SelectTrigger>
              <SelectContent>
                {COOKING_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {form.cooking_selection === "custom" && (
              <Input type="datetime-local" value={form.custom_time} onChange={e => update("custom_time", e.target.value)}
                className="border-stone-200 mt-2" data-testid="custom-time-input" />
            )}
          </div>

          {/* Reheated Food Declaration */}
          <div className="flex items-center justify-between p-4 rounded-2xl border border-stone-200 bg-stone-50" data-testid="reheated-section">
            <div>
              <p className="text-sm font-semibold text-[#2A312B]">Was this food reheated?</p>
              <p className="text-xs text-[#5C665F]">Please declare honestly for food safety</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${form.is_reheated ? "text-amber-600" : "text-[#5C665F]"}`}>
                {form.is_reheated ? "Yes" : "No"}
              </span>
              <Switch
                checked={form.is_reheated}
                onCheckedChange={v => update("is_reheated", v)}
                data-testid="reheated-toggle"
                className="data-[state=checked]:bg-amber-500"
              />
            </div>
          </div>

          {/* Refrigerated Food Declaration */}
          <div className="flex items-center justify-between p-4 rounded-2xl border border-stone-200 bg-stone-50" data-testid="refrigerated-section">
            <div>
              <p className="text-sm font-semibold text-[#2A312B]">Was this food refrigerated?</p>
              <p className="text-xs text-[#5C665F]">Helps NGOs assess freshness</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium ${form.is_refrigerated ? "text-blue-600" : "text-[#5C665F]"}`}>
                {form.is_refrigerated ? "Yes" : "No"}
              </span>
              <Switch
                checked={form.is_refrigerated}
                onCheckedChange={v => update("is_refrigerated", v)}
                data-testid="refrigerated-toggle"
                className="data-[state=checked]:bg-blue-500"
              />
            </div>
          </div>

          {expiryTime && (
            <div className={`p-4 rounded-2xl border ${isExpired ? "bg-red-50 border-red-200" : "bg-[#2C5E43]/5 border-[#7A9E7E]/30"}`} data-testid="expiry-display">
              <div className="flex items-center gap-2">
                {isExpired ? <AlertTriangle className="w-5 h-5 text-red-500" /> : <Clock className="w-5 h-5 text-[#2C5E43]" />}
                <div>
                  <p className={`text-sm font-semibold ${isExpired ? "text-red-700" : "text-[#2C5E43]"}`}>
                    {isExpired ? "Food has expired!" : "Recommended Expiry"}
                  </p>
                  <p className="text-xs text-[#5C665F]">
                    {expiryTime.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    {" "}({expiryHours}h for {form.food_type} as per FSSAI)
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-[#2A312B]">Food Photos (1-3)</Label>
            <div className="flex flex-wrap gap-3">
              {photos.map((p, i) => (
                <div key={i} className="relative w-24 h-24 rounded-xl overflow-hidden border border-stone-200 group">
                  <img src={p} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                  <button onClick={() => removePhoto(i)}
                    className="absolute top-1 right-1 w-6 h-6 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ))}
              {photos.length < 3 && (
                <button onClick={() => fileRef.current?.click()}
                  className="w-24 h-24 rounded-xl border-2 border-dashed border-stone-300 flex flex-col items-center justify-center gap-1 text-stone-400 hover:border-[#7A9E7E] hover:text-[#7A9E7E] transition-colors"
                  data-testid="upload-photo-btn">
                  <Camera className="w-5 h-5" />
                  <span className="text-[10px]">Add Photo</span>
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" multiple onChange={handlePhotos} className="hidden" />
            </div>
          </div>

          <AnalysisResultCard result={analysis} />

          <Button onClick={handleAnalyzeAndPost} disabled={analyzing || posting || isExpired}
            className="w-full bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-12 text-base" data-testid="analyze-post-btn">
            {analyzing ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Analyzing with Gemini AI...</>
              : posting ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Posting Donation...</>
              : <><Sparkles className="w-5 h-5 mr-2" /> Analyze & Post</>}
          </Button>

          {!analysis && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-stone-50 border border-stone-200">
              <ShieldCheck className="w-5 h-5 text-[#7A9E7E] flex-shrink-0" />
              <p className="text-xs text-[#5C665F]">
                Gemini AI will check your photos for spoilage signs and verify images are real (not AI-generated).
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
