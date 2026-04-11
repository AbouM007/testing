import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { Pencil, Eye, Mail } from 'lucide-react';

interface EmailTemplate {
  id: string;
  template_name: string;
  subject: string;
  html_content: string;
  text_content: string;
  updated_at: string;
}

const DEFAULT_TEMPLATES = [
  { template_name: 'plan-purchase', displayName: 'Plan Purchase', description: 'Sent after a user purchases a plan' },
  { template_name: 'project-ready', displayName: 'Project Ready', description: 'Sent when a project generation is complete' },
  { template_name: 'low-balance', displayName: 'Low Balance', description: 'Sent when credits drop to 10 or below' },
  { template_name: 'admin-credit-grant', displayName: 'Admin Credit Grant', description: 'Sent when admin adjusts user credits' },
];

const AdminEmails = () => {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [form, setForm] = useState({ subject: '', html_content: '', text_content: '' });

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    const { data } = await supabase
      .from('email_templates')
      .select('*')
      .order('template_name');
    setTemplates((data as unknown as EmailTemplate[]) || []);
    setLoading(false);
  };

  const getTemplate = (name: string) => templates.find(t => t.template_name === name);

  const openEdit = (templateName: string) => {
    const existing = getTemplate(templateName);
    setForm({
      subject: existing?.subject || '',
      html_content: existing?.html_content || '',
      text_content: existing?.text_content || '',
    });
    setEditing(templateName);
  };

  const saveTemplate = async () => {
    if (!editing) return;
    const existing = getTemplate(editing);

    if (existing) {
      const { error } = await supabase
        .from('email_templates')
        .update({
          subject: form.subject,
          html_content: form.html_content,
          text_content: form.text_content,
          updated_at: new Date().toISOString(),
        } as any)
        .eq('id', existing.id);
      if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    } else {
      const { error } = await supabase
        .from('email_templates')
        .insert({
          template_name: editing,
          subject: form.subject,
          html_content: form.html_content,
          text_content: form.text_content,
        } as any);
      if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    }

    toast({ title: 'Saved', description: 'Email template updated successfully' });
    setEditing(null);
    fetchTemplates();
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Email Templates"
        description="Manage automated email templates. Custom HTML overrides the default template."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {DEFAULT_TEMPLATES.map((dt) => {
          const custom = getTemplate(dt.template_name);
          return (
            <Card key={dt.template_name}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" />
                    {dt.displayName}
                  </CardTitle>
                  <div className="flex gap-1">
                    {custom?.html_content && (
                      <Button size="sm" variant="ghost" onClick={() => setPreviewing(dt.template_name)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => openEdit(dt.template_name)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{dt.description}</p>
                {custom ? (
                  <p className="text-xs text-primary mt-2">✓ Custom template active</p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-2">Using default template</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Edit: {DEFAULT_TEMPLATES.find(d => d.template_name === editing)?.displayName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Subject Line</label>
              <Input
                value={form.subject}
                onChange={(e) => setForm(f => ({ ...f, subject: e.target.value }))}
                placeholder="Leave empty to use default"
              />
            </div>
            <div>
              <label className="text-sm font-medium">HTML Content</label>
              <Textarea
                value={form.html_content}
                onChange={(e) => setForm(f => ({ ...f, html_content: e.target.value }))}
                placeholder="Paste HTML email template here. Leave empty to use default."
                className="font-mono text-xs min-h-[300px]"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Plain Text Fallback</label>
              <Textarea
                value={form.text_content}
                onChange={(e) => setForm(f => ({ ...f, text_content: e.target.value }))}
                placeholder="Plain text version (optional)"
                className="min-h-[100px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button onClick={saveTemplate}>Save Template</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewing} onOpenChange={() => setPreviewing(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Preview: {DEFAULT_TEMPLATES.find(d => d.template_name === previewing)?.displayName}</DialogTitle>
          </DialogHeader>
          <div className="border rounded-lg overflow-auto bg-white" style={{ minHeight: 400 }}>
            <iframe
              srcDoc={getTemplate(previewing || '')?.html_content || '<p style="padding:20px;color:#999">No custom HTML set</p>'}
              className="w-full h-[500px] border-0"
              title="Email Preview"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminEmails;
