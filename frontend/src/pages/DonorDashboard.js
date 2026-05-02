import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { PlusCircle, Package, Clock, CheckCircle, Truck, Heart, ArrowRight, KeyRound, ShieldCheck, Timer, Shield, TrendingUp } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const STATUS_CONFIG = {
  posted: { label: "Posted", color: "bg-blue-100 text-blue-700", icon: Package },
  accepted: { label: "Accepted", color: "bg-amber-100 text-amber-700", icon: Clock },
  collected: { label: "Collected", color: "bg-[#7A9E7E]/20 text-[#2C5E43]", icon: Truck },
  delivered: { label: "Delivered", color: "bg-[#2C5E43]/10 text-[#2C5E43]", icon: Heart },
};

function OtpCountdown({ createdAt }) {
  const [timeLeft, setTimeLeft] = useState("");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const calc = () => {
      const created = new Date(createdAt);
      const expiresAt = new Date(created.getTime() + 30 * 60000);
      const now = new Date();
      const diff = expiresAt - now;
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

export default function DonorDashboard() {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trustHistory, setTrustHistory] = useState([]);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [donRes, histRes] = await Promise.all([
          api.get("/donations"),
          api.get("/trust-history").catch(() => ({ data: [] })),
        ]);
        setDonations(donRes.data);
        const hist = histRes.data.map(h => ({
          ...h,
          label: new Date(h.timestamp).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        }));
        // Prepend initial point
        const initial = { label: "Start", new_score: 80, reason: "Initial score" };
        setTrustHistory(hist.length > 0 ? [initial, ...hist] : [initial]);
      } catch {} finally { setLoading(false); }
    };
    fetchAll();
    const interval = setInterval(() => api.get("/donations").then(r => setDonations(r.data)).catch(() => {}), 15000);
    return () => clearInterval(interval);
  }, []);

  const stats = {
    total: donations.length,
    active: donations.filter(d => ["posted", "accepted"].includes(d.status)).length,
    delivered: donations.filter(d => d.status === "delivered").length,
  };

  const acceptedWithOtp = donations.filter(d => d.status === "accepted" && d.otp);

  const trustScore = user?.trust_score ?? 80;
  const trustColor = trustScore >= 70 ? "text-[#2C5E43]" : trustScore >= 40 ? "text-amber-600" : "text-red-500";
  const trustBg = trustScore >= 70 ? "bg-[#2C5E43]/10" : trustScore >= 40 ? "bg-amber-100" : "bg-red-100";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8" data-testid="donor-dashboard">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8 animate-fade-in">
        <div>
          <h1 className="heading-font text-2xl sm:text-3xl font-bold text-[#2A312B]">
            Hello, {user?.name?.split(" ")[0]}
          </h1>
          <p className="text-[#5C665F] mt-1">Thank you for making a difference</p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${trustBg}`} data-testid="trust-score-badge">
            <Shield className={`w-4 h-4 ${trustColor}`} />
            <span className={`text-sm font-bold ${trustColor}`}>{trustScore}</span>
            <span className="text-[10px] text-[#5C665F]">Trust</span>
          </div>
          <Link to="/donor/post">
            <Button className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-11 px-6" data-testid="new-donation-btn">
              <PlusCircle className="w-5 h-5 mr-2" /> Post Donation
            </Button>
          </Link>
        </div>
      </div>

      {/* Trust Score History Chart */}
      {trustHistory.length > 1 && (
        <Card className="border-stone-200 shadow-none mb-8 animate-slide-up stagger-4" data-testid="trust-history-chart">
          <CardHeader className="pb-2">
            <CardTitle className="heading-font text-base text-[#2A312B] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2C5E43]" /> Trust Score History
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={trustHistory} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#5C665F" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#5C665F" }} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e7e5e4", fontSize: "12px" }}
                  formatter={(value, name) => [value, "Score"]}
                  labelFormatter={(label) => label}
                />
                <Line type="monotone" dataKey="new_score" stroke="#2C5E43" strokeWidth={2} dot={{ r: 4, fill: "#2C5E43" }} />
              </LineChart>
            </ResponsiveContainer>
            <div className="mt-2 space-y-1">
              {trustHistory.slice(-3).reverse().map((h, i) => (
                <p key={i} className="text-[10px] text-[#5C665F] flex items-center gap-1">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${h.delta > 0 ? "bg-[#2C5E43]" : h.delta < 0 ? "bg-[#C86F5E]" : "bg-stone-300"}`} />
                  {h.reason || "Initial"} {h.delta ? `(${h.delta > 0 ? "+" : ""}${h.delta})` : ""}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {acceptedWithOtp.length > 0 && (
        <div className="mb-8 space-y-4 animate-slide-up" data-testid="otp-section">
          <h2 className="heading-font text-lg font-bold text-[#2A312B] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600" /> Active Pickup OTPs
          </h2>
          {acceptedWithOtp.map(d => (
            <Card key={d.id} className="border-amber-200 bg-amber-50/50 shadow-none" data-testid={`otp-card-${d.id}`}>
              <CardContent className="p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-[#2A312B]">{d.food_name}</p>
                    <p className="text-xs text-[#5C665F]">{d.quantity} - Accepted by {d.ngo_name}</p>
                  </div>
                  <div className="flex flex-col items-start sm:items-end gap-1.5">
                    <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl border border-amber-200">
                      <KeyRound className="w-5 h-5 text-amber-600" />
                      <span className="heading-font text-2xl font-bold text-amber-700 tracking-[0.25em]" data-testid={`otp-value-${d.id}`}>
                        {d.otp}
                      </span>
                    </div>
                    {d.otp_created_at && <OtpCountdown createdAt={d.otp_created_at} />}
                    <p className="text-[10px] text-amber-600">Share this code with the NGO volunteer at pickup</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {[
          { label: "Total Donations", value: stats.total, icon: Package, color: "text-[#2C5E43]" },
          { label: "Active Now", value: stats.active, icon: Clock, color: "text-amber-600" },
          { label: "Delivered", value: stats.delivered, icon: Heart, color: "text-[#C86F5E]" },
        ].map((s, i) => (
          <Card key={s.label} className={`border-stone-200 shadow-none animate-slide-up stagger-${i + 1}`}>
            <CardContent className="p-5 flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl bg-stone-50 flex items-center justify-center ${s.color}`}>
                <s.icon className="w-6 h-6" />
              </div>
              <div>
                <p className="heading-font text-2xl font-bold text-[#2A312B]">{s.value}</p>
                <p className="text-sm text-[#5C665F]">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-stone-200 shadow-none" data-testid="donations-list">
        <CardHeader className="pb-3">
          <CardTitle className="heading-font text-lg text-[#2A312B]">Your Donations</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 rounded-xl bg-stone-100 animate-pulse" />)}</div>
          ) : donations.length === 0 ? (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-stone-300 mx-auto mb-3" />
              <p className="text-[#5C665F] mb-4">No donations yet. Start sharing food today!</p>
              <Link to="/donor/post">
                <Button className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl">
                  <PlusCircle className="w-4 h-4 mr-2" /> Post Your First Donation
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {donations.map((d, i) => {
                const sc = STATUS_CONFIG[d.status] || STATUS_CONFIG.posted;
                const StatusIcon = sc.icon;
                return (
                  <Link to={`/donation/${d.id}`} key={d.id}
                    className={`block p-4 rounded-2xl border border-stone-200 hover:border-[#7A9E7E] hover:-translate-y-0.5 transition-all duration-200 animate-slide-up stagger-${Math.min(i + 1, 4)}`}
                    data-testid={`donation-item-${d.id}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-stone-50 flex items-center justify-center">
                          <StatusIcon className="w-5 h-5 text-[#2C5E43]" />
                        </div>
                        <div>
                          <p className="font-semibold text-[#2A312B]">{d.food_name}</p>
                          <p className="text-xs text-[#5C665F]">{d.quantity} - {d.food_type}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {d.status === "accepted" && d.otp && (
                          <Badge className="bg-amber-100 text-amber-700 border-0 text-xs font-mono">OTP: {d.otp}</Badge>
                        )}
                        <Badge className={`${sc.color} border-0 text-xs`}>{sc.label}</Badge>
                        <ArrowRight className="w-4 h-4 text-stone-300" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
