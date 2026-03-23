import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  VideoIntakeFormData, VideoAdType, VideoAdSize, VideoAdLength, PresenterGender, AgeRange,
  VIDEO_SIZES, VIDEO_LENGTHS, VIDEO_TYPES, AGE_RANGES, ARABIC_DIALECTS, VIDEO_AD_CREDIT_COST,
  VideoScript, VideoTimelineEntry,
} from '@/types/project';
import { COUNTRY_DATA, getCurrenciesForCountry, getLanguagesForCountry } from '@/lib/country-data';
import {
  ArrowRight, ArrowLeft, Sparkles, Globe, Link2, Loader2, CheckCircle2, X,
  ImagePlus, ChevronDown, Settings2, Video, User, Clock, Pencil, Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

interface VideoIntakeFormProps {
  onSubmit: (data: VideoIntakeFormData) => void;
  onChange?: (data: VideoIntakeFormData) => void;
  isGenerating?: boolean;
  generationStep?: string;
  userCredits?: number;
}

export function VideoIntakeForm({ onSubmit, onChange, isGenerating = false, generationStep, userCredits = 0 }: VideoIntakeFormProps) {
  const { t, lang } = useLanguage();
  const [step, setStep] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [loadingScripts, setLoadingScripts] = useState(false);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [editingScriptIdx, setEditingScriptIdx] = useState<number | null>(null);

  const [form, setForm] = useState<VideoIntakeFormData>({
    productUrl: '', productName: '', productDescription: '',
    targetCountry: 'Morocco', price: '', currency: 'MAD',
    language: 'Arabic (Darija)', dialect: 'Moroccan Darija',
    videoType: 'ugc', videoSize: '9:16', videoLength: 30,
    presenterGender: 'female', ageRange: '25-35',
    brandColor: ['#7C3AED'],
  });

  const availableCurrencies = useMemo(() => getCurrenciesForCountry(form.targetCountry), [form.targetCountry]);
  const availableLanguages = useMemo(() => getLanguagesForCountry(form.targetCountry), [form.targetCountry]);
  const isArabic = form.language.toLowerCase().includes('arabic') || form.language.toLowerCase().includes('darija');

  const update = (key: keyof VideoIntakeFormData, value: any) => {
    const updated = { ...form, [key]: value };
    if (key === 'targetCountry') {
      const newCurrencies = getCurrenciesForCountry(value);
      const newLanguages = getLanguagesForCountry(value);
      updated.currency = newCurrencies[0] || 'USD';
      if (!newLanguages.includes(updated.language)) {
        updated.language = newLanguages[0] || 'English';
      }
    }
    if (key === 'language') {
      const isNowArabic = value.toLowerCase().includes('arabic') || value.toLowerCase().includes('darija');
      if (!isNowArabic) updated.dialect = undefined;
      else if (!updated.dialect) updated.dialect = ARABIC_DIALECTS[0];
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
      setFetchError('Temu blocks automated extraction. Please enter details manually.');
      setShowManual(true);
      return;
    }
    setFetching(true); setFetchError('');
    try {
      const { data, error } = await supabase.functions.invoke('fetch-product-url', { body: { url: form.productUrl.trim() } });
      if (error) throw error;
      if (data.fallbackReason === 'url_unreachable' || data.error) {
        setFetchError(data.error || 'Could not access this URL.'); setShowManual(true); return;
      }
      const name = (data.productName || '').trim();
      const desc = (data.productDescription || '').trim();
      const isBadName = !name || /not\s*found/i.test(name);
      const isBadDesc = !desc || /could not automatically extract/i.test(desc);
      if (isBadName && !data.productImageBase64 && isBadDesc) {
        setFetchError('Could not extract product data. Please enter details manually.'); setShowManual(true); return;
      }
      if (data.productImageBase64) setPreviewUrl(data.productImageBase64);
      const updated: VideoIntakeFormData = {
        ...form, productName: isBadName ? '' : name, productDescription: isBadDesc ? '' : desc,
        imageUrl: data.imageUrl || '', productImageBase64: data.productImageBase64 || '',
      };
      setForm(updated); onChange?.(updated);
      setShowManual(true); setReviewMode(true);
      if (isBadName) { toast.info('Image found but name could not be extracted.'); setReviewMode(false); }
    } catch { setFetchError(t('intake.fetchError')); } finally { setFetching(false); }
  };

  const generateScripts = async () => {
    setLoadingScripts(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-video-scripts', {
        body: {
          productName: form.productName, productDescription: form.productDescription,
          targetCountry: form.targetCountry, language: form.language, dialect: form.dialect,
          videoType: form.videoType, videoLength: form.videoLength,
          presenterGender: form.presenterGender, ageRange: form.ageRange,
          price: form.price, currency: form.currency,
        },
      });
      if (error) throw error;
      if (data?.scripts) {
        setForm(prev => ({ ...prev, scripts: data.scripts }));
        setStep(3);
      } else throw new Error('No scripts returned');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate scripts');
    } finally { setLoadingScripts(false); }
  };

  const generateTimeline = async () => {
    if (!form.selectedScript) return;
    setLoadingTimeline(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-video-timeline', {
        body: {
          script: form.selectedScript, videoType: form.videoType,
          videoSize: form.videoSize, videoLength: form.videoLength,
          presenterGender: form.presenterGender, ageRange: form.ageRange,
          productName: form.productName, productDescription: form.productDescription,
          language: form.language, dialect: form.dialect,
        },
      });
      if (error) throw error;
      if (data?.timeline) {
        setForm(prev => ({ ...prev, timeline: data.timeline }));
        setStep(4);
      } else throw new Error('No timeline returned');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate timeline');
    } finally { setLoadingTimeline(false); }
  };

  const hasProductSource = form.productName.trim().length > 0;
  const canProceedStep1 = form.price.trim().length > 0;

  const stepLabels = ['Product', 'Market', 'Video Settings', 'Script', 'Timeline'];
  const slideVariants = { enter: { x: 40, opacity: 0 }, center: { x: 0, opacity: 1 }, exit: { x: -40, opacity: 0 } };

  return (
    <div className="w-full max-w-lg mx-auto">
      {isGenerating && (
        <div className="mb-6 rounded-xl border border-border bg-secondary/60 backdrop-blur px-4 py-3 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          <p className="text-xs text-muted-foreground">{generationStep || 'Generating video ad...'}</p>
        </div>
      )}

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

          {/* STEP 0: Product URL */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Link2 className="w-4 h-4" /> {t('intake.productLink')}
                </label>
                <p className="text-xs text-muted-foreground">{t('intake.productLinkDesc')}</p>
                <div className="flex gap-2">
                  <input value={form.productUrl} onChange={e => update('productUrl', e.target.value)} onKeyDown={e => e.key === 'Enter' && fetchProductFromUrl()} placeholder="https://..." className="flex-1 px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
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
                            Next <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* STEP 1: Market settings */}
          {step === 1 && (
            <div className="space-y-4">
              {form.productName && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                  {previewUrl && <img src={previewUrl} alt="" className="w-14 h-14 rounded-lg object-cover border border-border shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-primary shrink-0" /><p className="text-sm font-medium text-foreground truncate">{form.productName}</p></div>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Globe className="w-4 h-4" /> {t('intake.targetCountry')}</label>
                <select value={form.targetCountry} onChange={e => update('targetCountry', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  {COUNTRY_DATA.map(c => <option key={c.name} value={c.name}>{lang === 'ar' ? c.nameAr : c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Price</label>
                  <input value={form.price} onChange={e => update('price', e.target.value)} placeholder="299" type="number" className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Currency</label>
                  <select value={form.currency} onChange={e => update('currency', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                    {availableCurrencies.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Language</label>
                <select value={form.language} onChange={e => update('language', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                  {availableLanguages.map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
              {isArabic && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Dialect</label>
                  <select value={form.dialect || ''} onChange={e => update('dialect', e.target.value)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                    {ARABIC_DIALECTS.map(d => <option key={d}>{d}</option>)}
                  </select>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => setStep(0)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button onClick={() => setStep(2)} disabled={!canProceedStep1} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-40">
                  Next <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Video configuration */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Video className="w-4 h-4" /> Video Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {VIDEO_TYPES.map(vt => (
                    <button key={vt.value} onClick={() => update('videoType', vt.value)} className={`p-3 rounded-lg border text-left transition-all ${form.videoType === vt.value ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/20' : 'border-border hover:bg-muted/50'}`}>
                      <span className="text-lg">{vt.icon}</span>
                      <p className="text-sm font-medium text-foreground mt-1">{vt.label}</p>
                      <p className="text-xs text-muted-foreground">{vt.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Video Size</label>
                  <div className="space-y-1.5">
                    {VIDEO_SIZES.map(vs => (
                      <button key={vs.value} onClick={() => update('videoSize', vs.value)} className={`w-full p-2.5 rounded-lg border text-left text-sm transition-all ${form.videoSize === vs.value ? 'border-primary/50 bg-primary/10' : 'border-border hover:bg-muted/50'}`}>
                        <span className="font-medium text-foreground">{vs.label}</span>
                        <span className="text-xs text-muted-foreground ml-1">({vs.value})</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><Clock className="w-4 h-4" /> Length</label>
                  <div className="space-y-1.5">
                    {VIDEO_LENGTHS.map(vl => (
                      <button key={vl.value} onClick={() => update('videoLength', vl.value)} className={`w-full p-2.5 rounded-lg border text-left text-sm transition-all ${form.videoLength === vl.value ? 'border-primary/50 bg-primary/10' : 'border-border hover:bg-muted/50'}`}>
                        <span className="font-medium text-foreground">{vl.label}</span>
                        <span className="text-xs text-muted-foreground ml-1">{vl.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5"><User className="w-4 h-4" /> Presenter</label>
                  <div className="flex gap-2">
                    {(['male', 'female'] as PresenterGender[]).map(g => (
                      <button key={g} onClick={() => update('presenterGender', g)} className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-all ${form.presenterGender === g ? 'border-primary/50 bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted/50'}`}>
                        {g === 'male' ? '👨 Male' : '👩 Female'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Age Range</label>
                  <select value={form.ageRange} onChange={e => update('ageRange', e.target.value as AgeRange)} className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm">
                    {AGE_RANGES.map(ar => <option key={ar.value} value={ar.value}>{ar.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="flex gap-2">
                <button onClick={() => setStep(1)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button onClick={generateScripts} disabled={loadingScripts} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {loadingScripts ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating Scripts...</> : <><Sparkles className="w-4 h-4" /> Generate Scripts</>}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Script selection */}
          {step === 3 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Choose a Script</h3>
              <p className="text-xs text-muted-foreground">Select one of the AI-generated scripts or edit to customize.</p>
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
                        <div className="flex items-center gap-1">
                          <button onClick={() => setEditingScriptIdx(isEditing ? null : idx)} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                          </button>
                        </div>
                      </div>
                      {isEditing ? (
                        <textarea
                          value={script.narration}
                          onChange={e => {
                            const newScripts = [...(form.scripts || [])];
                            newScripts[idx] = { ...script, narration: e.target.value };
                            setForm(prev => ({ ...prev, scripts: newScripts }));
                          }}
                          rows={4}
                          className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                        />
                      ) : (
                        <p className="text-xs text-foreground/80 line-clamp-4">{script.narration}</p>
                      )}
                      <div className="flex flex-wrap gap-1 mt-2">
                        {script.sellingPoints.map((sp, si) => (
                          <span key={si} className="px-2 py-0.5 rounded-full bg-muted text-[10px] text-muted-foreground">{sp}</span>
                        ))}
                      </div>
                      <button onClick={() => { setForm(prev => ({ ...prev, selectedScript: script })); setEditingScriptIdx(null); }} className={`mt-3 w-full py-2 rounded-lg text-xs font-medium transition-all ${isSelected ? 'bg-primary text-primary-foreground' : 'bg-secondary border border-border text-foreground hover:bg-muted'}`}>
                        {isSelected ? '✓ Selected' : 'Select This Script'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setStep(2)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button onClick={generateTimeline} disabled={!form.selectedScript || loadingTimeline} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {loadingTimeline ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating Timeline...</> : <><ArrowRight className="w-4 h-4" /> Generate Timeline</>}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Timeline review + Generate */}
          {step === 4 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><Play className="w-4 h-4" /> Video Timeline</h3>
              <p className="text-xs text-muted-foreground">Review the second-by-second breakdown of your video ad.</p>
              <div className="space-y-1 max-h-72 overflow-y-auto rounded-xl border border-border p-3 bg-secondary/30">
                {(form.timeline || []).map((entry, idx) => (
                  <div key={idx} className="flex gap-3 py-2 border-b border-border/50 last:border-0">
                    <div className="w-12 shrink-0 text-right">
                      <span className="text-xs font-mono font-semibold text-primary">{entry.timestamp}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-foreground">{entry.visual}</p>
                      {entry.textOverlay && <p className="text-[10px] text-primary mt-0.5">📝 {entry.textOverlay}</p>}
                      {entry.narration && <p className="text-[10px] text-muted-foreground mt-0.5">🎙️ {entry.narration}</p>}
                      {entry.transition && <p className="text-[10px] text-muted-foreground/70 mt-0.5">↔ {entry.transition}</p>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setStep(3)} className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button onClick={() => onSubmit(form)} disabled={isGenerating} className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {isGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><Sparkles className="w-4 h-4" /> Generate Video ({VIDEO_AD_CREDIT_COST} credits)</>}
                </button>
              </div>
            </div>
          )}

        </motion.div>
      </AnimatePresence>
    </div>
  );
}
