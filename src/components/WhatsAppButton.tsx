import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

export function WhatsAppButton() {
  const [number, setNumber] = useState('212657426296');
  const [showText, setShowText] = useState(false);
  const [visible, setVisible] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const { lang } = useLanguage();

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['whatsapp_number', 'show_whatsapp_button'])
      .then(({ data }) => {
        if (data) {
          data.forEach((s: any) => {
            if (s.key === 'whatsapp_number') setNumber(s.value);
            if (s.key === 'show_whatsapp_button') setVisible(s.value !== 'false');
          });
        }
        setLoaded(true);
      });
  }, []);

  useEffect(() => {
    const show = () => {
      setShowText(true);
      setTimeout(() => setShowText(false), 3000);
    };
    show();
    const interval = setInterval(show, 10000);
    return () => clearInterval(interval);
  }, []);

  if (!loaded || !visible) return null;

  const message = encodeURIComponent(
    lang === 'ar'
      ? "مرحبا! أنا مهتم بخدمات صفحات الهبوط من *CreaX**"
      : "Hey! I'm interested in *CreaX** Landing Page services?"
  );

  return (
    <div className="fixed bottom-6 z-50" dir="ltr" style={{ right: '1.5rem' }}>
      {showText && (
        <a
          href={`https://wa.me/${number}?text=${message}`}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-3 bg-white text-gray-800 text-sm font-medium px-4 py-2 rounded-full shadow-lg transition-all duration-300 whitespace-nowrap"
          style={{ right: 'calc(100% - 0.25rem)' }}
          aria-label="Contact us now on WhatsApp"
        >
          {lang === 'ar' ? 'تواصل معنا الآن 💬' : 'Contact us now 💬'}
        </a>
      )}

      <a
        href={`https://wa.me/${number}?text=${message}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] shadow-lg hover:scale-110 hover:shadow-xl transition-all duration-200 active:scale-95"
        aria-label="Contact us on WhatsApp"
      >
        <img
          src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg"
          alt="WhatsApp"
          className="w-8 h-8"
        />
      </a>
    </div>
  );
}