export const PLAN_NAMES = ['Starter', 'Seller', 'Growth', 'Agency'] as const;
export const PLAN_NAMES_AR = ['مبتدئ', 'بائع', 'نمو', 'وكالة'] as const;

const ARABIC_PLAN_NAMES: Record<string, string> = {
  Starter: 'مبتدئ',
  Seller: 'بائع',
  Growth: 'نمو',
  Agency: 'وكالة',
  Free: 'مجاني',
  'Test DodoPayments': 'اختبار DodoPayments',
};

const CANONICAL_PLAN_NAMES: Record<string, string> = {
  starter: 'Starter',
  tester: 'Starter',
  quickstart: 'Starter',
  seller: 'Seller',
  soloseller: 'Seller',
  growth: 'Growth',
  pro: 'Growth',
  growthmaster: 'Growth',
  agency: 'Agency',
  agencyelite: 'Agency',
  expert: 'Agency',
  free: 'Free',
  test_dodopayments: 'Test DodoPayments',
  testdodopayments: 'Test DodoPayments',
};

function normalizePlanName(name: string) {
  return name.toLowerCase().replace(/[\s_-]+/g, '');
}

export function getCanonicalPlanName(name: string) {
  return CANONICAL_PLAN_NAMES[normalizePlanName(name)] || name;
}

export function getLocalizedPlanName(name: string, lang: 'en' | 'ar') {
  const canonicalName = getCanonicalPlanName(name);
  return lang === 'ar' ? ARABIC_PLAN_NAMES[canonicalName] || canonicalName : canonicalName;
}
