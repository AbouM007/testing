import { LayoutTemplate, ImageIcon, Video, Lock, FlaskConical } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';

export type CreationType = 'lp' | 'ad' | 'video' | 'test_lp';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'lp' as const, label: 'Old LP', icon: LayoutTemplate, desc: 'Original landing page generation flow', locked: false, adminOnly: true, hiddenBadge: true },
  { type: 'test_lp' as const, label: 'Test LP', icon: FlaskConical, desc: 'Test landing page (same flow, safe to experiment)', locked: false, adminOnly: true },
  { type: 'ad' as const, label: 'Ad Image', icon: ImageIcon, desc: 'Single ad creative for campaigns', locked: false, adminOnly: false },
  { type: 'video' as const, label: 'Video Ad', icon: Video, desc: 'AI-generated video ad with script', locked: true, adminOnly: false },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();
  const { profile } = useAuth();
  const isAdmin = profile?.is_admin === true;

  const visibleItems = items.filter(item => !item.adminOnly || isAdmin);

  if (isMobile) {
    return (
      <div className="flex gap-1 p-2">
        {visibleItems.map((item) => {
          const active = value === item.type;
          const isLocked = item.locked && !isAdmin;
          return (
            <button
              key={item.type}
              onClick={() => !isLocked && onChange(item.type)}
              disabled={isLocked}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-semibold transition-all ${
                isLocked
                  ? 'bg-muted/50 text-muted-foreground/50 cursor-not-allowed'
                  : active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {isLocked ? <Lock className="w-3 h-3" /> : <item.icon className="w-3.5 h-3.5" />}
              {item.label}
              {isLocked && <span className="text-[10px] opacity-70">Beta</span>}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-e border-border bg-card/50 p-4 space-y-2">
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
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isLocked ? 'bg-muted/50' : active ? 'bg-primary/20' : 'bg-muted'
            }`}>
              {isLocked
                ? <Lock className="w-4 h-4 text-muted-foreground/50" />
                : <item.icon className={`w-4 h-4 ${active ? 'text-primary' : 'text-muted-foreground'}`} />
              }
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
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
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                {isLocked ? 'Coming soon — currently in beta testing' : item.desc}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
