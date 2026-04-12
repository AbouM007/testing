import { Link } from 'react-router-dom';
import { Sparkles, TrendingUp, TrendingDown } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { PLAN_QUOTAS } from '@/lib/project-costs';
import { useEffect, useRef, useState } from 'react';

interface Props {
  quota: number;
  plan?: string;
  size?: 'sm' | 'md';
}

function getMaxQuota(plan?: string): number {
  if (!plan) return 15;
  return PLAN_QUOTAS[plan.toLowerCase()] || 15;
}

function getColor(ratio: number): { border: string; text: string; bg: string; bar: string } {
  if (ratio > 0.5) return { border: 'border-emerald-500/60', text: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10', bar: 'bg-emerald-500' };
  if (ratio > 0.25) return { border: 'border-amber-500/60', text: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10', bar: 'bg-amber-500' };
  return { border: 'border-destructive/60', text: 'text-destructive', bg: 'bg-destructive/10', bar: 'bg-destructive' };
}

export function ProjectQuotaBadge({ quota, plan, size = 'md' }: Props) {
  const { lang } = useLanguage();
  const max = getMaxQuota(plan);
  const ratio = max > 0 ? quota / max : 0;
  const color = getColor(ratio);
  const isSm = size === 'sm';

  const prevQuota = useRef<number | null>(null);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const [delta, setDelta] = useState<number>(0);

  useEffect(() => {
    if (prevQuota.current !== null && prevQuota.current !== quota) {
      const diff = quota - prevQuota.current;
      setDelta(diff);
      setFlash(diff > 0 ? 'up' : 'down');
      const timer = setTimeout(() => setFlash(null), 2000);
      prevQuota.current = quota;
      return () => clearTimeout(timer);
    }
    prevQuota.current = quota;
  }, [quota]);

  return (
    <div className="relative">
      <Link
        to="/pricing"
        className={`flex items-center gap-1.5 rounded-lg border transition-all hover:opacity-80
          ${color.border} ${color.bg} ${color.text}
          ${isSm ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-xs'} font-semibold
          ${flash === 'up' ? 'animate-[pulse-green_0.6s_ease-out]' : ''}
          ${flash === 'down' ? 'animate-[pulse-red_0.6s_ease-out]' : ''}`}
      >
        <Sparkles className={`${isSm ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${flash ? 'animate-spin' : ''}`} style={flash ? { animationDuration: '0.6s', animationIterationCount: '1' } : undefined} />
        <span className={flash ? 'animate-[bounce_0.4s_ease-out]' : ''}>{quota} {lang === 'ar' ? 'رصيد AI متبقي' : isSm ? 'left' : 'AI credits left'}</span>
        {/* Mini progress bar */}
        <div className={`${isSm ? 'w-8 h-1' : 'w-10 h-1.5'} rounded-full bg-foreground/10 overflow-hidden`}>
          <div
            className={`h-full rounded-full ${color.bar} transition-all duration-700`}
            style={{ width: `${Math.min(ratio * 100, 100)}%` }}
          />
        </div>
      </Link>

      {/* Floating delta badge */}
      {flash && (
        <div
          className={`absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold shadow-lg pointer-events-none
            animate-[float-up_2s_ease-out_forwards]
            ${flash === 'up' ? 'bg-emerald-500 text-white' : 'bg-destructive text-white'}`}
        >
          {flash === 'up' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          {delta > 0 ? `+${delta}` : delta}
        </div>
      )}
    </div>
  );
}
