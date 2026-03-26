import { LayoutTemplate, ImageIcon, Video, Lock, Coins } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';

export type CreationType = 'lp' | 'ad' | 'video' | 'test_lp';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'test_lp' as const, label: 'Landing Page', icon: LayoutTemplate, desc: 'Full sales page with multiple blocks', credits: '5+', locked: false, adminOnly: false },
  { type: 'video' as const, label: 'Video Ad', icon: Video, desc: 'AI-generated video ad with script', credits: '15+', locked: false, adminOnly: false },
  { type: 'ad' as const, label: 'Ad Image', icon: ImageIcon, desc: 'Single ad creative for campaigns', credits: '3', locked: false, adminOnly: false },
  { type: 'lp' as const, label: 'Old LP', icon: LayoutTemplate, desc: 'Original landing page generation flow', credits: '5+', locked: false, adminOnly: true, hiddenBadge: true },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();
  const { profile } = useAuth();
  const isAdmin = profile?.is_admin === true;

  const visibleItems = items.filter(item => !item.adminOnly || isAdmin);

  if (isMobile) {
    return (
      <div className="flex gap-1.5 p-2">
        {visibleItems.map((item) => {
          const active = value === item.type;
          const isLocked = item.locked && !isAdmin;
          return (
            <button
              key={item.type}
              onClick={() => !isLocked && onChange(item.type)}
              disabled={isLocked}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl text-xs font-semibold transition-all ${
                isLocked
                  ? 'bg-muted/50 text-muted-foreground/50 cursor-not-allowed'
                  : active
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-1">
                {isLocked ? <Lock className="w-3 h-3" /> : <item.icon className="w-3.5 h-3.5" />}
                <span>{item.label}</span>
              </div>
              <span className={`text-[10px] font-medium ${active ? 'text-primary-foreground/80' : 'text-muted-foreground/70'}`}>
                {item.credits} credits
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-e border-border bg-card/50 p-4 space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Create</p>
      {visibleItems.map((item) => {
        const active = value === item.type;
        const isLocked = item.locked && !isAdmin;
        return (
          <button
            key={item.type}
            onClick={() => !isLocked && onChange(item.type)}
            disabled={isLocked}
            className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all ${
              isLocked
                ? 'opacity-50 cursor-not-allowed border border-transparent'
                : active
                  ? 'bg-primary/10 border border-primary/30 ring-1 ring-primary/20'
                  : 'hover:bg-muted/50 border border-transparent'
            }`}
          >
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isLocked ? 'bg-muted/50' : active ? 'bg-primary/20' : 'bg-muted'
            }`}>
              {isLocked
                ? <Lock className="w-4 h-4 text-muted-foreground/50" />
                : <item.icon className={`w-4 h-4 ${active ? 'text-primary' : 'text-muted-foreground'}`} />
              }
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className={`text-sm font-medium ${isLocked ? 'text-muted-foreground/60' : active ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {item.label}
                </p>
                {isLocked && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20">
                    Beta
                  </Badge>
                )}
                {'hiddenBadge' in item && item.hiddenBadge && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-border">
                    Hidden
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                {isLocked ? 'Coming soon' : item.desc}
              </p>
              {!isLocked && (
                <div className={`flex items-center gap-1 mt-1.5 text-[11px] font-semibold ${active ? 'text-primary' : 'text-muted-foreground/70'}`}>
                  <Coins className="w-3 h-3" />
                  <span>{item.credits} credits</span>
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
