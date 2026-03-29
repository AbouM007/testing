import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';

export function Footer() {
  const { lang } = useLanguage();

  return (
    <footer className="w-full border-t border-border/50 bg-background/80 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="text-center sm:text-left">
          <p>© {new Date().getFullYear()} CreaX — {lang === 'ar' ? 'خدمة مقدمة من' : 'A service by'} <span className="font-semibold text-foreground">SOLUTIONS AGENCY LLC</span></p>
          <p className="text-[10px] text-muted-foreground/70 mt-0.5">4979 DURSTON RD, BOZEMAN, MT 59718</p>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/terms" className="hover:text-foreground transition-colors">
            {lang === 'ar' ? 'شروط الخدمة' : 'Terms of Service'}
          </Link>
          <span className="text-border">•</span>
          <Link to="/privacy" className="hover:text-foreground transition-colors">
            {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </Link>
          <span className="text-border">•</span>
          <Link to="/refund-policy" className="hover:text-foreground transition-colors">
            {lang === 'ar' ? 'سياسة الاسترداد' : 'Refund Policy'}
          </Link>
          <span className="text-border">•</span>
          <Link to="/about" className="hover:text-foreground transition-colors">
            {lang === 'ar' ? 'من نحن' : 'About Us'}
          </Link>
        </div>
      </div>
    </footer>
  );
}
