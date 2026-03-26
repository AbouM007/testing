import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Plus, Send, Loader2, MessageCircle, Clock, CheckCircle2, XCircle, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface Ticket {
  id: string;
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
  open: { label: 'Open', icon: Clock, color: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  in_progress: { label: 'In Progress', icon: MessageCircle, color: 'text-blue-500 bg-blue-500/10 border-blue-500/20' },
  solved: { label: 'Solved', icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' },
  closed: { label: 'Closed', icon: XCircle, color: 'text-muted-foreground bg-muted border-border' },
};

export default function HelpCenter() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [creating, setCreating] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    fetchTickets();

    const channel = supabase
      .channel('user-tickets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets', filter: `user_id=eq.${user.id}` }, () => fetchTickets())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  useEffect(() => {
    if (!selectedTicket) return;
    fetchMessages(selectedTicket.id);

    const channel = supabase
      .channel(`ticket-msgs-${selectedTicket.id}`)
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
    setTickets(data || []);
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

  const handleCreateTicket = async () => {
    if (!user || !newSubject.trim() || !newBody.trim()) return;
    setCreating(true);
    try {
      const { data: ticket, error } = await supabase
        .from('support_tickets')
        .insert({ user_id: user.id, subject: newSubject.trim() } as any)
        .select()
        .single() as any;
      if (error) throw error;

      await supabase.from('ticket_messages').insert({
        ticket_id: ticket.id,
        sender_id: user.id,
        message: newBody.trim(),
        is_admin: false,
      } as any);

      toast.success('Ticket created successfully');
      setShowNewForm(false);
      setNewSubject('');
      setNewBody('');
      fetchTickets();
      setSelectedTicket(ticket);
    } catch {
      toast.error('Failed to create ticket');
    } finally {
      setCreating(false);
    }
  };

  const handleSendMessage = async () => {
    if (!user || !selectedTicket || !newMessage.trim()) return;
    setSending(true);
    try {
      const { error } = await supabase.from('ticket_messages').insert({
        ticket_id: selectedTicket.id,
        sender_id: user.id,
        message: newMessage.trim(),
        is_admin: false,
      } as any);
      if (error) throw error;
      setNewMessage('');
    } catch {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const statusInfo = (status: string) => STATUS_CONFIG[status] || STATUS_CONFIG.open;

  // Chat view
  if (selectedTicket) {
    const si = statusInfo(selectedTicket.status);
    const StatusIcon = si.icon;
    const isClosed = selectedTicket.status === 'closed' || selectedTicket.status === 'solved';

    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <main className="flex-1 pt-24 pb-4 px-6 max-w-3xl mx-auto w-full flex flex-col">
          <button onClick={() => setSelectedTicket(null)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Tickets
          </button>

          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-xl font-bold text-foreground truncate">{selectedTicket.subject}</h2>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${si.color}`}>
              <StatusIcon className="w-3 h-3" /> {si.label}
            </span>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-3 p-4 rounded-2xl bg-card border border-border mb-3 min-h-[300px] max-h-[500px]">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
            ) : messages.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-12">No messages yet</p>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.is_admin ? 'justify-start' : 'justify-end'}`}>
                  <div className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm ${
                    msg.is_admin
                      ? 'bg-secondary text-foreground rounded-bl-md'
                      : 'bg-primary text-primary-foreground rounded-br-md'
                  }`}>
                    {msg.is_admin && <p className="text-[10px] font-bold text-primary mb-1">Support Team</p>}
                    <p className="whitespace-pre-wrap">{msg.message}</p>
                    <p className={`text-[10px] mt-1 ${msg.is_admin ? 'text-muted-foreground' : 'text-primary-foreground/70'}`}>
                      {new Date(msg.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Reply input */}
          {!isClosed ? (
            <div className="flex items-end gap-2">
              <Textarea
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                placeholder="Type your message..."
                className="min-h-[44px] max-h-[120px] resize-none"
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
              />
              <Button onClick={handleSendMessage} disabled={sending || !newMessage.trim()} size="icon" className="shrink-0 h-11 w-11">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          ) : (
            <p className="text-center text-sm text-muted-foreground py-3">This ticket is {selectedTicket.status}.</p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <main className="flex-1 pt-24 pb-16 px-6 max-w-3xl mx-auto w-full">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black text-foreground tracking-tight">Help Center</h1>
            <p className="text-muted-foreground">Need help? Create a support ticket</p>
          </div>
          <Button onClick={() => setShowNewForm(true)} className="gap-2">
            <Plus className="w-4 h-4" /> New Ticket
          </Button>
        </div>

        {/* New ticket form */}
        {showNewForm && (
          <div className="p-6 rounded-2xl bg-card border border-border mb-6 space-y-4">
            <h2 className="font-bold text-foreground">Create New Ticket</h2>
            <div className="space-y-2">
              <Input
                value={newSubject}
                onChange={e => setNewSubject(e.target.value)}
                placeholder="Subject — briefly describe your issue"
              />
            </div>
            <div className="space-y-2">
              <Textarea
                value={newBody}
                onChange={e => setNewBody(e.target.value)}
                placeholder="Describe your issue in detail..."
                className="min-h-[100px]"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={handleCreateTicket} disabled={creating || !newSubject.trim() || !newBody.trim()} className="gap-2">
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {creating ? 'Creating...' : 'Submit Ticket'}
              </Button>
              <Button variant="outline" onClick={() => { setShowNewForm(false); setNewSubject(''); setNewBody(''); }}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Tickets list */}
        {loading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
              <MessageCircle className="w-7 h-7 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">No tickets yet</h3>
            <p className="text-muted-foreground text-sm mb-4">Create a ticket if you need help</p>
          </div>
        ) : (
          <div className="space-y-2">
            {tickets.map(ticket => {
              const si = statusInfo(ticket.status);
              const StatusIcon = si.icon;
              return (
                <button
                  key={ticket.id}
                  onClick={() => setSelectedTicket(ticket)}
                  className="w-full flex items-center gap-4 p-4 rounded-2xl bg-card border border-border hover:border-primary/30 transition-all text-left group"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${si.color}`}>
                    <StatusIcon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground truncate">{ticket.subject}</p>
                    <p className="text-xs text-muted-foreground">{new Date(ticket.created_at).toLocaleDateString()}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
