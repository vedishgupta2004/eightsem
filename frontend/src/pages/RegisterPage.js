import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { formatApiError } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Leaf, ArrowRight, Heart, Building2 } from "lucide-react";
import { toast } from "sonner";

export default function RegisterPage() {
  const { user, register } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "donor" });
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const update = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setLoading(true);
    try {
      await register(form.name, form.email, form.phone, form.password, form.role);
      toast.success("Account created successfully!");
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center p-6">
      <div className="w-full max-w-md animate-fade-in">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-10 h-10 rounded-xl bg-[#2C5E43] flex items-center justify-center">
            <Leaf className="w-6 h-6 text-white" />
          </div>
          <span className="heading-font text-xl font-bold text-[#2A312B]">Smart Food Bridge</span>
        </div>

        <Card className="border-stone-200 shadow-none" data-testid="register-card">
          <CardHeader className="pb-4">
            <CardTitle className="heading-font text-2xl text-[#2A312B]">Create Account</CardTitle>
            <CardDescription className="text-[#5C665F]">Join the movement to reduce food waste</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label className="text-[#2A312B] text-sm font-semibold">I am a</Label>
                <RadioGroup value={form.role} onValueChange={v => update("role", v)} className="flex gap-3" data-testid="role-selection">
                  <label className={`flex-1 flex items-center gap-2 p-3 rounded-xl border-2 cursor-pointer transition-all
                    ${form.role === "donor" ? "border-[#2C5E43] bg-[#2C5E43]/5" : "border-stone-200 hover:border-stone-300"}`}>
                    <RadioGroupItem value="donor" id="donor" />
                    <Heart className="w-4 h-4 text-[#2C5E43]" />
                    <span className="text-sm font-medium text-[#2A312B]">Food Donor</span>
                  </label>
                  <label className={`flex-1 flex items-center gap-2 p-3 rounded-xl border-2 cursor-pointer transition-all
                    ${form.role === "ngo" ? "border-[#2C5E43] bg-[#2C5E43]/5" : "border-stone-200 hover:border-stone-300"}`}>
                    <RadioGroupItem value="ngo" id="ngo" />
                    <Building2 className="w-4 h-4 text-[#2C5E43]" />
                    <span className="text-sm font-medium text-[#2A312B]">NGO</span>
                  </label>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name" className="text-[#2A312B]">Full Name</Label>
                <Input id="name" value={form.name} onChange={e => update("name", e.target.value)}
                  placeholder="Enter your full name" required className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]" data-testid="register-name-input" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email" className="text-[#2A312B]">Email</Label>
                <Input id="email" type="email" value={form.email} onChange={e => update("email", e.target.value)}
                  placeholder="your@email.com" required className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]" data-testid="register-email-input" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-[#2A312B]">Phone</Label>
                <Input id="phone" type="tel" value={form.phone} onChange={e => update("phone", e.target.value)}
                  placeholder="+91-XXXXXXXXXX" required className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]" data-testid="register-phone-input" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-[#2A312B]">Password</Label>
                <Input id="password" type="password" value={form.password} onChange={e => update("password", e.target.value)}
                  placeholder="Min 6 characters" required className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]" data-testid="register-password-input" />
              </div>

              <Button type="submit" disabled={loading} className="w-full bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-11" data-testid="register-submit-btn">
                {loading ? "Creating account..." : "Create Account"}
                {!loading && <ArrowRight className="w-4 h-4 ml-2" />}
              </Button>
            </form>
            <p className="text-center text-sm text-[#5C665F] mt-4">
              Already have an account?{" "}
              <Link to="/login" className="text-[#2C5E43] font-semibold hover:underline" data-testid="go-to-login">Sign in</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
