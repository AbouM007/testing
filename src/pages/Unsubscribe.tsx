import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

const Unsubscribe = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'loading' | 'valid' | 'already' | 'invalid' | 'success' | 'error'>('loading');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) { setStatus('invalid'); return; }

    const validate = async () => {
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/handle-email-unsubscribe?token=${token}`;
        const resp = await fetch(url, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } });
        const data = await resp.json();
        if (!resp.ok) { setStatus('invalid'); return; }
        if (data.valid === false && data.reason === 'already_unsubscribed') { setStatus('already'); return; }
        setStatus('valid');
      } catch { setStatus('error'); }
    };
    validate();
  }, [token]);

  const handleUnsubscribe = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('handle-email-unsubscribe', { body: { token } });
      if (error) { setStatus('error'); return; }
      if (data?.success) setStatus('success');
      else if (data?.reason === 'already_unsubscribed') setStatus('already');
      else setStatus('error');
    } catch { setStatus('error'); }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border rounded-xl p-8 text-center shadow-sm">
        {status === 'loading' && <p className="text-muted-foreground">Validating...</p>}
        {status === 'invalid' && (
          <>
            <h1 className="text-xl font-bold text-foreground mb-2">Invalid Link</h1>
            <p className="text-muted-foreground">This unsubscribe link is invalid or has expired.</p>
          </>
        )}
        {status === 'already' && (
          <>
            <h1 className="text-xl font-bold text-foreground mb-2">Already Unsubscribed</h1>
            <p className="text-muted-foreground">You've already unsubscribed from these emails.</p>
          </>
        )}
        {status === 'valid' && (
          <>
            <h1 className="text-xl font-bold text-foreground mb-2">Unsubscribe</h1>
            <p className="text-muted-foreground mb-6">Click the button below to unsubscribe from non-essential emails.</p>
            <button
              onClick={handleUnsubscribe}
              disabled={submitting}
              className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-medium hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Processing...' : 'Confirm Unsubscribe'}
            </button>
          </>
        )}
        {status === 'success' && (
          <>
            <h1 className="text-xl font-bold text-foreground mb-2">Unsubscribed ✓</h1>
            <p className="text-muted-foreground">You've been successfully unsubscribed. You'll still receive critical account emails.</p>
          </>
        )}
        {status === 'error' && (
          <>
            <h1 className="text-xl font-bold text-foreground mb-2">Something went wrong</h1>
            <p className="text-muted-foreground">Please try again later or contact support.</p>
          </>
        )}
      </div>
    </div>
  );
};

export default Unsubscribe;
