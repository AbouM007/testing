import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Receipt, Download, Loader2, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { generateInvoicePdf } from '@/lib/invoice-pdf';

interface TransactionRow {
  id: string;
  user_id: string;
  amount: number;
  type: string;
  description: string | null;
  created_at: string;
  performed_by: string | null;
  project_id: string | null;
}

interface ProfileMap {
  [id: string]: { email: string | null; full_name: string | null };
}

const PAGE_SIZE = 25;

const TYPE_LABELS: Record<string, string> = {
  plan_purchase: 'Plan Purchase',
  admin_gift: 'Credit Gift',
  admin_adjustment: 'Adjustment',
  first_lp_bonus: 'Welcome Gift',
  usage: 'LP Generation',
  edit_usage: 'Image Edit',
  purchase: 'Purchase',
};

export default function AdminTransactions() {
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileMap>({});
  const [planPrices, setPlanPrices] = useState<Record<string, number>>({});
  const [dodoProductMap, setDodoProductMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);

    // Count
    let countQ = supabase
      .from('credit_transactions')
      .select('id', { count: 'exact', head: true })
      .in('type', ['plan_purchase', 'admin_gift', 'admin_adjustment', 'purchase']);
    
    let dataQ = supabase
      .from('credit_transactions')
      .select('*')
      .in('type', ['plan_purchase', 'admin_gift', 'admin_adjustment', 'purchase'])
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    const plansQ = supabase.from('pricing_plans').select('name, price_mad, dodo_product_id, dodo_product_id_yearly');

    const [countRes, dataRes, plansRes] = await Promise.all([countQ, dataQ, plansQ]);
    const txs = (dataRes.data || []) as TransactionRow[];
    setTotal(countRes.count || 0);

    // Build plan price map + dodo product→plan map
    const priceMap: Record<string, number> = {};
    const dodoMap: Record<string, string> = {};
    (plansRes.data || []).forEach((p: any) => {
      priceMap[p.name.toLowerCase()] = p.price_mad;
      if (p.dodo_product_id) dodoMap[p.dodo_product_id] = p.name;
      if (p.dodo_product_id_yearly) dodoMap[p.dodo_product_id_yearly] = p.name;
    });
    setPlanPrices(priceMap);
    setDodoProductMap(dodoMap);

    // Fetch profiles for user_ids and performed_by
    const allIds = [...new Set([
      ...txs.map(t => t.user_id),
      ...txs.map(t => t.performed_by).filter(Boolean),
    ])] as string[];

    if (allIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', allIds);
      const map: ProfileMap = {};
      (profs || []).forEach((p: any) => { map[p.id] = { email: p.email, full_name: p.full_name }; });
      setProfiles(map);
    }

    setTransactions(txs);
    setLoading(false);
  }, [page, search]);

  useEffect(() => { load(); }, [load]);

  const getPaymentMethod = (tx: TransactionRow): 'stripe' | 'paddle' | 'whop' | 'dodo' | 'fastspring' | 'manual' => {
    if (tx.performed_by) return 'manual';
    const desc = (tx.description || '').toLowerCase();

    if (desc.includes('dodo') || desc.startsWith('dodo:')) return 'dodo';
    if (desc.includes('whop')) return 'whop';
    if (desc.includes('paddle')) return 'paddle';
    if (desc.includes('fastspring')) return 'fastspring';
    if (desc.includes('stripe')) return 'stripe';

    // Check profile for subscription IDs to infer method
    return 'manual';
  };

  const getPlanName = (tx: TransactionRow): string => {
    const desc = (tx.description || '');
    const descLower = desc.toLowerCase();
    // Check for top-up pattern first
    const topUpMatch = descLower.match(/whop top-up/);
    if (topUpMatch) return 'Credit Top-up';
    // Resolve dodo product IDs from description
    for (const [productId, planName] of Object.entries(dodoProductMap)) {
      if (desc.includes(productId)) return `${planName} plan`;
    }
    // Match against actual plan names from DB
    for (const [planName] of Object.entries(planPrices)) {
      if (descLower.includes(planName)) return planName.charAt(0).toUpperCase() + planName.slice(1);
    }
    // Fallback legacy names
    for (const plan of ['expert', 'pro', 'starter', 'tester', 'seller', 'growth', 'agency']) {
      if (descLower.includes(plan)) return plan.charAt(0).toUpperCase() + plan.slice(1);
    }
    return tx.description || '—';
  };

  const getPaidAmount = (tx: TransactionRow): string => {
    const desc = (tx.description || '');
    // Check for top-up with explicit $ amount
    const dollarMatch = desc.match(/\$(\d+(?:\.\d+)?)/);
    if (dollarMatch) return `$${dollarMatch[1]}`;
    // Resolve dodo product IDs to plan prices
    for (const [productId, planName] of Object.entries(dodoProductMap)) {
      if (desc.includes(productId)) {
        const price = planPrices[planName.toLowerCase()];
        if (price) return `$${price}`;
      }
    }
    // Match against plan prices from DB
    const descLower = desc.toLowerCase();
    for (const [planName, price] of Object.entries(planPrices)) {
      if (descLower.includes(planName)) return `$${price}`;
    }
    return '—';
  };

  const formatDate = (d: string) => {
    const date = new Date(d);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatTime = (d: string) => {
    return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const filteredTxs = search.trim()
    ? transactions.filter(tx => {
        const email = profiles[tx.user_id]?.email || '';
        const name = profiles[tx.user_id]?.full_name || '';
        const q = search.toLowerCase();
        return email.toLowerCase().includes(q) || name.toLowerCase().includes(q) || (tx.description || '').toLowerCase().includes(q);
      })
    : transactions;

  return (
    <div>
      <AdminPageHeader
        title="Transactions"
        description="All payment transactions with invoice generation"
        icon={<Receipt className="w-5 h-5 text-primary" />}
        onRefresh={load}
        refreshing={loading}
      />

      <div className="mb-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by email, name, or plan..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            className="pl-9"
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Plan / Item</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>By</TableHead>
              <TableHead className="text-right">Invoice</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : filteredTxs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-sm">
                  No transactions found
                </TableCell>
              </TableRow>
            ) : (
              filteredTxs.map(tx => {
                const user = profiles[tx.user_id];
                const method = getPaymentMethod(tx);
                const performer = tx.performed_by ? profiles[tx.performed_by] : null;

                return (
                  <TableRow key={tx.id}>
                    <TableCell>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{user?.full_name || '—'}</p>
                        <p className="text-xs text-muted-foreground truncate">{user?.email || '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm font-medium">{getPlanName(tx)}</span>
                      <p className="text-[11px] text-muted-foreground">{TYPE_LABELS[tx.type] || tx.type}</p>
                    </TableCell>
                    <TableCell>
                      <span className={`text-sm font-semibold ${tx.amount > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {tx.amount > 0 ? '+' : ''}{tx.amount} credits
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={method === 'manual' ? 'secondary' : 'default'} className="text-[11px]">
                        {method === 'dodo' ? '🔵 Dodo' : method === 'whop' ? '🟣 Whop' : method === 'paddle' ? '🟢 Paddle' : method === 'stripe' ? '💳 Stripe' : method === 'fastspring' ? '🟠 FastSpring' : '✋ Manual'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-foreground whitespace-nowrap">
                      {formatDate(tx.created_at)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatTime(tx.created_at)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {performer ? (performer.full_name || performer.email || 'Admin') : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        onClick={() => generateInvoicePdf({
                          id: tx.id,
                          date: tx.created_at,
                          userEmail: user?.email || '—',
                          userName: user?.full_name || '—',
                          item: getPlanName(tx),
                          credits: tx.amount,
                          method: method === 'dodo' ? 'DodoPayments' : method === 'whop' ? 'Whop' : method === 'paddle' ? 'Paddle' : method === 'stripe' ? 'Stripe' : method === 'fastspring' ? 'FastSpring' : 'Manual',
                          description: tx.description || '',
                          paidAmount: getPaidAmount(tx),
                        })}
                      >
                        <Download className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-muted-foreground">
            Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
          </p>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs text-muted-foreground px-2">
              {page + 1} / {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
