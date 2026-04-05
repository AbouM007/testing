import { useEffect, useState } from 'react';
import { LayoutGrid, Plus, Coins, User, Settings as SettingsIcon, HelpCircle, Shield, Link2, ShoppingBag, FolderKanban } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import logo from '@/assets/logo.png';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';

export function AppSidebar() {
  const { state, isMobile } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  const { pathname } = useLocation();
  const { user, profile } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { t, lang } = useLanguage();
  const [newOrderCount, setNewOrderCount] = useState(0);

  // Check for new orders since last viewed
  useEffect(() => {
    if (!user) return;
    // When on /orders, mark as seen
    if (pathname === '/orders') {
      localStorage.setItem('orders_last_seen', new Date().toISOString());
      setNewOrderCount(0);
      return;
    }
    async function checkNewOrders() {
      const lastSeen = localStorage.getItem('orders_last_seen') || new Date(0).toISOString();
      const { data: userProjects } = await supabase
        .from('projects')
        .select('id')
        .eq('user_id', user!.id);
      if (!userProjects?.length) return;
      const { count } = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .in('project_id', userProjects.map(p => p.id))
        .gte('created_at', lastSeen);
      setNewOrderCount(count || 0);
    }
    checkNewOrders();
  }, [user, pathname]);

  const mainLinks = [
    { to: '/new', label: t('nav.new'), icon: Plus, badge: 0 },
    { to: '/dashboard', label: t('nav.projects'), icon: LayoutGrid, badge: 0 },
    { to: '/orders', label: lang === 'ar' ? 'الطلبات' : 'Orders', icon: ShoppingBag, badge: newOrderCount },
    { to: '/pricing', label: lang === 'ar' ? 'الباقات' : 'Plans', icon: Coins, badge: 0 },
    { to: '/affiliate', label: lang === 'ar' ? 'برنامج الإحالة' : 'Affiliate', icon: Link2, badge: 0 },
  ];

  const accountLinks = [
    { to: '/settings', label: lang === 'ar' ? 'الإعدادات' : 'Settings', icon: SettingsIcon },
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        {/* Logo */}
        <div className={`flex items-center gap-2.5 py-4 ${collapsed ? 'justify-center px-0' : 'px-4'}`}>
          <img src={logo} alt="CreaX" className={`${collapsed ? 'w-8 h-8' : 'w-10 h-10'} rounded-lg object-contain shrink-0`} />
          {!collapsed && <span className="text-xl font-bold tracking-tight text-foreground">CreaX</span>}
        </div>

        {/* Credits badge */}
        {profile && !collapsed && (
          <div className="px-4 pb-2">
            {profile.pricing_model === 'credits' ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 text-primary text-sm font-semibold">
                <Coins className="w-4 h-4" />
                {profile.credits} {lang === 'ar' ? 'رصيد' : 'credits'}
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 text-muted-foreground text-xs font-medium">
                <FolderKanban className="w-4 h-4" />
                {profile.quota_projects ?? 0} {lang === 'ar' ? 'مشروع متبقي' : 'projects left'}
              </div>
            )}
          </div>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainLinks.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.to}
                      end
                      className="hover:bg-muted/50"
                      activeClassName="bg-primary/10 text-primary font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span className="flex-1">{item.label}</span>}
                      {!collapsed && item.badge > 0 && (
                        <span className="ml-auto bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                          {item.badge}
                        </span>
                      )}
                      {collapsed && item.badge > 0 && (
                        <span className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                          {item.badge > 9 ? '9+' : item.badge}
                        </span>
                      )}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>{lang === 'ar' ? 'الحساب' : 'Account'}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {accountLinks.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.to}
                      end
                      className="hover:bg-muted/50"
                      activeClassName="bg-primary/10 text-primary font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.label}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to="/admin"
                      end={false}
                      className="hover:bg-destructive/10 text-destructive"
                      activeClassName="bg-destructive/10 text-destructive font-medium"
                    >
                      <Shield className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{t('nav.admin')}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
