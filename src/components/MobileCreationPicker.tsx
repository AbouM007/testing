import { motion } from 'framer-motion';
import { LayoutTemplate, ImageIcon, Video, Lock, Zap, ChevronRight } from 'lucide-react';
import { CreationType } from '@/components/CreationTypeSidebar';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

const items = [
  {
    type: 'test_lp' as const,
    label: 'Landing Page',
    icon: LayoutTemplate,
    desc: 'Full sales page with multiple blocks',
    credits: 'Free',
    requiresAuth: false,
    gradient: 'from-violet-500/20 to-fuchsia-500/20',
    iconBg: 'bg-violet-500/15',
    iconColor: 'text-violet-500',
  },
  {
    type: 'video' as const,
    label: 'Video Ad',
    icon: Video,
    desc: 'AI-generated video ad with script',
    credits: '15+',
    requiresAuth: false,
    gradient: 'from-blue-500/20 to-cyan-500/20',
    iconBg: 'bg-blue-500/15',
    iconColor: 'text-blue-500',
  },
  {
    type: 'ad' as const,
    label: 'Ad Image',
    icon: ImageIcon,
    desc: 'Single ad creative for campaigns',
    credits: 'Free',
    requiresAuth: false,
    gradient: 'from-amber-500/20 to-orange-500/20',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-500',
  },
];

interface MobileCreationPickerProps {
  onSelect: (type: CreationType) => void;
}

export function MobileCreationPicker({ onSelect }: MobileCreationPickerProps) {
  const { user } = useAuth();
  const isLoggedIn = !!user;

  const handleClick = (item: typeof items[0]) => {
    if (item.requiresAuth && !isLoggedIn) {
      toast.error('Only available for registered users. Please sign up or log in first.');
      return;
    }
    onSelect(item.type);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-sm space-y-3"
      >
        <div className="text-center mb-8">
          <h1 className="text-2xl font-black text-foreground tracking-tight">
            What do you want to create?
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Choose a type to get started
          </p>
        </div>

        {items.map((item, index) => {
          const isLocked = item.requiresAuth && !isLoggedIn;
          return (
            <motion.button
              key={item.type}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: index * 0.1 }}
              onClick={() => handleClick(item)}
              className={`w-full flex items-center gap-4 p-4 rounded-2xl border transition-all active:scale-[0.98] ${
                isLocked
                  ? 'bg-muted/30 border-border/40 opacity-60'
                  : 'bg-card border-border hover:border-primary/40 hover:shadow-lg'
              }`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                isLocked ? 'bg-muted/50' : item.iconBg
              }`}>
                {isLocked ? (
                  <Lock className="w-5 h-5 text-muted-foreground/50" />
                ) : (
                  <item.icon className={`w-5 h-5 ${item.iconColor}`} />
                )}
              </div>

              <div className="flex-1 text-start min-w-0">
                <p className={`text-sm font-bold ${isLocked ? 'text-muted-foreground/60' : 'text-foreground'}`}>
                  {item.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                  {isLocked ? 'Sign up to unlock' : item.desc}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold rounded-full px-2.5 py-1 ${
                  isLocked ? 'bg-muted/50 text-muted-foreground/50' : 'bg-primary/10 text-primary'
                }`}>
                  <Zap className="w-3 h-3" />
                  {item.credits}
                </span>
                {!isLocked && (
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                )}
              </div>
            </motion.button>
          );
        })}
      </motion.div>
    </div>
  );
}
