import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, Star, Tag, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import AdminPageHeader from '@/components/admin/AdminPageHeader';

interface Plan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
  price_per_lp: number;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
  stripe_price_id: string | null;
  stripe_price_id_yearly: string | null;
  paddle_price_id: string | null;
  paddle_price_id_yearly: string | null;
  whop_plan_id: string | null;
  whop_plan_id_yearly: string | null;
  dodo_product_id: string | null;
  dodo_product_id_yearly: string | null;
  billing_period: string;
}

const emptyPlan = {
  name: '', credits: 0, price_mad: 0, price_per_lp: 0, features: [] as string[],
  is_popular: false, is_active: true, sort_order: 0,
  stripe_price_id: '', stripe_price_id_yearly: '',
  paddle_price_id: '', paddle_price_id_yearly: '',
  whop_plan_id: '', whop_plan_id_yearly: '',
  dodo_product_id: '', dodo_product_id_yearly: '',
  billing_period: 'monthly',
};

export default function AdminPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<{ open: boolean; plan: Partial<Plan> | null; isNew: boolean }>({ open: false, plan: null, isNew: true });
  const [featuresText, setFeaturesText] = useState('');

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('pricing_plans').select('*').order('sort_order');
    if (data) setPlans(data.map((p: any) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] })));
    setLoading(false);
  }, []);

  useEffect(() => { fetchPlans(); }, [fetchPlans]);

  const openEdit = (plan: Plan) => {
    setDialog({ open: true, plan: { ...plan }, isNew: false });
    setFeaturesText((plan.features || []).join('\n'));
  };

  const openNew = () => {
    setDialog({ open: true, plan: { ...emptyPlan }, isNew: true });
    setFeaturesText('');
  };

  const handleSave = async () => {
    const p = dialog.plan;
    if (!p || !p.name) return;
    const features = featuresText.split('\n').map(f => f.trim()).filter(Boolean);
    const payload = {
      name: p.name, credits: p.credits || 0, price_mad: p.price_mad || 0,
      price_per_lp: p.price_per_lp || 0, features, is_popular: p.is_popular || false,
      is_active: p.is_active !== false, sort_order: p.sort_order || 0,
      stripe_price_id: p.stripe_price_id || null,
      stripe_price_id_yearly: p.stripe_price_id_yearly || null,
      paddle_price_id: p.paddle_price_id || null,
      paddle_price_id_yearly: p.paddle_price_id_yearly || null,
      whop_plan_id: p.whop_plan_id || null,
      whop_plan_id_yearly: p.whop_plan_id_yearly || null,
      dodo_product_id: p.dodo_product_id || null,
      dodo_product_id_yearly: p.dodo_product_id_yearly || null,
      billing_period: p.billing_period || 'monthly',
      updated_at: new Date().toISOString(),
    };

    if (dialog.isNew) {
      const { error } = await supabase.from('pricing_plans').insert(payload);
      if (error) { toast.error('Failed to create plan'); return; }
      toast.success('Plan created');
    } else {
      const { error } = await supabase.from('pricing_plans').update(payload).eq('id', (p as Plan).id);
      if (error) { toast.error('Failed to update plan'); return; }
      toast.success('Plan updated');
    }
    setDialog({ open: false, plan: null, isNew: true });
    fetchPlans();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this plan?')) return;
    await supabase.from('pricing_plans').delete().eq('id', id);
    toast.success('Plan deleted');
    fetchPlans();
  };

  const updateField = (key: string, value: any) => {
    setDialog(d => ({ ...d, plan: { ...d.plan!, [key]: value } }));
  };

  const GatewayFields = ({ label, monthlyKey, yearlyKey, monthlyPlaceholder, yearlyPlaceholder, hint }: {
    label: string; monthlyKey: string; yearlyKey: string;
    monthlyPlaceholder: string; yearlyPlaceholder: string; hint: string;
  }) => (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground">{label}</label>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Input
            placeholder={`Monthly: ${monthlyPlaceholder}`}
            value={(dialog.plan as any)?.[monthlyKey] || ''}
            onChange={(e) => updateField(monthlyKey, e.target.value)}
            className="font-mono text-xs"
          />
          <p className="text-[10px] text-muted-foreground mt-0.5">Monthly</p>
        </div>
        <div>
          <Input
            placeholder={`Yearly: ${yearlyPlaceholder}`}
            value={(dialog.plan as any)?.[yearlyKey] || ''}
            onChange={(e) => updateField(yearlyKey, e.target.value)}
            className="font-mono text-xs"
          />
          <p className="text-[10px] text-muted-foreground mt-0.5">Yearly (2 months free)</p>
        </div>
      </div>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );

  return (
    <div>
      <AdminPageHeader
        title="Pricing Plans"
        description="Manage subscription tiers and pricing"
        icon={<Tag className="w-5 h-5 text-primary" />}
        onRefresh={fetchPlans}
        refreshing={loading}
        count={plans.length}
        actions={
          <button
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Plan
          </button>
        }
      />

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="text-xs">Plan</TableHead>
              <TableHead className="text-xs">Credits</TableHead>
              <TableHead className="text-xs">Price ($)</TableHead>
              <TableHead className="text-xs">Per LP</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-xs">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground mx-auto" />
                </TableCell>
              </TableRow>
            ) : plans.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-12 text-sm">No plans</TableCell></TableRow>
            ) : (
              plans.map((p) => (
                <TableRow key={p.id} className="hover:bg-muted/20">
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{p.name}</span>
                      {p.is_popular && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                    </div>
                  </TableCell>
                  <TableCell className="font-medium text-sm">{p.credits}</TableCell>
                  <TableCell className="text-sm">{p.price_mad}</TableCell>
                  <TableCell className="text-sm">${p.price_per_lp}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      p.is_active ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted text-muted-foreground'
                    }`}>
                      {p.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(p)} className="p-1.5 rounded-lg hover:bg-muted transition-colors" title="Edit">
                        <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                      <button onClick={() => handleDelete(p.id)} className="p-1.5 rounded-lg hover:bg-destructive/10 transition-colors" title="Delete">
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialog.open} onOpenChange={(open) => setDialog(d => ({ ...d, open }))}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog.isNew ? 'New Plan' : 'Edit Plan'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium text-foreground">Name</label>
              <Input value={dialog.plan?.name || ''} onChange={(e) => updateField('name', e.target.value)} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground">Credits</label>
                <Input type="number" value={dialog.plan?.credits || 0} onChange={(e) => updateField('credits', parseInt(e.target.value) || 0)} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Price ($)</label>
                <Input type="number" step="0.01" value={dialog.plan?.price_mad ?? ''} onChange={(e) => updateField('price_mad', e.target.value === '' ? 0 : parseFloat(e.target.value))} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Per LP</label>
                <Input type="number" step="0.01" value={dialog.plan?.price_per_lp ?? ''} onChange={(e) => updateField('price_per_lp', e.target.value === '' ? 0 : parseFloat(e.target.value))} />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Features (one per line)</label>
              <textarea
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm min-h-[100px]"
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
              />
            </div>

            {/* Payment Gateway Price IDs */}
            <div className="border-t border-border pt-4 space-y-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Payment Gateway IDs</p>
              
              <GatewayFields
                label="Stripe Price IDs"
                monthlyKey="stripe_price_id"
                yearlyKey="stripe_price_id_yearly"
                monthlyPlaceholder="price_..."
                yearlyPlaceholder="price_..."
                hint="From Stripe Dashboard → Products → Price ID"
              />
              <GatewayFields
                label="Paddle Price IDs"
                monthlyKey="paddle_price_id"
                yearlyKey="paddle_price_id_yearly"
                monthlyPlaceholder="pri_..."
                yearlyPlaceholder="pri_..."
                hint="From Paddle Dashboard → Catalog → Products → Price ID"
              />
              <GatewayFields
                label="Whop Plan IDs"
                monthlyKey="whop_plan_id"
                yearlyKey="whop_plan_id_yearly"
                monthlyPlaceholder="plan_..."
                yearlyPlaceholder="plan_..."
                hint="From Whop Dashboard → Products → Plan ID"
              />
              <GatewayFields
                label="DodoPayments Product IDs"
                monthlyKey="dodo_product_id"
                yearlyKey="dodo_product_id_yearly"
                monthlyPlaceholder="pdt_..."
                yearlyPlaceholder="pdt_..."
                hint="From DodoPayments Dashboard → Products → Product ID"
              />
            </div>

            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={dialog.plan?.is_popular || false} onChange={(e) => updateField('is_popular', e.target.checked)} />
                Popular
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={dialog.plan?.is_active !== false} onChange={(e) => updateField('is_active', e.target.checked)} />
                Active
              </label>
              <div className="flex items-center gap-1">
                <label className="text-sm">Order:</label>
                <Input type="number" className="w-16" value={dialog.plan?.sort_order || 0} onChange={(e) => updateField('sort_order', parseInt(e.target.value) || 0)} />
              </div>
            </div>
            <button
              onClick={handleSave}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
            >
              {dialog.isNew ? 'Create Plan' : 'Save Changes'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
