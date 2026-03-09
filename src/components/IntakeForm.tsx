import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IntakeFormData, COUNTRIES, CURRENCIES, LANGUAGES } from '@/types/project';
import { ArrowLeft, ArrowRight, Sparkles, Upload, Globe, DollarSign } from 'lucide-react';

const STEPS = ['Product', 'Market', 'Visuals', 'Review'];

interface IntakeFormProps {
  onSubmit: (data: IntakeFormData) => void;
}

export function IntakeForm({ onSubmit }: IntakeFormProps) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<IntakeFormData>({
    productName: '',
    productDescription: '',
    targetCountry: 'Morocco',
    price: '',
    currency: 'MAD',
    language: 'Arabic (Darija)',
  });

  const update = (key: keyof IntakeFormData, value: any) => setForm(f => ({ ...f, [key]: value }));
  const next = () => setStep(s => Math.min(s + 1, 3));
  const prev = () => setStep(s => Math.max(s - 1, 0));

  const canProceed = () => {
    if (step === 0) return form.productName.length > 0 && form.productDescription.length > 0;
    if (step === 1) return form.price.length > 0;
    return true;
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
            <div
              className={`h-1 rounded-full transition-colors duration-300 ${
                i <= step ? 'bg-primary' : 'bg-border'
              }`}
            />
            <span className={`text-xs mt-1.5 block ${i <= step ? 'text-primary' : 'text-muted-foreground'}`}>
              {label}
            </span>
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

          {step === 2 && (
            <div className="space-y-4">
              <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                <Upload className="w-4 h-4" /> Product Image (optional)
              </label>
              <div className="border-2 border-dashed border-border rounded-xl p-10 text-center hover:border-primary/50 transition-colors cursor-pointer">
                <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground">Drag and drop or click to upload</p>
                <p className="text-xs text-muted-foreground mt-1">PNG, JPG up to 10MB</p>
              </div>
              <p className="text-xs text-muted-foreground">
                If no image is provided, our AI will generate product visuals based on your description.
              </p>
            </div>
          )}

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
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground line-clamp-3">{form.productDescription}</p>
                </div>
              </div>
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
