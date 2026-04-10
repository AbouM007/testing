import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Copy, MousePointerClick, UserPlus, Gift, Users, DollarSign, Wallet, Check, Save, Pencil, X, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Commission {
  id: string;
  transaction_description: string;
  transaction_amount: number;
  commission_rate: number;
  commission_amount: number;
  status: string;
  eligible_date: string;
  created_at: string;
}

interface Payout {
  id: string;
  amount: number;
  period_month: string;
  status: string;
  paid_at: string | null;
  created_at: string;
}

export default function Affiliate() {
  const { user, profile } = useAuth();
  const { lang } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [clicks, setClicks] = useState(0);
  const [signups, setSignups] = useState(0);
  const [activeSubscribers, setActiveSubscribers] = useState(0);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [commissionRate, setCommissionRate] = useState(30);
  const [copied, setCopied] = useState(false);
  const [payoutMethod, setPayoutMethod] = useState('');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [savingCode, setSavingCode] = useState(false);

  const [linkLang, setLinkLang] = useState<'en' | 'ar'>('en');
  const [referralCode, setReferralCode] = useState(profile?.referral_code || '');
  const referralLink = `https://creax.io/?ref=${referralCode}&lang=${linkLang}`;

  useEffect(() => {
    if (profile?.referral_code) setReferralCode(profile.referral_code);
  }, [profile?.referral_code]);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  async function loadData() {
    setLoading(true);
    const [clicksRes, referralsRes, commissionsRes, payoutsRes, settingsRes, activeSubsRes, profileRes] = await Promise.all([
      supabase.from('affiliate_clicks').select('id', { count: 'exact', head: true }).eq('referrer_id', user!.id),
      supabase.from('affiliate_referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', user!.id),
      supabase.from('affiliate_commissions').select('*').eq('referrer_id', user!.id).order('created_at', { ascending: false }),
      supabase.from('affiliate_payouts').select('*').eq('referrer_id', user!.id).order('created_at', { ascending: false }),
      supabase.from('app_settings').select('value').eq('key', 'affiliate_commission_rate').single(),
      supabase.rpc('get_referral_active_subscribers', { p_referrer_id: user!.id }),
      supabase.from('profiles').select('payout_method, payout_account, custom_commission_rate').eq('id', user!.id).single(),
    ]);

    setClicks(clicksRes.count || 0);
    setSignups(referralsRes.count || 0);
    const comms = (commissionsRes.data as any[]) || [];
    setCommissions(comms);
    setPayouts((payoutsRes.data as any[]) || []);
    const defaultRate = settingsRes.data?.value ? Number(settingsRes.data.value) : 30;
    if (profileRes.data) {
      const customRate = (profileRes.data as any).custom_commission_rate;
      setCommissionRate(customRate !== null && customRate !== undefined ? Number(customRate) : defaultRate);
      setPayoutMethod((profileRes.data as any).payout_method || '');
      setPayoutAccount((profileRes.data as any).payout_account || '');
    } else {
      setCommissionRate(defaultRate);
    }
    setActiveSubscribers(typeof activeSubsRes.data === 'number' ? activeSubsRes.data : 0);
    setLoading(false);
  }

  async function savePayoutDetails() {
    if (!payoutMethod) { toast.error('Please select a payout method'); return; }
    if (!payoutAccount.trim()) { toast.error('Please enter your account details'); return; }
    setSavingPayout(true);
    const { error } = await supabase
      .from('profiles')
      .update({ payout_method: payoutMethod, payout_account: payoutAccount.trim() } as any)
      .eq('id', user!.id);
    if (error) toast.error('Failed to save');
    else toast.success('Payout details saved!');
    setSavingPayout(false);
  }

  async function saveReferralCode() {
    const code = newCode.trim().toLowerCase();
    if (code.length < 3 || code.length > 20) {
      toast.error('Code must be 3–20 characters');
      return;
    }
    if (!/^[a-z0-9_-]+$/.test(code)) {
      toast.error('Only letters, numbers, hyphens and underscores allowed');
      return;
    }
    setSavingCode(true);
    const { data: success } = await supabase.rpc('update_referral_code', {
      p_user_id: user!.id,
      p_new_code: code,
    } as any);
    if (success) {
      setReferralCode(code);
      setEditingCode(false);
      toast.success('Referral code updated!');
    } else {
      toast.error('This code is already taken or invalid');
    }
    setSavingCode(false);
  }

  // Total earned = only paid commissions
  const totalEarned = commissions
    .filter(c => c.status === 'paid')
    .reduce((s, c) => s + c.commission_amount, 0);

  // Pending payout = pending commissions that are eligible (eligible_date <= today)
  const today = new Date().toISOString().slice(0, 10);
  const pendingAmount = commissions
    .filter(c => c.status === 'pending' && c.eligible_date <= today)
    .reduce((s, c) => s + c.commission_amount, 0);

  // Upcoming = pending commissions not yet eligible
  const upcomingAmount = commissions
    .filter(c => c.status === 'pending' && c.eligible_date > today)
    .reduce((s, c) => s + c.commission_amount, 0);

  function copyLink() {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    toast.success('Link copied!');
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Affiliate Program</h1>

      {/* Top row: Referral link + Revenue share */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground mb-2">Your Referral Link</p>
            <div className="flex items-center gap-2 mb-3">
              <code className="text-sm font-mono text-foreground bg-muted/50 px-3 py-2 rounded-md flex-1 truncate">
                {referralLink}
              </code>
              <Button size="icon" variant="outline" onClick={copyLink} className="shrink-0">
                {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>

            {/* Editable referral code */}
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs text-muted-foreground">Code:</span>
              {editingCode ? (
                <>
                  <Input
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                    placeholder="your-code"
                    className="h-7 text-xs w-36"
                    maxLength={20}
                  />
                  <Button size="icon" variant="outline" className="h-7 w-7" onClick={saveReferralCode} disabled={savingCode}>
                    {savingCode ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingCode(false)}>
                    <X className="h-3 w-3" />
                  </Button>
                </>
              ) : (
                <>
                  <code className="text-xs font-mono text-foreground bg-muted/50 px-2 py-1 rounded">{referralCode}</code>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setNewCode(referralCode); setEditingCode(true); }}>
                    <Pencil className="h-3 w-3" />
                  </Button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Link language:</span>
              <Button
                size="sm"
                variant={linkLang === 'en' ? 'default' : 'outline'}
                onClick={() => setLinkLang('en')}
                className="h-7 px-3 text-xs"
              >
                English
              </Button>
              <Button
                size="sm"
                variant={linkLang === 'ar' ? 'default' : 'outline'}
                onClick={() => setLinkLang('ar')}
                className="h-7 px-3 text-xs"
              >
                العربية
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground mb-2">Revenue Share</p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-primary">{commissionRate}%</span>
              <span className="text-sm text-muted-foreground">recurring commission</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Earn {commissionRate}% every month for every active subscriber you refer.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={MousePointerClick} label="Clicks" value={clicks} color="text-primary" />
        <StatCard icon={UserPlus} label="Signups" value={signups} color="text-primary" />
        <StatCard icon={Users} label="Active Subscribers" value={activeSubscribers} color="text-primary" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={DollarSign} label="Total Earned" value={`$${totalEarned.toFixed(2)}`} color="text-primary" />
        <StatCard icon={Wallet} label="Pending Payout" value={`$${pendingAmount.toFixed(2)}`} color="text-primary" />
        <StatCard icon={Gift} label="Upcoming" value={`$${upcomingAmount.toFixed(2)}`} color="text-primary" />
      </div>

      {/* Commission History */}
      <Card className="border-border/50">
        <CardContent className="p-5">
          <h2 className="text-lg font-semibold text-foreground mb-4">Commission History</h2>
          {commissions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No commissions yet. Start sharing your referral link!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-muted-foreground">
                    <th className="text-left py-2 px-2">Date</th>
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
                      <td className="py-2 px-2 text-foreground">{c.transaction_description}</td>
                      <td className="py-2 px-2 text-right text-foreground">${c.transaction_amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right text-muted-foreground">{c.commission_rate}%</td>
                      <td className="py-2 px-2 text-right text-primary font-medium">${c.commission_amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          c.status === 'paid' ? 'bg-primary/10 text-primary' :
                          c.status === 'approved' ? 'bg-blue-500/10 text-blue-500' :
                          'bg-muted text-muted-foreground'
                        }`}>
                          {c.status}
                        </span>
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

      {/* Payout Details */}
      <Card className="border-border/50">
        <CardContent className="p-5">
          <h2 className="text-lg font-semibold text-foreground mb-4">Payout History</h2>
          {payouts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No payouts yet. Commissions are paid on the 30th of each month, one month after they are earned.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-muted-foreground">
                    <th className="text-left py-2 px-2">Period</th>
                    <th className="text-right py-2 px-2">Amount</th>
                    <th className="text-center py-2 px-2">Status</th>
                    <th className="text-left py-2 px-2">Paid Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id} className="border-b border-border/30">
                      <td className="py-2 px-2 text-foreground">{p.period_month}</td>
                      <td className="py-2 px-2 text-right text-primary font-medium">${p.amount.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          p.status === 'paid' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-foreground">
                        {p.paid_at ? new Date(p.paid_at).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payout Method */}
      <Card className="border-border/50">
        <CardContent className="p-5">
          <h2 className="text-lg font-semibold text-foreground mb-4">Payout Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Payout Method</Label>
              <Select value={payoutMethod} onValueChange={setPayoutMethod}>
                <SelectTrigger>
                  <SelectValue placeholder="Select method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="wise">Wise</SelectItem>
                  <SelectItem value="payoneer">Payoneer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {payoutMethod === 'wise' ? 'Wise Email' : payoutMethod === 'payoneer' ? 'Payoneer Email' : 'Account Email'}
              </Label>
              <Input
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                placeholder="your@email.com"
              />
            </div>
            <Button onClick={savePayoutDetails} disabled={savingPayout} size="sm">
              <Save className="h-4 w-4 mr-1" /> {savingPayout ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: string | number; color: string }) {
  return (
    <Card className="border-border/50">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-2">
          <Icon className={`h-4 w-4 ${color}`} />
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
        <p className="text-2xl font-bold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}
