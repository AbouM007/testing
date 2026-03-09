import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IntakeFormData, COUNTRIES, CURRENCIES, LANGUAGES } from '@/types/project';
import { ArrowLeft, ArrowRight, Sparkles, Globe, DollarSign, ImagePlus, X } from 'lucide-react';

const STEPS = ['Product', 'Market', 'Visuals', 'Review'];

interface IntakeFormProps {
  onSubmit: (data: IntakeFormData) => void;
  onChange?: (data: IntakeFormData) => void;
}

export function IntakeForm({ onSubmit, onChange }: IntakeFormProps) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<IntakeFormData>({
    productName: '',
    productDescription: '',
    targetCountry: 'Morocco',
    price: '',
    currency: 'MAD',
    language: 'Arabic (Darija)',
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const update = (key: keyof IntakeFormData, value: any) => {
    const updated = { ...form, [key]: value };
    setForm(updated);
    onChange?.(updated);
  };

  const next = () => setStep(s => Math.min(s + 1, 3));
  const prev = () => setStep(s => Math.max(s - 1, 0));

  const canProceed = () => {
    if (step === 0) return form.productName.length > 0 && form.productDescription.length > 0;
    if (step === 1) return form.price.length > 0;
    return true;
  };

  const handleImageFile = useCallback((file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    update('imageFile', file);
  }, [form]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (step !== 2) return;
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
    const file = e.dataTransfer.files[0];
    handleImageFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();

  const removeImage = () => {
    setPreviewUrl(null);
    update('imageFile', undefined);
  };

  const slideVariants = {
    enter: { x: 40, opacity: 0 },
    center: { x: 0, opacity: 1 },
    exit: { x: -40, opacity: 0 },
  };

  return (
    <div className="w-full max-w-lg mx-auto">
      {/* Step indicators */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((label, i) => (
          <div key={label} className="flex-1">
            <div className={`h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-primary' : 'bg-border'}`} />
            <span className={`text-xs mt-1.5 block ${i <= step ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.25 }}
          className="space-y-5"
        >
          {/* Step 0: Product */}
          {step === 0 && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Product Name</label>
                <input
                  value={form.productName}
                  onChange={e => update('productName', e.target.value)}
                  placeholder="e.g., BrewMaster Pro"
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Product Description</label>
                <textarea
                  value={form.productDescription}
                  onChange={e => update('productDescription', e.target.value)}
                  placeholder="Describe your product in 2-3 sentences..."
                  rows={4}
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all resize-none"
                />
              </div>
            </>
          )}

          {/* Step 1: Market */}
          {step === 1 && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Globe className="w-4 h-4" /> Target Country
                </label>
                <select
                  value={form.targetCountry}
                  onChange={e => update('targetCountry', e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {COUNTRIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" /> Price
                  </label>
                  <input
                    value={form.price}
                    onChange={e => update('price', e.target.value)}
                    placeholder="299"
                    type="number"
                    className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Currency</label>
                  <select
                    value={form.currency}
                    onChange={e => update('currency', e.target.value)}
                    className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    {CURRENCIES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Language</label>
                <select
                  value={form.language}
                  onChange={e => update('language', e.target.value)}
                  className="w-full px-4 py-3 rounded-lg bg-secondary border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {LANGUAGES.map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
            </>
          )}

          {/* Step 2: Visuals */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5 mb-1">
                  <ImagePlus className="w-4 h-4" /> Product Image
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <p className="text-xs text-muted-foreground mb-3">
                  Paste (Ctrl+V), drag & drop, or click to upload. Our AI will generate visuals even without an image.
                </p>
              </div>

              {previewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-border">
                  <img src={previewUrl} alt="Product preview" className="w-full h-52 object-cover" />
                  <button
                    onClick={removeImage}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors"
                  >
                    <X className="w-4 h-4 text-foreground" />
                  </button>
                  <div className="absolute bottom-2 left-2 px-2 py-1 rounded-md bg-background/80 backdrop-blur-sm text-xs text-foreground">
                    ✓ Image added — AI will use this as reference
                  </div>
                </div>
              ) : (
                <div
                  ref={dropRef}
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) handleImageFile(file);
                    };
                    input.click();
                  }}
                  className="border-2 border-dashed border-border rounded-xl p-10 text-center hover:border-primary/50 transition-colors cursor-pointer select-none"
                >
                  <ImagePlus className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
                  <p className="text-sm text-foreground font-medium">Paste, drag & drop, or click</p>
                  <p className="text-xs text-muted-foreground mt-1">PNG, JPG, WEBP up to 10MB</p>
                  <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                    <span>⌘V</span> or <span>Ctrl+V</span> to paste from clipboard
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Review */}
          {step === 3 && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-foreground">Review & Generate</h3>
              <div className="space-y-3 glass rounded-xl p-5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Product</span>
                  <span className="text-foreground font-medium">{form.productName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Market</span>
                  <span className="text-foreground font-medium">{form.targetCountry}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Price</span>
                  <span className="text-foreground font-medium">{form.price} {form.currency}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Language</span>
                  <span className="text-foreground font-medium">{form.language}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Image</span>
                  <span className="text-foreground font-medium">{form.imageFile ? '✓ Provided' : 'AI Generated'}</span>
                </div>
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground line-clamp-3">{form.productDescription}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground text-center">
                🎨 AI will generate 4 cinematic images for your landing page
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex justify-between mt-8">
        <button
          onClick={prev}
          disabled={step === 0}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        {step < 3 ? (
          <button
            onClick={next}
            disabled={!canProceed()}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-all"
          >
            Next <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => onSubmit(form)}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 animate-glow-pulse transition-all"
          >
            <Sparkles className="w-4 h-4" /> Generate Landing Page
          </button>
        )}
      </div>
    </div>
  );
}
