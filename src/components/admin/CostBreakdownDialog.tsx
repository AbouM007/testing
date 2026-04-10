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
function estimateCost(entry: CostEntry): number {
  // Kie.ai fixed-price models
  if (entry.call_type === 'kie_nano_banana_first_frame') return 0.04;
  if (entry.call_type === 'kie_sora2_video') return 0.175;
  if (entry.call_type === 'kie_sora2_video_30s') return 0.35;
  // HeyGen Video Agent ($0.0333/sec)
  if (entry.call_type === 'heygen_video_generation') return 0.50; // fallback estimate for 15s
  // KIE text generation (script, timeline, choreography, scene planner)
  if (entry.call_type === 'kie_text_script') return 0.003;
  if (entry.call_type === 'kie_text_timeline') return 0.003;
  if (entry.call_type === 'kie_text_choreography') return 0.002;
  if (entry.call_type === 'kie_text_scene_plan') return 0.002;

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
    case 'edit': case 'regenerate': return '🔄 Block Regeneration';
    case 'url_extract': return '🔗 URL Extraction';
    case 'scrape': return '🌐 Web Scrape';
    case 'proofread': return '✅ Proofreading';
    case 'image_refine': return '🔄 Image Refine';
    case 'combined_qa': return '🔍 QA Pass';
    case 'pro_escalation_qa': return '⚡ QA Pro Escalation';
    // Video pipeline
    case 'kie_text_script': return '📜 Script Generation (KIE)';
    case 'kie_text_timeline': return '⏱️ Timeline Generation (KIE)';
    case 'kie_text_choreography': return '🎭 Choreography (KIE)';
    case 'kie_text_scene_plan': return '🎬 Scene Planning (KIE)';
    case 'kie_nano_banana_first_frame': return '🎨 First Frame (Nano Banana 2)';
    case 'kie_sora2_video': return '🎬 Video 15s (Sora 2)';
    case 'kie_sora2_video_30s': return '🎬 Video 30s (Sora 2)';
    case 'heygen_video_generation': return '🎥 HeyGen Video Agent';
    default: return type;
  }
}

function modelShort(model: string): string {
  return model.replace('google/', '').replace('-preview', '');
}

// Pricing reference table
const PRICING_TABLE: Record<string, { input: string; output: string; perImage?: string }> = {
  'kie-gemini-2.5-flash': { input: 'KIE text', output: '~$0.002-0.003/call' },
  'nano-banana-2': { input: 'flat', output: '$0.06/image 2K (12 KIE credits)' },
  'sora-2': { input: 'flat', output: '$0.175/15s video (35 KIE credits)' },
  'heygen-video-agent': { input: '$0.0333/sec', output: '15s=$0.50 · 30s=$1.00 · 45s=$1.50' },
  'google/gemini-2.5-flash': { input: '$0.15/1M', output: '$0.60/1M' },
  'google/gemini-2.5-pro': { input: '$1.25/1M', output: '$5.00/1M' },
  'google/gemini-3.1-flash-image-preview': { input: '$0.10/1M', output: '$0.40/1M', perImage: '$0.0315' },
  'google/gemini-3-pro-image-preview': { input: '$1.25/1M', output: '$5.00/1M', perImage: '$0.0315' },
  'firecrawl/scrape': { input: 'flat', output: '$0.0063/scrape' },
};

// Group call types into pipeline phases for video projects
const VIDEO_PIPELINE_ORDER = [
  'kie_text_script',
  'kie_text_timeline',
  'kie_text_choreography',
  'kie_text_scene_plan',
  'kie_nano_banana_first_frame',
  'kie_sora2_video',
  'kie_sora2_video_30s',
  'heygen_video_generation',
];

function isVideoCallType(type: string): boolean {
  return VIDEO_PIPELINE_ORDER.includes(type);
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
        setEntries((data as unknown as CostEntry[]) || []);
        setLoading(false);
      });
  }, [projectId, open]);

  const costs = entries.map(e => getCost(e));
  const totalCost = costs.reduce((sum, c) => sum + c.value, 0);
  const allExact = costs.every(c => c.exact);
  const hasAnyExact = costs.some(c => c.exact);

  // Check if this is a video project
  const hasVideoEntries = entries.some(e => isVideoCallType(e.call_type));

  // Summary by call type
  const summary = entries.reduce<Record<string, { count: number; cost: number; exact: boolean }>>((acc, e, i) => {
    const { value, exact } = costs[i];
    if (!acc[e.call_type]) acc[e.call_type] = { count: 0, cost: 0, exact: true };
    acc[e.call_type].count++;
    acc[e.call_type].cost += value;
    if (!exact) acc[e.call_type].exact = false;
    return acc;
  }, {});

  // Sort summary entries: video pipeline types first in order, then others
  const sortedSummaryKeys = Object.keys(summary).sort((a, b) => {
    const aIdx = VIDEO_PIPELINE_ORDER.indexOf(a);
    const bIdx = VIDEO_PIPELINE_ORDER.indexOf(b);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return 0;
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Cost Breakdown
            {hasVideoEntries && (
              <Badge variant="outline" className="text-[10px] border-rose-500/30 text-rose-600">Video Ad</Badge>
            )}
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
            {/* Video pipeline visual breakdown */}
            {hasVideoEntries && (
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-4 mb-4">
                <p className="text-xs font-semibold text-rose-600 mb-3 uppercase tracking-wide">Video Generation Pipeline</p>
                <div className="flex items-center gap-1 flex-wrap">
                  {sortedSummaryKeys.filter(k => isVideoCallType(k)).map((type, i, arr) => (
                    <div key={type} className="flex items-center gap-1">
                      <div className="flex flex-col items-center bg-background rounded-lg border border-border px-3 py-2 min-w-[100px]">
                        <span className="text-[11px] text-muted-foreground text-center leading-tight">{callTypeLabel(type).replace(/ \(KIE\)| \(Nano Banana 2\)| \(Sora 2\)/g, '')}</span>
                        <span className="text-sm font-bold text-foreground mt-1">
                          ${summary[type].cost.toFixed(3)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {summary[type].count}×
                        </span>
                      </div>
                      {i < arr.length - 1 && (
                        <span className="text-muted-foreground text-xs">→</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              {sortedSummaryKeys.map((type) => {
                const { count, cost, exact } = summary[type];
                const isVideo = isVideoCallType(type);
                return (
                  <div key={type} className={`rounded-lg border p-3 ${isVideo ? 'border-rose-500/20 bg-rose-500/5' : 'border-border bg-muted/30'}`}>
                    <p className="text-xs text-muted-foreground mb-1">{callTypeLabel(type)}</p>
                    <p className="text-sm font-semibold">{count} call{count > 1 ? 's' : ''}</p>
                    <p className={`text-xs font-medium ${isVideo ? 'text-rose-600' : 'text-primary'}`}>
                      {exact ? '' : '~'}${cost.toFixed(4)}
                    </p>
                  </div>
                );
              })}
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
              <p className="text-xs font-semibold text-muted-foreground mb-2">Pricing Reference:</p>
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
                    const isVideo = isVideoCallType(e.call_type);
                    return (
                      <TableRow key={e.id} className={isVideo ? 'bg-rose-500/5' : ''}>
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
                ? '✓ All costs calculated at generation time using exact provider rates.'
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
