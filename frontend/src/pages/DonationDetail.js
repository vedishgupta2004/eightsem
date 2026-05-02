import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import StatusTimeline from "../components/StatusTimeline";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { ArrowLeft, MapPin, Clock, User, KeyRound, CheckCircle, Truck, Loader2, ShieldAlert, Timer, Shield, XCircle, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

function OtpCountdown({ createdAt }) {
  const [timeLeft, setTimeLeft] = useState("");
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const calc = () => {
      const created = new Date(createdAt);
      const expiresAt = new Date(created.getTime() + 30 * 60000);
      const diff = expiresAt - new Date();
      if (diff <= 0) { setExpired(true); setTimeLeft("Expired"); return; }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${mins}:${secs.toString().padStart(2, "0")}`);
    };
    calc();
    const interval = setInterval(calc, 1000);
    return () => clearInterval(interval);
  }, [createdAt]);
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-mono font-semibold ${expired ? "text-red-500" : "text-amber-600"}`}>
      <Timer className="w-3 h-3" /> {expired ? "OTP Expired" : `Expires in ${timeLeft}`}
    </span>
  );
}

export default function DonationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [donation, setDonation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [feedbackQuality, setFeedbackQuality] = useState(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const fetchDonation = async () => {
    try {
      const { data } = await api.get(`/donations/${id}`);
      setDonation(data);
    } catch { toast.error("Donation not found"); navigate(-1); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchDonation(); const interval = setInterval(fetchDonation, 10000); return () => clearInterval(interval); }, [id]);

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) { toast.error("Enter the 6-digit OTP"); return; }
    setVerifying(true);
    try {
      await api.post(`/donations/${id}/verify-otp`, { otp });
      toast.success("Food collection confirmed!");
      setOtp("");
      fetchDonation();
    } catch (err) { toast.error(err.response?.data?.detail || "Invalid OTP"); }
    finally { setVerifying(false); }
  };

  const handleDeliver = async () => {
    setDelivering(true);
    try {
      await api.post(`/donations/${id}/deliver`);
      toast.success("Marked as delivered!");
      fetchDonation();
    } catch (err) { toast.error(err.response?.data?.detail || "Failed"); }
    finally { setDelivering(false); }
  };

  const handleFeedback = async () => {
    if (feedbackQuality === null) { toast.error("Please select Yes or No"); return; }
    setSubmittingFeedback(true);
    try {
      await api.post(`/donations/${id}/feedback`, { quality_as_described: feedbackQuality, comment: feedbackComment });
      toast.success("Feedback submitted!");
      fetchDonation();
    } catch (err) { toast.error(err.response?.data?.detail || "Failed to submit"); }
    finally { setSubmittingFeedback(false); }
  };

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-[#2C5E43]" /></div>;
  if (!donation) return null;

  const isDonor = user?.id === donation.donor_id;
  const isNgo = user?.id === donation.accepted_by;
  const otpLocked = donation.otp_attempts >= 3;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8" data-testid="donation-detail-page">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-[#5C665F] hover:text-[#2A312B] mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-stone-200 shadow-none animate-fade-in">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="heading-font text-xl text-[#2A312B]">{donation.food_name}</CardTitle>
                  <p className="text-sm text-[#5C665F] mt-1">{donation.quantity} - {donation.food_type}</p>
                </div>
                <Badge className={
                  donation.status === "delivered" ? "bg-[#2C5E43] text-white" :
                  donation.status === "collected" ? "bg-[#7A9E7E]/20 text-[#2C5E43]" :
                  donation.status === "accepted" ? "bg-amber-100 text-amber-700" :
                  "bg-blue-100 text-blue-700"
                } data-testid="donation-status-badge">
                  {donation.status.toUpperCase()}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {donation.photos?.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {donation.photos.map((p, i) => (
                    <img key={i} src={p} alt={`Food ${i + 1}`} className="w-32 h-32 rounded-xl object-cover flex-shrink-0 border border-stone-200" />
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-start gap-2 p-3 rounded-xl bg-stone-50">
                  <MapPin className="w-4 h-4 text-[#2C5E43] mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-[#5C665F]">Pickup Address</p>
                    <p className="text-sm text-[#2A312B]">{donation.pickup_address}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 p-3 rounded-xl bg-stone-50">
                  <Clock className="w-4 h-4 text-[#2C5E43] mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-[#5C665F]">Expires at</p>
                    <p className="text-sm text-[#2A312B]">{new Date(donation.expiry_time).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</p>
                  </div>
                </div>
              </div>

              {donation.ngo_name && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-stone-50">
                  <User className="w-4 h-4 text-[#2C5E43]" />
                  <div>
                    <p className="text-xs text-[#5C665F]">Accepted by</p>
                    <p className="text-sm font-medium text-[#2A312B]">{donation.ngo_name}</p>
                  </div>
                </div>
              )}

              {/* Donor Trust Score (visible to NGO) */}
              {(user?.role === "ngo" || user?.role === "admin") && donation.donor_trust_score != null && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-stone-50" data-testid="donor-trust-display">
                  <Shield className="w-4 h-4 text-[#2C5E43]" />
                  <div className="flex-1">
                    <p className="text-xs text-[#5C665F]">Donor Trust Score</p>
                    <div className="flex items-center gap-2">
                      <span className={`text-lg font-bold ${
                        donation.donor_trust_score >= 70 ? "text-[#2C5E43]" :
                        donation.donor_trust_score >= 40 ? "text-amber-600" : "text-red-500"
                      }`}>{donation.donor_trust_score}</span>
                      <span className="text-[10px] text-[#5C665F]">/ 100</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Food Handling Info (visible to NGO/Admin) */}
              {(user?.role === "ngo" || user?.role === "admin") && (
                <div className="grid grid-cols-2 gap-3" data-testid="food-handling-info">
                  <div className={`flex items-center gap-2 p-3 rounded-xl ${donation.is_reheated ? "bg-amber-50 border border-amber-200" : "bg-stone-50 border border-stone-200"}`}>
                    <span className="text-lg">{donation.is_reheated ? "🔥" : "✓"}</span>
                    <div>
                      <p className="text-xs text-[#5C665F]">Reheated</p>
                      <p className={`text-sm font-semibold ${donation.is_reheated ? "text-amber-700" : "text-[#2C5E43]"}`}>
                        {donation.is_reheated ? "Yes" : "No"}
                      </p>
                    </div>
                  </div>
                  <div className={`flex items-center gap-2 p-3 rounded-xl ${donation.is_refrigerated ? "bg-blue-50 border border-blue-200" : "bg-stone-50 border border-stone-200"}`}>
                    <span className="text-lg">{donation.is_refrigerated ? "❄️" : "✓"}</span>
                    <div>
                      <p className="text-xs text-[#5C665F]">Refrigerated</p>
                      <p className={`text-sm font-semibold ${donation.is_refrigerated ? "text-blue-700" : "text-[#2C5E43]"}`}>
                        {donation.is_refrigerated ? "Yes" : "No"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* DONOR: Sees OTP prominently */}
              {isDonor && donation.status === "accepted" && donation.otp && (
                <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200" data-testid="otp-display">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-5 h-5 text-amber-600" />
                      <span className="text-sm font-semibold text-amber-800">Your Pickup OTP</span>
                    </div>
                    {donation.otp_created_at && <OtpCountdown createdAt={donation.otp_created_at} />}
                  </div>
                  <p className="heading-font text-4xl font-bold text-amber-700 tracking-[0.3em] text-center py-2" data-testid="otp-value">
                    {donation.otp}
                  </p>
                  <p className="text-xs text-amber-600 text-center mt-2">Share this code with the NGO volunteer when they arrive for pickup</p>
                </div>
              )}

              {/* NGO: Verify Pickup OTP form */}
              {isNgo && donation.status === "accepted" && (
                <div className="p-4 rounded-2xl border-2 border-[#2C5E43]/20 bg-[#2C5E43]/5" data-testid="ngo-otp-verify-section">
                  <div className="flex items-center gap-2 mb-3">
                    <ShieldAlert className="w-5 h-5 text-[#2C5E43]" />
                    <p className="text-sm font-semibold text-[#2A312B]">Verify Pickup OTP</p>
                  </div>
                  <p className="text-xs text-[#5C665F] mb-3">Ask the donor for their 6-digit OTP code to confirm food collection.</p>
                  {otpLocked ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700" data-testid="otp-locked">
                      Maximum attempts exceeded. Contact admin for assistance.
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6}
                        placeholder="Enter 6-digit OTP from donor" className="border-stone-200 flex-1 text-center tracking-widest font-mono text-lg"
                        data-testid="ngo-otp-input" />
                      <Button onClick={handleVerifyOtp} disabled={verifying || otp.length !== 6}
                        className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl px-6" data-testid="ngo-verify-otp-btn">
                        {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <><CheckCircle className="w-4 h-4 mr-1" /> Verify</>}
                      </Button>
                    </div>
                  )}
                  {donation.otp_attempts > 0 && !otpLocked && (
                    <p className="text-xs text-[#C86F5E] mt-2">{3 - donation.otp_attempts} attempt(s) remaining</p>
                  )}
                </div>
              )}

              {isNgo && donation.status === "collected" && (
                <Button onClick={handleDeliver} disabled={delivering}
                  className="w-full bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-11" data-testid="mark-delivered-btn">
                  {delivering ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Truck className="w-4 h-4 mr-2" />}
                  Mark as Delivered
                </Button>
              )}

              {/* NGO Feedback (after delivery) - Yes/No quality check */}
              {isNgo && donation.status === "delivered" && !donation.feedback && (
                <div className="p-4 rounded-2xl border-2 border-[#7A9E7E]/30 bg-[#2C5E43]/5" data-testid="feedback-section">
                  <p className="text-sm font-semibold text-[#2A312B] mb-2">Quality Verification</p>
                  <p className="text-xs text-[#5C665F] mb-3">Was the food quality as described in the donation post?</p>
                  <div className="flex gap-3 mb-3">
                    <Button
                      variant={feedbackQuality === true ? "default" : "outline"}
                      onClick={() => setFeedbackQuality(true)}
                      className={`flex-1 rounded-xl h-12 text-base ${feedbackQuality === true ? "bg-[#2C5E43] hover:bg-[#3B7556] text-white" : "border-stone-200"}`}
                      data-testid="feedback-yes">
                      <CheckCircle className="w-5 h-5 mr-2" /> Yes
                    </Button>
                    <Button
                      variant={feedbackQuality === false ? "default" : "outline"}
                      onClick={() => setFeedbackQuality(false)}
                      className={`flex-1 rounded-xl h-12 text-base ${feedbackQuality === false ? "bg-[#C86F5E] hover:bg-[#b55e4f] text-white" : "border-stone-200"}`}
                      data-testid="feedback-no">
                      <XCircle className="w-5 h-5 mr-2" /> No
                    </Button>
                  </div>
                  {feedbackQuality === false && (
                    <Input value={feedbackComment} onChange={e => setFeedbackComment(e.target.value)}
                      placeholder="What was different? (optional)" className="border-stone-200 mb-3" data-testid="feedback-comment" />
                  )}
                  <Button onClick={handleFeedback} disabled={submittingFeedback || feedbackQuality === null}
                    className="w-full bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid="submit-feedback-btn">
                    {submittingFeedback ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                    Submit Feedback
                  </Button>
                  {feedbackQuality === false && (
                    <p className="text-[10px] text-[#C86F5E] mt-2 text-center">Reporting will reduce donor's trust score by 5 points</p>
                  )}
                </div>
              )}

              {/* Show existing feedback */}
              {donation.feedback && (
                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200" data-testid="feedback-display">
                  <p className="text-xs text-[#5C665F] mb-1">Quality Verification by {donation.feedback.by_name}</p>
                  <div className="flex items-center gap-2">
                    {donation.feedback.quality_as_described ? (
                      <Badge className="bg-[#2C5E43]/10 text-[#2C5E43]"><CheckCircle className="w-3 h-3 mr-1" /> Quality Confirmed</Badge>
                    ) : (
                      <Badge className="bg-red-100 text-red-700"><XCircle className="w-3 h-3 mr-1" /> Quality Issue Reported</Badge>
                    )}
                  </div>
                  {donation.feedback.comment && <p className="text-sm text-[#5C665F] mt-1">{donation.feedback.comment}</p>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="border-stone-200 shadow-none animate-slide-up stagger-2">
            <CardHeader className="pb-3">
              <CardTitle className="heading-font text-base text-[#2A312B]">Status Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <StatusTimeline currentStatus={donation.status} timeline={donation.timeline} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
