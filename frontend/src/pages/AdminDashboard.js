import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Switch } from "../components/ui/switch";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../components/ui/dialog";
import { BarChart3, Users, Package, Heart, Building2, Loader2, Trash2, Flag, CheckCircle, XCircle, Eye, KeyRound } from "lucide-react";
import { toast } from "sonner";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [donations, setDonations] = useState([]);
  const [users, setUsers] = useState([]);
  const [flagged, setFlagged] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [actioning, setActioning] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const fetchData = async () => {
    try {
      const [s, d, u, f] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/donations"),
        api.get("/admin/users"),
        api.get("/admin/flagged"),
      ]);
      setStats(s.data);
      setDonations(d.data);
      setUsers(u.data);
      setFlagged(f.data);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const toggleVerified = async (userId, currentStatus) => {
    try {
      await api.patch(`/admin/users/${userId}/verified`, { verified: !currentStatus });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, verified: !currentStatus } : u));
      toast.success(`User ${!currentStatus ? "verified" : "unverified"} successfully`);
    } catch { toast.error("Failed to update"); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.id}`);
      setUsers(prev => prev.filter(u => u.id !== deleteTarget.id));
      toast.success(`User "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
    } catch (err) { toast.error(err.response?.data?.detail || "Failed to delete"); }
    finally { setDeleting(false); }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || newPassword.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setResetting(true);
    try {
      await api.post(`/admin/users/${resetTarget.id}/reset-password`, { new_password: newPassword });
      toast.success(`Password reset for "${resetTarget.name}"`);
      setResetTarget(null);
      setNewPassword("");
    } catch (err) { toast.error(err.response?.data?.detail || "Failed"); }
    finally { setResetting(false); }
  };

  const handleReviewAction = async (action) => {
    if (!reviewTarget) return;
    setActioning(true);
    try {
      await api.post(`/admin/donations/${reviewTarget.id}/${action}`);
      toast.success(action === "approve" ? "Donation approved and live!" : "Donation rejected");
      setFlagged(prev => prev.filter(f => f.id !== reviewTarget.id));
      setReviewTarget(null);
      fetchData();
    } catch (err) { toast.error(err.response?.data?.detail || "Failed"); }
    finally { setActioning(false); }
  };

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-[#2C5E43]" /></div>;

  const statCards = [
    { label: "Total Donations", value: stats?.total_donations || 0, icon: Package, color: "text-[#2C5E43]" },
    { label: "Active", value: stats?.active_donations || 0, icon: BarChart3, color: "text-amber-600" },
    { label: "Completed", value: stats?.completed_donations || 0, icon: Heart, color: "text-[#C86F5E]" },
    { label: "Donors", value: stats?.total_donors || 0, icon: Users, color: "text-blue-600" },
    { label: "NGOs", value: stats?.total_ngos || 0, icon: Building2, color: "text-[#7A9E7E]" },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8" data-testid="admin-dashboard">
      <div className="mb-8 animate-fade-in">
        <h1 className="heading-font text-2xl sm:text-3xl font-bold text-[#2A312B]">Admin Dashboard</h1>
        <p className="text-[#5C665F] mt-1">Overview of Smart Food Bridge operations</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {statCards.map((s, i) => (
          <Card key={s.label} className={`border-stone-200 shadow-none animate-slide-up stagger-${Math.min(i + 1, 4)}`}>
            <CardContent className="p-4 flex flex-col items-center text-center">
              <div className={`w-10 h-10 rounded-xl bg-stone-50 flex items-center justify-center mb-2 ${s.color}`}>
                <s.icon className="w-5 h-5" />
              </div>
              <p className="heading-font text-2xl font-bold text-[#2A312B]">{s.value}</p>
              <p className="text-xs text-[#5C665F]">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue={flagged.length > 0 ? "flagged" : "donations"} className="animate-slide-up stagger-2">
        <TabsList className="bg-stone-100 rounded-xl mb-4">
          <TabsTrigger value="flagged" className="rounded-lg data-[state=active]:bg-white" data-testid="admin-tab-flagged">
            <Flag className="w-3.5 h-3.5 mr-1" />
            Flagged ({flagged.length})
          </TabsTrigger>
          <TabsTrigger value="donations" className="rounded-lg data-[state=active]:bg-white" data-testid="admin-tab-donations">
            Donations ({donations.length})
          </TabsTrigger>
          <TabsTrigger value="users" className="rounded-lg data-[state=active]:bg-white" data-testid="admin-tab-users">
            Users ({users.length})
          </TabsTrigger>
        </TabsList>

        {/* ── Flagged Review Queue ── */}
        <TabsContent value="flagged">
          <Card className="border-stone-200 shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="heading-font text-base text-[#2A312B] flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-600" /> Donations Pending Review
              </CardTitle>
            </CardHeader>
            <CardContent>
              {flagged.length === 0 ? (
                <div className="text-center py-10">
                  <CheckCircle className="w-10 h-10 text-[#7A9E7E] mx-auto mb-2" />
                  <p className="text-[#5C665F]">No flagged donations. All clear!</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {flagged.map(d => {
                    const ai = d.ai_analysis?.ai_analysis || d.ai_analysis || {};
                    return (
                      <div key={d.id} className="p-4 rounded-2xl border border-amber-200 bg-amber-50/30" data-testid={`flagged-${d.id}`}>
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <p className="font-semibold text-[#2A312B]">{d.food_name}</p>
                            <p className="text-xs text-[#5C665F]">{d.quantity} - {d.food_type} by {d.donor_name}</p>
                            <p className="text-xs text-[#5C665F] mt-0.5">{d.pickup_address}</p>
                          </div>
                          <Badge className="bg-amber-100 text-amber-700">FLAGGED</Badge>
                        </div>

                        {/* AI Analysis Summary */}
                        <div className="grid grid-cols-3 gap-2 mb-3">
                          <div className="p-2 rounded-lg bg-white border border-stone-200 text-center">
                            <p className="text-[9px] text-[#5C665F] uppercase">AI Status</p>
                            <p className={`text-xs font-bold ${ai.status === "SAFE" ? "text-[#2C5E43]" : "text-red-500"}`}>{ai.status || "--"}</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-stone-200 text-center">
                            <p className="text-[9px] text-[#5C665F] uppercase">Confidence</p>
                            <p className="text-xs font-bold text-[#2A312B]">{ai.confidence || "--"}%</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-stone-200 text-center">
                            <p className="text-[9px] text-[#5C665F] uppercase">Reason</p>
                            <p className="text-[10px] text-[#5C665F] line-clamp-2">{ai.reason || d.ai_analysis?.final_reason || "--"}</p>
                          </div>
                        </div>

                        {d.photos?.length > 0 && (
                          <div className="flex gap-2 mb-3 overflow-x-auto">
                            {d.photos.slice(0, 3).map((p, i) => (
                              <img key={i} src={p} alt="" className="w-16 h-16 rounded-lg object-cover border border-stone-200" />
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => { setReviewTarget(d); handleReviewAction("approve"); }}
                            disabled={actioning}
                            className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl flex-1" data-testid={`approve-${d.id}`}>
                            <CheckCircle className="w-4 h-4 mr-1" /> Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setReviewTarget(d)}
                            className="rounded-xl border-red-300 text-red-600 hover:bg-red-50 flex-1" data-testid={`reject-btn-${d.id}`}>
                            <XCircle className="w-4 h-4 mr-1" /> Reject
                          </Button>
                          <Link to={`/donation/${d.id}`}>
                            <Button size="sm" variant="ghost" className="rounded-xl">
                              <Eye className="w-4 h-4" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── All Donations ── */}
        <TabsContent value="donations">
          <Card className="border-stone-200 shadow-none">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-stone-50">
                      <TableHead className="text-[#5C665F]">Food</TableHead>
                      <TableHead className="text-[#5C665F]">Type</TableHead>
                      <TableHead className="text-[#5C665F]">Donor</TableHead>
                      <TableHead className="text-[#5C665F]">Status</TableHead>
                      <TableHead className="text-[#5C665F]">Accepted By</TableHead>
                      <TableHead className="text-[#5C665F]">Created</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {donations.slice(0, 30).map(d => (
                      <TableRow key={d.id} className="hover:bg-stone-50 cursor-pointer" data-testid={`admin-donation-${d.id}`}>
                        <TableCell>
                          <Link to={`/donation/${d.id}`} className="font-medium text-[#2A312B] hover:text-[#2C5E43]">{d.food_name}</Link>
                        </TableCell>
                        <TableCell className="text-[#5C665F]">{d.food_type}</TableCell>
                        <TableCell className="text-[#5C665F]">{d.donor_name}</TableCell>
                        <TableCell>
                          <Badge className={
                            d.status === "delivered" ? "bg-[#2C5E43]/10 text-[#2C5E43]" :
                            d.status === "flagged" ? "bg-amber-100 text-amber-700" :
                            d.status === "rejected" ? "bg-red-100 text-red-700" :
                            d.status === "accepted" ? "bg-amber-100 text-amber-700" :
                            "bg-blue-100 text-blue-700"
                          }>{d.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {d.ngo_name ? <span className="text-sm text-[#2C5E43] font-medium">{d.ngo_name}</span> : <span className="text-xs text-stone-400">--</span>}
                        </TableCell>
                        <TableCell className="text-xs text-[#5C665F]">{new Date(d.created_at).toLocaleDateString("en-IN")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Users ── */}
        <TabsContent value="users">
          <Card className="border-stone-200 shadow-none">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-stone-50">
                      <TableHead className="text-[#5C665F]">Name</TableHead>
                      <TableHead className="text-[#5C665F]">Email</TableHead>
                      <TableHead className="text-[#5C665F]">Role</TableHead>
                      <TableHead className="text-[#5C665F]">Trust</TableHead>
                      <TableHead className="text-[#5C665F]">Verified</TableHead>
                      <TableHead className="text-[#5C665F]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map(u => (
                      <TableRow key={u.id} className="hover:bg-stone-50" data-testid={`admin-user-${u.id}`}>
                        <TableCell className="font-medium text-[#2A312B]">{u.name}</TableCell>
                        <TableCell className="text-[#5C665F]">{u.email}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={
                            u.role === "admin" ? "bg-purple-100 text-purple-700" :
                            u.role === "ngo" ? "bg-[#2C5E43]/10 text-[#2C5E43]" :
                            "bg-blue-100 text-blue-700"
                          }>{u.role}</Badge>
                        </TableCell>
                        <TableCell>
                          <span className={`text-sm font-bold ${
                            (u.trust_score ?? 80) >= 70 ? "text-[#2C5E43]" :
                            (u.trust_score ?? 80) >= 40 ? "text-amber-600" : "text-red-500"
                          }`}>{u.trust_score ?? 80}</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch checked={!!u.verified} onCheckedChange={() => toggleVerified(u.id, u.verified)}
                              data-testid={`verified-toggle-${u.id}`} className="data-[state=checked]:bg-[#2C5E43]" />
                            <span className={`text-xs font-medium ${u.verified ? "text-[#2C5E43]" : "text-stone-400"}`}>{u.verified ? "Yes" : "No"}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {u.role !== "admin" ? (
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" onClick={() => { setResetTarget(u); setNewPassword(""); }}
                                className="h-8 w-8 text-stone-400 hover:text-[#2C5E43] hover:bg-[#2C5E43]/10" data-testid={`reset-pwd-${u.id}`}
                                title="Reset Password">
                                <KeyRound className="w-4 h-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(u)}
                                className="h-8 w-8 text-stone-400 hover:text-red-500 hover:bg-red-50" data-testid={`delete-user-${u.id}`}
                                title="Delete User">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          ) : <span className="text-xs text-stone-300">--</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B]">Delete User</DialogTitle>
            <DialogDescription className="text-[#5C665F]">
              Delete <strong>{deleteTarget?.name}</strong> ({deleteTarget?.email})? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleDelete} disabled={deleting} className="bg-red-500 hover:bg-red-600 text-white rounded-xl" data-testid="confirm-delete-btn">
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Trash2 className="w-4 h-4 mr-1" />} Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={!!reviewTarget && !actioning} onOpenChange={() => setReviewTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B]">Reject Donation</DialogTitle>
            <DialogDescription className="text-[#5C665F]">
              Reject "{reviewTarget?.food_name}" by {reviewTarget?.donor_name}? This will reduce their trust score.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="outline" onClick={() => setReviewTarget(null)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => handleReviewAction("reject")} disabled={actioning}
              className="bg-red-500 hover:bg-red-600 text-white rounded-xl" data-testid="confirm-reject-btn">
              {actioning ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <XCircle className="w-4 h-4 mr-1" />} Reject
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetTarget} onOpenChange={() => { setResetTarget(null); setNewPassword(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="heading-font text-[#2A312B]">Reset Password</DialogTitle>
            <DialogDescription className="text-[#5C665F]">
              Set a new password for <strong>{resetTarget?.name}</strong> ({resetTarget?.email})
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <Input type="text" value={newPassword} onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min 6 characters)" className="border-stone-200" data-testid="new-password-input" autoFocus />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => { setResetTarget(null); setNewPassword(""); }} className="rounded-xl">Cancel</Button>
              <Button onClick={handleResetPassword} disabled={resetting || newPassword.length < 6}
                className="bg-[#2C5E43] hover:bg-[#3B7556] text-white rounded-xl" data-testid="confirm-reset-btn">
                {resetting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <KeyRound className="w-4 h-4 mr-1" />} Reset Password
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
