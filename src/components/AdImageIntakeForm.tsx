import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AdIntakeFormData, AdImageSize, AD_IMAGE_SIZES, AD_IMAGE_CREDIT_COST } from '@/types/project';
import { COUNTRY_DATA, getCurrenciesForCountry } from '@/lib/country-data';
import { getDialectsForCountry, getDefaultDialect, getCurrencyVariants } from '@/lib/country-dialects';
import { ArrowRight, Sparkles, Globe, DollarSign, Link2, Loader2, CheckCircle2, X, ImagePlus, ChevronDown, Settings2, RectangleHorizontal } from 'lucide-react';
import { ProductReviewDialog } from './ProductReviewDialog';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { ColorHarmonyPicker } from './ColorHarmonyPicker';
import { useLanguage } from '@/contexts/LanguageContext';
import { FolderKanban, Zap } from 'lucide-react';
import { PROJECT_COSTS } from '@/lib/project-costs';

interface AdImageIntakeFormProps {
  onSubmit: (data: AdIntakeFormData) => void;
  onChange?: (data: AdIntakeFormData) => void;
  isGenerating?: boolean;
  generationStep?: string;
  userCredits?: number;
  retryMode?: boolean;
  pricingModel?: string;
  userQuota?: number;
}

export function AdImageIntakeForm({ onSubmit, onChange, isGenerating = false, generationStep, userCredits = 0, retryMode = false, pricingModel = 'credits', userQuota = 0 }: AdImageIntakeFormProps) {
  const { t, lang } = useLanguage();
  const isProjectsModel = pricingModel === 'projects';
  const [step, setStep] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewDialogLoading, setReviewDialogLoading] = useState(false);
  const [reviewFetchError, setReviewFetchError] = useState('');
  const [fetchedAllImageUrls, setFetchedAllImageUrls] = useState<string[]>([]);

  const [form, setForm] = useState<AdIntakeFormData>({
    productUrl: '',
    productName: '',
    productDescription: '',
    targetCountry: 'Morocco',
    price: '',
    currency: 'درهم مغربي',
    language: 'Moroccan Darija',
    brandColor: ['#7C3AED'],
    imageSize: '1:1',
  });

  const dropRef = useRef<HTMLDivElement>(null);
  const availableCurrencies = useMemo(() => getCurrenciesForCountry(form.targetCountry), [form.targetCountry]);
  const availableDialects = useMemo(() => getDialectsForCountry(form.targetCountry), [form.targetCountry]);
  const currencyDisplayOptions = useMemo(() => {
    const allVariants: { code: string; symbol: string; label: string }[] = [];
    const seenSymbols = new Set<string>();
    availableCurrencies.forEach(code => {
      const variants = getCurrencyVariants(code);
      variants.forEach(v => {
        if (!seenSymbols.has(v.symbol)) {
          seenSymbols.add(v.symbol);
          allVariants.push(v);
        }
      });
    });
    return allVariants;
  }, [availableCurrencies]);

  const update = (key: keyof AdIntakeFormData, value: any) => {
    const updated = { ...form, [key]: value };
    if (key === 'targetCountry') {
      const newCurrencies = getCurrenciesForCountry(value);
      const firstCode = newCurrencies[0] || 'USD';
      const firstVariants = getCurrencyVariants(firstCode);
      updated.currency = firstVariants[0]?.symbol || firstCode;
      updated.language = getDefaultDialect(value);
    }
    setForm(updated);
    onChange?.(updated);
  };

  const handleImageFile = useCallback((file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setForm(prev => {
      const updated = { ...prev, imageFile: file };
      onChange?.(updated);
      return updated;
    });
  }, [onChange]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (step !== 0) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) handleImageFile(file);
        break;
      }
    }
  }, [step, handleImageFile]);

  useEffect(() => {
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [handlePaste]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleImageFile(e.dataTransfer.files[0]);
  };

  const removeImage = () => {
    setPreviewUrl(null);
    setForm(prev => {
      const updated = { ...prev, imageFile: undefined, productImageBase64: undefined, imageUrl: undefined };
      onChange?.(updated);
      return updated;
    });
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
      const { data, error } = await supabase.functions.invoke('fetch-product-url', {
        body: { url: form.productUrl.trim() },
      });
      if (error) throw error;
      if (data.fallbackReason === 'url_unreachable' || data.error) {
        setReviewFetchError(data.error || 'Could not access this URL.');
        setReviewDialogLoading(false);
        return;
      }
      const name = (data.productName || '').trim();
      const desc = (data.productDescription || '').trim();
      const isBadName = !name || /product\s*name\s*not\s*found/i.test(name) || /not\s*found/i.test(name);
      const isBadDesc = !desc || /could not automatically extract/i.test(desc);
      const hasNoImage = !data.productImageBase64;
      if (isBadName && (hasNoImage || isBadDesc)) {
        setReviewFetchError('Could not extract product data. Please try a different URL or enter details manually.');
        setReviewDialogLoading(false);
        return;
      }
      if (data.productImageBase64) setPreviewUrl(data.productImageBase64);
      const updated: AdIntakeFormData = {
        ...form,
        productName: isBadName ? '' : name,
        productDescription: isBadDesc ? '' : desc,
        imageUrl: data.imageUrl || '',
        productImageBase64: data.productImageBase64 || '',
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

  const handleReviewApprove = (data: {
    productName: string;
    productDescription: string;
    selectedImageUrls: string[];
    uploadedFiles: File[];
  }) => {
    const firstUpload = data.uploadedFiles[0];
    const firstSelectedUrl = data.selectedImageUrls[0] || '';
    const updated: AdIntakeFormData = {
      ...form,
      productName: data.productName,
      productDescription: data.productDescription,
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

  const hasProductSource = form.productName.trim().length > 0 || form.productUrl.trim().length > 0;
  const canGenerate = form.price.trim().length > 0 && hasProductSource;

  const slideVariants = {
    enter: { x: 40, opacity: 0 },
    center: { x: 0, opacity: 1 },
    exit: { x: -40, opacity: 0 },
  };

  const stepLabels = [t('intake.productLink'), t('ad.adSettings')];

  return (
    <div className="w-full max-w-lg mx-auto">
      {isGenerating && (
        <div className="mb-6 rounded-xl border border-border bg-secondary/60 backdrop-blur px-4 py-3 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          <p className="text-xs text-muted-foreground">{generationStep || t('ad.generatingAdImage')}</p>
        </div>
      )}

      <div className="flex items-center gap-2 mb-8">
        {stepLabels.map((label, i) => (
          <div key={i} className="flex-1">
            <div className={`h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-primary' : 'bg-border'}`} />
            <span className={`text-xs mt-1.5 block ${i <= step ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} variants={slideVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.25 }} className="space-y-5">
          {/* Step 0: Product Link - same as LP */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Link2 className="w-4 h-4" /> {t('intake.productLink')}
                </label>
                <p className="text-xs text-muted-foreground">{t('intake.productLinkDesc')}</p>
                <div className="flex gap-2">
                  <input
                    value={form.productUrl}
                    onChange={e => update('productUrl', e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && fetchProductFromUrl()}
                    placeholder="https://alicasa.ma/product/..."
                    className="flex-1 px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm"
                  />
                  <button onClick={fetchProductFromUrl} disabled={!form.productUrl.trim() || fetching} className="px-4 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-all flex items-center gap-1.5 whitespace-nowrap">
                    {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    {fetching ? t('intake.fetching') : t('intake.start')}
                  </button>
                </div>
                {fetchError && <p className="text-xs text-destructive">{fetchError}</p>}
              </div>

              <div className="border-t border-border pt-3">
                <button type="button" onClick={() => setShowManual(!showManual)} className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors w-full">
                  <Settings2 className="w-4 h-4" />
                  {t('intake.orEnterManually')}
                  <ChevronDown className={`w-4 h-4 ms-auto transition-transform ${showManual ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {showManual && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="space-y-3 pt-3">
                        <input value={form.productName} onChange={e => update('productName', e.target.value)} placeholder={t('intake.productName')} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm" />
                        <textarea value={form.productDescription} onChange={e => update('productDescription', e.target.value)} placeholder={t('intake.productDescription')} rows={3} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all resize-none text-sm" />
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                            <ImagePlus className="w-4 h-4" /> {t('intake.productImage')}
                            <span className="text-muted-foreground font-normal text-xs">{t('intake.productImageOptional')}</span>
                          </label>
                          {previewUrl ? (
                            <div className="relative rounded-xl overflow-hidden border border-border">
                              <img src={previewUrl} alt="Product" className="w-full h-36 object-cover" />
                              <button onClick={removeImage} className="absolute top-2 end-2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors">
                                <X className="w-3.5 h-3.5 text-foreground" />
                              </button>
                            </div>
                          ) : (
                            <div ref={dropRef} onDrop={handleDrop} onDragOver={e => e.preventDefault()} onClick={() => { const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.onchange = (e) => { const file = (e.target as HTMLInputElement).files?.[0]; if (file) handleImageFile(file); }; input.click(); }} className="border-2 border-dashed border-border rounded-xl p-6 text-center hover:border-primary/50 transition-colors cursor-pointer select-none">
                              <ImagePlus className="w-6 h-6 mx-auto text-muted-foreground mb-2" />
                              <p className="text-xs text-muted-foreground">{t('intake.pasteOrDrop', { key: 'Ctrl+V' })}</p>
                            </div>
                          )}
                        </div>
                        {reviewMode && (
                          <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 mb-2">
                            <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-primary" />
                              {t('intake.reviewExtracted')}
                            </p>
                          </div>
                        )}
                        {reviewMode ? (
                          <div className="flex gap-2">
                            <button onClick={() => { setReviewMode(false); setStep(1); }} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all">
                              <CheckCircle2 className="w-4 h-4" /> {t('intake.approveProduct')}
                            </button>
                            <button onClick={() => setReviewMode(false)} className="px-5 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted transition-all">
                              {t('intake.rejectProduct')}
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => setStep(1)} disabled={isGenerating || (!form.productName && !form.productDescription)} className="w-full flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted disabled:opacity-40 transition-all">
                            {t('intake.skipToMarket')} <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* Step 1: Ad Settings */}
          {step === 1 && (
            <div className="space-y-4">
              {form.productName && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                  {previewUrl && <img src={previewUrl} alt="Product" className="w-14 h-14 rounded-lg object-cover border border-border shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                      <p className="text-sm font-medium text-foreground truncate">{form.productName}</p>
                    </div>
                    {form.productDescription && <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{form.productDescription}</p>}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Globe className="w-4 h-4" /> {t('intake.targetCountry')}
                </label>
                <select value={form.targetCountry} onChange={e => update('targetCountry', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  {COUNTRY_DATA.map(c => <option key={c.name} value={c.name}>{lang === 'ar' ? c.nameAr : c.name}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" /> {t('intake.sellingPrice')}
                  </label>
                  <input value={form.price} onChange={e => update('price', e.target.value)} placeholder="299" type="number" className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">{t('intake.currency')}</label>
                  <select value={form.currency} onChange={e => update('currency', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                    {currencyDisplayOptions.map((c, i) => <option key={`${c.code}-${c.symbol}-${i}`} value={c.symbol}>{c.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">{t('intake.pageLanguage')}</label>
                <select
                  value={form.language}
                  onChange={e => update('language', e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                >
                  {availableDialects.map(d => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>

              <ColorHarmonyPicker value={form.brandColor || ['#7C3AED']} onChange={(colors) => update('brandColor', colors)} />

              {/* Image Size Picker */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <RectangleHorizontal className="w-4 h-4" /> {t('ad.imageSize')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {AD_IMAGE_SIZES.map((size) => {
                    const isSelected = form.imageSize === size.value;
                    const aspectW = parseInt(size.value.split(':')[0]);
                    const aspectH = parseInt(size.value.split(':')[1]);
                    const previewW = 28;
                    const previewH = (previewW / aspectW) * aspectH;
                    return (
                      <button
                        key={size.value}
                        type="button"
                        onClick={() => update('imageSize', size.value)}
                        className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/10 ring-1 ring-primary'
                            : 'border-border bg-secondary hover:border-muted-foreground/30'
                        }`}
                      >
                        <div
                          className={`rounded border-2 shrink-0 ${isSelected ? 'border-primary' : 'border-muted-foreground/30'}`}
                          style={{ width: previewW, height: Math.min(previewH, 40) }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{size.label}</p>
                          <p className="text-xs text-muted-foreground">{size.value} · {size.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Advanced Options */}
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors w-full"
                >
                  <Settings2 className="w-4 h-4" />
                  {t('intake.advancedOptions')}
                  <ChevronDown className={`w-4 h-4 ms-auto transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {showAdvanced && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="space-y-3 pt-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">{t('intake.offer')}</label>
                          <input value={form.offer || ''} onChange={e => update('offer', e.target.value)} placeholder={t('intake.offerPlaceholder')} className="w-full px-4 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">{t('intake.delivery')}</label>
                          <input value={form.delivery || ''} onChange={e => update('delivery', e.target.value)} placeholder={t('intake.deliveryPlaceholder')} className="w-full px-4 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">{t('intake.variants')}</label>
                          <input value={form.variants || ''} onChange={e => update('variants', e.target.value)} placeholder={t('intake.variantsPlaceholder')} className="w-full px-4 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">{t('intake.compareToPrice')}</label>
                          <input value={form.compareToPrice || ''} onChange={e => update('compareToPrice', e.target.value)} placeholder={t('intake.compareToPricePlaceholder')} type="number" className="w-full px-4 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">{t('intake.specialRequest')}</label>
                          <textarea value={form.specialRequest || ''} onChange={e => update('specialRequest', e.target.value)} placeholder={t('intake.specialRequestPlaceholder')} rows={2} className="w-full px-4 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm resize-none" />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {(() => {
                const displayCost = isProjectsModel ? PROJECT_COSTS.ad_image : AD_IMAGE_CREDIT_COST;
                const userBalance = isProjectsModel ? userQuota : userCredits;
                const unitLabel = isProjectsModel
                  ? (lang === 'ar' ? 'مشاريع' : displayCost === 1 ? 'project' : 'projects')
                  : t('intake.credits');
                const insufficient = userBalance < displayCost;
                const CostIcon = isProjectsModel ? FolderKanban : Zap;
                return (
                  <div className="mt-3 space-y-2">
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
                    <button
                      onClick={() => {
                        const payload = {
                          ...form,
                          productName: form.productName.trim() || 'Product',
                          productDescription: form.productDescription.trim() || '',
                        };
                        onSubmit(payload);
                      }}
                      disabled={isGenerating || !canGenerate}
                      className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-all animate-glow-pulse"
                    >
                      {isGenerating ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> {t('ad.generating')}</>
                      ) : retryMode ? (
                        <><Sparkles className="w-4 h-4" /> {t('ad.tryAgain')}</>
                      ) : (
                        <><Sparkles className="w-4 h-4" /> {t('ad.generateAdImage')}</>
                      )}
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {step === 1 && (
        <button onClick={() => setStep(0)} className="mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors">
          {t('intake.backToProduct')}
        </button>
      )}
      <div className="h-20 lg:h-0" />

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
