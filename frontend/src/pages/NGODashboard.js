import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { MapPin, Clock, Package, ArrowRight, Loader2, CheckCircle, ShieldAlert, KeyRound } from "lucide-react";
import { toast } from "sonner";

export default function NGODashboard() {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acceptDialog, setAcceptDialog] = useState(null);
  const [pickupTime, setPickupTime] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);
  const [otpInput, setOtpInput] = useState("");
  const [verifying, setVerifying] = useState(false);

  const fetchDonations = async () => {
    try {
      const { data } = await api.get("/donations");
      setDonations(data);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchDonations(); const interval = setInterval(fetchDonations, 15000); return () => clearInterval(interval); }, []);

  const available = donations.filter(d => d.status === "posted");
  const accepted = donations.filter(d => d.status === "accepted" && d.accepted_by === user?.id);
  const past = donations.filter(d => ["collected", "delivered"].includes(d.status) && d.accepted_by === user?.id);

  const handleAccept = async () => {
    if (!pickupTime) { toast.error("Please set pickup time"); return; }
    setAccepting(true);
    try {
      await api.post(`/donations/${acceptDialog.id}/accept`, { pickup_time: pickupTime });
      toast.success("Donation accepted! OTP has been sent to the donor.");
      setAcceptDialog(null);
      setPickupTime("");
      fetchDonations();
    } catch (err) { toast.error(err.response?.data?.detail || "Failed to accept"); }
    finally { setAccepting(false); }
  };

  const handleVerifyOtp = async (donationId) => {
    if (otpInput.length !== 6) { toast.error("Enter the 6-digit OTP"); return; }
    setVerifying(true);
    try {
      await api.post(`/donations/${donationId}/verify-otp`, { otp: otpInput });
      toast.success("Pickup verified! Food collection confirmed.");
      setVerifyingId(null);
      setOtpInput("");
      fetchDonations();
    } catch (err) { toast.error(err.response?.data?.detail || "Invalid OTP"); }
    finally { setVerifying(false); }
  };

  const DonationCard = ({ d, showAccept }) => (
    <div className="p-4 rounded-2xl border border-stone-200 hover:border-[#7A9E7E] transition-all">
      <div className="flex items-start justify-between mb-2">
        <div>
          <p className="font-semibold text-[#2A312B]">{d.food_name}</p>
          <p className="text-xs text-[#5C665F]">{d.quantity} - {d.food_type}</p>
        </div>
        <Badge className={
          d.status === "posted" ? "bg-blue-100 text-blue-700" :
          d.status === "accepted" ? "bg-amber-100 text-amber-700" :
          "bg-[#2C5E43]/10 text-[#2C5E43]"
        }>{d.status}</Badge>
      </div>
      <div className="flex items-center gap-4 text-xs text-[#5C665F] mb-3">
        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {d.pickup_address?.substring(0, 40)}</span>
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" /> Expires: {new Date(d.expiry_time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
        </span>
        {d.donor_trust_score != null && (
          <span className={`flex items-center gap-1 font-semibold ${d.donor_trust_score >= 70 ? "text-[#2C5E43]" : d.donor_trust_score >= 40 ? "text-amber-600" : "text-red-500"}`}>
            Trust: {d.donor_trust_score}
          </span>
        )}
      </div>
      <div className="flex gap-2 flex-wrap">
        {showAccept && (
          <Button size="sm" onClick={() => setAcceptDialog(d)}
            className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid={`accept-donation-${d.id}`}>
            <CheckCircle className="w-4 h-4 mr-1" /> Accept
          </Button>
        )}
        {d.status === "accepted" && d.accepted_by === user?.id && (
          <Button size="sm" variant="outline"
            onClick={() => { setVerifyingId(d.id); setOtpInput(""); }}
            className="rounded-xl border-amber-300 text-amber-700 hover:bg-amber-50"
            data-testid={`verify-pickup-${d.id}`}>
            <KeyRound className="w-4 h-4 mr-1" /> Verify Pickup
          </Button>
        )}
        <Link to={`/donation/${d.id}`}>
          <Button size="sm" variant="outline" className="rounded-xl border-stone-200" data-testid={`view-donation-${d.id}`}>
            View <ArrowRight className="w-3 h-3 ml-1" />
          </Button>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8" data-testid="ngo-dashboard">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8 animate-fade-in">
        <div>
          <h1 className="heading-font text-2xl sm:text-3xl font-bold text-[#2A312B]">NGO Dashboard</h1>
          <p className="text-[#5C665F] mt-1">Welcome, {user?.name}</p>
        </div>
        <Link to="/ngo/map">
          <Button className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-11 px-6" data-testid="open-map-btn">
            <MapPin className="w-5 h-5 mr-2" /> Open Map View
          </Button>
        </Link>
      </div>

      <Tabs defaultValue="available" className="animate-slide-up">
        <TabsList className="bg-stone-100 rounded-xl mb-6">
          <TabsTrigger value="available" className="rounded-lg data-[state=active]:bg-white" data-testid="tab-available">
            Available ({available.length})
          </TabsTrigger>
          <TabsTrigger value="accepted" className="rounded-lg data-[state=active]:bg-white" data-testid="tab-accepted">
            Accepted ({accepted.length})
          </TabsTrigger>
          <TabsTrigger value="past" className="rounded-lg data-[state=active]:bg-white" data-testid="tab-past">
            Completed ({past.length})
          </TabsTrigger>
        </TabsList>

        {["available", "accepted", "past"].map(tab => (
          <TabsContent key={tab} value={tab}>
            {loading ? (
              <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-28 rounded-xl bg-stone-100 animate-pulse" />)}</div>
            ) : (tab === "available" ? available : tab === "accepted" ? accepted : past).length === 0 ? (
              <div className="text-center py-12">
                <Package className="w-12 h-12 text-stone-300 mx-auto mb-3" />
                <p className="text-[#5C665F]">No {tab} donations</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(tab === "available" ? available : tab === "accepted" ? accepted : past).map(d => (
                  <DonationCard key={d.id} d={d} showAccept={tab === "available"} />
                ))}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Accept Dialog */}
      <Dialog open={!!acceptDialog} onOpenChange={() => setAcceptDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B]">Accept Donation</DialogTitle>
            <DialogDescription className="text-[#5C665F]">
              Set a pickup time for "{acceptDialog?.food_name}"
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-[#2A312B]">Pickup Time</Label>
              <Input type="datetime-local" value={pickupTime} onChange={e => setPickupTime(e.target.value)}
                className="border-stone-200" data-testid="pickup-time-input" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setAcceptDialog(null)} className="rounded-xl border-stone-200">Cancel</Button>
              <Button onClick={handleAccept} disabled={accepting}
                className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid="confirm-accept-btn">
                {accepting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                Confirm Accept
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* OTP Verification Dialog */}
      <Dialog open={!!verifyingId} onOpenChange={() => { setVerifyingId(null); setOtpInput(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B] flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#2C5E43]" /> Verify Pickup OTP
            </DialogTitle>
            <DialogDescription className="text-[#5C665F]">
              Ask the donor for their 6-digit OTP code to confirm food collection.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <Input
              value={otpInput}
              onChange={e => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              className="border-stone-200 text-center tracking-[0.3em] font-mono text-2xl h-14"
              data-testid="ngo-otp-dialog-input"
              autoFocus
            />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => { setVerifyingId(null); setOtpInput(""); }} className="rounded-xl border-stone-200">
                Cancel
              </Button>
              <Button onClick={() => handleVerifyOtp(verifyingId)} disabled={verifying || otpInput.length !== 6}
                className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid="ngo-confirm-otp-btn">
                {verifying ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                Verify & Collect
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
