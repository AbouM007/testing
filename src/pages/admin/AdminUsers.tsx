import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, Coins, Crown, Loader2, History, Trash2, ShieldCheck, Mail, Users, FolderPlus } from 'lucide-react';
import BalanceHistoryDialog from '@/components/admin/BalanceHistoryDialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminPagination from '@/components/admin/AdminPagination';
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
  quota_projects: number;
  pricing_model: string;
  created_at: string;
  is_admin: boolean;
  plan: string;
  payout_method: string | null;
  payout_account: string | null;
}

interface PricingPlan {
  id: string;
  name: string;
  credits: number;
  quota_projects: number;
  price_mad: number;
}

interface AuthInfo {
  provider: string;
  email_confirmed: boolean;
}

const PLAN_COLORS: Record<string, string> = {
  free: 'bg-secondary text-secondary-foreground',
  tester: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  starter: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  quick_start: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  solo_seller: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400',
  seller: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400',
  growth_master: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
  pro: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
  growth: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
  agency_elite: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
  expert: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
};

const PAGE_SIZE = 25;

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creditDialog, setCreditDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [creditAmount, setCreditAmount] = useState('');
  const [projectDialog, setProjectDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [projectAmount, setProjectAmount] = useState('');
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [grantPlanDialog, setGrantPlanDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [savingCredits, setSavingCredits] = useState(false);
  const [savingProjects, setSavingProjects] = useState(false);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [historyDialog, setHistoryDialog] = useState<{ open: boolean; userId: string | null; email: string | null }>({ open: false, userId: null, email: null });
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [deleting, setDeleting] = useState(false);
  const [authMap, setAuthMap] = useState<Record<string, AuthInfo>>({});

  const fetchUsers = useCallback(async () => {
    setLoading(true);

    // Get total count
    let countQuery = supabase.from('profiles').select('id', { count: 'exact', head: true });
    if (search) {
      countQuery = countQuery.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
    }
    const { count } = await countQuery;
    setTotalCount(count || 0);

    // Paginated fetch
    const from = (page - 1) * PAGE_SIZE;
    let query = supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (search) {
      query = query.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
    }

    const { data, error } = await query;

    if (error) {
      toast.error('Failed to load users');
      setUsers([]);
    } else {
      setUsers(data as Profile[]);
    }

    setLoading(false);
  }, [page, search]);

  const fetchAuthMap = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('admin-manage-user', {
        body: { action: 'list-auth' },
      });
      if (!error && data?.authMap) {
        setAuthMap(data.authMap);
      }
    } catch {
      // silent fail
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchAuthMap();

    supabase
      .from('pricing_plans')
      .select('id, name, credits, quota_projects, price_mad')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (data) setPricingPlans(data);
      });
  }, []);

  // Re-fetch when page changes
  useEffect(() => { fetchUsers(); }, [page]);

  // Debounced search
  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => fetchUsers(), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const updateUser = async (payload: {
    userId: string;
    creditsDelta?: number;
    plan?: string;
    type?: string;
    description?: string;
    triggerPendingGeneration?: boolean;
  }) => {
    const { data, error } = await supabase.functions.invoke('admin-manage-user', { body: payload });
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

  const handleAddProjects = async () => {
    if (!projectDialog.user || !projectAmount) return;
    const amount = Number(projectAmount);
    if (!Number.isInteger(amount) || amount === 0) {
      toast.error('Enter a whole number different from 0');
      return;
    }
    setSavingProjects(true);
    try {
      await updateUser({
        userId: projectDialog.user.id,
        quotaDelta: amount,
        type: 'admin_adjustment',
        description: `Admin adjusted project quota by ${amount}`,
      } as any);
      toast.success(`Updated project quota by ${amount}`);
      setProjectDialog({ open: false, user: null });
      setProjectAmount('');
      await fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update projects');
    } finally {
      setSavingProjects(false);
    }
  };

  const planNameToSlug = (name: string): string => {
    const map: Record<string, string> = {
      'starter': 'starter',
      'seller': 'seller',
      'growth': 'growth',
      'agency elite': 'agency',
      'agency': 'agency',
      'free': 'free',
    };
    return map[name.toLowerCase()] || name.toLowerCase().replace(/\s+/g, '_');
  };

  const handleGrantPlan = async (plan: PricingPlan | { id: 'free'; name: 'Free'; credits: 0; price_mad: 0 }) => {
    if (!grantPlanDialog.user) return;
    setSavingPlanId(plan.id);
    try {
      const selectedPlan = planNameToSlug(plan.name);
      const isSamePlan = selectedPlan === (grantPlanDialog.user.plan || 'free');
      if (isSamePlan) {
        toast.info('User is already on this plan');
        setSavingPlanId(null);
        return;
      }
      await updateUser({
        userId: grantPlanDialog.user.id,
        plan: selectedPlan,
        creditsDelta: plan.credits > 0 ? plan.credits : 0,
        type: plan.id === 'free' ? 'admin_adjustment' : 'plan_purchase',
        description: plan.id === 'free' ? 'Downgraded to Free plan' : `${plan.name} plan — ${plan.credits} credits`,
      });
      toast.success(plan.id === 'free' ? 'Downgraded to Free plan' : `${plan.name} granted successfully`);
      setGrantPlanDialog({ open: false, user: null });
      await fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update plan');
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

  const getVerificationBadge = (userId: string) => {
    const auth = authMap[userId];
    if (!auth) return null;

    if (auth.provider !== 'email') {
      return (
        <Tooltip>
          <TooltipTrigger>
            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-emerald-500/15 text-emerald-600 border-emerald-500/20">
              <ShieldCheck className="w-3 h-3" />
              OAuth
            </Badge>
          </TooltipTrigger>
          <TooltipContent>Signed up with {auth.provider} OAuth</TooltipContent>
        </Tooltip>
      );
    }

    if (auth.email_confirmed) {
      return (
        <Tooltip>
          <TooltipTrigger>
            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-blue-500/15 text-blue-600 border-blue-500/20">
              <ShieldCheck className="w-3 h-3" />
              OTP
            </Badge>
          </TooltipTrigger>
          <TooltipContent>Verified by OTP</TooltipContent>
        </Tooltip>
      );
    }

    return (
      <Tooltip>
        <TooltipTrigger>
          <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] bg-amber-500/15 text-amber-600 border-amber-500/20">
            <Mail className="w-3 h-3" />
            Unverified
          </Badge>
        </TooltipTrigger>
        <TooltipContent>Email not verified</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div>
      <AdminPageHeader
        title="Users"
        description="Manage platform users, credits, and plans"
        icon={<Users className="w-5 h-5 text-primary" />}
        onRefresh={() => { fetchUsers(); fetchAuthMap(); }}
        refreshing={loading}
        count={totalCount}
      />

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
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="text-xs">Email</TableHead>
                <TableHead className="text-xs">Name</TableHead>
                <TableHead className="text-xs">Plan</TableHead>
                <TableHead className="text-xs">Projects</TableHead>
                <TableHead className="text-xs">Credits</TableHead>
                <TableHead className="text-xs">Payout</TableHead>
                <TableHead className="text-xs">Joined</TableHead>
                <TableHead className="text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground mx-auto" />
                  </TableCell>
                </TableRow>
              ) : users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-12 text-sm">
                    No users found
                  </TableCell>
                </TableRow>
              ) : (
                users.map((u) => (
                  <TableRow key={u.id} className="hover:bg-muted/20">
                    <TableCell className="font-medium text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate max-w-[200px]">{u.email || '—'}</span>
                        {getVerificationBadge(u.id)}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.full_name || '—'}</TableCell>
                    <TableCell>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${PLAN_COLORS[u.plan || 'free'] || PLAN_COLORS.free}`}>
                        {(u.plan || 'free').charAt(0).toUpperCase() + (u.plan || 'free').slice(1)}
                      </span>
                    </TableCell>
                    <TableCell className="font-semibold text-sm">{(u as any).quota_projects ?? 0}</TableCell>
                    <TableCell className="font-semibold text-sm text-muted-foreground">{u.credits}</TableCell>
                    <TableCell className="text-xs">
                      {u.payout_method ? (
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge variant="outline" className="capitalize text-[10px]">{u.payout_method}</Badge>
                          </TooltipTrigger>
                          <TooltipContent>{u.payout_account || 'No account set'}</TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {new Date(u.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setHistoryDialog({ open: true, userId: u.id, email: u.email })}
                          className="p-1.5 rounded-lg bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                          title="Balance History"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setGrantPlanDialog({ open: true, user: u })}
                          className="p-1.5 rounded-lg bg-accent/10 text-accent-foreground hover:bg-accent/20 transition-colors"
                          title="Grant Plan"
                        >
                          <Crown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setCreditDialog({ open: true, user: u })}
                          className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                          title="Manage Credits"
                        >
                          <Coins className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setProjectDialog({ open: true, user: u })}
                          className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 transition-colors"
                          title="Manage Projects"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteDialog({ open: true, user: u })}
                          className="p-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                          title="Delete User"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <AdminPagination
          page={page}
          pageSize={PAGE_SIZE}
          total={totalCount}
          onPageChange={setPage}
        />
      </div>

      {/* Grant Plan Dialog */}
      <Dialog open={grantPlanDialog.open} onOpenChange={(open) => setGrantPlanDialog({ open, user: open ? grantPlanDialog.user : null })}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Grant Plan</DialogTitle>
            <DialogDescription>{grantPlanDialog.user?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Current: <span className={`font-bold px-2 py-0.5 rounded-full ${PLAN_COLORS[grantPlanDialog.user?.plan || 'free'] || PLAN_COLORS.free}`}>
                {(grantPlanDialog.user?.plan || 'free').charAt(0).toUpperCase() + (grantPlanDialog.user?.plan || 'free').slice(1)}
              </span>
              {' · '}{grantPlanDialog.user?.credits} credits
            </p>
            <div className="grid grid-cols-2 gap-2">
              {/* Free plan option */}
              <button
                onClick={() => handleGrantPlan({ id: 'free', name: 'Free', credits: 0, price_mad: 0 })}
                disabled={!!savingPlanId}
                className={`p-3 rounded-xl border text-left transition-all hover:scale-[1.02] disabled:opacity-60 ${
                  (grantPlanDialog.user?.plan || 'free') === 'free'
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-destructive/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-foreground">Free</div>
                  {savingPlanId === 'free' && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                </div>
                <div className="text-xs text-muted-foreground">0 projects</div>
                <div className="text-xs text-destructive font-medium">Remove plan</div>
              </button>
              {pricingPlans.map((plan) => {
                const isSaving = savingPlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    onClick={() => handleGrantPlan(plan)}
                    disabled={!!savingPlanId}
                    className={`p-3 rounded-xl border text-left transition-all hover:scale-[1.02] disabled:opacity-60 ${
                      plan.name.toLowerCase() === (grantPlanDialog.user?.plan || 'free')
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-bold text-foreground">{plan.name}</div>
                      {isSaving && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                    </div>
                    <div className="text-xs text-muted-foreground">{plan.quota_projects} projects</div>
                    <div className="text-xs text-primary font-medium">${plan.price_mad}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Credit Dialog */}
      <Dialog open={creditDialog.open} onOpenChange={(open) => setCreditDialog({ open, user: open ? creditDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Credits</DialogTitle>
            <DialogDescription>{creditDialog.user?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              Balance: <span className="font-bold text-foreground">{creditDialog.user?.credits}</span>
            </p>
            <Input
              type="number"
              step="1"
              placeholder="Amount (negative to deduct)"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
            />
            <button
              onClick={handleAddCredits}
              disabled={savingCredits}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {savingCredits ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Applying...</span>
              ) : 'Apply Credits'}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Project Quota Dialog */}
      <Dialog open={projectDialog.open} onOpenChange={(open) => setProjectDialog({ open, user: open ? projectDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Project Quota</DialogTitle>
            <DialogDescription>{projectDialog.user?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              Projects left: <span className="font-bold text-foreground">{(projectDialog.user as any)?.quota_projects ?? 0}</span>
            </p>
            <Input
              type="number"
              step="1"
              placeholder="Amount (negative to deduct)"
              value={projectAmount}
              onChange={(e) => setProjectAmount(e.target.value)}
            />
            <button
              onClick={handleAddProjects}
              disabled={savingProjects}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {savingProjects ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Applying...</span>
              ) : 'Apply Projects'}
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
              Permanently delete <span className="font-semibold text-foreground">{deleteDialog.user?.email}</span> and all their data. This cannot be undone.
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
                <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Deleting...</span>
              ) : 'Delete User'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
