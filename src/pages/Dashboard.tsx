import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Sparkles, Search, Loader2, Coins, ArrowRight, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ProjectCard } from '@/components/ProjectCard';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { useAdminCheck } from '@/hooks/useAdminCheck';

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  target_country: string;
  price: string;
  currency: string;
  language: string;
  image_url: string | null;
  brand_color: string | null;
  status: string;
  slug: string | null;
  created_at: string;
  updated_at: string;
}

export default function Dashboard() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const { flow: onboardingFlow } = useOnboardingFlow();
  const { isAdmin, loading: adminLoading } = useAdminCheck();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [hasUsedFreeLp, setHasUsedFreeLp] = useState(false);
  const [activatingProjectId, setActivatingProjectId] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();

  // Redirect admin users to admin panel (unless explicitly coming from admin)
  useEffect(() => {
    if (!adminLoading && isAdmin && !searchParams.has('from')) {
      navigate('/admin', { replace: true });
    }
  }, [isAdmin, adminLoading, navigate, searchParams]);

  // Handle payment success from all providers and refresh profile to get updated credits/plan
  useEffect(() => {
    const checkoutSuccess = searchParams.get('checkout') === 'success';
    const paymentSuccess = searchParams.get('payment') === 'success';

    if (!checkoutSuccess && !paymentSuccess) return;

    // Fire Purchase / CompletePayment tracking events (Stripe & Paddle redirects)
    const provider = searchParams.get('provider') || 'stripe';
    if (provider !== 'whop') {
      // Whop fires Purchase in its own onComplete callback; avoid double-firing
      window.fbq?.('track', 'Purchase', { currency: 'USD' });
      (window as any).ttq?.track('CompletePayment', { currency: 'USD' });
    }

    toast.success('Payment successful! Your balance is updating.');
    refreshProfile();

    const intervals = [1000, 2500, 5000, 10000];
    intervals.forEach((delay) => {
      setTimeout(() => {
        refreshProfile();
      }, delay);
    });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('checkout');
    nextParams.delete('payment');
    nextParams.delete('provider');
    setSearchParams(nextParams, { replace: true });
  }, [refreshProfile, searchParams, setSearchParams]);

  useEffect(() => {
    if (!user) return;

    const fetchProjects = async () => {
      setLoading(true);

      const [{ data: cleanupData, error: cleanupError }, { data: freeLpBonusData, error: freeLpBonusError }] = await Promise.all([
        supabase.functions.invoke('cleanup-stale-generations', {
          body: { thresholdMinutes: 45 },
        }),
        supabase
          .from('credit_transactions')
          .select('id')
          .eq('user_id', user.id)
          .eq('description', 'Free first landing page bonus')
          .limit(1),
      ]);

      if (cleanupError) {
        console.error('Failed to clean up stale video generations', cleanupError);
      } else if ((cleanupData?.cleanedCount ?? 0) > 0) {
        await refreshProfile();
        toast.warning(
          `${cleanupData.cleanedCount} stuck video project${cleanupData.cleanedCount === 1 ? '' : 's'} ha${cleanupData.cleanedCount === 1 ? 's' : 've'} been marked failed and refunded.`
        );
      }

      const [{ data: projectsData, error: projectsError }] = await Promise.all([
        supabase
          .from('projects')
          .select('id, name, description, target_country, price, currency, language, image_url, brand_color, status, slug, created_at, updated_at')
          .order('created_at', { ascending: false }),
      ]);

      if (projectsError) {
        console.error('Failed to load projects', projectsError);
        setProjects([]);
      } else {
        setProjects((projectsData as ProjectRow[]) || []);
      }

      if (freeLpBonusError) {
        console.error('Failed to load free LP usage state', freeLpBonusError);
      } else {
        setHasUsedFreeLp((freeLpBonusData?.length ?? 0) > 0);
      }

      setLoading(false);
    };

    fetchProjects();

    // Realtime subscription for project status changes
    const channel = supabase
      .channel('dashboard-projects')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'projects', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new as any;
          setProjects(prev => prev.map(p =>
            p.id === updated.id
              ? { ...p, status: updated.status, slug: updated.slug, updated_at: updated.updated_at }
              : p
          ));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const handleStartFreeLp = async (projectId: string) => {
    if (!user || activatingProjectId) return;

    setActivatingProjectId(projectId);

    try {
      const { data, error } = await supabase.functions.invoke('activate-free-lp', {
        body: { projectId },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status: 'generating' } : p)));
      setHasUsedFreeLp(true);
      await refreshProfile();
      toast.success(t('dashboard.freeLpStarted'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('dashboard.freeLpStartFailed'));
    } finally {
      setActivatingProjectId(null);
    }
  };

  const filtered = projects.filter(
    p =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.description.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-6 max-w-7xl mx-auto">
        {/* Credits banner */}
        {profile && (
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/10 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Coins className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('dashboard.creditsBalance')}</p>
                <p className="text-2xl font-black text-foreground leading-tight">{profile.credits}</p>
              </div>
            </div>
            <Link
              to="/pricing"
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all shrink-0"
            >
              {t('dashboard.topUp')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div>
            <h1 className="text-3xl font-black text-foreground tracking-tight">{t('dashboard.projects')}</h1>
            <p className="text-muted-foreground mt-1">{projects.length} {t('dashboard.landingPagesGenerated')}</p>
          </div>
          <Link
            to="/new"
            className="flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-primary text-primary-foreground text-base font-bold hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 self-stretch sm:self-auto"
          >
            <Plus className="w-5 h-5" /> {t('dashboard.newProject')}
          </Link>
        </div>

        <div className="relative max-w-md mb-8">
          <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('dashboard.searchProjects')}
            className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <Sparkles className="w-12 h-12 text-muted-foreground/30 mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">{t('dashboard.noProjectsYet')}</h3>
            <p className="text-muted-foreground mb-6 text-sm">{t('dashboard.getStarted')}</p>
            <Link
              to="/new"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all"
            >
              <Plus className="w-4 h-4" /> {t('dashboard.createProject')}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map(project => {
              const isPending = project.status === 'pending_payment';
              // In watermark flow, allow activating pending projects (e.g. created before flow switch)
              const canStartFreeLpWatermark = onboardingFlow === 'watermark' && isPending;
              const canStartFreeLp = (onboardingFlow === 'subscribe' && isPending && !hasUsedFreeLp && (profile?.plan ?? 'free') !== 'free') || canStartFreeLpWatermark;
              const showChoosePlanCta = onboardingFlow === 'subscribe' && isPending && !canStartFreeLp && (profile?.plan ?? 'free') === 'free';

              return (
                <div key={project.id} className="relative">
                  {isPending && (
                    <div className="absolute -top-2 start-3 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 text-xs font-semibold">
                      <Clock className="w-3 h-3" />
                      {t('dashboard.pendingPayment')}
                    </div>
                  )}
                  <ProjectCard
                    project={{
                      id: project.id,
                      name: project.name,
                      description: project.description,
                      targetCountry: project.target_country,
                      price: project.price,
                      currency: project.currency,
                      language: project.language,
                      imageUrl: project.image_url || undefined,
                      styleSeed: { hex: project.brand_color || '#7C3AED', lightingStyle: 'studio', cameraAngle: 'front', mood: 'premium' },
                      sections: [],
                      status: project.status as any,
                      slug: project.slug || undefined,
                      createdAt: project.created_at,
                      updatedAt: project.updated_at,
                    }}
                    onStatusChange={(id, status) => {
                      setProjects(prev => prev.map(p => p.id === id ? { ...p, status } : p));
                    }}
                    onDelete={(id) => {
                      setProjects(prev => prev.filter(p => p.id !== id));
                    }}
                  />
                  {canStartFreeLp && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center px-4 pointer-events-none">
                      <button
                        onClick={() => handleStartFreeLp(project.id)}
                        disabled={activatingProjectId === project.id}
                        className="pointer-events-auto flex items-center justify-center gap-2 w-full max-w-xs py-3 rounded-xl bg-primary text-primary-foreground text-sm font-black hover:bg-primary/90 transition-colors shadow-lg disabled:opacity-70 disabled:pointer-events-none"
                      >
                        {activatingProjectId === project.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {t('dashboard.generatingFreeLp')}
                          </>
                        ) : (
                          <>
                            {t('dashboard.generateFreeLpNow')} <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  {showChoosePlanCta && (
                    <Link
                      to="/choose-plan"
                      className="mt-2 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-secondary/80 transition-colors"
                    >
                      {t('dashboard.choosePlan')} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
