import { useEffect, useState, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, Crown, Loader2, History, Trash2, ShieldCheck, Mail, Users, FolderPlus, Filter, Download, CalendarIcon, X } from 'lucide-react';
import BalanceHistoryDialog from '@/components/admin/BalanceHistoryDialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminPagination from '@/components/admin/AdminPagination';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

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

const EXPORT_COLUMNS = [
  { key: 'full_name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'plan', label: 'Plan' },
  { key: 'quota_projects', label: 'AI Credits' },
  { key: 'created_at', label: 'Join Date' },
  { key: 'payout_method', label: 'Payout Method' },
  { key: 'payout_account', label: 'Payout Account' },
] as const;

const PAGE_SIZE = 25;

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [projectDialog, setProjectDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [projectAmount, setProjectAmount] = useState('');
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [grantPlanDialog, setGrantPlanDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [savingProjects, setSavingProjects] = useState(false);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [historyDialog, setHistoryDialog] = useState<{ open: boolean; userId: string | null; email: string | null }>({ open: false, userId: null, email: null });
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [deleting, setDeleting] = useState(false);
  const [authMap, setAuthMap] = useState<Record<string, AuthInfo>>({});

  // Filters
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  // Export
  const [exportOpen, setExportOpen] = useState(false);
  const [exportColumns, setExportColumns] = useState<string[]>(['full_name', 'email', 'plan', 'created_at']);
  const [exporting, setExporting] = useState(false);

  // Merge equivalent plan names into canonical groups
  const PLAN_GROUPS: Record<string, string[]> = {
    free: ['free', 'Free'],
    starter: ['starter', 'Starter', 'quick_start', 'tester'],
    seller: ['seller', 'Seller', 'solo_seller'],
    growth: ['growth', 'Growth', 'growth_master', 'pro'],
    agency: ['agency', 'Agency', 'agency_elite', 'expert'],
  };

  const PLAN_GROUP_LABELS: Record<string, string> = {
    free: 'Free',
    starter: 'Starter',
    seller: 'Seller',
    growth: 'Growth',
    agency: 'Agency Elite',
  };

  // Collect unique plan groups present in DB
  const [allPlanGroups, setAllPlanGroups] = useState<string[]>([]);

  const fetchAllPlans = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('plan');
    if (data) {
      const rawPlans = new Set(data.map(d => (d.plan || 'free').toLowerCase()));
      const groups = new Set<string>();
      rawPlans.forEach(p => {
        const group = Object.entries(PLAN_GROUPS).find(([, slugs]) => slugs.includes(p));
        groups.add(group ? group[0] : p);
      });
      setAllPlanGroups([...groups].sort());
    }
  }, []);

  const buildQuery = useCallback((base: any) => {
    if (search) {
      base = base.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
    }
    if (planFilter && planFilter !== 'all') {
      const slugs = PLAN_GROUPS[planFilter] || [planFilter];
      base = base.in('plan', slugs);
    }
    if (dateFrom) {
      base = base.gte('created_at', dateFrom.toISOString());
    }
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      base = base.lte('created_at', end.toISOString());
    }
    return base;
  }, [search, planFilter, dateFrom, dateTo]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);

    let countQuery = supabase.from('profiles').select('id', { count: 'exact', head: true });
    countQuery = buildQuery(countQuery);
    const { count } = await countQuery;
    setTotalCount(count || 0);

    const from = (page - 1) * PAGE_SIZE;
    let query = supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    query = buildQuery(query);
    const { data, error } = await query;

    if (error) {
      toast.error('Failed to load users');
      setUsers([]);
    } else {
      setUsers(data as Profile[]);
    }

    setLoading(false);
  }, [page, buildQuery]);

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
    fetchAllPlans();

    supabase
      .from('pricing_plans')
      .select('id, name, credits, quota_projects, price_mad')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (data) setPricingPlans(data);
      });
  }, []);

  useEffect(() => { fetchUsers(); }, [page]);

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => fetchUsers(), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  // Re-fetch when filters change
  useEffect(() => {
    setPage(1);
    fetchUsers();
  }, [planFilter, dateFrom, dateTo]);

  const hasActiveFilters = planFilter !== 'all' || !!dateFrom || !!dateTo;

  const clearFilters = () => {
    setPlanFilter('all');
    setDateFrom(undefined);
    setDateTo(undefined);
  };

  // Export logic
  const handleExport = async () => {
    if (exportColumns.length === 0) {
      toast.error('Select at least one column');
      return;
    }
    setExporting(true);
    try {
      // Fetch ALL matching users (not just current page)
      let allData: Profile[] = [];
      let fetchPage = 0;
      const batchSize = 500;
      while (true) {
        let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).range(fetchPage * batchSize, (fetchPage + 1) * batchSize - 1);
        q = buildQuery(q);
        const { data } = await q;
        if (!data || data.length === 0) break;
        allData = allData.concat(data as Profile[]);
        if (data.length < batchSize) break;
        fetchPage++;
      }

      const colDefs = EXPORT_COLUMNS.filter(c => exportColumns.includes(c.key));
      const header = colDefs.map(c => c.label).join(',');
      const rows = allData.map(u => {
        return colDefs.map(c => {
          let val = (u as any)[c.key];
          if (c.key === 'created_at') val = val ? format(new Date(val), 'yyyy-MM-dd') : '';
          if (c.key === 'plan') val = (val || 'free').charAt(0).toUpperCase() + (val || 'free').slice(1);
          val = val ?? '';
          // Escape CSV
          const str = String(val);
          return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str.replace(/"/g, '""')}"` : str;
        }).join(',');
      });

      const csv = [header, ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `users_export_${format(new Date(), 'yyyy-MM-dd')}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      toast.success(`Exported ${allData.length} users`);
      setExportOpen(false);
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const toggleExportColumn = (key: string) => {
    setExportColumns(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const updateUser = async (payload: {
    userId: string;
    creditsDelta?: number;
    quotaDelta?: number;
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
      const quotaToGrant = 'quota_projects' in plan && plan.quota_projects > 0 ? plan.quota_projects : plan.credits;
      await updateUser({
        userId: grantPlanDialog.user.id,
        plan: selectedPlan,
        quotaDelta: plan.id === 'free' ? 0 : quotaToGrant,
        type: plan.id === 'free' ? 'admin_adjustment' : 'plan_purchase',
        description: plan.id === 'free' ? 'Downgraded to Free plan' : `${plan.name} plan — ${quotaToGrant} credits`,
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
        description="Manage platform users, projects, and plans"
        icon={<Users className="w-5 h-5 text-primary" />}
        onRefresh={() => { fetchUsers(); fetchAuthMap(); }}
        refreshing={loading}
        count={totalCount}
      />

      {/* Search + Filters + Export Row */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        {/* Search */}
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by email or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Plan Filter */}
        <div className="w-40">
          <Select value={planFilter} onValueChange={setPlanFilter}>
            <SelectTrigger className="h-10 text-sm">
              <SelectValue placeholder="All Plans" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Plans</SelectItem>
              {allPlanGroups.map(g => (
                <SelectItem key={g} value={g}>
                  {PLAN_GROUP_LABELS[g] || g.charAt(0).toUpperCase() + g.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Date From */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={cn("h-10 text-sm gap-2 font-normal", !dateFrom && "text-muted-foreground")}>
              <CalendarIcon className="w-4 h-4" />
              {dateFrom ? format(dateFrom, 'MMM dd, yyyy') : 'From'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateFrom} onSelect={setDateFrom} initialFocus className="p-3 pointer-events-auto" />
          </PopoverContent>
        </Popover>

        {/* Date To */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={cn("h-10 text-sm gap-2 font-normal", !dateTo && "text-muted-foreground")}>
              <CalendarIcon className="w-4 h-4" />
              {dateTo ? format(dateTo, 'MMM dd, yyyy') : 'To'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateTo} onSelect={setDateTo} initialFocus className="p-3 pointer-events-auto" />
          </PopoverContent>
        </Popover>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-10 text-xs gap-1 text-muted-foreground">
            <X className="w-3.5 h-3.5" /> Clear
          </Button>
        )}

        {/* Export Button */}
        <Button variant="outline" size="sm" onClick={() => setExportOpen(true)} className="h-10 gap-2 ms-auto">
          <Download className="w-4 h-4" /> Export
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="text-xs">Email</TableHead>
                <TableHead className="text-xs">Name</TableHead>
                <TableHead className="text-xs">Plan</TableHead>
                <TableHead className="text-xs">AI Credits</TableHead>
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

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Export Users</DialogTitle>
            <DialogDescription>
              {hasActiveFilters
                ? `Exporting ${totalCount} filtered users`
                : `Exporting all ${totalCount} users`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm font-medium text-foreground">Select columns to export:</p>
            <div className="space-y-2">
              {EXPORT_COLUMNS.map(col => (
                <label key={col.key} className="flex items-center gap-3 cursor-pointer">
                  <Checkbox
                    checked={exportColumns.includes(col.key)}
                    onCheckedChange={() => toggleExportColumn(col.key)}
                  />
                  <span className="text-sm">{col.label}</span>
                </label>
              ))}
            </div>

            {hasActiveFilters && (
              <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
                <p className="font-medium text-foreground text-xs">Active filters:</p>
                {planFilter !== 'all' && <p>Plan: {planFilter.charAt(0).toUpperCase() + planFilter.slice(1)}</p>}
                {dateFrom && <p>From: {format(dateFrom, 'MMM dd, yyyy')}</p>}
                {dateTo && <p>To: {format(dateTo, 'MMM dd, yyyy')}</p>}
              </div>
            )}

            <Button onClick={handleExport} disabled={exporting || exportColumns.length === 0} className="w-full">
              {exporting ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Exporting...</span>
              ) : (
                <span className="inline-flex items-center gap-2"><Download className="w-4 h-4" /> Download CSV</span>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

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
              {' · '}{(grantPlanDialog.user as any)?.quota_projects ?? 0} AI credits
            </p>
            <div className="grid grid-cols-2 gap-2">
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
                <div className="text-xs text-muted-foreground">0 AI credits</div>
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
                    <div className="text-xs text-muted-foreground">{plan.quota_projects} AI credits</div>
                    <div className="text-xs text-primary font-medium">${plan.price_mad}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Project Quota Dialog */}
      <Dialog open={projectDialog.open} onOpenChange={(open) => setProjectDialog({ open, user: open ? projectDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage AI Credits</DialogTitle>
            <DialogDescription>{projectDialog.user?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              AI credits left: <span className="font-bold text-foreground">{(projectDialog.user as any)?.quota_projects ?? 0}</span>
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
              ) : 'Apply AI Credits'}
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
