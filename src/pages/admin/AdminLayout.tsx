import { Outlet } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AdminSidebar } from '@/components/AdminSidebar';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLanguage } from '@/contexts/LanguageContext';
import adminLogo from '@/assets/logo.png';

export default function AdminLayout() {
  const { isRTL } = useLanguage();

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-muted/30" dir="ltr">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b border-border bg-card px-4 shrink-0">
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              <div className="flex items-center gap-2">
                <img src={adminLogo} alt="CreaX" className="w-12 h-12 rounded object-contain" />
                <span className="text-sm font-bold text-foreground">Admin</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </header>
          <main className="flex-1 p-4 md:p-6 overflow-auto" dir={isRTL ? 'rtl' : 'ltr'}>
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
