import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ChevronDown, ChevronUp, RefreshCw, Loader2 } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface BlockedUser {
  id: string;
  email: string | null;
  full_name: string | null;
  generation_block_reason: string | null;
  updated_at: string;
  credits: number;
  plan: string;
}

interface GenerationFailure {
  id: string;
  project_id: string | null;
  error_summary: string;
  created_at: string;
}

export default function AdminBlockedUsers() {
  const { session } = useAuth();
  const [users, setUsers] = useState<BlockedUser[]>([]);
  const [failures, setFailures] = useState<Record<string, GenerationFailure[]>>({});
  const [loading, setLoading] = useState(true);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);

  const fetchBlockedUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, generation_block_reason, updated_at, credits, plan')
      .eq('generation_blocked', true)
      .order('updated_at', { ascending: false });

    if (error) {
      toast.error('Failed to fetch blocked users');
      console.error(error);
    } else {
      setUsers((data as any) || []);
    }
    setLoading(false);
  };

  const fetchFailures = async (userId: string) => {
    if (failures[userId]) return;
    const { data, error } = await supabase
      .from('generation_failures')
      .select('id, project_id, error_summary, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      setFailures(prev => ({ ...prev, [userId]: data }));
    }
  };

  const handleUnblock = async (userId: string) => {
    setUnblocking(userId);
    try {
      const { error } = await supabase.functions.invoke('admin-manage-user', {
        body: { action: 'unblock', userId },
      });
      if (error) throw error;
      toast.success('User unblocked successfully');
      setUsers(prev => prev.filter(u => u.id !== userId));
    } catch (err: any) {
      toast.error(err.message || 'Failed to unblock user');
    }
    setUnblocking(null);
  };

  const toggleExpand = (userId: string) => {
    if (expandedUser === userId) {
      setExpandedUser(null);
    } else {
      setExpandedUser(userId);
      fetchFailures(userId);
    }
  };

  useEffect(() => {
    fetchBlockedUsers();
  }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Blocked Users"
        description="Users blocked from generating landing pages due to repeated failures."
        onRefresh={fetchBlockedUsers}
      />

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          No blocked users. All clear! ✅
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead>Block Reason</TableHead>
                <TableHead>Blocked Since</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map(user => (
                <Collapsible key={user.id} open={expandedUser === user.id} onOpenChange={() => toggleExpand(user.id)} asChild>
                  <>
                    <TableRow className="cursor-pointer" onClick={() => toggleExpand(user.id)}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <CollapsibleTrigger asChild>
                            <button className="p-0.5">
                              {expandedUser === user.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                          </CollapsibleTrigger>
                          <div>
                            <p className="font-medium text-sm">{user.full_name || 'No name'}</p>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline">{user.plan}</Badge></TableCell>
                      <TableCell>{user.credits}</TableCell>
                      <TableCell className="max-w-[200px] truncate text-sm text-muted-foreground">{user.generation_block_reason || 'Unknown'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{new Date(user.updated_at).toLocaleDateString()}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => { e.stopPropagation(); handleUnblock(user.id); }}
                          disabled={unblocking === user.id}
                        >
                          {unblocking === user.id ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <ShieldCheck className="h-3.5 w-3.5 mr-1" />}
                          Reactivate
                        </Button>
                      </TableCell>
                    </TableRow>
                    <CollapsibleContent asChild>
                      <TableRow>
                        <TableCell colSpan={6} className="bg-muted/30 p-4">
                          <p className="text-sm font-medium mb-2">Failure History</p>
                          {!failures[user.id] ? (
                            <p className="text-xs text-muted-foreground">Loading...</p>
                          ) : failures[user.id].length === 0 ? (
                            <p className="text-xs text-muted-foreground">No failure records found.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {failures[user.id].map(f => (
                                <div key={f.id} className="flex items-center gap-3 text-xs">
                                  <span className="text-muted-foreground w-[140px] shrink-0">{new Date(f.created_at).toLocaleString()}</span>
                                  <span className="text-destructive">{f.error_summary}</span>
                                  {f.project_id && <span className="text-muted-foreground font-mono text-[10px]">{f.project_id.slice(0, 8)}</span>}
                                </div>
                              ))}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    </CollapsibleContent>
                  </>
                </Collapsible>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
