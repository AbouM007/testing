import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Check, Minus } from 'lucide-react';
import { PLAN_NAMES, PLAN_NAMES_AR } from './plan-labels';
import { FAIR_USAGE_TABLE } from '@/lib/project-costs';

interface FeatureRow {
  feature: string;
  feature_ar: string;
  values: (string | boolean)[];
}

const FEATURES_CREDITS: FeatureRow[] = [
  { feature: 'Credits / month', feature_ar: 'الاعتمادات / شهر', values: ['10', '65', '150', '450'] },
  { feature: 'Cost per LP (from)', feature_ar: 'تكلفة كل صفحة (من)', values: ['5 credits', '5 credits', '5 credits', '5 credits'] },
  { feature: 'All LP Types', feature_ar: 'جميع أنواع الصفحات', values: [true, true, true, true] },
  { feature: 'AI Image Generation', feature_ar: 'توليد صور بالذكاء الاصطناعي', values: [true, true, true, true] },
  { feature: 'AI Image Editing', feature_ar: 'تعديل صور بالذكاء الاصطناعي', values: ['1 credit', '1 credit', '1 credit', '1 credit'] },
  { feature: 'Export Formats', feature_ar: 'صيغ التصدير', values: ['All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)'] },
  { feature: 'One-click Publishing', feature_ar: 'نشر بنقرة واحدة', values: [true, true, true, true] },
  { feature: 'FB / TikTok / Snap Pixels', feature_ar: 'بيكسلات FB / TikTok / Snap', values: [true, true, true, true] },
  { feature: 'Order Management & CSV', feature_ar: 'إدارة الطلبات و CSV', values: [true, true, true, true] },
  { feature: 'Priority AI Queue', feature_ar: 'أولوية في طابور الذكاء الاصطناعي', values: [false, false, '1.5×', 'VIP — Fastest'] },
  { feature: 'Support', feature_ar: 'الدعم', values: ['Standard', 'Standard', 'Premium', 'Dedicated'] },
];

const FEATURES_PROJECTS: FeatureRow[] = [
  { feature: 'Projects / month', feature_ar: 'المشاريع / شهر', values: ['3', '15', '30', '80'] },
  { feature: 'All LP Types', feature_ar: 'جميع أنواع الصفحات', values: [true, true, true, true] },
  { feature: 'AI Image Generation', feature_ar: 'توليد صور بالذكاء الاصطناعي', values: [true, true, true, true] },
  { feature: 'AI Image Editing', feature_ar: 'تعديل صور بالذكاء الاصطناعي', values: ['1 project', '1 project', '1 project', '1 project'] },
  { feature: 'Video Ads', feature_ar: 'فيديوهات إعلانية', values: [true, true, true, true] },
  { feature: 'Export Formats', feature_ar: 'صيغ التصدير', values: ['All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)', 'All (WebP, PNG, JPEG)'] },
  { feature: 'One-click Publishing', feature_ar: 'نشر بنقرة واحدة', values: [true, true, true, true] },
  { feature: 'FB / TikTok / Snap Pixels', feature_ar: 'بيكسلات FB / TikTok / Snap', values: [true, true, true, true] },
  { feature: 'Order Management & CSV', feature_ar: 'إدارة الطلبات و CSV', values: [true, true, true, true] },
  { feature: 'Priority AI Queue', feature_ar: 'أولوية في طابور الذكاء الاصطناعي', values: [false, false, '1.5×', 'VIP — Fastest'] },
  { feature: 'Support', feature_ar: 'الدعم', values: ['Standard', 'Standard', 'Premium', 'Dedicated'] },
];

export function CompareFeatures() {
  const { lang, t } = useLanguage();
  const { profile } = useAuth();
  const names = lang === 'ar' ? PLAN_NAMES_AR : PLAN_NAMES;
  const isCreditsUser = profile?.pricing_model === 'credits';
  const FEATURES = isCreditsUser ? FEATURES_CREDITS : FEATURES_PROJECTS;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-16 space-y-8">
      {/* Fair Usage Table — only for projects model */}
      {!isCreditsUser && (
        <div className="rounded-2xl border border-border/60 bg-card/50 backdrop-blur-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-border/40">
            <h3 className="text-sm font-bold text-foreground">
              {lang === 'ar' ? '📋 جدول الاستخدام العادل' : '📋 Fair Usage Table'}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {lang === 'ar'
                ? 'كل نوع مشروع يكلف عدداً مختلفاً من المشاريع حسب التعقيد.'
                : 'Each project type costs a different number of projects based on complexity.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40">
                  <th className="text-left px-6 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {lang === 'ar' ? 'نوع المشروع' : 'Project Type'}
                  </th>
                  <th className="text-center px-6 py-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {lang === 'ar' ? 'التكلفة' : 'Cost'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {FAIR_USAGE_TABLE.map((row, i) => (
                  <tr key={i} className="border-t border-border/40 hover:bg-muted/20 transition-colors">
                    <td className="px-6 py-3 text-foreground/80 font-medium">
                      {lang === 'ar' ? row.type_ar : row.type}
                    </td>
                    <td className="text-center px-6 py-3">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                        {row.cost} {row.cost === 1
                          ? (lang === 'ar' ? 'مشروع' : 'project')
                          : (lang === 'ar' ? 'مشاريع' : 'projects')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Feature comparison accordion */}
      <Accordion type="single" collapsible>
        <AccordionItem value="compare" className="border border-border/60 rounded-2xl overflow-hidden bg-card/50 backdrop-blur-sm">
          <AccordionTrigger className="px-6 py-5 hover:no-underline text-sm font-bold text-foreground">
            {t('pricing.compareAll')}
          </AccordionTrigger>
          <AccordionContent className="px-0 pb-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-t border-border bg-muted/40">
                    <th className="text-left px-6 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider w-[200px]">
                      {t('pricing.feature')}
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
