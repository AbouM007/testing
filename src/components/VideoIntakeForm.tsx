import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ProductReviewDialog } from './ProductReviewDialog';
import { motion, AnimatePresence } from 'framer-motion';
import {
  VideoIntakeFormData, PresenterGender, AgeRange,
  AGE_RANGES, getVideoAdCreditCost, VideoScript,
} from '@/types/project';
import { COUNTRY_DATA } from '@/lib/country-data';
import {
  ArrowRight, ArrowLeft, Sparkles, Globe, Link2, Loader2, CheckCircle2, X,
  ImagePlus, ChevronDown, Settings2, User, Clock, Pencil, Languages,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { getVideoProjectCost } from '@/lib/project-costs';
import { FolderKanban, Zap } from 'lucide-react';


/* ── Country → available dialects/languages ──────────────────────────── */
// Each country gets its local dialects + English is always available
const COUNTRY_DIALECTS: Record<string, { label: string; value: string }[]> = {
  // Arabic-speaking
  'Morocco':       [{ label: 'الدارجة المغربية (Darija)', value: 'Moroccan Darija' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Moroccan French' }],
  'Algeria':       [{ label: 'الدارجة الجزائرية', value: 'Algerian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Algerian French' }],
  'Tunisia':       [{ label: 'الدارجة التونسية', value: 'Tunisian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Tunisian French' }],
  'Egypt':         [{ label: 'مصري (Egyptian Arabic)', value: 'Egyptian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Saudi Arabia':  [{ label: 'لهجة خليجية سعودية', value: 'Saudi Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'UAE':           [{ label: 'لهجة خليجية إماراتية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Qatar':         [{ label: 'لهجة خليجية قطرية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Kuwait':        [{ label: 'لهجة خليجية كويتية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Bahrain':       [{ label: 'لهجة خليجية بحرينية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Oman':          [{ label: 'لهجة خليجية عُمانية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Jordan':        [{ label: 'لهجة شامية أردنية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Lebanon':       [{ label: 'لهجة لبنانية', value: 'Levantine Arabic' }, { label: 'Français', value: 'Lebanese French' }],
  'Syria':         [{ label: 'لهجة شامية سورية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Palestine':     [{ label: 'لهجة فلسطينية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Iraq':          [{ label: 'لهجة عراقية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Libya':         [{ label: 'لهجة ليبية', value: 'Libyan Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Sudan':         [{ label: 'لهجة سودانية', value: 'Sudanese Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  // English-speaking
  'United States': [{ label: 'American English', value: 'American English' }],
  'United Kingdom': [{ label: 'British English', value: 'British English' }],
  'Canada':        [{ label: 'Canadian English', value: 'Canadian English' }, { label: 'Français Canadien', value: 'Canadian French' }],
  'Australia':     [{ label: 'Australian English', value: 'Australian English' }],
  'New Zealand':   [{ label: 'New Zealand English', value: 'New Zealand English' }],
  'Ireland':       [{ label: 'Irish English', value: 'Irish English' }],
  'South Africa':  [{ label: 'South African English', value: 'South African English' }],
  'Nigeria':       [{ label: 'Nigerian English', value: 'Nigerian English' }],
  'Ghana':         [{ label: 'Ghanaian English', value: 'Ghanaian English' }],
  'Kenya':         [{ label: 'Kenyan English', value: 'Kenyan English' }],
  'India':         [{ label: 'Indian English', value: 'Indian English' }, { label: 'हिन्दी (Hindi)', value: 'Hindi' }],
  'Pakistan':      [{ label: 'Pakistani English', value: 'Pakistani English' }, { label: 'اردو (Urdu)', value: 'Urdu' }],
  'Philippines':   [{ label: 'Filipino English', value: 'Filipino English' }],
  'Singapore':     [{ label: 'Singaporean English', value: 'Singaporean English' }],
  'Jamaica':       [{ label: 'Jamaican English', value: 'Jamaican English' }],
  // French-speaking
  'France':        [{ label: 'Français Métropolitain', value: 'Metropolitan French' }],
  'Belgium':       [{ label: 'Français Belge', value: 'Belgian French' }, { label: 'Nederlands', value: 'Dutch' }],
  'Switzerland':   [{ label: 'Français Suisse', value: 'Swiss French' }, { label: 'Deutsch', value: 'Swiss German' }],
  'Senegal':       [{ label: 'Français Sénégalais', value: 'Senegalese French' }],
  'Ivory Coast':   [{ label: 'Français Ivoirien', value: 'Ivorian French' }],
  'Cameroon':      [{ label: 'Français Camerounais', value: 'Cameroonian French' }],
  'Congo (DRC)':   [{ label: 'Français Congolais', value: 'Congolese French' }],
  'Congo (Republic)': [{ label: 'Français Congolais', value: 'Congolese French' }],
  'Mali':          [{ label: 'Français Malien', value: 'Malian French' }],
  'Burkina Faso':  [{ label: 'Français Burkinabé', value: 'Burkinabé French' }],
  'Niger':         [{ label: 'Français Nigérien', value: 'Nigerien French' }],
  'Guinea':        [{ label: 'Français Guinéen', value: 'Guinean French' }],
  'Haiti':         [{ label: 'Français Haïtien', value: 'Haitian French' }],
  'Madagascar':    [{ label: 'Français Malgache', value: 'Malagasy French' }],
  // Spanish-speaking
  'Spain':         [{ label: 'Español Castellano', value: 'Castilian Spanish' }],
  'Mexico':        [{ label: 'Español Mexicano', value: 'Mexican Spanish' }],
  'Colombia':      [{ label: 'Español Colombiano', value: 'Colombian Spanish' }],
  'Argentina':     [{ label: 'Español Argentino', value: 'Argentine Spanish' }],
  'Chile':         [{ label: 'Español Chileno', value: 'Chilean Spanish' }],
  'Peru':          [{ label: 'Español Peruano', value: 'Peruvian Spanish' }],
  'Venezuela':     [{ label: 'Español Venezolano', value: 'Venezuelan Spanish' }],
  'Ecuador':       [{ label: 'Español Ecuatoriano', value: 'Ecuadorian Spanish' }],
  'Cuba':          [{ label: 'Español Cubano', value: 'Cuban Spanish' }],
  'Dominican Republic': [{ label: 'Español Dominicano', value: 'Dominican Spanish' }],
  'Guatemala':     [{ label: 'Español Guatemalteco', value: 'Guatemalan Spanish' }],
  'Costa Rica':    [{ label: 'Español Costarricense', value: 'Costa Rican Spanish' }],
  'Honduras':      [{ label: 'Español Hondureño', value: 'Honduran Spanish' }],
  'El Salvador':   [{ label: 'Español Salvadoreño', value: 'Salvadoran Spanish' }],
  'Panama':        [{ label: 'Español Panameño', value: 'Panamanian Spanish' }],
  'Uruguay':       [{ label: 'Español Uruguayo', value: 'Uruguayan Spanish' }],
  'Bolivia':       [{ label: 'Español Boliviano', value: 'Bolivian Spanish' }],
  'Paraguay':      [{ label: 'Español Paraguayo', value: 'Paraguayan Spanish' }],
  'Nicaragua':     [{ label: 'Español Nicaragüense', value: 'Nicaraguan Spanish' }],
  // Portuguese-speaking
  'Portugal':      [{ label: 'Português Europeu', value: 'European Portuguese' }],
  'Brazil':        [{ label: 'Português Brasileiro', value: 'Brazilian Portuguese' }],
  'Angola':        [{ label: 'Português Angolano', value: 'Angolan Portuguese' }],
  'Mozambique':    [{ label: 'Português Moçambicano', value: 'Mozambican Portuguese' }],
  // German-speaking
  'Germany':       [{ label: 'Hochdeutsch', value: 'Standard German' }],
  'Austria':       [{ label: 'Österreichisches Deutsch', value: 'Austrian German' }],
  // Others
  'Turkey':        [{ label: 'Türkçe', value: 'Turkish' }],
  'Italy':         [{ label: 'Italiano', value: 'Italian' }],
  'Netherlands':   [{ label: 'Nederlands', value: 'Dutch' }],
  'Russia':        [{ label: 'Русский', value: 'Russian' }],
  'Japan':         [{ label: '日本語', value: 'Japanese' }],
  'South Korea':   [{ label: '한국어', value: 'Korean' }],
  'North Korea':   [{ label: '한국어', value: 'Korean' }],
  'Thailand':      [{ label: 'ภาษาไทย', value: 'Thai' }],
  'Vietnam':       [{ label: 'Tiếng Việt', value: 'Vietnamese' }],
  'Indonesia':     [{ label: 'Bahasa Indonesia', value: 'Indonesian' }],
  'Malaysia':      [{ label: 'Bahasa Melayu', value: 'Malaysian Malay' }],
  'Poland':        [{ label: 'Polski', value: 'Polish' }],
  'Romania':       [{ label: 'Română', value: 'Romanian' }],
  'Greece':        [{ label: 'Ελληνικά', value: 'Greek' }],
  'Sweden':        [{ label: 'Svenska', value: 'Swedish' }],
  'Norway':        [{ label: 'Norsk', value: 'Norwegian' }],
  'Denmark':       [{ label: 'Dansk', value: 'Danish' }],
  'Finland':       [{ label: 'Suomi', value: 'Finnish' }],
  'Czech Republic': [{ label: 'Čeština', value: 'Czech' }],
  'Hungary':       [{ label: 'Magyar', value: 'Hungarian' }],
  'China':         [{ label: '中文 (普通话)', value: 'Mandarin Chinese' }],
  'Taiwan':        [{ label: '中文 (國語)', value: 'Taiwanese Mandarin' }],
  'Bangladesh':    [{ label: 'বাংলা (Bengali)', value: 'Bengali' }],
  'Sri Lanka':     [{ label: 'සිංහල (Sinhala)', value: 'Sinhala' }],
};

const ENGLISH_OPTION = { label: 'English', value: 'English' };

function getDialectsForCountry(country: string): { label: string; value: string }[] {
  const local = COUNTRY_DIALECTS[country] || [];
  // Always add English if not already present
  const hasEnglish = local.some(d => d.value.toLowerCase().includes('english'));
  return hasEnglish ? local : [...local, ENGLISH_OPTION];
}

function getDefaultDialect(country: string): string {
  const dialects = getDialectsForCountry(country);
  return dialects[0]?.value || 'English';
}

/* ── Derive language from dialect for backend ──────────────────── */
function getLanguageFromDialect(dialect: string): string {
  const d = dialect.toLowerCase();
  if (d.includes('darija') || d.includes('arabic') || d === 'modern standard arabic') return 'Arabic';
  if (d.includes('french')) return 'French';
  if (d.includes('english')) return 'English';
  if (d.includes('spanish')) return 'Spanish';
  if (d.includes('portuguese')) return 'Portuguese';
  if (d.includes('german')) return 'German';
  if (d.includes('dutch')) return 'Dutch';
  if (d.includes('turkish')) return 'Turkish';
  if (d.includes('italian')) return 'Italian';
  if (d.includes('russian')) return 'Russian';
  if (d.includes('japanese')) return 'Japanese';
  if (d.includes('korean')) return 'Korean';
  if (d.includes('thai')) return 'Thai';
  if (d.includes('vietnamese')) return 'Vietnamese';
  if (d.includes('indonesian')) return 'Indonesian';
  if (d.includes('malay')) return 'Malay';
  if (d.includes('polish')) return 'Polish';
  if (d.includes('romanian')) return 'Romanian';
  if (d.includes('greek')) return 'Greek';
  if (d.includes('swedish')) return 'Swedish';
  if (d.includes('norwegian')) return 'Norwegian';
  if (d.includes('danish')) return 'Danish';
  if (d.includes('finnish')) return 'Finnish';
  if (d.includes('czech')) return 'Czech';
  if (d.includes('hungarian')) return 'Hungarian';
  if (d.includes('hindi')) return 'Hindi';
  if (d.includes('urdu')) return 'Urdu';
  if (d.includes('chinese') || d.includes('mandarin')) return 'Chinese';
  if (d.includes('bengali')) return 'Bengali';
  if (d.includes('sinhala')) return 'Sinhala';
  return dialect;
}

const VIDEO_LENGTHS = [
  { value: 15 as const, label: '15s', description: 'Quick hook ad', icon: '⚡' },
  { value: 30 as const, label: '30s', description: 'Standard ad', icon: '🎬' },
  { value: 45 as const, label: '45s', description: 'Extended ad', icon: '🎥' },
];

const VIDEO_LENGTHS_UGC_V2 = [
  { value: 10 as const, label: '10s' },
  { value: 20 as const, label: '20s' },
  { value: 30 as const, label: '30s' },
  { value: 40 as const, label: '40s' },
  { value: 50 as const, label: '50s' },
  { value: 60 as const, label: '60s' },
];


interface VideoIntakeFormProps {
  onSubmit: (data: VideoIntakeFormData) => void;
  onChange?: (data: VideoIntakeFormData) => void;
  isGenerating?: boolean;
  generationStep?: string;
  userCredits?: number;
  retryMode?: boolean;
  isHgFlow?: boolean;
  isUgcV2?: boolean;
  pricingModel?: string;
  userQuota?: number;
}

export function VideoIntakeForm({ onSubmit, onChange, isGenerating = false, userCredits = 0, retryMode = false, isHgFlow = false, isUgcV2 = false, pricingModel = 'credits', userQuota = 0 }: VideoIntakeFormProps) {
  const { t, lang } = useLanguage();
  const isProjectsModel = pricingModel === 'projects';
  const [step, setStep] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewDialogLoading, setReviewDialogLoading] = useState(false);
  const [reviewFetchError, setReviewFetchError] = useState('');
  const [fetchedAllImageUrls, setFetchedAllImageUrls] = useState<string[]>([]);
  const [loadingScripts, setLoadingScripts] = useState(false);
  const [editingScriptIdx, setEditingScriptIdx] = useState<number | null>(null);
  const scriptRequestIdRef = useRef(0);
  const scriptRequestInFlightRef = useRef(false);

  // Word limits: HG flow uses natural speech (~2.3 w/s), standard uses 10% speedup (~2.8 w/s)
   const getMaxWords = (len: number) => {
    if (isUgcV2) {
      // ~2.3 w/s for UGC v2
      if (len >= 60) return 138;
      if (len >= 50) return 115;
      if (len >= 40) return 92;
      if (len >= 30) return 69;
      if (len >= 20) return 46;
      return 23;
    }
    if (isHgFlow) {
      if (len >= 45) return 118;
      if (len >= 30) return 78;
      return 41;
    }
    if (len >= 45) return 130;
    if (len >= 30) return 85;
    return 46;
  };
  

  const defaultDialect = getDefaultDialect('Morocco');

  const [form, setForm] = useState<VideoIntakeFormData>({
    productUrl: '', productName: '', productDescription: '',
    targetCountry: 'Morocco', price: '', currency: 'MAD',
    language: getLanguageFromDialect(defaultDialect), dialect: defaultDialect,
    videoType: 'ugc', videoSize: '9:16', videoLength: isUgcV2 ? 30 : 15,
    presenterGender: 'female', ageRange: '25-35',
    brandColor: ['#7C3AED'],
    showCaptions: true,
  });

  const availableDialects = useMemo(() => getDialectsForCountry(form.targetCountry), [form.targetCountry]);

  const update = (key: keyof VideoIntakeFormData, value: any) => {
    const updated = { ...form, [key]: value };
    if (key === 'targetCountry') {
      const newDefault = getDefaultDialect(value);
      updated.dialect = newDefault;
      updated.language = getLanguageFromDialect(newDefault);
    }
    if (key === 'dialect') {
      updated.language = getLanguageFromDialect(value);
    }
    setForm(updated);
    onChange?.(updated);
  };

  const handleImageFile = useCallback((file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setForm(prev => { const updated = { ...prev, imageFile: file }; onChange?.(updated); return updated; });
  }, [onChange]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (step !== 0) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) { handleImageFile(item.getAsFile()); break; }
    }
  }, [step, handleImageFile]);

  useEffect(() => {
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [handlePaste]);

  const removeImage = () => {
    setPreviewUrl(null);
    setForm(prev => { const updated = { ...prev, imageFile: undefined, productImageBase64: undefined, imageUrl: undefined }; onChange?.(updated); return updated; });
  };

  const fetchProductFromUrl = async () => {
    if (!form.productUrl.trim()) return;
    if (/temu\.com/i.test(form.productUrl.trim())) {
      setFetchError(t('newProject.temuBlocked'));
      setShowManual(true);
      return;
    }
    setFetching(true);
    setFetchError('');
    setReviewFetchError('');
    setFetchedAllImageUrls([]);
    setReviewDialogOpen(true);
    setReviewDialogLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('fetch-product-url', { body: { url: form.productUrl.trim() } });
      if (error) throw error;
      if (data.fallbackReason === 'url_unreachable' || data.error) {
        setReviewFetchError(data.error || 'Could not access this URL.');
        setReviewDialogLoading(false);
        return;
      }
      const name = (data.productName || '').trim();
      const desc = (data.productDescription || '').trim();
      const isBadName = !name || /not\s*found/i.test(name);
      const isBadDesc = !desc || /could not automatically extract/i.test(desc);
      if (isBadName && !data.productImageBase64 && isBadDesc) {
        setReviewFetchError('Could not extract product data. Please try a different URL or enter details manually.');
        setReviewDialogLoading(false);
        return;
      }
      if (data.productImageBase64) setPreviewUrl(data.productImageBase64);
      const updated: VideoIntakeFormData = {
        ...form, productName: isBadName ? '' : name, productDescription: isBadDesc ? '' : desc,
        imageUrl: data.imageUrl || '', productImageBase64: data.productImageBase64 || '',
      };
      setForm(updated);
      onChange?.(updated);
      const imageUrls = (data.allImageUrls && data.allImageUrls.length > 0)
        ? data.allImageUrls
        : (data.imageUrl ? [data.imageUrl] : []);
      setFetchedAllImageUrls(imageUrls);
      setReviewDialogLoading(false);
      if (isBadName) {
        toast.info('Image found but name could not be extracted. Please enter manually.');
      }
    } catch {
      setReviewFetchError(t('intake.fetchError'));
      setReviewDialogLoading(false);
    } finally {
      setFetching(false);
    }
  };

  const handleReviewApprove = (reviewData: {
    productName: string;
    productDescription: string;
    selectedImageUrls: string[];
    uploadedFiles: File[];
  }) => {
    const firstUpload = reviewData.uploadedFiles[0];
    const firstSelectedUrl = reviewData.selectedImageUrls[0] || '';
    const updated: VideoIntakeFormData = {
      ...form,
      productName: reviewData.productName,
      productDescription: reviewData.productDescription,
      imageFile: firstUpload || form.imageFile,
      imageUrl: firstSelectedUrl || form.imageUrl,
    };
    if (firstUpload) {
      setPreviewUrl(URL.createObjectURL(firstUpload));
    } else if (firstSelectedUrl) {
      setPreviewUrl(firstSelectedUrl);
    }
    setForm(updated);
    onChange?.(updated);
    setReviewDialogOpen(false);
    setShowManual(true);
    setReviewMode(true);
    setStep(1);
  };

  const generateScripts = async () => {
    if (scriptRequestInFlightRef.current) return;

    scriptRequestInFlightRef.current = true;
    const requestId = ++scriptRequestIdRef.current;
    setLoadingScripts(true);

    try {
      const functionName = isUgcV2 ? 'generate-ugc-v2-ad' : 'generate-video-scripts';
      const scriptBody = isUgcV2
        ? {
            action: 'generate_scripts',
            productName: form.productName, productDescription: form.productDescription,
            targetCountry: form.targetCountry, language: form.language, dialect: form.dialect,
            videoType: form.videoType, videoLength: form.videoLength,
            presenterGender: form.presenterGender, ageRange: form.ageRange,
          }
        : {
            productName: form.productName, productDescription: form.productDescription,
            targetCountry: form.targetCountry, language: form.language, dialect: form.dialect,
            videoType: form.videoType, videoLength: form.videoLength, videoSize: form.videoSize,
            presenterGender: form.presenterGender, ageRange: form.ageRange,
            isHgFlow, isUgcV2,
          };

      const { data, error } = await supabase.functions.invoke(functionName, { body: scriptBody });

      if (requestId !== scriptRequestIdRef.current) return;
      if (error) throw error;

      const applyScripts = (scripts: VideoScript[]) => {
        setForm(prev => ({ ...prev, scripts, selectedScript: scripts[0] }));
        setEditingScriptIdx(null);
        setStep(2);
      };

      if (data?.status === 'completed' && data?.scripts?.length) {
        applyScripts(data.scripts as VideoScript[]);
        return;
      }

      if (data?.status === 'processing' && data?.jobId) {
        for (let attempt = 0; attempt < 40; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          if (requestId !== scriptRequestIdRef.current) return;

          const { data: pollData, error: pollError } = await supabase.functions.invoke(functionName, {
            body: isUgcV2 ? { action: 'generate_scripts', jobId: data.jobId } : { jobId: data.jobId },
          });

          if (requestId !== scriptRequestIdRef.current) return;
          if (pollError) throw pollError;

          if (pollData?.status === 'completed' && pollData?.scripts?.length) {
            applyScripts(pollData.scripts as VideoScript[]);
            return;
          }

          if (pollData?.status === 'failed') {
            throw new Error(pollData?.error || t('videoIntake.failedScripts'));
          }
        }

        throw new Error('Script generation is still processing. Please wait a moment and try again.');
      }

      if (data?.scripts?.length) {
        applyScripts(data.scripts as VideoScript[]);
      } else {
        throw new Error('No scripts returned');
      }
    } catch (err: any) {
      if (requestId === scriptRequestIdRef.current) {
        toast.error(err?.message || t('videoIntake.failedScripts'));
      }
    } finally {
      if (requestId === scriptRequestIdRef.current) {
        scriptRequestInFlightRef.current = false;
        setLoadingScripts(false);
      }
    }
  };

  const hasProductSource = form.productName.trim().length > 0;

  const stepLabels = [t('videoIntake.product'), t('videoIntake.settings'), t('videoIntake.scriptGenerate')];
  const slideVariants = { enter: { x: 40, opacity: 0 }, center: { x: 0, opacity: 1 }, exit: { x: -40, opacity: 0 } };

  return (
    <div className="w-full max-w-lg mx-auto">
      {/* Beta notice */}
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <p>
          {lang === 'ar' ? (
            <><span className="font-bold">ميزة تجريبية</span> — إنشاء الفيديو لا يزال في مرحلة الاختبار. إذا فشل الإنشاء، سيتم <span className="font-bold">استرداد رصيدك تلقائيًا</span>.</>
          ) : (
            <><span className="font-bold">Beta Feature</span> — Video generation is still in testing. If a generation fails, your credits will be <span className="font-bold">automatically refunded</span>.</>
          )}
        </p>
      </div>
      {/* Progress bar */}
      <div className="flex items-center gap-1.5 mb-8">
        {stepLabels.map((label, i) => (
          <div key={i} className="flex-1">
            <div className={`h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-primary' : 'bg-border'}`} />
            <span className={`text-[10px] mt-1 block truncate ${i <= step ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.25 }} className="space-y-5">

          {/* STEP 0: Product */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Link2 className="w-4 h-4" /> {t('intake.productLink')}
                </label>
                <p className="text-xs text-muted-foreground">{t('intake.productLinkDesc')}</p>
                <div className="flex gap-2">
                  <input value={form.productUrl} onChange={e => update('productUrl', e.target.value)} onKeyDown={e => e.key === 'Enter' && fetchProductFromUrl()} placeholder="https://alicasa.ma/product/..." className="flex-1 px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                  <button onClick={fetchProductFromUrl} disabled={!form.productUrl.trim() || fetching} className="px-4 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-all flex items-center gap-1.5 whitespace-nowrap">
                    {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    {fetching ? t('intake.fetching') : t('intake.start')}
                  </button>
                </div>
                {fetchError && <p className="text-xs text-destructive">{fetchError}</p>}
              </div>
              <div className="border-t border-border pt-3">
                <button type="button" onClick={() => setShowManual(!showManual)} className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors w-full">
                  <Settings2 className="w-4 h-4" /> {t('intake.orEnterManually')}
                  <ChevronDown className={`w-4 h-4 ms-auto transition-transform ${showManual ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {showManual && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="space-y-3 pt-3">
                        <input value={form.productName} onChange={e => update('productName', e.target.value)} placeholder={t('intake.productName')} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                        <textarea value={form.productDescription} onChange={e => update('productDescription', e.target.value)} placeholder={t('intake.productDescription')} rows={3} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none text-sm" />
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                            <ImagePlus className="w-4 h-4" /> {t('intake.productImage')} <span className="text-muted-foreground font-normal text-xs">{t('intake.productImageOptional')}</span>
                          </label>
                          {previewUrl ? (
                            <div className="relative rounded-xl overflow-hidden border border-border">
                              <img src={previewUrl} alt="Product" className="w-full h-36 object-cover" />
                              <button onClick={removeImage} className="absolute top-2 end-2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background"><X className="w-3.5 h-3.5 text-foreground" /></button>
                            </div>
                          ) : (
                            <div onDrop={e => { e.preventDefault(); handleImageFile(e.dataTransfer.files[0]); }} onDragOver={e => e.preventDefault()} onClick={() => { const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.onchange = (ev) => { handleImageFile((ev.target as HTMLInputElement).files?.[0] || null); }; input.click(); }} className="border-2 border-dashed border-border rounded-xl p-6 text-center hover:border-primary/50 transition-colors cursor-pointer">
                              <ImagePlus className="w-6 h-6 mx-auto text-muted-foreground mb-2" />
                              <p className="text-xs text-muted-foreground">{t('intake.pasteOrDrop', { key: 'Ctrl+V' })}</p>
                            </div>
                          )}
                        </div>
                        {reviewMode ? (
                          <div className="flex gap-2">
                            <button onClick={() => { setReviewMode(false); setStep(1); }} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                              <CheckCircle2 className="w-4 h-4" /> {t('intake.approveProduct')}
                            </button>
                            <button onClick={() => setReviewMode(false)} className="px-5 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted">{t('intake.rejectProduct')}</button>
                          </div>
                        ) : (
                          <button onClick={() => setStep(1)} disabled={!hasProductSource} className="w-full flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted disabled:opacity-40">
                            {t('videoIntake.next')} <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* STEP 1: Settings — Country, Dialect, Video Length, Presenter */}
          {step === 1 && (
            <div className="space-y-5">
              {form.productName && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                  {previewUrl && <img src={previewUrl} alt="" className="w-14 h-14 rounded-lg object-cover border border-border shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-primary shrink-0" /><p className="text-sm font-medium text-foreground truncate">{form.productName}</p></div>
                  </div>
                </div>
              )}

              {/* Target Country */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Globe className="w-4 h-4" /> {t('intake.targetCountry')}</label>
                <select value={form.targetCountry} onChange={e => update('targetCountry', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  {COUNTRY_DATA.map(c => <option key={c.name} value={c.name}>{lang === 'ar' ? c.nameAr : c.name}</option>)}
                </select>
              </div>

              {/* Dialect / Language */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Languages className="w-4 h-4" /> {t('videoIntake.voiceoverLang')}
                </label>
                <select
                  value={form.dialect}
                  onChange={e => update('dialect', e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                >
                  {availableDialects.map(d => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>

              {/* Video Duration (ugc_v2 only) */}
              {isUgcV2 && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Clock className="w-4 h-4" /> {lang === 'ar' ? 'مدة الفيديو' : 'Video Duration'}</label>
                  <div className="flex gap-2 flex-wrap">
                    {VIDEO_LENGTHS_UGC_V2.map(vl => (
                      <button key={vl.value} onClick={() => update('videoLength', vl.value)} className={`flex-1 py-2.5 rounded-lg border text-center text-sm font-medium transition-all ${form.videoLength === vl.value ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                        {vl.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* UGC Video Type (ugc_v2 only) */}
              {isUgcV2 && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Sparkles className="w-4 h-4" /> {lang === 'ar' ? 'نوع الفيديو' : 'Video Type'}</label>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { value: 'ugc', label: 'UGC' },
                      { value: 'unboxing', label: 'Unboxing' },
                      { value: 'dialog', label: 'Dialog' },
                      { value: 'asmr', label: 'ASMR' },
                      { value: 'how_to', label: 'How to' },
                      { value: 'reaction', label: 'Reaction' },
                    ] as const).map(vt => (
                      <button key={vt.value} onClick={() => update('videoType', vt.value)} className={`py-2.5 rounded-lg border text-center text-sm font-medium transition-all ${form.videoType === vt.value ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                        {vt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Video Length */}
              {!isUgcV2 && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Clock className="w-4 h-4" /> {t('videoIntake.videoLength')}</label>
                <div className="flex gap-2 flex-wrap">
                  {VIDEO_LENGTHS.map(vl => (
                    <button key={vl.value} onClick={() => update('videoLength', vl.value)} className={`flex-1 py-2.5 rounded-lg border text-center text-sm font-medium transition-all ${form.videoLength === vl.value ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                      {vl.label}
                    </button>
                  ))}
                </div>
              </div>
              )}

              {/* Video Format */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Settings2 className="w-4 h-4" /> {lang === 'ar' ? 'الصيغة' : 'Format'}</label>
                <div className="flex gap-2">
                  {([
                    { value: '9:16', label: lang === 'ar' ? 'عمودي' : 'Portrait', desc: 'Stories / Reels / TikTok', icon: '📱' },
                    { value: '16:9', label: lang === 'ar' ? 'أفقي' : 'Landscape', desc: 'YouTube / Horizontal', icon: '🖥️' },
                  ] as const).map(f => (
                    <button key={f.value} onClick={() => update('videoSize', f.value)} className={`flex-1 py-2.5 rounded-lg border text-center text-sm font-medium transition-all ${form.videoSize === f.value ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                      <span className="mr-1">{f.icon}</span> {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Presenter */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><User className="w-4 h-4" /> {t('videoIntake.presenter')}</label>
                <div className="flex gap-2">
                  {(['female', 'male'] as PresenterGender[]).map(g => (
                    <button key={g} onClick={() => update('presenterGender', g)} className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-all ${form.presenterGender === g ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                      {g === 'female' ? t('videoIntake.female') : t('videoIntake.male')}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  {AGE_RANGES.map(ar => (
                    <button key={ar.value} onClick={() => update('ageRange', ar.value)} className={`flex-1 py-2.5 rounded-lg border text-xs font-medium transition-all ${form.ageRange === ar.value ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/20' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                      {ar.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Show Captions toggle */}
              <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/40 border border-border" dir="ltr">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                  <Languages className="w-4 h-4" /> {lang === 'ar' ? 'إظهار الترجمة (CC)' : 'Show Captions (CC)'}
                </label>
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, showCaptions: !prev.showCaptions }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${form.showCaptions ? 'bg-primary' : 'bg-input'}`}
                >
                  <span className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform ${form.showCaptions ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {/* Design Elements toggle */}
              {!isUgcV2 && (
              <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/40 border border-border" dir="ltr">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                  <Settings2 className="w-4 h-4" /> {lang === 'ar' ? 'عناصر التصميم' : 'Design Elements'}
                </label>
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, showDesignElements: !(prev.showDesignElements ?? true) }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${(form.showDesignElements ?? true) ? 'bg-primary' : 'bg-input'}`}
                >
                  <span className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform ${(form.showDesignElements ?? true) ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              )}

              <div className="flex gap-2 pt-2">
                <button onClick={() => setStep(0)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> {t('videoIntake.back')}
                </button>
                <button onClick={generateScripts} disabled={loadingScripts} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {loadingScripts ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('videoIntake.generatingScripts')}</> : <><Sparkles className="w-4 h-4" /> {t('videoIntake.generateScripts')}</>}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Script Selection + Conversion Overlay + Generate */}
          {step === 2 && (
            <div className="space-y-4">
               <h3 className="text-sm font-semibold text-foreground">{t('videoIntake.chooseStrategy')}</h3>
              <p className="text-xs text-muted-foreground">{t('videoIntake.selectScript')}</p>
              <div className="space-y-3">
                {(form.scripts || []).map((script, idx) => {
                  const isSelected = form.selectedScript?.title === script.title;
                  const isEditing = editingScriptIdx === idx;
                  return (
                    <div key={idx} className={`p-4 rounded-xl border transition-all ${isSelected ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20' : 'border-border hover:border-primary/30'}`}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{script.title}</p>
                          <p className="text-xs text-muted-foreground">{script.tone}</p>
                        </div>
                        <button onClick={() => setEditingScriptIdx(isEditing ? null : idx)} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                          <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                        </button>
                      </div>
                      {isEditing ? (
                        <div>
                          <textarea
                            value={script.narration}
                            onChange={e => {
                              const maxW = Math.ceil(getMaxWords(form.videoLength) * 1.05);
                              const words = e.target.value.trim().split(/\s+/).filter(Boolean).length;
                              if (words > maxW) return;
                              const newScripts = [...(form.scripts || [])];
                              newScripts[idx] = { ...script, narration: e.target.value };
                              setForm(prev => ({ ...prev, scripts: newScripts }));
                            }}
                            rows={4}
                            className={`w-full px-3 py-2 rounded-lg bg-secondary border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none ${
                              script.narration.trim().split(/\s+/).filter(Boolean).length >= Math.ceil(getMaxWords(form.videoLength) * 1.05)
                                ? 'border-destructive' : 'border-border'
                            }`}
                          />
                          <p className={`text-[10px] mt-1 ${
                            script.narration.trim().split(/\s+/).filter(Boolean).length >= Math.ceil(getMaxWords(form.videoLength) * 1.05)
                              ? 'text-destructive font-medium' : 'text-muted-foreground'
                          }`}>
                            {script.narration.trim().split(/\s+/).filter(Boolean).length}/{Math.ceil(getMaxWords(form.videoLength) * 1.05)} words
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-foreground/80 line-clamp-4">{script.narration}</p>
                      )}
                      <div className="flex flex-wrap gap-1 mt-2">
                        {script.sellingPoints.map((sp, si) => (
                          <span key={si} className="px-2 py-0.5 rounded-full bg-muted text-[10px] text-muted-foreground">{sp}</span>
                        ))}
                      </div>
                      <button onClick={() => { setForm(prev => ({ ...prev, selectedScript: script })); setEditingScriptIdx(null); }} className={`mt-3 w-full py-2 rounded-lg text-xs font-medium transition-all ${isSelected ? 'bg-primary text-primary-foreground' : 'bg-secondary border border-border text-foreground hover:bg-muted'}`}>
                        {isSelected ? t('videoIntake.selected') : t('videoIntake.selectThis')}
                      </button>
                    </div>
                  );
                })}
              </div>


              {(() => {
                const creditCost = getVideoAdCreditCost(form.videoLength || 15);
                const projectCost = getVideoProjectCost(form.videoLength || 15);
                const displayCost = isProjectsModel ? projectCost : creditCost;
                const userBalance = isProjectsModel ? userQuota : userCredits;
                const unitLabel = isProjectsModel
                  ? (lang === 'ar' ? 'مشاريع' : displayCost === 1 ? 'project' : 'projects')
                  : t('intake.credits');
                const insufficient = userBalance < displayCost;
                const CostIcon = isProjectsModel ? FolderKanban : Zap;
                return (
                  <>
                    <div className={`flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg px-3 py-2 ${
                      insufficient
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-muted text-muted-foreground'
                    }`}>
                      <CostIcon className="w-3.5 h-3.5" />
                      {insufficient ? (
                        lang === 'ar'
                          ? `تحتاج ${displayCost} ${unitLabel} — لديك ${userBalance} فقط`
                          : `Requires ${displayCost} ${unitLabel} — you have ${userBalance}`
                      ) : (
                        lang === 'ar'
                          ? `التكلفة: ${displayCost} ${unitLabel} (لديك ${userBalance})`
                          : `Cost: ${displayCost} ${unitLabel} (you have ${userBalance})`
                      )}
                    </div>
              <div className="flex gap-2 mt-2">
                <button onClick={() => setStep(1)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> {t('videoIntake.back')}
                </button>
                <button
                  onClick={() => onSubmit({ ...form, videoType: 'ugc' } as any)}
                  disabled={!form.selectedScript || isGenerating}
                  className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 animate-glow-pulse"
                >
                  {isGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('ad.generating')}</> : retryMode ? <><Sparkles className="w-4 h-4" /> {t('ad.tryAgain')}</> : <><Sparkles className="w-4 h-4" /> {t('videoIntake.generateVideo')}</>}
                </button>
              </div>
                  </>
                );
              })()}
            </div>
          )}

        </motion.div>
      </AnimatePresence>

      <ProductReviewDialog
        open={reviewDialogOpen}
        loading={reviewDialogLoading}
        onClose={() => { setReviewDialogOpen(false); setReviewDialogLoading(false); }}
        onApprove={handleReviewApprove}
        productName={form.productName}
        productDescription={form.productDescription}
        allImageUrls={fetchedAllImageUrls}
        bestImageBase64={form.productImageBase64}
        fetchError={reviewFetchError}
      />
    </div>
  );
}
