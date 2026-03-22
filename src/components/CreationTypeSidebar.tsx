import { LayoutTemplate, ImageIcon } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';

export type CreationType = 'lp' | 'ad';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'lp' as const, label: 'Landing Page', icon: LayoutTemplate },
  { type: 'ad' as const, label: 'Ad Image', icon: ImageIcon },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();
  if (!isMobile) return null;

  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border w-fit">
      {items.map((item) => {
        const active = value === item.type;
        return (
          <button
            key={item.type}
            onClick={() => onChange(item.type)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <item.icon className="w-4 h-4" />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
