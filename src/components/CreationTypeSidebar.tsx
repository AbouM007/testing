import { LayoutTemplate, ImageIcon, Video, Lock, Zap, FolderKanban } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';

export type CreationType = 'ad' | 'video' | 'test_lp' | 'hg_video' | 'ugc_v2' | 'ugc_v3';

interface CreationTypeSidebarProps {
  value: CreationType;
  onChange: (type: CreationType) => void;
}

const items = [
  { type: 'test_lp' as const, labelKey: 'creation.landingPage', icon: LayoutTemplate, descKey: 'creation.landingPageDesc', credits: '5+', projects: '1-3', requiresAuth: false, adminOnly: false, beta: false },
  { type: 'ad' as const, labelKey: 'creation.adImage', icon: ImageIcon, descKey: 'creation.adImageDesc', credits: '3', projects: '1', requiresAuth: false, adminOnly: false, beta: false },
  { type: 'video' as const, labelKey: 'creation.videoAd', icon: Video, descKey: 'creation.videoAdDesc', credits: '15+', projects: '3-8', requiresAuth: false, adminOnly: true, beta: true, hiddenBadge: true },
  { type: 'hg_video' as const, labelKey: 'creation.hgVideoAd', icon: Video, descKey: 'creation.videoAdDesc', credits: '15+', projects: '3-8', requiresAuth: false, adminOnly: false, beta: true, hiddenBadge: false },
  { type: 'ugc_v2' as const, labelKey: 'creation.ugcV2', icon: Video, descKey: 'creation.ugcV2Desc', credits: '15+', projects: '3-8', requiresAuth: false, adminOnly: false, beta: true, hiddenBadge: false },
  { type: 'ugc_v3' as const, labelKey: 'creation.ugcV3', icon: Video, descKey: 'creation.ugcV3Desc', credits: '15+', projects: '3-8', requiresAuth: false, adminOnly: false, beta: true, hiddenBadge: false },
];

export function CreationTypeSidebar({ value, onChange }: CreationTypeSidebarProps) {
  const isMobile = useIsMobile();
  const { profile, user } = useAuth();
  const { t, lang } = useLanguage();
  const isAdmin = profile?.is_admin === true;
  const isLoggedIn = !!user;
  const isProjectsModel = profile?.pricing_model !== 'credits';

  const ugcV2Enabled = import.meta.env.VITE_UGC_V2 === 'true';
  const ugcV3Enabled = import.meta.env.VITE_UGC_V3 === 'true';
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
    onChange(item.type);
  };

  if (isMobile) {
    return (
      <div className="px-3 pt-3 pb-1">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-2 px-1">{t('creation.whatCreate')}</p>
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          {visibleItems.map((item) => {
            const active = value === item.type;
            const isLocked = item.requiresAuth && !isLoggedIn;
            return (
              <button
                key={item.type}
                onClick={() => handleClick(item)}
                className={`relative flex items-center gap-2.5 py-3 px-4 rounded-2xl text-[13px] font-bold transition-all border whitespace-nowrap shrink-0 ${
                  isLocked
                    ? 'bg-muted/40 text-muted-foreground/40 border-border/40'
                    : active
                      ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25 border-primary ring-2 ring-primary/20'
                      : 'bg-card text-foreground border-border hover:border-primary/40 hover:shadow-md'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isLocked
                    ? 'bg-muted/50'
                    : active
                      ? 'bg-primary-foreground/20'
                      : 'bg-muted'
                }`}>
                  {isLocked ? (
                    <Lock className="w-4 h-4 opacity-50" />
                  ) : (
                    <item.icon className={`w-4 h-4 ${active ? '' : 'text-muted-foreground'}`} />
                  )}
                </div>
                <div className="flex flex-col items-start">
                  <span className="leading-tight flex items-center gap-1">
                    {t(item.labelKey)}
                    {item.beta && (
                      <span className="text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-full leading-none">Beta</span>
                    )}
                  </span>
                  <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold mt-0.5 ${
                    isLocked
                      ? 'text-muted-foreground/40'
                      : active
                        ? 'text-primary-foreground/70'
                        : 'text-muted-foreground'
                  }`}>
                    {isProjectsModel ? (
                      <><FolderKanban className="w-2.5 h-2.5" />{item.projects} {lang === 'ar' ? 'مشاريع' : 'projects'}</>
                    ) : (
                      <><Zap className="w-2.5 h-2.5" />{item.credits} {t('creation.credits')}</>
                    )}
                  </span>
                </div>
                {isLocked && (
                  <Lock className="w-3 h-3 text-muted-foreground/40 absolute top-2 end-2" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-e border-border bg-card/50 p-4 space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('creation.title')}</p>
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
                <p className={`text-sm font-medium flex items-center gap-1.5 ${isLocked ? 'text-muted-foreground/60' : active ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {t(item.labelKey)}
                  {item.beta && (
                    <span className="text-[9px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-full leading-none">Beta</span>
                  )}
                </p>
                {isLocked && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-border">
                    <Lock className="w-2.5 h-2.5 mr-0.5" />
                    {t('creation.login')}
                  </Badge>
                )}
                {'hiddenBadge' in item && item.hiddenBadge && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-muted text-muted-foreground border-border">
                    {t('creation.hidden')}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                {isLocked ? t('creation.signUpUnlock') : t(item.descKey)}
              </p>
              <span className={`inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold rounded-full px-2 py-0.5 ${
                isLocked ? 'bg-muted/50 text-muted-foreground/50' : active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
              }`}>
                {isProjectsModel ? (
                  <><FolderKanban className="w-3 h-3" />{item.projects} {lang === 'ar' ? 'مشاريع' : 'projects'}</>
                ) : (
                  <><Zap className="w-3 h-3" />{item.credits} {t('creation.credits')}</>
                )}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
