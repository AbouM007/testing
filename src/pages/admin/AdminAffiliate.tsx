import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { Save, CheckCircle, DollarSign, Users, Clock, MousePointerClick, UserPlus, TrendingUp, Crown, Percent, ChevronDown, ChevronRight, Loader2, Search, CalendarIcon, X } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface ReferredUserDetail {
  id: string;
  email: string;
  full_name: string;
  plan: string;
  created_at: string;
  totalPaid: number;
  commissions: { amount: number; status: string; date: string; description: string | null }[];
}

interface AffiliateProfile {
  id: string;
  email: string;
  full_name: string;
  referral_code: string;
  payout_method: string;
  payout_account: string;
  custom_commission_rate: number | null;
}

interface AffiliateStats {
  referrer_id: string;
  clicks: number;
  signups: number;
  activeSubscribers: number;
  totalEarned: number;
  pendingAmount: number;
  totalSalesGenerated: number;
}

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
  transaction_description: string | null;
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
  const [profiles, setProfiles] = useState<Record<string, AffiliateProfile>>({});
  const [affiliateStats, setAffiliateStats] = useState<AffiliateStats[]>([]);
  const [editingRates, setEditingRates] = useState<Record<string, string>>({});
  const [savingRate, setSavingRate] = useState<string | null>(null);
  const [expandedAffiliate, setExpandedAffiliate] = useState<string | null>(null);
  const [referredDetails, setReferredDetails] = useState<Record<string, ReferredUserDetail[]>>({});
  const [loadingDetails, setLoadingDetails] = useState<string | null>(null);
  const [allReferrals, setAllReferrals] = useState<{ referrer_id: string; referred_user_id: string }[]>([]);
  const [affiliateSearch, setAffiliateSearch] = useState('');
  const [affiliateDateFrom, setAffiliateDateFrom] = useState<Date | undefined>();
  const [affiliateDateTo, setAffiliateDateTo] = useState<Date | undefined>();
  const [allReferredProfiles, setAllReferredProfiles] = useState<Record<string, { email: string; full_name: string }>>({});

  const [totalClicks, setTotalClicks] = useState(0);
  const [totalSignups, setTotalSignups] = useState(0);
  const [totalCommissionsPaid, setTotalCommissionsPaid] = useState(0);
  const [totalPending, setTotalPending] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);

    const [settingsRes, commissionsRes, payoutsRes, clicksRes, referralsRes] = await Promise.all([
      supabase.from('app_settings').select('value').eq('key', 'affiliate_commission_rate').single(),
      supabase.from('affiliate_commissions').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('affiliate_payouts').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('affiliate_clicks').select('referrer_id, id'),
      supabase.from('affiliate_referrals').select('referrer_id, referred_user_id'),
    ]);

    if (settingsRes.data?.value) setCommissionRate(settingsRes.data.value);
    const comms = (commissionsRes.data as any[]) || [];
    setCommissions(comms);
    setPayouts((payoutsRes.data as any[]) || []);

    const clicks = (clicksRes.data as any[]) || [];
    const referrals = (referralsRes.data as any[]) || [];
    setAllReferrals(referrals);
    setTotalClicks(clicks.length);
    setTotalSignups(referrals.length);

    // Get all unique referrer IDs across all tables
    const allReferrerIds = [...new Set([
      ...comms.map(c => c.referrer_id),
      ...clicks.map(c => c.referrer_id),
      ...referrals.map(r => r.referrer_id),
    ])];

    let profileMap: Record<string, AffiliateProfile> = {};
    if (allReferrerIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, email, full_name, referral_code, payout_method, payout_account, custom_commission_rate')
        .in('id', allReferrerIds);
      (profilesData || []).forEach((p: any) => {
        profileMap[p.id] = {
          id: p.id,
          email: p.email || '',
          full_name: p.full_name || '',
          referral_code: p.referral_code || '',
          payout_method: p.payout_method || '',
          payout_account: p.payout_account || '',
          custom_commission_rate: p.custom_commission_rate,
        };
      });
      setProfiles(profileMap);
    }

    // Build per-affiliate stats
    const today = new Date().toISOString().slice(0, 10);
    const clicksByReferrer: Record<string, number> = {};
    clicks.forEach(c => { clicksByReferrer[c.referrer_id] = (clicksByReferrer[c.referrer_id] || 0) + 1; });

    const signupsByReferrer: Record<string, number> = {};
    referrals.forEach(r => { signupsByReferrer[r.referrer_id] = (signupsByReferrer[r.referrer_id] || 0) + 1; });

    // Get active subscribers count per referrer
    const referredUserIds = referrals.map(r => r.referred_user_id);
    let activeSubsByReferrer: Record<string, number> = {};
    if (referredUserIds.length > 0) {
      const { data: referredProfiles } = await supabase
        .from('profiles')
        .select('id, plan, email, full_name')
        .in('id', referredUserIds);
      // Store referred profiles for search
      const refProfMap: Record<string, { email: string; full_name: string }> = {};
      (referredProfiles || []).forEach((p: any) => {
        refProfMap[p.id] = { email: p.email || '', full_name: p.full_name || '' };
      });
      setAllReferredProfiles(refProfMap);
      const activeSet = new Set((referredProfiles || []).filter((p: any) => p.plan && p.plan !== 'free').map((p: any) => p.id));
      referrals.forEach(r => {
        if (activeSet.has(r.referred_user_id)) {
          activeSubsByReferrer[r.referrer_id] = (activeSubsByReferrer[r.referrer_id] || 0) + 1;
        }
      });
    }

    const statsMap: Record<string, AffiliateStats> = {};
    allReferrerIds.forEach(id => {
      const userComms = comms.filter(c => c.referrer_id === id);
      statsMap[id] = {
        referrer_id: id,
        clicks: clicksByReferrer[id] || 0,
        signups: signupsByReferrer[id] || 0,
        activeSubscribers: activeSubsByReferrer[id] || 0,
        totalEarned: userComms.filter(c => c.status === 'paid').reduce((s, c) => s + c.commission_amount, 0),
        pendingAmount: userComms.filter(c => c.status === 'pending').reduce((s, c) => s + c.commission_amount, 0),
        totalSalesGenerated: userComms.reduce((s, c) => s + c.transaction_amount, 0),
      };
    });

    const statsList = Object.values(statsMap).sort((a, b) => b.totalSalesGenerated - a.totalSalesGenerated);
    setAffiliateStats(statsList);

    // Global totals
    setTotalCommissionsPaid(comms.filter(c => c.status === 'paid').reduce((s, c) => s + c.commission_amount, 0));
    setTotalPending(comms.filter(c => c.status === 'pending').reduce((s, c) => s + c.commission_amount, 0));
    setTotalRevenue(comms.reduce((s, c) => s + c.transaction_amount, 0));

    // Pending payouts
    const eligible = comms.filter(c => c.status === 'pending' && c.eligible_date <= today);
    const grouped: Record<string, PendingPayout> = {};
    for (const c of eligible) {
      const key = `${c.referrer_id}-${c.eligible_date.slice(0, 7)}`;
      if (!grouped[key]) {
        const p = profileMap[c.referrer_id] || { email: '', full_name: '', payout_method: '', payout_account: '' } as any;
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
    if (error) toast.error('Failed to save rate');
    else toast.success('Default commission rate saved');
    setSaving(false);
  }

  async function saveCustomRate(userId: string) {
    const val = editingRates[userId];
    const numVal = val === '' ? null : Number(val);
    if (numVal !== null && (isNaN(numVal) || numVal < 0 || numVal > 100)) {
      toast.error('Rate must be 0-100 or empty for default');
      return;
    }
    setSavingRate(userId);
    const { error } = await supabase
      .from('profiles')
      .update({ custom_commission_rate: numVal } as any)
      .eq('id', userId);
    if (error) toast.error('Failed to save');
    else {
      toast.success('Custom rate saved');
      setProfiles(prev => ({ ...prev, [userId]: { ...prev[userId], custom_commission_rate: numVal } }));
    }
    setSavingRate(null);
  }

  async function markPaid(payout: PendingPayout) {
    const { error: payoutErr } = await supabase.from('affiliate_payouts').insert({
      referrer_id: payout.referrer_id,
      amount: payout.total_commission,
      period_month: payout.period_month,
      status: 'paid',
      paid_at: new Date().toISOString(),
    } as any);
    if (payoutErr) { toast.error('Failed to create payout record'); return; }

    const { error: commErr } = await supabase
      .from('affiliate_commissions')
      .update({ status: 'paid' } as any)
      .eq('referrer_id', payout.referrer_id)
      .eq('status', 'pending')
      .lte('eligible_date', new Date().toISOString().slice(0, 10));
    if (commErr) toast.error('Failed to update commissions');
    else { toast.success(`Payout of $${payout.total_commission.toFixed(2)} marked as paid`); loadData(); }
  }

  async function toggleAffiliateDetails(referrerId: string) {
    if (expandedAffiliate === referrerId) {
      setExpandedAffiliate(null);
      return;
    }
    setExpandedAffiliate(referrerId);
    if (referredDetails[referrerId]) return; // already loaded

    setLoadingDetails(referrerId);
    const referredUserIds = allReferrals.filter(r => r.referrer_id === referrerId).map(r => r.referred_user_id);
    if (referredUserIds.length === 0) {
      setReferredDetails(prev => ({ ...prev, [referrerId]: [] }));
      setLoadingDetails(null);
      return;
    }

    const [profilesRes, commissionsRes] = await Promise.all([
      supabase.from('profiles').select('id, email, full_name, plan, created_at').in('id', referredUserIds),
      supabase.from('affiliate_commissions').select('referred_user_id, transaction_amount, commission_amount, status, created_at, transaction_description').eq('referrer_id', referrerId),
    ]);

    const commsMap: Record<string, ReferredUserDetail['commissions']> = {};
    const totalPaidMap: Record<string, number> = {};
    (commissionsRes.data || []).forEach((c: any) => {
      if (!commsMap[c.referred_user_id]) commsMap[c.referred_user_id] = [];
      commsMap[c.referred_user_id].push({
        amount: c.commission_amount,
        status: c.status,
        date: c.created_at,
        description: c.transaction_description,
      });
      totalPaidMap[c.referred_user_id] = (totalPaidMap[c.referred_user_id] || 0) + c.transaction_amount;
    });

    const details: ReferredUserDetail[] = (profilesRes.data || []).map((p: any) => ({
      id: p.id,
      email: p.email || '',
      full_name: p.full_name || '',
      plan: p.plan || 'free',
      created_at: p.created_at,
      totalPaid: totalPaidMap[p.id] || 0,
      commissions: commsMap[p.id] || [],
    }));

    setReferredDetails(prev => ({ ...prev, [referrerId]: details }));
    setLoadingDetails(null);
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <AdminPageHeader title="Affiliate Program" description="Loading..." />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Card key={i}><CardContent className="p-5 h-20 animate-pulse bg-muted/30" /></Card>)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Affiliate Program" description="Analytics, top affiliates, commissions & payouts" />

      {/* Overview Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard icon={MousePointerClick} label="Total Clicks" value={totalClicks} />
        <StatCard icon={UserPlus} label="Total Signups" value={totalSignups} />
        <StatCard icon={Users} label="Affiliates" value={affiliateStats.length} />
        <StatCard icon={TrendingUp} label="Revenue Generated" value={`$${totalRevenue.toFixed(2)}`} />
        <StatCard icon={DollarSign} label="Commissions Paid" value={`$${totalCommissionsPaid.toFixed(2)}`} />
        <StatCard icon={Clock} label="Pending" value={`$${totalPending.toFixed(2)}`} />
      </div>

      {/* Default Commission Rate */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <DollarSign className="h-4 w-4" /> Default Commission Rate
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-3">
            <div className="space-y-1">
              <Label>Rate (%)</Label>
              <Input type="number" min="0" max="100" value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} className="w-32" />
            </div>
            <Button onClick={saveRate} disabled={saving} size="sm">
              <Save className="h-4 w-4 mr-1" /> Save
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Applies to all affiliates unless overridden with a custom rate below.</p>
        </CardContent>
      </Card>

      {/* Top Affiliates / All Affiliates */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Crown className="h-4 w-4" /> All Affiliates
            <Badge variant="secondary" className="ml-1">{affiliateStats.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <div className="relative max-w-xs flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by email or name..."
                value={affiliateSearch}
                onChange={e => setAffiliateSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-9 text-xs gap-1.5", affiliateDateFrom && "text-foreground")}>
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {affiliateDateFrom ? format(affiliateDateFrom, 'MMM d, yyyy') : 'From date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={affiliateDateFrom} onSelect={setAffiliateDateFrom} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-9 text-xs gap-1.5", affiliateDateTo && "text-foreground")}>
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {affiliateDateTo ? format(affiliateDateTo, 'MMM d, yyyy') : 'To date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={affiliateDateTo} onSelect={setAffiliateDateTo} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
            {(affiliateSearch || affiliateDateFrom || affiliateDateTo) && (
              <Button variant="ghost" size="sm" className="h-9 text-xs" onClick={() => { setAffiliateSearch(''); setAffiliateDateFrom(undefined); setAffiliateDateTo(undefined); }}>
                <X className="h-3.5 w-3.5 mr-1" /> Clear
              </Button>
            )}
          </div>

          {(() => {
            // Filter affiliates
            const q = affiliateSearch.toLowerCase().trim();
            const filtered = affiliateStats.filter(s => {
              const p = profiles[s.referrer_id];
              // Date filter: check commissions created_at for this referrer
              if (affiliateDateFrom || affiliateDateTo) {
                const referrerComms = commissions.filter(c => c.referrer_id === s.referrer_id);
                const hasMatchingDate = referrerComms.some(c => {
                  const d = new Date(c.created_at);
                  if (affiliateDateFrom && d < affiliateDateFrom) return false;
                  if (affiliateDateTo) {
                    const endOfDay = new Date(affiliateDateTo);
                    endOfDay.setHours(23, 59, 59, 999);
                    if (d > endOfDay) return false;
                  }
                  return true;
                });
                // Also check referral join dates
                const referredIds = allReferrals.filter(r => r.referrer_id === s.referrer_id).map(r => r.referred_user_id);
                const hasMatchingReferral = referredIds.some(rid => {
                  const rp = allReferredProfiles[rid];
                  return rp !== undefined; // if we have the profile it exists
                });
                if (!hasMatchingDate && referrerComms.length > 0) return false;
              }
              // Search filter
              if (q) {
                const affiliateMatch = (p?.email || '').toLowerCase().includes(q) ||
                  (p?.full_name || '').toLowerCase().includes(q) ||
                  (p?.referral_code || '').toLowerCase().includes(q);
                if (affiliateMatch) return true;
                // Search in referred users' emails/names
                const referredIds = allReferrals.filter(r => r.referrer_id === s.referrer_id).map(r => r.referred_user_id);
                const referredMatch = referredIds.some(rid => {
                  const rp = allReferredProfiles[rid];
                  return rp && ((rp.email || '').toLowerCase().includes(q) || (rp.full_name || '').toLowerCase().includes(q));
                });
                return referredMatch;
              }
              return true;
            });

            if (filtered.length === 0) return (
              <p className="text-sm text-muted-foreground text-center py-4">No affiliates match the current filters.</p>
            );

            return (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                     <th className="text-left py-2 px-2 w-8"></th>
                     <th className="text-left py-2 px-2">#</th>
                    <th className="text-left py-2 px-2">Affiliate</th>
                    <th className="text-left py-2 px-2">Code</th>
                    <th className="text-right py-2 px-2">Clicks</th>
                    <th className="text-right py-2 px-2">Signups</th>
                    <th className="text-right py-2 px-2">Active Subs</th>
                    <th className="text-right py-2 px-2">Sales Generated</th>
                    <th className="text-right py-2 px-2">Earned</th>
                    <th className="text-right py-2 px-2">Pending</th>
                    <th className="text-left py-2 px-2">Payout</th>
                    <th className="text-center py-2 px-2">
                      <div className="flex items-center gap-1 justify-center">
                        <Percent className="h-3 w-3" /> Rate
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, i) => {
                    const p = profiles[s.referrer_id];
                    const currentCustomRate = p?.custom_commission_rate;
                    const editVal = editingRates[s.referrer_id];
                    const isEditing = editVal !== undefined;
                    const displayRate = currentCustomRate !== null && currentCustomRate !== undefined
                      ? `${currentCustomRate}%`
                      : `${commissionRate}% (default)`;

                    return (
                      <React.Fragment key={s.referrer_id}>
                        <tr className="border-b border-border/30 cursor-pointer hover:bg-muted/30" onClick={() => toggleAffiliateDetails(s.referrer_id)}>
                          <td className="py-2 px-2">
                            {loadingDetails === s.referrer_id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                            ) : expandedAffiliate === s.referrer_id ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                          </td>
                          <td className="py-2 px-2 text-muted-foreground">{i + 1}</td>
                          <td className="py-2 px-2">
                            <div className="text-foreground font-medium text-xs">{p?.full_name || '—'}</div>
                            <div className="text-[11px] text-muted-foreground">{p?.email || s.referrer_id.slice(0, 8)}</div>
                          </td>
                          <td className="py-2 px-2">
                            <code className="text-xs bg-muted/50 px-1.5 py-0.5 rounded">{p?.referral_code || '—'}</code>
                          </td>
                          <td className="py-2 px-2 text-right text-foreground">{s.clicks}</td>
                          <td className="py-2 px-2 text-right text-foreground">{s.signups}</td>
                          <td className="py-2 px-2 text-right text-foreground">{s.activeSubscribers}</td>
                          <td className="py-2 px-2 text-right text-foreground font-medium">${s.totalSalesGenerated.toFixed(2)}</td>
                          <td className="py-2 px-2 text-right text-primary font-medium">${s.totalEarned.toFixed(2)}</td>
                          <td className="py-2 px-2 text-right text-amber-500 font-medium">${s.pendingAmount.toFixed(2)}</td>
                          <td className="py-2 px-2" onClick={e => e.stopPropagation()}>
                            {p?.payout_method ? (
                              <div>
                                <Badge variant="outline" className="capitalize text-[10px]">{p.payout_method}</Badge>
                                <div className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[120px]">{p.payout_account}</div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-destructive">Not set</span>
                            )}
                          </td>
                          <td className="py-2 px-2" onClick={e => e.stopPropagation()}>
                            {isEditing ? (
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={editVal}
                                  onChange={(e) => setEditingRates(prev => ({ ...prev, [s.referrer_id]: e.target.value }))}
                                  className="w-16 h-7 text-xs"
                                  placeholder="def"
                                />
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  disabled={savingRate === s.referrer_id}
                                  onClick={() => saveCustomRate(s.referrer_id)}
                                >
                                  <Save className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              <button
                                className="text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer whitespace-nowrap"
                                onClick={() => setEditingRates(prev => ({
                                  ...prev,
                                  [s.referrer_id]: currentCustomRate !== null && currentCustomRate !== undefined ? String(currentCustomRate) : ''
                                }))}
                              >
                                {displayRate}
                              </button>
                            )}
                          </td>
                        </tr>
                        {expandedAffiliate === s.referrer_id && (
                          <tr>
                            <td colSpan={12} className="p-0">
                              <div className="bg-muted/20 border-y border-border/50 px-6 py-4">
                                <h4 className="text-sm font-semibold text-foreground mb-3">Referred Users ({referredDetails[s.referrer_id]?.length || 0})</h4>
                                {!referredDetails[s.referrer_id] ? (
                                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                                    <Loader2 className="h-4 w-4 animate-spin" /> Loading details...
                                  </div>
                                ) : referredDetails[s.referrer_id].length === 0 ? (
                                  <p className="text-sm text-muted-foreground">No referred users yet.</p>
                                ) : (
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="border-b border-border/40 text-muted-foreground">
                                        <th className="text-left py-1.5 px-2">Email</th>
                                        <th className="text-left py-1.5 px-2">Name</th>
                                        <th className="text-left py-1.5 px-2">Plan</th>
                                        <th className="text-left py-1.5 px-2">Joined</th>
                                        <th className="text-right py-1.5 px-2">Total Paid</th>
                                        <th className="text-right py-1.5 px-2">Commissions</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {referredDetails[s.referrer_id].map(user => (
                                        <tr key={user.id} className="border-b border-border/20">
                                          <td className="py-1.5 px-2 text-foreground">{user.email}</td>
                                          <td className="py-1.5 px-2 text-foreground">{user.full_name || '—'}</td>
                                          <td className="py-1.5 px-2">
                                            <Badge variant={user.plan !== 'free' ? 'default' : 'secondary'} className="text-[10px]">
                                              {user.plan}
                                            </Badge>
                                          </td>
                                          <td className="py-1.5 px-2 text-muted-foreground">{new Date(user.created_at).toLocaleDateString()}</td>
                                          <td className="py-1.5 px-2 text-right text-foreground font-medium">${user.totalPaid.toFixed(2)}</td>
                                          <td className="py-1.5 px-2 text-right">
                                            {user.commissions.length > 0 ? (
                                              <div className="space-y-0.5">
                                                {user.commissions.map((c, ci) => (
                                                  <div key={ci} className="flex items-center justify-end gap-1.5">
                                                    <span className="text-muted-foreground">{c.description || '—'}</span>
                                                    <span className="text-primary font-medium">${c.amount.toFixed(2)}</span>
                                                    <Badge variant={c.status === 'paid' ? 'default' : 'secondary'} className="text-[9px] px-1">{c.status}</Badge>
                                                  </div>
                                                ))}
                                              </div>
                                            ) : (
                                              <span className="text-muted-foreground">—</span>
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Pending Payouts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-4 w-4" /> Pending Payouts
            {pendingPayouts.length > 0 && <Badge variant="destructive" className="ml-2">{pendingPayouts.length}</Badge>}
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
            <TrendingUp className="h-4 w-4" /> Recent Commissions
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

function StatCard({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-1">
          <Icon className="h-4 w-4 text-primary" />
          <span className="text-[11px] text-muted-foreground">{label}</span>
        </div>
        <p className="text-xl font-bold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}
