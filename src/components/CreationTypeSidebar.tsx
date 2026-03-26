import { LayoutTemplate, ImageIcon, Video, Lock, Zap } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

export type CreationType = 'lp' | 'ad' | 'video' | 'test_lp';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'test_lp' as const, label: 'Landing Page', icon: LayoutTemplate, desc: 'Full sales page with multiple blocks', credits: '5+', requiresAuth: false, adminOnly: false },
  { type: 'video' as const, label: 'Video Ad', icon: Video, desc: 'AI-generated video ad with script', credits: '15+', requiresAuth: true, adminOnly: false },
  { type: 'ad' as const, label: 'Ad Image', icon: ImageIcon, desc: 'Single ad creative for campaigns', credits: '3', requiresAuth: true, adminOnly: false },
  { type: 'lp' as const, label: 'Old LP', icon: LayoutTemplate, desc: 'Original landing page generation flow', credits: '5+', requiresAuth: false, adminOnly: true, hiddenBadge: true },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();
  const { profile, user } = useAuth();
  const isAdmin = profile?.is_admin === true;
  const isLoggedIn = !!user;

  const visibleItems = items.filter(item => !item.adminOnly || isAdmin);

  const handleClick = (item: typeof items[0]) => {
    if (item.requiresAuth && !isLoggedIn) {
      toast.error('Only available for registered users. Please sign up or log in first.');
      return;
    }
    onChange(item.type);
  };

  if (isMobile) {
    return (
      <div className="flex gap-2 p-2.5 px-3">
        {visibleItems.map((item) => {
          const active = value === item.type;
          const isLocked = item.requiresAuth && !isLoggedIn;
          return (
            <button
              key={item.type}
              onClick={() => handleClick(item)}
              className={`flex-1 relative flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl text-[11px] font-semibold transition-all border ${
                isLocked
                  ? 'bg-muted/50 text-muted-foreground/50 border-border/50'
                  : active
                    ? 'bg-primary text-primary-foreground shadow-lg border-primary'
                    : 'bg-card text-muted-foreground hover:text-foreground border-border hover:border-primary/30'
              }`}
            >
              {isLocked ? (
                <Lock className="w-4 h-4 opacity-50" />
              ) : (
                <item.icon className={`w-4 h-4 ${active ? '' : 'opacity-70'}`} />
              )}
              <span className="leading-tight">{item.label}</span>
              <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold rounded-full px-1.5 py-0.5 ${
                isLocked
                  ? 'bg-muted/50 text-muted-foreground/50'
                  : active
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
              }`}>
                <Zap className="w-2.5 h-2.5" />
                {item.credits}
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
        const isLocked = item.requiresAuth && !isLoggedIn;
        return (
          <button
            key={item.type}
            onClick={() => handleClick(item)}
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
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-border">
                    <Lock className="w-2.5 h-2.5 mr-0.5" />
                    Login
                  </Badge>
                )}
                {'hiddenBadge' in item && item.hiddenBadge && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-border">
                    Hidden
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                {isLocked ? 'Sign up to unlock this feature' : item.desc}
              </p>
              <span className={`inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold rounded-full px-2 py-0.5 ${
                isLocked ? 'bg-muted/50 text-muted-foreground/50' : active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
              }`}>
                <Zap className="w-3 h-3" />
                {item.credits} credits
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
