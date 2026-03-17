import { Link, useLocation } from 'react-router-dom';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { LayoutGrid, Plus, LogOut, Coins, Shield, Home } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import logo from '@/assets/logo.png';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { useLanguage } from '@/contexts/LanguageContext';

export function Navbar() {
  const { pathname } = useLocation();
  const { user, profile, signOut } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { t } = useLanguage();

  const links = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/dashboard', label: t('nav.projects'), icon: LayoutGrid },
    { to: '/new', label: t('nav.new'), icon: Plus },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-border/50">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-1.5 shrink-0">
          <img src={logo} alt="PageZ" className="w-7 h-7 rounded-lg object-contain" />
          <span className="text-lg font-bold tracking-tight text-foreground">
            PageZ
          </span>
        </Link>

        <div className="flex items-center gap-0.5 sm:gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={`p-2 sm:px-3 sm:py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5
                ${pathname === to
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                }`}
              title={label}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          ))}

          {user && profile && (
            <div className="flex items-center gap-0.5 sm:gap-1 ms-1 sm:ms-2">
              <Link
                to="/pricing"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-primary/10 text-primary text-xs sm:text-sm font-semibold hover:bg-primary/15 transition-colors"
              >
                <Coins className="w-3.5 h-3.5" />
                {profile.credits}
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-semibold hover:bg-destructive/15 transition-colors"
                  title={t('nav.admin')}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('nav.admin')}</span>
                </Link>
              )}
              <button
                onClick={signOut}
                className="p-1.5 sm:p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                title={t('nav.signOut')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {!user && (
            <Link
              to="/auth"
              className="ms-1 sm:ms-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 transition-all"
            >
              {t('nav.signIn')}
            </Link>
          )}

          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>
    </nav>
  );
}
