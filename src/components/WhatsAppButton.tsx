import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function WhatsAppButton() {
  const [number, setNumber] = useState('212651652855');

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'whatsapp_number')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setNumber(data.value);
      });
  }, []);

  const message = encodeURIComponent(
    "Hey! 👋 I'm interested in PageZ and would love to learn more about your landing page services."
  );

  return (
    <a
      href={`https://wa.me/${number}?text=${message}`}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-6 right-6 z-50 flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] shadow-lg hover:scale-110 hover:shadow-xl transition-all duration-200 active:scale-95"
      aria-label="Contact us on WhatsApp"
    >
      <svg viewBox="0 0 32 32" className="w-7 h-7 fill-white">
        <path d="M16.004 0h-.008C7.174 0 0 7.176 0 16c0 3.5 1.128 6.744 3.046 9.378L1.054 31.29l6.118-1.958A15.9 15.9 0 0 0 16.004 32C24.826 32 32 24.822 32 16S24.826 0 16.004 0zm9.35 22.614c-.396 1.116-1.956 2.042-3.21 2.312-.86.182-1.98.328-5.756-1.238-4.834-2.006-7.946-6.906-8.186-7.224-.232-.318-1.944-2.59-1.944-4.94s1.23-3.502 1.666-3.982c.436-.48.952-.6 1.27-.6.316 0 .632.002.908.016.292.014.684-.11 1.07.816.396.952 1.346 3.286 1.464 3.524.118.238.198.516.04.834-.158.318-.238.516-.476.794-.238.278-.5.62-.714.832-.238.238-.486.496-.208.972.278.476 1.234 2.036 2.65 3.298 1.82 1.622 3.354 2.124 3.83 2.362.476.238.754.198 1.032-.118.278-.318 1.192-1.39 1.508-1.868.318-.476.634-.396 1.07-.238.436.158 2.77 1.306 3.246 1.544.476.238.794.356.912.554.118.198.118 1.148-.278 2.264z"/>
      </svg>
    </a>
  );
}
