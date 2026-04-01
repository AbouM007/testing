import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { CalendarIcon, Package, Search, Download, X, RefreshCw, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

interface Order {
  id: string;
  product_name: string;
  full_name: string;
  phone: string;
  address: string;
  created_at: string;
  project_id: string;
  status: string;
}

interface ProjectInfo {
  id: string;
  name: string;
}

const ORDER_STATUSES = ['new', 'confirmed', 'delivered', 'canceled', 'returned'] as const;

const statusColors: Record<string, string> = {
  new: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  confirmed: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
  delivered: 'bg-green-500/10 text-green-700 border-green-500/30',
  canceled: 'bg-destructive/10 text-destructive border-destructive/30',
  returned: 'bg-orange-500/10 text-orange-600 border-orange-500/30',
};

const statusLabelsAr: Record<string, string> = {
  new: 'جديد',
  confirmed: 'مؤكد',
  delivered: 'تم التوصيل',
  canceled: 'ملغي',
  returned: 'مرتجع',
};

export default function Orders() {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [user]);

  async function loadData() {
    setLoading(true);
    const { data: userProjects } = await supabase
      .from('projects')
      .select('id, name')
      .eq('user_id', user!.id);

    const projs = (userProjects || []) as ProjectInfo[];
    setProjects(projs);

    if (projs.length === 0) {
      setOrders([]);
      setLoading(false);
      return;
    }

    const projectIds = projs.map(p => p.id);
    const { data: ordersData } = await supabase
      .from('orders')
      .select('*')
      .in('project_id', projectIds)
      .order('created_at', { ascending: false });

    setOrders((ordersData || []) as Order[]);
    setLoading(false);
  }

  async function updateStatus(orderId: string, newStatus: string) {
    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', orderId);
    if (error) {
      toast.error(lang === 'ar' ? 'فشل تحديث الحالة' : 'Failed to update status');
      return;
    }
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    toast.success(lang === 'ar' ? 'تم تحديث الحالة' : 'Status updated');
  }

  async function deleteOrder(orderId: string) {
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error) {
      toast.error(lang === 'ar' ? 'فشل حذف الطلب' : 'Failed to delete order');
      return;
    }
    setOrders(prev => prev.filter(o => o.id !== orderId));
    toast.success(lang === 'ar' ? 'تم حذف الطلب' : 'Order deleted');
  }

  const ordersWithIds = useMemo(() => {
    const sorted = [...orders].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return sorted.map((o, i) => ({ ...o, seqId: i + 1 }));
  }, [orders]);

  const projectMap = useMemo(() => {
    const map: Record<string, string> = {};
    projects.forEach(p => { map[p.id] = p.name; });
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    return ordersWithIds.filter(o => {
      if (selectedProject !== 'all' && o.project_id !== selectedProject) return false;
      if (selectedStatus !== 'all' && o.status !== selectedStatus) return false;
      if (dateFrom) {
        const orderDate = new Date(o.created_at);
        orderDate.setHours(0, 0, 0, 0);
        const from = new Date(dateFrom);
        from.setHours(0, 0, 0, 0);
        if (orderDate < from) return false;
      }
      if (dateTo) {
        const orderDate = new Date(o.created_at);
        orderDate.setHours(23, 59, 59, 999);
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        if (orderDate > to) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.full_name.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q) ||
          o.product_name.toLowerCase().includes(q) ||
          o.address.toLowerCase().includes(q)
        );
      }
      return true;
    }).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [ordersWithIds, selectedProject, selectedStatus, dateFrom, dateTo, searchQuery]);

  function exportCSV() {
    const headers = ['#', 'Product', 'Date', 'Time', 'Full Name', 'Phone', 'Address', 'Project', 'Status'];
    const rows = filtered.map(o => {
      const d = new Date(o.created_at);
      return [
        `#${String(o.seqId).padStart(4, '0')}`,
        o.product_name,
        d.toLocaleDateString(),
        d.toLocaleTimeString(),
        o.full_name,
        o.phone,
        o.address,
        projectMap[o.project_id] || o.project_id,
        o.status,
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function clearFilters() {
    setSelectedProject('all');
    setSelectedStatus('all');
    setDateFrom(undefined);
    setDateTo(undefined);
    setSearchQuery('');
  }

  const hasFilters = selectedProject !== 'all' || selectedStatus !== 'all' || dateFrom || dateTo || searchQuery.trim();

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">
          {lang === 'ar' ? 'الطلبات' : 'Orders'}
        </h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await loadData();
              setRefreshing(false);
              toast.success(lang === 'ar' ? 'تم التحديث' : 'Orders refreshed');
            }}
          >
            <RefreshCw className={cn("h-4 w-4 mr-1", refreshing && "animate-spin")} />
            {lang === 'ar' ? 'تحديث' : 'Refresh'}
          </Button>
          <Badge variant="secondary" className="text-sm">
            {filtered.length} {lang === 'ar' ? 'طلب' : 'order(s)'}
          </Badge>
        </div>
      </div>

      {/* Filters */}
      <Card className="border-border/50">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={lang === 'ar' ? 'بحث بالاسم، الهاتف، المنتج...' : 'Search name, phone, product...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="min-w-[160px]">
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger>
                  <SelectValue placeholder={lang === 'ar' ? 'كل المشاريع' : 'All Projects'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{lang === 'ar' ? 'كل المشاريع' : 'All Projects'}</SelectItem>
                  {projects.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-[140px]">
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger>
                  <SelectValue placeholder={lang === 'ar' ? 'كل الحالات' : 'All Statuses'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{lang === 'ar' ? 'كل الحالات' : 'All Statuses'}</SelectItem>
                  {ORDER_STATUSES.map(s => (
                    <SelectItem key={s} value={s}>{lang === 'ar' ? statusLabelsAr[s] : s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-[140px] justify-start text-left font-normal", !dateFrom && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateFrom ? format(dateFrom, 'PP') : (lang === 'ar' ? 'من' : 'From')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={dateFrom} onSelect={setDateFrom} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-[140px] justify-start text-left font-normal", !dateTo && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateTo ? format(dateTo, 'PP') : (lang === 'ar' ? 'إلى' : 'To')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={dateTo} onSelect={setDateTo} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-4 w-4 mr-1" /> {lang === 'ar' ? 'مسح' : 'Clear'}
              </Button>
            )}
            {filtered.length > 0 && (
              <Button variant="outline" size="sm" onClick={exportCSV}>
                <Download className="h-4 w-4 mr-1" /> CSV
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card className="border-border/50">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Package className="h-12 w-12 text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground font-medium">
                {orders.length === 0
                  ? (lang === 'ar' ? 'لا توجد طلبات بعد' : 'No orders yet')
                  : (lang === 'ar' ? 'لا توجد نتائج' : 'No matching orders')}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {orders.length === 0
                  ? (lang === 'ar' ? 'ستظهر الطلبات هنا عندما يطلب العملاء من صفحاتك المنشورة' : 'Orders from your published landing pages will appear here')
                  : (lang === 'ar' ? 'جرب تعديل الفلاتر' : 'Try adjusting your filters')}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-muted-foreground bg-muted/30">
                    <th className="text-left py-3 px-4">#</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'المنتج' : 'Product'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'الاسم الكامل' : 'Customer'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'الهاتف' : 'Phone'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'العنوان' : 'Address'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'المشروع' : 'Project'}</th>
                    <th className="text-left py-3 px-4">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="text-left py-3 px-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => {
                    const d = new Date(o.created_at);
                    const idStr = String(o.seqId).padStart(4, '0');
                    return (
                      <tr key={o.id} className="border-b border-border/30 hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4 text-primary font-mono font-semibold text-xs">#{idStr}</td>
                        <td className="py-3 px-4 text-foreground whitespace-nowrap">
                          <div>{d.toLocaleDateString()}</div>
                          <div className="text-[11px] text-muted-foreground">{d.toLocaleTimeString()}</div>
                        </td>
                        <td className="py-3 px-4 text-foreground font-medium max-w-[180px] truncate">{o.product_name}</td>
                        <td className="py-3 px-4 text-foreground">{o.full_name}</td>
                        <td className="py-3 px-4 text-foreground whitespace-nowrap">{o.phone}</td>
                        <td className="py-3 px-4 text-foreground max-w-[200px] truncate">{o.address}</td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[10px] truncate max-w-[120px]">
                            {projectMap[o.project_id] || o.project_id.slice(0, 8)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Select value={o.status} onValueChange={(val) => updateStatus(o.id, val)}>
                            <SelectTrigger className={cn("h-7 text-xs w-[120px] border", statusColors[o.status] || '')}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ORDER_STATUSES.map(s => (
                                <SelectItem key={s} value={s}>
                                  {lang === 'ar' ? statusLabelsAr[s] : s.charAt(0).toUpperCase() + s.slice(1)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="py-3 px-4">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>{lang === 'ar' ? 'حذف الطلب' : 'Delete Order'}</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {lang === 'ar' ? 'هل أنت متأكد من حذف هذا الطلب؟ لا يمكن التراجع.' : 'Are you sure? This action cannot be undone.'}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteOrder(o.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                  {lang === 'ar' ? 'حذف' : 'Delete'}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
