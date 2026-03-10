import { Outlet } from 'react-router-dom';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AdminSidebar } from '@/components/AdminSidebar';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import adminLogo from '@/assets/logo.png';

export default function AdminLayout() {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col">
          <header className="h-14 flex items-center justify-between border-b border-border px-4">
            <div className="flex items-center gap-2">
              <SidebarTrigger />
              <img src={adminLogo} alt="PageZ" className="w-6 h-6 rounded object-contain" />
              <span className="text-sm font-bold text-foreground">PageZ Admin</span>
            </div>
            {/* Language switcher hidden for now */}
          </header>
          <main className="flex-1 p-6 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
