import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator
} from "../components/ui/dropdown-menu";
import { Bell, LogOut, Menu, X, Leaf, MapPin, LayoutDashboard, PlusCircle } from "lucide-react";

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const { data } = await api.get("/notifications/unread-count");
        setUnread(data.count);
      } catch {}
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, []);

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data.slice(0, 8));
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      setUnread(0);
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch {}
  };

  const navLinks = user?.role === "donor"
    ? [{ to: "/donor", label: "Dashboard", icon: LayoutDashboard }, { to: "/donor/post", label: "Donate", icon: PlusCircle }]
    : user?.role === "ngo"
    ? [{ to: "/ngo", label: "Dashboard", icon: LayoutDashboard }, { to: "/ngo/map", label: "Map", icon: MapPin }]
    : [{ to: "/admin", label: "Dashboard", icon: LayoutDashboard }];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-b border-stone-200" data-testid="navbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2 group" data-testid="nav-logo">
            <div className="w-9 h-9 rounded-xl bg-[#2C5E43] flex items-center justify-center">
              <Leaf className="w-5 h-5 text-white" />
            </div>
            <span className="heading-font text-lg font-bold text-[#2A312B] hidden sm:block">Smart Food Bridge</span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navLinks.map(link => (
              <Link key={link.to} to={link.to}>
                <Button
                  variant={location.pathname === link.to ? "default" : "ghost"}
                  size="sm"
                  className={location.pathname === link.to ? "bg-[#2C5E43] hover:bg-[#3B7556] text-white" : "text-[#5C665F] hover:text-[#2A312B]"}
                  data-testid={`nav-${link.label.toLowerCase()}`}
                >
                  <link.icon className="w-4 h-4 mr-1.5" />{link.label}
                </Button>
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu onOpenChange={(open) => open && fetchNotifications()}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" data-testid="notification-bell">
                  <Bell className="w-5 h-5 text-[#5C665F]" />
                  {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-[#C86F5E] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 max-h-96 overflow-y-auto">
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="heading-font font-semibold text-sm">Notifications</span>
                  {unread > 0 && (
                    <button onClick={markAllRead} className="text-xs text-[#2C5E43] hover:underline">Mark all read</button>
                  )}
                </div>
                <DropdownMenuSeparator />
                {notifications.length === 0 ? (
                  <div className="px-3 py-6 text-center text-sm text-muted-foreground">No notifications yet</div>
                ) : (
                  notifications.map(n => (
                    <DropdownMenuItem key={n.id} className={`flex flex-col items-start gap-0.5 px-3 py-2 ${!n.read ? "bg-[#F9F8F6]" : ""}`}>
                      <span className="text-sm font-medium text-[#2A312B]">{n.title}</span>
                      <span className="text-xs text-[#5C665F] line-clamp-2">{n.message}</span>
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 text-[#5C665F]" data-testid="user-menu">
                  <div className="w-7 h-7 rounded-full bg-[#2C5E43] text-white flex items-center justify-center text-xs font-bold">
                    {user?.name?.charAt(0)?.toUpperCase()}
                  </div>
                  <span className="hidden sm:block text-sm">{user?.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="px-3 py-2">
                  <p className="text-sm font-medium">{user?.name}</p>
                  <p className="text-xs text-muted-foreground">{user?.email}</p>
                  <Badge variant="secondary" className="mt-1 text-[10px] bg-[#7A9E7E]/20 text-[#2C5E43]">{user?.role?.toUpperCase()}</Badge>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-[#C86F5E] focus:text-[#C86F5E]" data-testid="logout-btn">
                  <LogOut className="w-4 h-4 mr-2" />Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-stone-200 py-2 space-y-1">
            {navLinks.map(link => (
              <Link key={link.to} to={link.to} onClick={() => setMobileOpen(false)}>
                <Button variant={location.pathname === link.to ? "default" : "ghost"} size="sm"
                  className={`w-full justify-start ${location.pathname === link.to ? "bg-[#2C5E43] text-white" : ""}`}>
                  <link.icon className="w-4 h-4 mr-2" />{link.label}
                </Button>
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
