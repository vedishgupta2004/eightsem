import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import Navbar from "@/components/Navbar";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import DonorDashboard from "@/pages/DonorDashboard";
import PostDonation from "@/pages/PostDonation";
import DonationDetail from "@/pages/DonationDetail";
import NGODashboard from "@/pages/NGODashboard";
import NGOMap from "@/pages/NGOMap";
import AdminDashboard from "@/pages/AdminDashboard";

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-pulse-dot w-4 h-4 rounded-full bg-[#2C5E43]" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "donor") return <Navigate to="/donor" replace />;
  if (user.role === "ngo") return <Navigate to="/ngo" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  return <Navigate to="/login" replace />;
}

function AppLayout({ children }) {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-[#F9F8F6]">
      {user && <Navbar />}
      <main className={user ? "pt-16" : ""}>{children}</main>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
        <AppLayout>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/" element={<RoleRedirect />} />
            <Route path="/donor" element={<ProtectedRoute roles={["donor"]}><DonorDashboard /></ProtectedRoute>} />
            <Route path="/donor/post" element={<ProtectedRoute roles={["donor"]}><PostDonation /></ProtectedRoute>} />
            <Route path="/donation/:id" element={<ProtectedRoute><DonationDetail /></ProtectedRoute>} />
            <Route path="/ngo" element={<ProtectedRoute roles={["ngo"]}><NGODashboard /></ProtectedRoute>} />
            <Route path="/ngo/map" element={<ProtectedRoute roles={["ngo"]}><NGOMap /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
