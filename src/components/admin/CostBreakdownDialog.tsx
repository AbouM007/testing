import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

interface CostEntry {
  id: string;
  call_type: string;
  model: string;
  block_index: number | null;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
  cost_usd: number | null;
  raw_usage: Record<string, any> | null;
}

// Fallback estimated rates for old entries without cost_usd
const IMAGE_MODELS = new Set([
  'google/gemini-3.1-flash-image-preview',
  'google/gemini-3-pro-image-preview',
]);

function estimateCost(entry: CostEntry): number {
  // Kie.ai fixed-price models
  if (entry.call_type === 'kie_nano_banana_first_frame') return 0.04;
  if (entry.call_type === 'kie_sora2_video') return 0.175;
  if (entry.call_type === 'kie_sora2_video_30s') return 0.35;

  if (entry.model === 'google/gemini-3.1-flash-image-preview') {
    const tokenCost = ((entry.input_tokens || 0) / 1_000_000) * 0.10 + ((entry.output_tokens || 0) / 1_000_000) * 0.40;
    return tokenCost + 0.0315;
  }
  if (entry.model === 'google/gemini-3-pro-image-preview') {
    const tokenCost = ((entry.input_tokens || 0) / 1_000_000) * 1.25 + ((entry.output_tokens || 0) / 1_000_000) * 5.00;
    return tokenCost + 0.0315;
  }
  if (entry.model === 'google/gemini-2.5-pro') {
    return ((entry.input_tokens || 0) / 1_000_000) * 1.25 + ((entry.output_tokens || 0) / 1_000_000) * 5.00;
  }
  if (entry.model === 'firecrawl/scrape') {
    return 0.0063;
  }
  // Text models (gemini-2.5-flash) + url_extract
  return ((entry.input_tokens || 0) / 1_000_000) * 0.15 + ((entry.output_tokens || 0) / 1_000_000) * 0.60;
}

function getCost(entry: CostEntry): { value: number; exact: boolean } {
  if (entry.cost_usd !== null && entry.cost_usd !== undefined) {
    return { value: entry.cost_usd, exact: true };
  }
  return { value: estimateCost(entry), exact: false };
}

function callTypeLabel(type: string): string {
  switch (type) {
    case 'text': return '📝 Text Generation';
    case 'image': return '🖼️ Image Generation';
    case 'edit': return '✏️ Image Edit';
    case 'url_extract': return '🔗 URL Extraction';
    case 'scrape': return '🌐 Web Scrape';
    case 'proofread': return '✅ Proofreading';
    case 'image_refine': return '🔄 Image Refine';
    case 'combined_qa': return '🔍 QA Pass';
    case 'pro_escalation_qa': return '⚡ QA Pro Escalation';
    case 'kie_nano_banana_first_frame': return '🎨 First Frame (Nano Banana)';
    case 'kie_sora2_video': return '🎬 Video 15s (Sora 2)';
    case 'kie_sora2_video_30s': return '🎬 Video 30s (Sora 2)';
    default: return type;
  }
}

function modelShort(model: string): string {
  return model.replace('google/', '').replace('-preview', '');
}

// Google Gemini pricing table
const PRICING_TABLE: Record<string, { input: string; output: string; perImage?: string }> = {
  'google/gemini-2.5-flash': { input: '$0.15/1M', output: '$0.60/1M' },
  'google/gemini-2.5-pro': { input: '$1.25/1M', output: '$5.00/1M' },
  'google/gemini-3.1-flash-image-preview': { input: '$0.10/1M', output: '$0.40/1M', perImage: '$0.0315' },
  'google/gemini-3-pro-image-preview': { input: '$1.25/1M', output: '$5.00/1M', perImage: '$0.0315' },
  'firecrawl/scrape': { input: 'flat', output: '$0.0063/scrape' },
  'nano-banana-2': { input: 'flat', output: '$0.04/image (8 Kie credits)' },
  'sora-2': { input: 'flat', output: '$0.175/15s video (35 Kie credits)' },
};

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
        setEntries((data as unknown as CostEntry[]) || []);
        setLoading(false);
      });
  }, [projectId, open]);

  const costs = entries.map(e => getCost(e));
  const totalCost = costs.reduce((sum, c) => sum + c.value, 0);
  const allExact = costs.every(c => c.exact);
  const hasAnyExact = costs.some(c => c.exact);

  // Summary by call type
  const summary = entries.reduce<Record<string, { count: number; cost: number; exact: boolean }>>((acc, e, i) => {
    const { value, exact } = costs[i];
    if (!acc[e.call_type]) acc[e.call_type] = { count: 0, cost: 0, exact: true };
    acc[e.call_type].count++;
    acc[e.call_type].cost += value;
    if (!exact) acc[e.call_type].exact = false;
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Cost Breakdown
            {allExact && entries.length > 0 && (
              <Badge variant="default" className="text-[10px]">Exact</Badge>
            )}
            {!allExact && hasAnyExact && (
              <Badge variant="secondary" className="text-[10px]">Partial Exact</Badge>
            )}
          </DialogTitle>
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
              {Object.entries(summary).map(([type, { count, cost, exact }]) => (
                <div key={type} className="rounded-lg border border-border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground mb-1">{callTypeLabel(type)}</p>
                  <p className="text-sm font-semibold">{count} call{count > 1 ? 's' : ''}</p>
                  <p className="text-xs font-medium text-primary">
                    {exact ? '' : '~'}${cost.toFixed(4)}
                  </p>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 mb-3">
              <span className="text-sm font-medium">Total Cost</span>
              <span className="text-base font-bold text-primary">
                {allExact ? '' : '~'}${totalCost.toFixed(4)}
              </span>
            </div>

            {/* Pricing reference */}
            <div className="rounded-lg border border-border bg-muted/20 p-3 mb-3">
              <p className="text-xs font-semibold text-muted-foreground mb-2">Google Gemini Pricing Used:</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                {Object.entries(PRICING_TABLE).map(([model, rates]) => (
                  <div key={model} className="space-y-0.5">
                    <p className="font-mono font-medium text-foreground">{model.replace('google/', '')}</p>
                    <p className="text-muted-foreground">In: {rates.input} · Out: {rates.output}</p>
                    {rates.perImage && <p className="text-muted-foreground">+ {rates.perImage}/image</p>}
                  </div>
                ))}
              </div>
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
                  {entries.map((e, i) => {
                    const { value, exact } = costs[i];
                    return (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs">{callTypeLabel(e.call_type)}</TableCell>
                        <TableCell className="text-xs font-mono">{modelShort(e.model)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {e.block_index !== null ? `#${e.block_index}` : '—'}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {(e.input_tokens || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {(e.output_tokens || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-right tabular-nums">
                          {exact ? '' : '~'}${value.toFixed(4)}
                          {exact && <span className="ml-1 text-green-500">✓</span>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <p className="text-[10px] text-muted-foreground mt-2">
              {allExact
                ? '✓ All costs calculated at generation time using exact token counts and Google Gemini API rates.'
                : hasAnyExact
                  ? '✓ = Exact cost (calculated at generation time). ~ = Estimated from logged tokens (older entries before tracking upgrade).'
                  : '~ All costs are estimates based on logged token counts. New generations will show exact costs.'}
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
