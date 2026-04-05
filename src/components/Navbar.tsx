import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, Plus, LogOut, Coins, Shield, Home, Menu, X, Sun, Moon, Globe, User, Settings, HelpCircle, ChevronDown, FolderKanban } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import logo from '@/assets/logo.png';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';

export function Navbar() {
  const { pathname } = useLocation();
  const { user, profile, signOut } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { t, lang, setLang } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/dashboard', label: t('nav.projects'), icon: LayoutGrid },
    { to: '/new', label: t('nav.new'), icon: Plus },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-border/50" dir="ltr">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-1.5 shrink-0">
          <img src={logo} alt="CreaX" className="w-14 h-14 rounded-lg object-contain" />
          <span className="text-lg font-bold tracking-tight text-foreground">CreaX</span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden sm:flex items-center gap-0.5 sm:gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5
                ${pathname === to
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </Link>
          ))}

          {user && profile && (
            <div className="flex items-center gap-1 ms-2">
              {profile.pricing_model === 'credits' ? (
                <Link
                  to="/pricing"
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-primary/10 text-primary text-sm font-semibold hover:bg-primary/15 transition-colors"
                >
                  <Coins className="w-3.5 h-3.5" />
                  {profile.credits}
                </Link>
              ) : (
                <Link
                  to="/dashboard"
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-muted/60 text-muted-foreground text-xs font-medium hover:bg-muted transition-colors"
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  {profile.quota_projects ?? 0} projects
                </Link>
              )}
              {isAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-semibold hover:bg-destructive/15 transition-colors"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{t('nav.admin')}</span>
                </Link>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1.5 p-1.5 rounded-lg hover:bg-secondary transition-colors text-foreground">
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                      {profile.avatar_url ? (
                        <img src={profile.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-primary" />
                      )}
                    </div>
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="flex items-center gap-2 cursor-pointer">
                      <User className="w-4 h-4" /> My Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/settings" className="flex items-center gap-2 cursor-pointer">
                      <Settings className="w-4 h-4" /> Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/help" className="flex items-center gap-2 cursor-pointer">
                      <HelpCircle className="w-4 h-4" /> Help Center
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut} className="flex items-center gap-2 text-destructive focus:text-destructive cursor-pointer">
                    <LogOut className="w-4 h-4" /> {t('nav.signOut')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          {!user && (
            <Link
              to="/auth"
              onClick={() => { window.fbq?.('track', 'ViewContent'); (window as any).ttq?.track('ViewContent'); }}
              className="ms-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all"
            >
              {t('nav.signIn')}
            </Link>
          )}

          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            aria-label="Switch language"
          >
            <Globe className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile: new button + credits + hamburger */}
        <div className="flex sm:hidden items-center gap-1.5">
          {user && (
            <Link
              to="/new"
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('nav.new')}
            </Link>
          )}
          {user && profile && (
            profile.pricing_model === 'credits' ? (
              <Link
                to="/pricing"
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold"
              >
                <Coins className="w-3.5 h-3.5" />
                {profile.credits}
              </Link>
            ) : (
              <Link
                to="/dashboard"
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/60 text-muted-foreground text-[10px] font-medium"
              >
                <FolderKanban className="w-3 h-3" />
                {profile.quota_projects ?? 0}
              </Link>
            )
          )}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-lg text-foreground hover:bg-secondary transition-colors"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="sm:hidden border-t border-border/50 bg-background/95 backdrop-blur-lg">
          <div className="px-4 py-3 space-y-1">
            {links.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors
                  ${pathname === to
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            ))}

            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Shield className="w-4 h-4" />
                {t('nav.admin')}
              </Link>
            )}

            {user && (
              <>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
                  <User className="w-4 h-4" /> My Profile
                </Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
                  <Settings className="w-4 h-4" /> Settings
                </Link>
                <Link to="/help" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
                  <HelpCircle className="w-4 h-4" /> Help Center
                </Link>
              </>
            )}

            <div className="border-t border-border/50 my-2" />

            {/* Theme & Language row */}
            <div className="flex items-center gap-2 px-3 py-2">
              <button
                onClick={toggleTheme}
                className="flex items-center gap-2 flex-1 px-3 py-2.5 rounded-xl bg-secondary text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <button
                onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
                className="flex items-center gap-2 flex-1 px-3 py-2.5 rounded-xl bg-secondary text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors"
              >
                <Globe className="w-4 h-4" />
                {lang === 'en' ? 'العربية' : 'English'}
              </button>
            </div>

            {user ? (
              <button
                onClick={() => { signOut(); setMobileOpen(false); }}
                className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                {t('nav.signOut')}
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => { window.fbq?.('track', 'ViewContent'); (window as any).ttq?.track('ViewContent'); setMobileOpen(false); }}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                {t('nav.signIn')}
              </Link>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
