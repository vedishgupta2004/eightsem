import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { formatApiError } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { Leaf, ArrowRight, Shield } from "lucide-react";
import { toast } from "sonner";

export default function LoginPage() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back!");
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  const fillAdmin = () => {
    setIsAdmin(true);
    setEmail("admin@smartfoodbridge.com");
    setPassword("admin123");
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] flex">
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <img
          src="https://static.prod-images.emergentagent.com/jobs/03fe50fd-66b0-448a-8aa0-427e7858a6a7/images/cd795f5d7a360b1256e5e5b80789921bf9999462a5ee720d1098c45e50924f77.png"
          alt="Food sharing"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#2C5E43]/90 via-[#2C5E43]/40 to-transparent" />
        <div className="relative z-10 flex flex-col justify-end p-12 text-white">
          <h1 className="heading-font text-4xl sm:text-5xl font-bold mb-3">
            Smart Food Bridge
          </h1>
          <p className="text-lg text-white/80 max-w-md">
            Connecting food donors with NGOs in Indore. Reduce waste, feed the hungry.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md animate-fade-in">
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-[#2C5E43] flex items-center justify-center">
              <Leaf className="w-6 h-6 text-white" />
            </div>
            <span className="heading-font text-xl font-bold text-[#2A312B]">Smart Food Bridge</span>
          </div>

          <Card className="border-stone-200 shadow-none" data-testid="login-card">
            <CardHeader className="pb-4">
              <CardTitle className="heading-font text-2xl text-[#2A312B]">
                {isAdmin ? "Admin Sign In" : "Welcome Back"}
              </CardTitle>
              <CardDescription className="text-[#5C665F]">
                {isAdmin ? "Sign in with your admin credentials" : "Sign in to continue your mission"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-[#2A312B]">Email</Label>
                  <Input
                    id="email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="your@email.com" required
                    className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]"
                    data-testid="login-email-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-[#2A312B]">Password</Label>
                  <Input
                    id="password" type="password" value={password} onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password" required
                    className="border-stone-200 focus:ring-2 focus:ring-[#7A9E7E]"
                    data-testid="login-password-input"
                  />
                </div>
                <Button
                  type="submit" disabled={loading}
                  className="w-full bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl h-11"
                  data-testid="login-submit-btn"
                >
                  {loading ? "Signing in..." : "Sign In"}
                  {!loading && <ArrowRight className="w-4 h-4 ml-2" />}
                </Button>
              </form>

              <div className="mt-4 space-y-3">
                {!isAdmin ? (
                  <button
                    onClick={fillAdmin}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-stone-200 text-sm text-[#5C665F] hover:bg-stone-50 transition-colors"
                    data-testid="admin-signin-btn"
                  >
                    <Shield className="w-4 h-4" /> Sign in as Admin
                  </button>
                ) : (
                  <button
                    onClick={() => { setIsAdmin(false); setEmail(""); setPassword(""); }}
                    className="text-sm text-[#2C5E43] hover:underline w-full text-center"
                    data-testid="back-to-user-login"
                  >
                    Back to user login
                  </button>
                )}
                <p className="text-center text-sm text-[#5C665F]">
                  Don't have an account?{" "}
                  <Link to="/register" className="text-[#2C5E43] font-semibold hover:underline" data-testid="go-to-register">
                    Sign up
                  </Link>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
