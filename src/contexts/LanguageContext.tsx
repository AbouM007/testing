import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

type Lang = 'en' | 'ar';

interface LanguageContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
  isRTL: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const translations: Record<Lang, Record<string, string>> = {
  en: {
    // Navbar
    'nav.home': 'Home',
    'nav.projects': 'Projects',
    'nav.new': 'New',
    'nav.admin': 'Admin',
    'nav.signOut': 'Sign out',
    'nav.signIn': 'Sign In',

    // Dashboard
    'dashboard.creditsBalance': 'Credits Balance',
    'dashboard.topUp': 'Top Up',
    'dashboard.projects': 'Projects',
    'dashboard.landingPagesGenerated': 'landing pages generated',
    'dashboard.newProject': 'New Project',
    'dashboard.searchProjects': 'Search projects...',
    'dashboard.noProjectsYet': 'No projects yet',
    'dashboard.getStarted': 'Get started by creating your first landing page.',
    'dashboard.createProject': 'Create a Project',

    // Landing / Home
    'landing.badge': 'AI-Driven Landing Page Factory',
    'landing.heroTitle1': 'Cinematic landing pages, ',
    'landing.heroTitle2': 'generated in seconds',
    'landing.heroDesc': 'Input 5 data points about your product. PageZ generates a high-converting, visually seamless vertical story — ready for TikTok, Instagram, and beyond.',
    'landing.createFirst': 'Create Your First Page',
    'landing.viewProjects': 'View Projects',
    'landing.generationTime': 'Generation time',
    'landing.cinematicBlocks': 'Cinematic blocks',
    'landing.languages': 'Languages',
    'landing.products': 'Products',
    'landing.showcaseBadge': 'Real Examples — Generated in Under 60 Seconds',
    'landing.showcaseTitle1': 'From product link to ',
    'landing.showcaseTitle2': 'cinematic story',
    'landing.showcaseDesc': 'Each of these landing pages was created by PageZ in less than 60 seconds. No design skills. No templates. Just AI magic.',
    'landing.stylesAvailable': '3 styles available',
    'landing.stylesList': 'Basic · Detailed · Simple',
    'landing.generatedIn': 'Generated in <60 seconds',
    'landing.featuresTitle': 'Everything you need to dominate your market',
    'landing.featuresDesc': 'PageZ combines AI copywriting, image generation, and a cinematic design system into one seamless workflow.',
    'landing.feat1Title': 'AI-Powered Copy',
    'landing.feat1Desc': 'PAS framework copy auto-localized to your target market',
    'landing.feat2Title': 'Style Seed System',
    'landing.feat2Desc': 'Every project gets a unique visual DNA for consistent images',
    'landing.feat3Title': '12+ Languages',
    'landing.feat3Desc': 'Generate landing pages for any market, any language',
    'landing.feat4Title': 'Export Ready',
    'landing.feat4Desc': 'Publish instantly or download high-res images',
    'landing.howItWorks': 'How it works',
    'landing.step1Title': 'Paste your product link',
    'landing.step1Desc': 'We auto-fetch product name, description, and images.',
    'landing.step2Title': 'Choose style & language',
    'landing.step2Desc': 'Pick a brand color, LP type, and target language.',
    'landing.step3Title': 'Get your landing page',
    'landing.step3Desc': '10 cinematic blocks generated in under 60 seconds.',
    'landing.ctaTitle': 'Ready to build your first cinematic story?',
    'landing.ctaDesc': 'No design skills required. No templates. Just results.',
    'landing.ctaButton': 'Start Building — It\'s Free',

    // Pricing
    'pricing.title': 'Choose Your Plan',
    'pricing.desc': '5 credits = 1 landing page. Each AI edit costs 1 credit.',
    'pricing.currentBalance': 'Current balance:',
    'pricing.credits': 'credits',
    'pricing.perLp': 'MAD per landing page',
    'pricing.buyWhatsApp': 'Buy via WhatsApp',
    'pricing.mostPopular': 'MOST POPULAR',
    'pricing.footer': 'After payment confirmation via WhatsApp, credits will be added to your account within minutes. All payments are in Moroccan Dirham (MAD).',

    // Auth
    'auth.welcomeBack': 'Welcome back',
    'auth.createAccount': 'Create your account',
    'auth.signInAccount': 'Sign in to your account',
    'auth.startGenerating': 'Start generating landing pages',
    'auth.google': 'Continue with Google',
    'auth.or': 'or',
    'auth.fullName': 'Full name',
    'auth.email': 'Email address',
    'auth.password': 'Password',
    'auth.signIn': 'Sign In',
    'auth.createBtn': 'Create Account',
    'auth.noAccount': "Don't have an account?",
    'auth.haveAccount': 'Already have an account?',
    'auth.signUp': 'Sign up',
    'auth.signInLink': 'Sign in',
    'auth.accountCreated': 'Account created! You are now signed in.',

    // NewProject
    'new.badge': 'New Project',
    'new.title': 'Tell us about your product',
    'new.desc': 'Fill in the details below. The preview updates live as you type.',
    'new.livePreview': 'Live Preview',

    // ProjectCard
    'card.view': 'View',
    'card.save': 'Save',
    'card.edit': 'Edit',
    'card.publish': 'Publish',
    'card.live': 'Live',
    'card.trackingPixels': 'Tracking Pixels',
    'card.checkOrders': 'Check Orders',
    'card.exportOrders': 'Export Orders (CSV)',
    'card.deleteProject': 'Delete Project',
    'card.publishProToast': 'Publish is available on Pro plan and above. Upgrade to unlock!',
    'card.trackingTeamToast': 'Tracking Pixels (Team+)',
    'card.ordersProToast': 'Orders (Pro+)',
  },
  ar: {
    // Navbar
    'nav.home': 'الرئيسية',
    'nav.projects': 'المشاريع',
    'nav.new': 'جديد',
    'nav.admin': 'الإدارة',
    'nav.signOut': 'تسجيل الخروج',
    'nav.signIn': 'تسجيل الدخول',

    // Dashboard
    'dashboard.creditsBalance': 'رصيد الاعتمادات',
    'dashboard.topUp': 'شحن الرصيد',
    'dashboard.projects': 'المشاريع',
    'dashboard.landingPagesGenerated': 'صفحات هبوط تم إنشاؤها',
    'dashboard.newProject': 'مشروع جديد',
    'dashboard.searchProjects': 'ابحث في المشاريع...',
    'dashboard.noProjectsYet': 'لا توجد مشاريع بعد',
    'dashboard.getStarted': 'ابدأ بإنشاء أول صفحة هبوط خاصة بك.',
    'dashboard.createProject': 'إنشاء مشروع',

    // Landing / Home
    'landing.badge': 'مصنع صفحات الهبوط بالذكاء الاصطناعي',
    'landing.heroTitle1': 'صفحات هبوط سينمائية، ',
    'landing.heroTitle2': 'تُنشأ في ثوانٍ',
    'landing.heroDesc': 'أدخل 5 معلومات عن منتجك. PageZ ينشئ قصة بصرية متسقة وعالية التحويل — جاهزة لـ TikTok وInstagram وأكثر.',
    'landing.createFirst': 'أنشئ صفحتك الأولى',
    'landing.viewProjects': 'عرض المشاريع',
    'landing.generationTime': 'وقت الإنشاء',
    'landing.cinematicBlocks': 'بلوكات سينمائية',
    'landing.languages': 'لغات',
    'landing.products': 'منتجات',
    'landing.showcaseBadge': 'أمثلة حقيقية — تم إنشاؤها في أقل من 60 ثانية',
    'landing.showcaseTitle1': 'من رابط المنتج إلى ',
    'landing.showcaseTitle2': 'قصة سينمائية',
    'landing.showcaseDesc': 'كل صفحة هبوط من هذه تم إنشاؤها بواسطة PageZ في أقل من 60 ثانية. بدون مهارات تصميم. بدون قوالب. فقط سحر الذكاء الاصطناعي.',
    'landing.stylesAvailable': '3 أنماط متاحة',
    'landing.stylesList': 'بسيط · مفصّل · عادي',
    'landing.generatedIn': 'تم الإنشاء في أقل من 60 ثانية',
    'landing.featuresTitle': 'كل ما تحتاجه للسيطرة على سوقك',
    'landing.featuresDesc': 'PageZ يجمع بين كتابة النصوص بالذكاء الاصطناعي وتوليد الصور ونظام تصميم سينمائي في سير عمل واحد.',
    'landing.feat1Title': 'نصوص بالذكاء الاصطناعي',
    'landing.feat1Desc': 'نصوص بإطار PAS مترجمة تلقائيًا لسوقك المستهدف',
    'landing.feat2Title': 'نظام البصمة البصرية',
    'landing.feat2Desc': 'كل مشروع يحصل على هوية بصرية فريدة لصور متسقة',
    'landing.feat3Title': '+12 لغة',
    'landing.feat3Desc': 'أنشئ صفحات هبوط لأي سوق بأي لغة',
    'landing.feat4Title': 'جاهز للتصدير',
    'landing.feat4Desc': 'انشر فورًا أو حمّل صورًا عالية الدقة',
    'landing.howItWorks': 'كيف يعمل',
    'landing.step1Title': 'الصق رابط المنتج',
    'landing.step1Desc': 'نجلب تلقائيًا اسم المنتج والوصف والصور.',
    'landing.step2Title': 'اختر النمط واللغة',
    'landing.step2Desc': 'اختر لون العلامة التجارية ونوع الصفحة واللغة المستهدفة.',
    'landing.step3Title': 'احصل على صفحة الهبوط',
    'landing.step3Desc': '10 بلوكات سينمائية تُنشأ في أقل من 60 ثانية.',
    'landing.ctaTitle': 'مستعد لبناء أول قصة سينمائية لك؟',
    'landing.ctaDesc': 'لا تحتاج مهارات تصميم. لا قوالب. فقط نتائج.',
    'landing.ctaButton': 'ابدأ البناء — مجانًا',

    // Pricing
    'pricing.title': 'اختر خطتك',
    'pricing.desc': '5 اعتمادات = صفحة هبوط واحدة. كل تعديل بالذكاء الاصطناعي يكلف اعتماد واحد.',
    'pricing.currentBalance': 'الرصيد الحالي:',
    'pricing.credits': 'اعتمادات',
    'pricing.perLp': 'درهم لكل صفحة هبوط',
    'pricing.buyWhatsApp': 'اشترِ عبر واتساب',
    'pricing.mostPopular': 'الأكثر شيوعاً',
    'pricing.footer': 'بعد تأكيد الدفع عبر واتساب، سيتم إضافة الاعتمادات لحسابك خلال دقائق. جميع المدفوعات بالدرهم المغربي.',

    // Auth
    'auth.welcomeBack': 'مرحبًا مجددًا',
    'auth.createAccount': 'إنشاء حساب جديد',
    'auth.signInAccount': 'سجل الدخول لحسابك',
    'auth.startGenerating': 'ابدأ بإنشاء صفحات الهبوط',
    'auth.google': 'المتابعة مع Google',
    'auth.or': 'أو',
    'auth.fullName': 'الاسم الكامل',
    'auth.email': 'البريد الإلكتروني',
    'auth.password': 'كلمة المرور',
    'auth.signIn': 'تسجيل الدخول',
    'auth.createBtn': 'إنشاء حساب',
    'auth.noAccount': 'ليس لديك حساب؟',
    'auth.haveAccount': 'لديك حساب بالفعل؟',
    'auth.signUp': 'سجّل',
    'auth.signInLink': 'سجل الدخول',
    'auth.accountCreated': 'تم إنشاء الحساب! أنت مسجل الدخول الآن.',

    // NewProject
    'new.badge': 'مشروع جديد',
    'new.title': 'أخبرنا عن منتجك',
    'new.desc': 'املأ التفاصيل أدناه. المعاينة تتحدث مباشرة أثناء الكتابة.',
    'new.livePreview': 'معاينة مباشرة',

    // ProjectCard
    'card.view': 'عرض',
    'card.save': 'حفظ',
    'card.edit': 'تعديل',
    'card.publish': 'نشر',
    'card.live': 'مباشر',
    'card.trackingPixels': 'بكسلات التتبع',
    'card.checkOrders': 'عرض الطلبات',
    'card.exportOrders': 'تصدير الطلبات (CSV)',
    'card.deleteProject': 'حذف المشروع',
    'card.publishProToast': 'النشر متاح في خطة Pro وما فوق. قم بالترقية!',
    'card.trackingTeamToast': 'بكسلات التتبع (Team+)',
    'card.ordersProToast': 'الطلبات (Pro+)',
  },
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('app-lang');
    return (saved === 'ar' ? 'ar' : 'en') as Lang;
  });

  useEffect(() => {
    localStorage.setItem('app-lang', lang);
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  const t = (key: string): string => {
    return translations[lang][key] || translations['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, isRTL: lang === 'ar' }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
