import { LayoutTemplate, ImageIcon, Video } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';

export type CreationType = 'lp' | 'ad' | 'video';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'lp' as const, label: 'Landing Page', icon: LayoutTemplate, desc: 'Full sales page with multiple blocks' },
  { type: 'ad' as const, label: 'Ad Image', icon: ImageIcon, desc: 'Single ad creative for campaigns' },
  { type: 'video' as const, label: 'Video Ad', icon: Video, desc: 'AI-generated video ad with script' },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <div className="flex gap-1 p-2">
        {items.map((item) => {
          const active = value === item.type;
          return (
            <button
              key={item.type}
              onClick={() => onChange(item.type)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-semibold transition-all ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              <item.icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-e border-border bg-card/50 p-4 space-y-2">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Create</p>
      {items.map((item) => {
        const active = value === item.type;
        return (
          <button
            key={item.type}
            onClick={() => onChange(item.type)}
            className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all ${
              active
                ? 'bg-primary/10 border border-primary/30 ring-1 ring-primary/20'
                : 'hover:bg-muted/50 border border-transparent'
            }`}
          >
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              active ? 'bg-primary/20' : 'bg-muted'
            }`}>
              <item.icon className={`w-4 h-4 ${active ? 'text-primary' : 'text-muted-foreground'}`} />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-medium ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
                {item.label}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.desc}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
