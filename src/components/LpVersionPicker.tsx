import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/LanguageContext';

export interface LpVersion {
  images: string[];
  label: string;
  createdAt: string;
}

interface LpVersionPickerProps {
  open: boolean;
  onClose: () => void;
  versions: LpVersion[];
  currentIndex: number;
  onSelect: (versionIndex: number) => void;
}

export function LpVersionPicker({ open, onClose, versions, currentIndex, onSelect }: LpVersionPickerProps) {
  const [selectedIndex, setSelectedIndex] = useState(currentIndex);
  const { lang } = useLanguage();

  const selected = versions[selectedIndex];
  if (!selected) return null;

  const isAr = lang === 'ar';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            {isAr ? 'اختر إصدار الصفحة' : 'Choose LP Version'}
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? `${versions.length} إصدار متاح. اختر الإصدار الذي تريد استخدامه.`
              : `${versions.length} version${versions.length > 1 ? 's' : ''} available. Pick the one you want to use.`}
          </DialogDescription>
        </DialogHeader>

        {/* Preview: show first block of selected version as thumbnail */}
        <div className="relative rounded-lg overflow-hidden border border-border bg-black aspect-[9/16] max-h-[40vh]">
          {selected.images[0] && (
            <img
              src={selected.images[0]}
              alt={selected.label}
              className="w-full h-full object-cover object-top"
            />
          )}

          {/* Version badge */}
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-background/80 backdrop-blur-sm border border-border text-xs font-medium">
            {selected.label}
          </div>

          {/* Nav arrows */}
          {versions.length > 1 && (
            <>
              <button
                onClick={() => setSelectedIndex(Math.max(0, selectedIndex - 1))}
                disabled={selectedIndex === 0}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors disabled:opacity-30"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSelectedIndex(Math.min(versions.length - 1, selectedIndex + 1))}
                disabled={selectedIndex === versions.length - 1}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors disabled:opacity-30"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Version thumbnails */}
        {versions.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {versions.map((v, i) => (
              <button
                key={i}
                onClick={() => setSelectedIndex(i)}
                className={`relative flex-shrink-0 w-16 h-28 rounded-lg overflow-hidden border-2 transition-all ${
                  i === selectedIndex
                    ? 'border-primary ring-2 ring-primary/30'
                    : i === currentIndex
                      ? 'border-emerald-500/50'
                      : 'border-border hover:border-muted-foreground/50'
                }`}
              >
                {v.images[0] && (
                  <img src={v.images[0]} alt={v.label} className="w-full h-full object-cover object-top" />
                )}
                <div className="absolute bottom-0 inset-x-0 bg-background/80 text-[10px] text-center py-0.5 font-medium truncate px-0.5">
                  {v.label}
                </div>
                {i === selectedIndex && (
                  <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-primary-foreground" />
                  </div>
                )}
                {i === currentIndex && i !== selectedIndex && (
                  <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-white" />
                  </div>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition-colors"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            onClick={() => { onSelect(selectedIndex); onClose(); }}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Check className="w-3.5 h-3.5 inline mr-1.5" />
            {isAr ? 'استخدم هذا الإصدار' : 'Use This Version'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
