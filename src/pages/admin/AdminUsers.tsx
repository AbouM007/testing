import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, Coins, Crown } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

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

const PLAN_OPTIONS = ['starter', 'pro', 'team', 'studio'];
const PLAN_COLORS: Record<string, string> = {
  starter: 'bg-muted text-muted-foreground',
  pro: 'bg-primary/15 text-primary',
  team: 'bg-accent/15 text-accent-foreground',
  studio: 'bg-emerald-500/15 text-emerald-400',
};

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creditDialog, setCreditDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });
  const [creditAmount, setCreditAmount] = useState('');
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [grantPlanDialog, setGrantPlanDialog] = useState<{ open: boolean; user: Profile | null }>({ open: false, user: null });

  const fetchUsers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setUsers(data as Profile[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchUsers();
    supabase.from('pricing_plans').select('id, name, credits, price_mad').eq('is_active', true).order('sort_order').then(({ data }) => {
      if (data) setPricingPlans(data);
    });
  }, []);

  const filtered = users.filter((u) =>
    (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.full_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const handleAddCredits = async () => {
    if (!creditDialog.user || !creditAmount) return;
    const amount = parseInt(creditAmount);
    if (isNaN(amount) || amount === 0) return;

    const { error } = await supabase.rpc('add_credits', {
      p_user_id: creditDialog.user.id,
      p_amount: amount,
      p_type: 'admin_grant',
      p_description: `Admin granted ${amount} credits`,
    });

    if (error) {
      toast.error('Failed to add credits');
    } else {
      toast.success(`Added ${amount} credits`);
      setCreditDialog({ open: false, user: null });
      setCreditAmount('');
      fetchUsers();
    }
  };

  const handleGrantPlan = async (plan: PricingPlan) => {
    if (!grantPlanDialog.user) return;
    const userId = grantPlanDialog.user.id;
    const planKey = plan.name.toLowerCase();

    // Add credits
    const { error: creditsError } = await supabase.rpc('add_credits', {
      p_user_id: userId,
      p_amount: plan.credits,
      p_type: 'plan_purchase',
      p_description: `${plan.name} plan — ${plan.credits} credits`,
    });

    if (creditsError) {
      toast.error('Failed to add credits');
      return;
    }

    // Set plan tier
    await supabase.from('profiles').update({ plan: planKey } as any).eq('id', userId);

    toast.success(`${plan.name} plan granted — ${plan.credits} credits added, tier set to ${plan.name}`);
    setGrantPlanDialog({ open: false, user: null });
    fetchUsers();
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
                  <TableCell className="font-medium">{u.email || '—'}</TableCell>
                  <TableCell>{u.full_name || '—'}</TableCell>
                  <TableCell>
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${PLAN_COLORS[u.plan || 'starter']}`}>
                      {(u.plan || 'starter').charAt(0).toUpperCase() + (u.plan || 'starter').slice(1)}
                    </span>
                  </TableCell>
                  <TableCell>{u.credits}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(u.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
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
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Grant Plan dialog */}
      <Dialog open={grantPlanDialog.open} onOpenChange={(open) => setGrantPlanDialog({ open, user: open ? grantPlanDialog.user : null })}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Grant Plan — {grantPlanDialog.user?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Current plan: <span className={`font-bold px-2 py-0.5 rounded-full ${PLAN_COLORS[grantPlanDialog.user?.plan || 'starter']}`}>
                {(grantPlanDialog.user?.plan || 'starter').charAt(0).toUpperCase() + (grantPlanDialog.user?.plan || 'starter').slice(1)}
              </span>
              {' · '}{grantPlanDialog.user?.credits} credits
            </p>
            <p className="text-xs text-muted-foreground">Select a plan to grant. This will add the plan's credits and set the user's tier.</p>
            <div className="grid grid-cols-2 gap-2">
              {pricingPlans.map((plan) => (
                <button
                  key={plan.id}
                  onClick={() => handleGrantPlan(plan)}
                  className={`p-3 rounded-xl border text-left transition-all hover:scale-[1.02] ${
                    plan.name.toLowerCase() === (grantPlanDialog.user?.plan || 'starter')
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="text-sm font-bold text-foreground">{plan.name}</div>
                  <div className="text-xs text-muted-foreground">{plan.credits} credits</div>
                  <div className="text-xs text-primary font-medium">{plan.price_mad} MAD</div>
                </button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Manual credits dialog */}
      <Dialog open={creditDialog.open} onOpenChange={(open) => setCreditDialog({ open, user: open ? creditDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Credits — {creditDialog.user?.email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              Current balance: <span className="font-bold text-foreground">{creditDialog.user?.credits}</span>
            </p>
            <Input
              type="number"
              placeholder="Amount (use negative to deduct)"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
            />
            <button
              onClick={handleAddCredits}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
            >
              Apply Credits
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
