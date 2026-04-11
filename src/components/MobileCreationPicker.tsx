import { motion } from 'framer-motion';
import { LayoutTemplate, ImageIcon, Video, Lock, Zap, ChevronRight } from 'lucide-react';
import { CreationType } from '@/components/CreationTypeSidebar';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';

const items = [
  {
    type: 'test_lp' as const,
    labelKey: 'creation.landingPage',
    icon: LayoutTemplate,
    descKey: 'creation.landingPageDesc',
    credits: '5+',
    requiresAuth: false,
    adminOnly: false,
    iconBg: 'bg-violet-500/15',
    iconColor: 'text-violet-500',
  },
  {
    type: 'ad' as const,
    labelKey: 'creation.adImage',
    icon: ImageIcon,
    descKey: 'creation.adImageDesc',
    credits: '3',
    requiresAuth: false,
    adminOnly: false,
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-500',
  },
  {
    type: 'video' as const,
    labelKey: 'creation.videoAd',
    icon: Video,
    descKey: 'creation.videoAdDesc',
    credits: '15+',
    requiresAuth: false,
    adminOnly: true,
    iconBg: 'bg-blue-500/15',
    iconColor: 'text-blue-500',
    beta: true,
  },
  {
    type: 'hg_video' as const,
    labelKey: 'creation.hgVideoAd',
    icon: Video,
    descKey: 'creation.videoAdDesc',
    credits: '15+',
    requiresAuth: false,
    adminOnly: false,
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-500',
    beta: true,
  },
  {
    type: 'ugc_v2' as const,
    labelKey: 'creation.ugcV2',
    icon: Video,
    descKey: 'creation.ugcV2Desc',
    credits: '15+',
    requiresAuth: false,
    adminOnly: false,
    iconBg: 'bg-violet-500/15',
    iconColor: 'text-violet-500',
    beta: true,
  },
  {
    type: 'ugc_v3' as const,
    labelKey: 'creation.ugcV3',
    icon: Video,
    descKey: 'creation.ugcV3Desc',
    credits: '15+',
    requiresAuth: false,
    adminOnly: false,
    iconBg: 'bg-pink-500/15',
    iconColor: 'text-pink-500',
    beta: true,
  },
];

interface MobileCreationPickerProps {
  onSelect: (type: CreationType) => void;
}

export function MobileCreationPicker({ onSelect }: MobileCreationPickerProps) {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const isLoggedIn = !!user;
  const isAdmin = profile?.is_admin === true;

  const ugcV2Enabled = import.meta.env.VITE_UGC_V2 !== 'false';
  const ugcV3Enabled = import.meta.env.VITE_UGC_V3 !== 'false';
  const visibleItems = items.filter(item => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.type === 'ugc_v2' && !ugcV2Enabled) return false;
    if (item.type === 'ugc_v3' && !ugcV3Enabled) return false;
    return true;
  });

  const handleClick = (item: typeof items[0]) => {
    if (item.requiresAuth && !isLoggedIn) {
      toast.error(t('creation.loginRequired'));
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
            {t('creation.whatCreate')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('creation.chooseType')}
          </p>
        </div>

        {visibleItems.map((item, index) => {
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
                <p className={`text-sm font-bold flex items-center gap-1.5 ${isLocked ? 'text-muted-foreground/60' : 'text-foreground'}`}>
                  {t(item.labelKey)}
                  {'beta' in item && item.beta && (
                    <span className="text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-full leading-none">Beta</span>
                  )}
                  {'hiddenBadge' in item && item.hiddenBadge && (
                    <span className="text-[8px] font-black uppercase tracking-wider bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full leading-none border border-border">Hidden</span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                  {isLocked ? t('creation.signUpUnlockShort') : t(item.descKey)}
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
