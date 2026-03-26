import { useState, useEffect, useRef } from 'react';
import { MessageCircle, Clock, CheckCircle2, XCircle, ArrowLeft, Send, Loader2, User } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Ticket {
  id: string;
  user_id: string;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface TicketMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  message: string;
  is_admin: boolean;
  created_at: string;
}

const STATUS_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  open: { label: 'Open', icon: Clock, color: 'text-amber-500 bg-amber-500/10' },
  in_progress: { label: 'In Progress', icon: MessageCircle, color: 'text-blue-500 bg-blue-500/10' },
  solved: { label: 'Solved', icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-500/10' },
  closed: { label: 'Closed', icon: XCircle, color: 'text-muted-foreground bg-muted' },
};

export default function AdminTickets() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [userEmails, setUserEmails] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchTickets();
    const channel = supabase
      .channel('admin-tickets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () => fetchTickets())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!selectedTicket) return;
    fetchMessages(selectedTicket.id);
    const channel = supabase
      .channel(`admin-ticket-msgs-${selectedTicket.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_messages', filter: `ticket_id=eq.${selectedTicket.id}` }, (payload) => {
        setMessages(prev => [...prev, payload.new as TicketMessage]);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedTicket?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchTickets = async () => {
    const { data } = await supabase
      .from('support_tickets')
      .select('*')
      .order('updated_at', { ascending: false }) as any;
    const ticketList = (data || []) as Ticket[];
    setTickets(ticketList);

    // Fetch user emails
    const userIds = [...new Set(ticketList.map(t => t.user_id))];
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', userIds);
      const emailMap: Record<string, string> = {};
      (profiles || []).forEach((p: any) => {
        emailMap[p.id] = p.email || p.full_name || 'Unknown';
      });
      setUserEmails(emailMap);
    }
    setLoading(false);
  };

  const fetchMessages = async (ticketId: string) => {
    setLoadingMessages(true);
    const { data } = await supabase
      .from('ticket_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true }) as any;
    setMessages(data || []);
    setLoadingMessages(false);
  };

  const handleSendMessage = async () => {
    if (!user || !selectedTicket || !newMessage.trim()) return;
    setSending(true);
    try {
      const { error } = await supabase.from('ticket_messages').insert({
        ticket_id: selectedTicket.id,
        sender_id: user.id,
        message: newMessage.trim(),
        is_admin: true,
      } as any);
      if (error) throw error;
      setNewMessage('');

      // Auto-update status to in_progress if still open
      if (selectedTicket.status === 'open') {
        await supabase.from('support_tickets').update({ status: 'in_progress', updated_at: new Date().toISOString() } as any).eq('id', selectedTicket.id);
        setSelectedTicket(prev => prev ? { ...prev, status: 'in_progress' } : null);
      }
    } catch {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (ticketId: string, newStatus: string) => {
    try {
      await supabase.from('support_tickets').update({ status: newStatus, updated_at: new Date().toISOString() } as any).eq('id', ticketId);
      setSelectedTicket(prev => prev ? { ...prev, status: newStatus } : null);
      toast.success(`Ticket marked as ${newStatus}`);
      fetchTickets();
    } catch {
      toast.error('Failed to update status');
    }
  };

  const filtered = filterStatus === 'all' ? tickets : tickets.filter(t => t.status === filterStatus);

  // Chat view
  if (selectedTicket) {
    const si = STATUS_CONFIG[selectedTicket.status] || STATUS_CONFIG.open;

    return (
      <div className="space-y-4">
        <button onClick={() => setSelectedTicket(null)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Tickets
        </button>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-xl font-bold text-foreground">{selectedTicket.subject}</h2>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <User className="w-3 h-3" /> {userEmails[selectedTicket.user_id] || 'Unknown'}
            </p>
          </div>
          <Select value={selectedTicket.status} onValueChange={(val) => handleStatusChange(selectedTicket.id, val)}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="solved">Solved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Messages */}
        <div className="overflow-y-auto space-y-3 p-4 rounded-2xl bg-card border border-border min-h-[300px] max-h-[450px]">
          {loadingMessages ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
          ) : messages.map(msg => (
            <div key={msg.id} className={`flex ${msg.is_admin ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm ${
                msg.is_admin
                  ? 'bg-primary text-primary-foreground rounded-br-md'
                  : 'bg-secondary text-foreground rounded-bl-md'
              }`}>
                {!msg.is_admin && <p className="text-[10px] font-bold text-muted-foreground mb-1">{userEmails[msg.sender_id] || 'User'}</p>}
                {msg.is_admin && <p className={`text-[10px] font-bold mb-1 text-primary-foreground/70`}>You (Admin)</p>}
                <p className="whitespace-pre-wrap">{msg.message}</p>
                <p className={`text-[10px] mt-1 ${msg.is_admin ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                  {new Date(msg.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Reply */}
        <div className="flex items-end gap-2">
          <Textarea
            value={newMessage}
            onChange={e => setNewMessage(e.target.value)}
            placeholder="Type your reply..."
            className="min-h-[44px] max-h-[120px] resize-none"
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
          />
          <Button onClick={handleSendMessage} disabled={sending || !newMessage.trim()} size="icon" className="shrink-0 h-11 w-11">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Support Tickets" description="Manage user support tickets" />

      <div className="flex items-center gap-3">
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Tickets</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="solved">Solved</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">{filtered.length} ticket{filtered.length !== 1 ? 's' : ''}</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">No tickets found</div>
      ) : (
        <div className="space-y-2">
          {filtered.map(ticket => {
            const si = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open;
            const StatusIcon = si.icon;
            return (
              <button
                key={ticket.id}
                onClick={() => setSelectedTicket(ticket)}
                className="w-full flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/30 transition-all text-left"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${si.color}`}>
                  <StatusIcon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-foreground truncate">{ticket.subject}</p>
                  <p className="text-xs text-muted-foreground">{userEmails[ticket.user_id] || 'Unknown'} · {new Date(ticket.created_at).toLocaleDateString()}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-[10px] font-semibold ${si.color}`}>{si.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
