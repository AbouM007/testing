import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { Save, CheckCircle, DollarSign, Users, Clock } from 'lucide-react';

interface PendingPayout {
  referrer_id: string;
  referrer_email: string;
  referrer_name: string;
  payout_method: string;
  payout_account: string;
  period_month: string;
  total_commission: number;
  commission_count: number;
}

interface CommissionRow {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  transaction_description: string;
  transaction_amount: number;
  commission_rate: number;
  commission_amount: number;
  status: string;
  eligible_date: string;
  created_at: string;
}

interface PayoutRow {
  id: string;
  referrer_id: string;
  amount: number;
  period_month: string;
  status: string;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export default function AdminAffiliate() {
  const [commissionRate, setCommissionRate] = useState('30');
  const [saving, setSaving] = useState(false);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [pendingPayouts, setPendingPayouts] = useState<PendingPayout[]>([]);
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<Record<string, { email: string; full_name: string; payout_method: string; payout_account: string }>>({});

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [settingsRes, commissionsRes, payoutsRes] = await Promise.all([
      supabase.from('app_settings').select('value').eq('key', 'affiliate_commission_rate').single(),
      supabase.from('affiliate_commissions').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('affiliate_payouts').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    if (settingsRes.data?.value) setCommissionRate(settingsRes.data.value);
    const comms = (commissionsRes.data as any[]) || [];
    setCommissions(comms);
    setPayouts((payoutsRes.data as any[]) || []);

    // Get unique referrer IDs to load profiles
    const referrerIds = [...new Set(comms.map(c => c.referrer_id))];
    let profileMap: Record<string, { email: string; full_name: string; payout_method: string; payout_account: string }> = {};
    if (referrerIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, email, full_name, payout_method, payout_account')
        .in('id', referrerIds);
      (profilesData || []).forEach((p: any) => {
        profileMap[p.id] = { email: p.email || '', full_name: p.full_name || '', payout_method: p.payout_method || '', payout_account: p.payout_account || '' };
      });
      setProfiles(profileMap);
    }

    // Calculate pending payouts (commissions where eligible_date <= today, status = pending)
    const today = new Date().toISOString().slice(0, 10);
    const eligible = comms.filter(c => c.status === 'pending' && c.eligible_date <= today);
    const grouped: Record<string, PendingPayout> = {};
    for (const c of eligible) {
      const key = `${c.referrer_id}-${c.eligible_date.slice(0, 7)}`;
      if (!grouped[key]) {
        const p = profileMap[c.referrer_id] || { email: '', full_name: '', payout_method: '', payout_account: '' };
        grouped[key] = {
          referrer_id: c.referrer_id,
          referrer_email: p.email,
          referrer_name: p.full_name,
          payout_method: p.payout_method,
          payout_account: p.payout_account,
          period_month: c.eligible_date.slice(0, 7),
          total_commission: 0,
          commission_count: 0,
        };
      }
      grouped[key].total_commission += c.commission_amount;
      grouped[key].commission_count += 1;
    }
    setPendingPayouts(Object.values(grouped));

    setLoading(false);
  }

  async function saveRate() {
    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({ value: commissionRate, updated_at: new Date().toISOString() })
      .eq('key', 'affiliate_commission_rate');
    if (error) {
      toast.error('Failed to save rate');
    } else {
      toast.success('Commission rate saved');
    }
    setSaving(false);
  }

  async function markPaid(payout: PendingPayout) {
    // Create payout record
    const { error: payoutErr } = await supabase.from('affiliate_payouts').insert({
      referrer_id: payout.referrer_id,
      amount: payout.total_commission,
      period_month: payout.period_month,
      status: 'paid',
      paid_at: new Date().toISOString(),
    } as any);

    if (payoutErr) {
      toast.error('Failed to create payout record');
      return;
    }

    // Update commissions status to 'paid'
    const { error: commErr } = await supabase
      .from('affiliate_commissions')
      .update({ status: 'paid' } as any)
      .eq('referrer_id', payout.referrer_id)
      .eq('status', 'pending')
      .lte('eligible_date', new Date().toISOString().slice(0, 10));

    if (commErr) {
      toast.error('Failed to update commissions');
    } else {
      toast.success(`Payout of $${payout.total_commission.toFixed(2)} marked as paid`);
      loadData();
    }
  }

  async function markPayoutPaid(id: string) {
    const { error } = await supabase
      .from('affiliate_payouts')
      .update({ status: 'paid', paid_at: new Date().toISOString() } as any)
      .eq('id', id);
    if (error) toast.error('Failed');
    else { toast.success('Marked as paid'); loadData(); }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Affiliate Program" description="Manage commission rates and view affiliate payouts" />

      {/* Commission Rate Setting */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <DollarSign className="h-4 w-4" /> Commission Rate
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-3">
            <div className="space-y-1">
              <Label>Default Rate (%)</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="w-32"
              />
            </div>
            <Button onClick={saveRate} disabled={saving} size="sm">
              <Save className="h-4 w-4 mr-1" /> Save
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            This rate applies to all new affiliate commissions. Existing commissions keep their original rate.
          </p>
        </CardContent>
      </Card>

      {/* Pending Payouts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-4 w-4" /> Pending Payouts
            {pendingPayouts.length > 0 && (
              <Badge variant="destructive" className="ml-2">{pendingPayouts.length}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pendingPayouts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No pending payouts at this time.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 px-2">Affiliate</th>
                    <th className="text-left py-2 px-2">Payout Method</th>
                    <th className="text-left py-2 px-2">Period</th>
                    <th className="text-right py-2 px-2">Commissions</th>
                    <th className="text-right py-2 px-2">Total</th>
                    <th className="text-center py-2 px-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPayouts.map((p, i) => (
                    <tr key={i} className="border-b border-border/30">
                      <td className="py-2 px-2">
                        <div className="text-foreground font-medium">{p.referrer_name || '—'}</div>
                        <div className="text-xs text-muted-foreground">{p.referrer_email}</div>
                      </td>
                      <td className="py-2 px-2">
                        {p.payout_method ? (
                          <div>
                            <Badge variant="outline" className="capitalize">{p.payout_method}</Badge>
                            <div className="text-xs text-muted-foreground mt-0.5">{p.payout_account}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-destructive">Not set</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-foreground">{p.period_month}</td>
                      <td className="py-2 px-2 text-right text-foreground">{p.commission_count}</td>
                      <td className="py-2 px-2 text-right text-primary font-semibold">${p.total_commission.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center">
                        <Button size="sm" variant="outline" onClick={() => markPaid(p)}>
                          <CheckCircle className="h-3 w-3 mr-1" /> Mark Paid
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Commissions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4" /> Recent Commissions
          </CardTitle>
        </CardHeader>
        <CardContent>
          {commissions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No commissions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 px-2">Date</th>
                    <th className="text-left py-2 px-2">Affiliate</th>
                    <th className="text-left py-2 px-2">Description</th>
                    <th className="text-right py-2 px-2">Sale</th>
                    <th className="text-right py-2 px-2">Rate</th>
                    <th className="text-right py-2 px-2">Commission</th>
                    <th className="text-center py-2 px-2">Status</th>
                    <th className="text-left py-2 px-2">Eligible</th>
                  </tr>
                </thead>
                <tbody>
                  {commissions.map((c) => (
                    <tr key={c.id} className="border-b border-border/30">
                      <td className="py-2 px-2 text-foreground whitespace-nowrap">{new Date(c.created_at).toLocaleDateString()}</td>
                      <td className="py-2 px-2 text-foreground text-xs">{profiles[c.referrer_id]?.email || c.referrer_id.slice(0, 8)}</td>
                      <td className="py-2 px-2 text-foreground">{c.transaction_description}</td>
                      <td className="py-2 px-2 text-right text-foreground">${c.transaction_amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right text-foreground">{c.commission_rate}%</td>
                      <td className="py-2 px-2 text-right text-primary font-medium">${c.commission_amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center">
                        <Badge variant={c.status === 'paid' ? 'default' : 'secondary'}>{c.status}</Badge>
                      </td>
                      <td className="py-2 px-2 text-foreground whitespace-nowrap">{c.eligible_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payout History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payout History</CardTitle>
        </CardHeader>
        <CardContent>
          {payouts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No payouts recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-left py-2 px-2">Affiliate</th>
                    <th className="text-left py-2 px-2">Period</th>
                    <th className="text-right py-2 px-2">Amount</th>
                    <th className="text-center py-2 px-2">Status</th>
                    <th className="text-left py-2 px-2">Paid At</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id} className="border-b border-border/30">
                      <td className="py-2 px-2 text-foreground text-xs">{profiles[p.referrer_id]?.email || p.referrer_id.slice(0, 8)}</td>
                      <td className="py-2 px-2 text-foreground">{p.period_month}</td>
                      <td className="py-2 px-2 text-right text-primary font-medium">${p.amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center">
                        <Badge variant={p.status === 'paid' ? 'default' : 'secondary'}>{p.status}</Badge>
                      </td>
                      <td className="py-2 px-2 text-foreground">{p.paid_at ? new Date(p.paid_at).toLocaleDateString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
