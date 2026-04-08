import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ArrowUpCircle, ArrowDownCircle, Eye, Loader2, History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface Transaction {
  id: string;
  amount: number;
  type: string;
  description: string | null;
  created_at: string;
  project_id: string | null;
  performed_by: string | null;
}

interface PerformerProfile {
  id: string;
  email: string | null;
  full_name: string | null;
}

interface BalanceHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  userEmail: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  usage: 'LP Generation',
  project_usage: 'AI Credit Usage',
  edit_usage: 'Image Edit',
  admin_adjustment: 'Admin Adjustment',
  admin_gift: 'Gift',
  first_lp_bonus: 'Welcome Gift',
  plan_purchase: 'Plan Purchase',
  purchase: 'Purchase',
};

export default function BalanceHistoryDialog({ open, onOpenChange, userId, userEmail }: BalanceHistoryDialogProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [performers, setPerformers] = useState<Record<string, PerformerProfile>>({});
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open || !userId) return;

    const fetchTransactions = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('credit_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        console.error('Failed to fetch transactions:', error);
        setTransactions([]);
        setLoading(false);
        return;
      }

      const txs = (data || []) as Transaction[];
      setTransactions(txs);

      const performerIds = [...new Set(txs.map(t => t.performed_by).filter(Boolean))] as string[];
      if (performerIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, email, full_name')
          .in('id', performerIds);
        if (profiles) {
          const map: Record<string, PerformerProfile> = {};
          profiles.forEach(p => { map[p.id] = p as PerformerProfile; });
          setPerformers(map);
        }
      }

      setLoading(false);
    };

    fetchTransactions();
  }, [open, userId]);

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) +
      ' · ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const getPerformerLabel = (tx: Transaction) => {
    if (!tx.performed_by) return null;
    const p = performers[tx.performed_by];
    return p ? (p.full_name || p.email || 'Admin') : 'Admin';
  };

  const getAmountUnitLabel = (amount: number) => {
    return Math.abs(amount) === 1 ? 'AI credit' : 'AI credits';
  };

  const normalizeDescription = (description: string | null, amount: number) => {
    if (!description) return '—';

    const singularUnit = Math.abs(amount) === 1 ? 'AI credit' : 'AI credits';

    return description
      .replace(/welcome project/gi, `Welcome ${singularUnit}`)
      .replace(/project quota/gi, 'AI credit balance')
      .replace(/projects/gi, 'AI credits')
      .replace(/project/gi, singularUnit)
      .replace(/credits/gi, 'AI credits')
      .replace(/credit/gi, singularUnit);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="w-5 h-5 text-primary" />
            Balance History
          </DialogTitle>
          <DialogDescription>{userEmail}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-1 pr-1 -mr-1">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : transactions.length === 0 ? (
            <p className="text-center text-muted-foreground py-12 text-sm">No transactions yet</p>
          ) : (
            transactions.map(tx => {
              const isPositive = tx.amount > 0;
              const performer = getPerformerLabel(tx);

              return (
                <div
                  key={tx.id}
                  className="flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border"
                >
                  {/* Icon */}
                  <div className={`mt-0.5 shrink-0 ${isPositive ? 'text-emerald-500' : 'text-red-400'}`}>
                    {isPositive ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {isPositive ? '+' : ''}{tx.amount} {tx.type === 'project_usage' || tx.description?.includes('project') ? 'projects' : tx.description?.includes('credit') ? 'credits' : 'projects'}
                      </span>
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                        {formatDate(tx.created_at)}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground mt-0.5">
                      <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium mr-1.5 ${
                        isPositive ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-400/10 text-red-500'
                      }`}>
                        {TYPE_LABELS[tx.type] || tx.type}
                      </span>
                      {tx.description || '—'}
                    </p>

                    {/* Context: who performed, link to LP */}
                    <div className="flex items-center gap-3 mt-1">
                      {performer && (
                        <span className="text-[11px] text-muted-foreground">
                          by <span className="font-medium text-foreground">{performer}</span>
                        </span>
                      )}
                      {tx.project_id && (
                        <button
                          onClick={() => {
                            onOpenChange(false);
                            navigate(`/project/${tx.project_id}`);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                        >
                          <Eye className="w-3 h-3" />
                          View LP
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
