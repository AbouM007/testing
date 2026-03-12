import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

interface CostEntry {
  id: string;
  call_type: string;
  model: string;
  block_index: number | null;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
}

// Lovable AI Gateway approximate rates
// Image generation models charge per-image (flat rate), not per-token
const IMAGE_MODELS = new Set([
  'google/gemini-3.1-flash-image-preview',
  'google/gemini-3-pro-image-preview',
]);

const PER_IMAGE_RATE: Record<string, number> = {
  'google/gemini-3.1-flash-image-preview': 0.04,   // ~$0.04 per generated image
  'google/gemini-3-pro-image-preview': 0.08,        // ~$0.08 per generated image
};

// Text model rates (per 1M tokens) — Lovable gateway approximate
const TEXT_RATES: Record<string, { input: number; output: number }> = {
  'google/gemini-2.5-flash': { input: 0.15, output: 0.60 },
};
const DEFAULT_TEXT_RATE = { input: 0.15, output: 1.00 };

function estimateCost(entry: CostEntry): number {
  if (IMAGE_MODELS.has(entry.model)) {
    return PER_IMAGE_RATE[entry.model] || 0.04;
  }
  const rates = TEXT_RATES[entry.model] || DEFAULT_TEXT_RATE;
  return (entry.input_tokens / 1_000_000) * rates.input +
         (entry.output_tokens / 1_000_000) * rates.output;
}

function callTypeLabel(type: string): string {
  switch (type) {
    case 'text': return '📝 Text Generation';
    case 'image': return '🖼️ Image Generation';
    case 'edit': return '✏️ Image Edit';
    case 'url_extract': return '🔗 URL Extraction';
    default: return type;
  }
}

function modelShort(model: string): string {
  return model.replace('google/', '').replace('-preview', '');
}

interface Props {
  projectId: string | null;
  projectName: string;
  open: boolean;
  onClose: () => void;
}

export default function CostBreakdownDialog({ projectId, projectName, open, onClose }: Props) {
  const [entries, setEntries] = useState<CostEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!projectId || !open) return;
    setLoading(true);
    supabase
      .from('generation_costs')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        setEntries((data as CostEntry[]) || []);
        setLoading(false);
      });
  }, [projectId, open]);

  const totalCost = entries.reduce((sum, e) => sum + estimateCost(e), 0);

  // Summary by call type
  const summary = entries.reduce<Record<string, { count: number; cost: number }>>((acc, e) => {
    if (!acc[e.call_type]) acc[e.call_type] = { count: 0, cost: 0 };
    acc[e.call_type].count++;
    acc[e.call_type].cost += estimateCost(e);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cost Breakdown</DialogTitle>
          <DialogDescription className="truncate">{projectName}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No AI calls recorded for this project.</p>
        ) : (
          <>
            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              {Object.entries(summary).map(([type, { count, cost }]) => (
                <div key={type} className="rounded-lg border border-border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground mb-1">{callTypeLabel(type)}</p>
                  <p className="text-sm font-semibold">{count} call{count > 1 ? 's' : ''}</p>
                  <p className="text-xs font-medium text-primary">${cost.toFixed(4)}</p>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 mb-3">
              <span className="text-sm font-medium">Total Estimated Cost</span>
              <span className="text-base font-bold text-primary">${totalCost.toFixed(4)}</span>
            </div>

            {/* Detail table */}
            <div className="rounded-xl border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Block</TableHead>
                    <TableHead>Input Tokens</TableHead>
                    <TableHead>Output Tokens</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((e) => {
                    const cost = estimateCost(e);
                    const isImage = IMAGE_MODELS.has(e.model);
                    return (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs">{callTypeLabel(e.call_type)}</TableCell>
                        <TableCell className="text-xs font-mono">{modelShort(e.model)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {e.block_index !== null ? `#${e.block_index}` : '—'}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {isImage ? <span className="text-muted-foreground italic">img</span> : e.input_tokens.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {isImage ? <span className="text-muted-foreground italic">img</span> : e.output_tokens.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-right tabular-nums">
                          ${cost.toFixed(4)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <p className="text-[10px] text-muted-foreground mt-2">
              * Estimated costs based on Lovable AI gateway approximate rates. Image generation uses per-image pricing (~$0.04/img flash, ~$0.08/img pro). Text models use per-token pricing.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
