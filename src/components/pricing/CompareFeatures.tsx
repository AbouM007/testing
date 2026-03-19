import { useLanguage } from '@/contexts/LanguageContext';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Check, Minus } from 'lucide-react';

const PLAN_NAMES = ['Basic', 'Solo Seller', 'Growth', 'Agency ELITE'];
const PLAN_NAMES_AR = ['أساسي', 'سولو سيلر', 'نمو', 'وكالات إيليت'];

interface FeatureRow {
  feature: string;
  feature_ar: string;
  values: (string | boolean)[];
}

const FEATURES: FeatureRow[] = [
  { feature: 'Credits / month', feature_ar: 'الاعتمادات / شهر', values: ['10', '65', '150', '450'] },
  { feature: 'Landing Pages', feature_ar: 'صفحات الهبوط', values: ['3', '14', '31', '91'] },
  { feature: 'AI Image Generation', feature_ar: 'توليد صور بالذكاء الاصطناعي', values: [true, true, true, true] },
  { feature: 'AI Image Editing', feature_ar: 'تعديل صور بالذكاء الاصطناعي', values: [false, true, true, true] },
  { feature: 'Export Formats', feature_ar: 'صيغ التصدير', values: ['WebP', 'WebP, PNG, JPEG', 'All formats', 'All formats'] },
  { feature: 'Custom Domains', feature_ar: 'نطاقات مخصصة', values: [false, false, true, true] },
  { feature: 'Priority Support', feature_ar: 'دعم ذو أولوية', values: [false, false, true, true] },
  { feature: 'Analytics', feature_ar: 'التحليلات', values: [false, 'Basic', 'Advanced', 'Advanced'] },
  { feature: 'Priority AI Queue', feature_ar: 'أولوية في طابور الذكاء الاصطناعي', values: [false, false, true, true] },
];

export function CompareFeatures() {
  const { lang, t } = useLanguage();
  const names = lang === 'ar' ? PLAN_NAMES_AR : PLAN_NAMES;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-16">
      <Accordion type="single" collapsible>
        <AccordionItem value="compare" className="border border-border/60 rounded-2xl overflow-hidden bg-card/50 backdrop-blur-sm">
          <AccordionTrigger className="px-6 py-5 hover:no-underline text-sm font-bold text-foreground">
            {lang === 'ar' ? 'مقارنة جميع المزايا' : 'Compare all features'}
          </AccordionTrigger>
          <AccordionContent className="px-0 pb-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-t border-border bg-muted/40">
                    <th className="text-left px-6 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider w-[200px]">
                      {lang === 'ar' ? 'الميزة' : 'Feature'}
                    </th>
                    {names.map((name) => (
                      <th key={name} className="text-center px-4 py-3.5 text-[11px] font-bold text-foreground uppercase tracking-wider">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {FEATURES.map((row, i) => (
                    <tr key={i} className="border-t border-border/40 hover:bg-muted/20 transition-colors">
                      <td className="px-6 py-3.5 text-foreground/80 font-medium">
                        {lang === 'ar' ? row.feature_ar : row.feature}
                      </td>
                      {row.values.map((val, vi) => (
                        <td key={vi} className="text-center px-4 py-3.5">
                          {val === true ? (
                            <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                              <Check className="w-3 h-3 text-primary" strokeWidth={3} />
                            </div>
                          ) : val === false ? (
                            <Minus className="w-4 h-4 text-muted-foreground/30 mx-auto" />
                          ) : (
                            <span className="text-foreground/70 text-xs font-medium">{val}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
