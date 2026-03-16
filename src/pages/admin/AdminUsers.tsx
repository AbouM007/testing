import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, Coins, Crown, Loader2, History, Trash2, ShieldCheck, Mail, Rocket } from 'lucide-react';
import BalanceHistoryDialog from '@/components/admin/BalanceHistoryDialog';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  credits: number;
  created_at: string;
  is_admin: boolean;
  plan: string;
}

interface PricingPlan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
}

interface AuthInfo {
  provider: string;
  email_confirmed: boolean;
}

const PLAN_COLORS: Record<string, string> = {
  free: 'bg-secondary text-secondary-foreground',
  starter: 'bg-muted text-muted-foreground',
  pro: 'bg-primary/15 text-primary',
  team: 'bg-accent/15 text-accent-foreground',
  studio: 'bg-secondary text-secondary-foreground',
};

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creditDialog, setCreditDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [creditAmount, setCreditAmount] = useState('');
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [grantPlanDialog, setGrantPlanDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [savingCredits, setSavingCredits] = useState(false);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [historyDialog, setHistoryDialog] = useState<{ open: boolean; userId: string | null; email: string | null }>({ open: false, userId: null, email: null });
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [deleting, setDeleting] = useState(false);
  const [authMap, setAuthMap] = useState<Record<string, AuthInfo>>({});

  const fetchUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      toast.error('Failed to load users');
      setUsers([]);
    } else {
      setUsers(data as Profile[]);
    }

    setLoading(false);
  };

  const fetchAuthMap = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-user', {
        body: { action: 'list-auth' },
      });
      if (!error && data?.authMap) {
        setAuthMap(data.authMap);
      }
    } catch {
      // silent fail – badge just won't show
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchAuthMap();

    supabase
      .from('pricing_plans')
      .select('id, name, credits, price_mad')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data, error }) => {
        if (error) {
          toast.error('Failed to load plans');
          return;
        }
        if (data) setPricingPlans(data);
      });
  }, []);

  const filtered = users.filter((u) =>
    (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.full_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const updateUser = async (payload: {
    userId: string;
    creditsDelta?: number;
    plan?: string;
    type?: string;
    description?: string;
    triggerPendingGeneration?: boolean;
  }) => {
    const { data, error } = await supabase.functions.invoke('admin-manage-user', {
      body: payload,
    });

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data;
  };

  const handleAddCredits = async () => {
    if (!creditDialog.user || !creditAmount) return;

    const amount = Number(creditAmount);
    if (!Number.isInteger(amount) || amount === 0) {
      toast.error('Enter a whole number different from 0');
      return;
    }

    setSavingCredits(true);
    try {
      await updateUser({
        userId: creditDialog.user.id,
        creditsDelta: amount,
        type: 'admin_adjustment',
        description: `Admin adjusted credits by ${amount}`,
      });

      toast.success(`Updated credits by ${amount}`);
      setCreditDialog({ open: false, user: null });
      setCreditAmount('');
      await fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update credits');
    } finally {
      setSavingCredits(false);
    }
  };

  const handleGrantPlan = async (plan: PricingPlan) => {
    if (!grantPlanDialog.user) return;

    setSavingPlanId(plan.id);
    try {
      const selectedPlan = plan.name.toLowerCase();
      const isSamePlan = selectedPlan === (grantPlanDialog.user.plan || 'free');

      await updateUser({
        userId: grantPlanDialog.user.id,
        plan: selectedPlan,
        creditsDelta: isSamePlan ? 0 : plan.credits,
        type: isSamePlan ? 'plan_refresh' : 'plan_purchase',
        description: isSamePlan
          ? `${plan.name} plan refreshed`
          : `${plan.name} plan — ${plan.credits} credits`,
      });

      toast.success(
        isSamePlan
          ? `${plan.name} already active`
          : `${plan.name} granted successfully`
      );

      setGrantPlanDialog({ open: false, user: null });
      await fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to grant plan');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteDialog.user) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-user', {
        body: { action: 'delete', userId: deleteDialog.user.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`User ${deleteDialog.user.email} deleted`);
      setDeleteDialog({ open: false, user: null });
      await fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete user');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-foreground mb-6">Users</h1>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search by email or name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No users found</TableCell></TableRow>
            ) : (
              filtered.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-1.5">
                      {u.email || '—'}
                      {authMap[u.id] && authMap[u.id].provider !== 'email' ? (
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-emerald-500/15 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20">
                              <ShieldCheck className="w-3 h-3" />
                              OAuth {authMap[u.id].provider.charAt(0).toUpperCase() + authMap[u.id].provider.slice(1)}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            Signed up with {authMap[u.id].provider.charAt(0).toUpperCase() + authMap[u.id].provider.slice(1)} OAuth — email verified
                          </TooltipContent>
                        </Tooltip>
                      ) : authMap[u.id]?.email_confirmed ? (
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-blue-500/15 text-blue-600 border-blue-500/20 hover:bg-blue-500/20">
                              <ShieldCheck className="w-3 h-3" />
                              Verified (OTP)
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            Signed up with email/password — verified by OTP
                          </TooltipContent>
                        </Tooltip>
                      ) : authMap[u.id] ? (
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-amber-500/15 text-amber-600 border-amber-500/20 hover:bg-amber-500/20">
                              <Mail className="w-3 h-3" />
                              Unverified
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            Signed up with email/password — email not verified
                          </TooltipContent>
                        </Tooltip>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>{u.full_name || '—'}</TableCell>
                  <TableCell>
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${PLAN_COLORS[u.plan || 'free'] || PLAN_COLORS.free}`}>
                      {(u.plan || 'free').charAt(0).toUpperCase() + (u.plan || 'free').slice(1)}
                    </span>
                  </TableCell>
                  <TableCell>{u.credits}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(u.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setHistoryDialog({ open: true, userId: u.id, email: u.email })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-muted text-muted-foreground text-xs font-medium hover:bg-muted/80 transition-colors"
                      >
                        <History className="w-3 h-3" />
                        History
                      </button>
                      <button
                        onClick={() => setGrantPlanDialog({ open: true, user: u })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-accent/10 text-accent-foreground text-xs font-medium hover:bg-accent/20 transition-colors"
                      >
                        <Crown className="w-3 h-3" />
                        Grant Plan
                      </button>
                      <button
                        onClick={() => setCreditDialog({ open: true, user: u })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 transition-colors"
                      >
                        <Coins className="w-3 h-3" />
                        Credits
                      </button>
                      <button
                        onClick={() => setDeleteDialog({ open: true, user: u })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-medium hover:bg-destructive/20 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={grantPlanDialog.open} onOpenChange={(open) => setGrantPlanDialog({ open, user: open ? grantPlanDialog.user : null })}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Grant Plan — {grantPlanDialog.user?.email}</DialogTitle>
            <DialogDescription>
              Select a plan to grant. This adds the plan credits and updates the user's tier.
              For a first pending LP, the user must click “Generate the free LP now” from their dashboard.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Current plan: <span className={`font-bold px-2 py-0.5 rounded-full ${PLAN_COLORS[grantPlanDialog.user?.plan || 'free'] || PLAN_COLORS.free}`}>
                {(grantPlanDialog.user?.plan || 'free').charAt(0).toUpperCase() + (grantPlanDialog.user?.plan || 'free').slice(1)}
              </span>
              {' · '}{grantPlanDialog.user?.credits} credits
            </p>
            <div className="grid grid-cols-2 gap-2">
              {pricingPlans.map((plan) => {
                const isSaving = savingPlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    onClick={() => handleGrantPlan(plan)}
                    disabled={!!savingPlanId}
                    className={`p-3 rounded-xl border text-left transition-all hover:scale-[1.02] disabled:opacity-60 disabled:pointer-events-none ${
                      plan.name.toLowerCase() === (grantPlanDialog.user?.plan || 'free')
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-bold text-foreground">{plan.name}</div>
                      {isSaving && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                    </div>
                    <div className="text-xs text-muted-foreground">{plan.credits} credits</div>
                    <div className="text-xs text-primary font-medium">{plan.price_mad} MAD</div>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={creditDialog.open} onOpenChange={(open) => setCreditDialog({ open, user: open ? creditDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Credits — {creditDialog.user?.email}</DialogTitle>
            <DialogDescription>
              Enter a whole number to add or deduct credits from this user's balance.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              Current balance: <span className="font-bold text-foreground">{creditDialog.user?.credits}</span>
            </p>
            <Input
              type="number"
              step="1"
              placeholder="Whole number (use negative to deduct)"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
            />
            <button
              onClick={handleAddCredits}
              disabled={savingCredits}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60 disabled:pointer-events-none"
            >
              {savingCredits ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Applying...
                </span>
              ) : (
                'Apply Credits'
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <BalanceHistoryDialog
        open={historyDialog.open}
        onOpenChange={(open) => setHistoryDialog({ open, userId: open ? historyDialog.userId : null, email: open ? historyDialog.email : null })}
        userId={historyDialog.userId}
        userEmail={historyDialog.email}
      />

      <AlertDialog open={deleteDialog.open} onOpenChange={(open) => setDeleteDialog({ open, user: open ? deleteDialog.user : null })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <span className="font-semibold text-foreground">{deleteDialog.user?.email}</span> and all their projects, orders, analytics, and transaction history. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </span>
              ) : (
                'Delete User'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
