import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../lib/api";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card, CardContent } from "../components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ArrowLeft, MapPin, Clock, CheckCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const INDORE_CENTER = [22.7196, 75.8577];

const createDonationIcon = () => L.divIcon({
  className: "",
  html: `<div style="width:28px;height:28px;background:#2C5E43;border-radius:50%;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg>
  </div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -14],
});

export default function NGOMap() {
  const navigate = useNavigate();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acceptDialog, setAcceptDialog] = useState(null);
  const [pickupTime, setPickupTime] = useState("");
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await api.get("/donations/map/available");
        setDonations(data);
      } catch {} finally { setLoading(false); }
    };
    fetch();
  }, []);

  const handleAccept = async () => {
    if (!pickupTime) { toast.error("Please set pickup time"); return; }
    setAccepting(true);
    try {
      await api.post(`/donations/${acceptDialog.id}/accept`, { pickup_time: pickupTime });
      toast.success("Donation accepted!");
      setAcceptDialog(null);
      setPickupTime("");
      setDonations(prev => prev.filter(d => d.id !== acceptDialog.id));
    } catch (err) { toast.error(err.response?.data?.detail || "Failed"); }
    finally { setAccepting(false); }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col" data-testid="ngo-map-page">
      <div className="bg-white border-b border-stone-200 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/ngo")} className="text-[#5C665F] hover:text-[#2A312B]">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="heading-font font-bold text-[#2A312B]">Donation Map</h2>
            <p className="text-xs text-[#5C665F]">{donations.length} available donations in Indore</p>
          </div>
        </div>
        <Badge className="bg-[#2C5E43]/10 text-[#2C5E43]">
          <MapPin className="w-3 h-3 mr-1" /> Indore
        </Badge>
      </div>

      <div className="flex-1 relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-50">
            <Loader2 className="w-8 h-8 animate-spin text-[#2C5E43]" />
          </div>
        ) : (
          <MapContainer center={INDORE_CENTER} zoom={13} className="h-full w-full" scrollWheelZoom>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            />
            {donations.map(d => (
              <Marker key={d.id} position={[d.latitude, d.longitude]} icon={createDonationIcon()}>
                <Popup maxWidth={280}>
                  <div className="p-1">
                    <p className="font-bold text-[#2A312B] text-sm mb-1">{d.food_name}</p>
                    <p className="text-xs text-gray-600 mb-1">{d.quantity} - {d.food_type}</p>
                    <p className="text-xs text-gray-500 flex items-center gap-1 mb-1">
                      <span>Pickup: {d.pickup_address?.substring(0, 50)}</span>
                    </p>
                    <p className="text-xs text-gray-500 mb-2">
                      Expires: {new Date(d.expiry_time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <div className="flex gap-1">
                      <button onClick={() => setAcceptDialog(d)}
                        className="px-3 py-1.5 bg-[#2C5E43] text-white text-xs rounded-lg hover:bg-[#3B7556]"
                        data-testid={`map-accept-${d.id}`}>
                        Accept
                      </button>
                      <button onClick={() => navigate(`/donation/${d.id}`)}
                        className="px-3 py-1.5 border border-stone-300 text-xs rounded-lg hover:bg-stone-50">
                        Details
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        )}

        {!loading && donations.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-50/80">
            <Card className="border-stone-200 shadow-md max-w-xs">
              <CardContent className="p-6 text-center">
                <MapPin className="w-10 h-10 text-stone-300 mx-auto mb-3" />
                <p className="text-[#5C665F]">No available donations at the moment</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <Dialog open={!!acceptDialog} onOpenChange={() => setAcceptDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B]">Accept Donation</DialogTitle>
            <DialogDescription className="text-[#5C665F]">Set pickup time for "{acceptDialog?.food_name}"</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-[#2A312B]">Pickup Time</Label>
              <Input type="datetime-local" value={pickupTime} onChange={e => setPickupTime(e.target.value)}
                className="border-stone-200" data-testid="map-pickup-time-input" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setAcceptDialog(null)} className="rounded-xl">Cancel</Button>
              <Button onClick={handleAccept} disabled={accepting}
                className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid="map-confirm-accept-btn">
                {accepting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                Confirm
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
