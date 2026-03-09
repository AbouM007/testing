import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RotateCcw, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

interface BlockVersionPickerProps {
  open: boolean;
  onClose: () => void;
  versions: string[];
  blockLabel: string;
  onSelect: (imageUrl: string) => void;
}

export function BlockVersionPicker({ open, onClose, versions, blockLabel, onSelect }: BlockVersionPickerProps) {
  const [selectedIndex, setSelectedIndex] = useState(versions.length - 1);

  // Reset selection when versions change
  const currentVersions = versions;
  const selected = currentVersions[selectedIndex] || currentVersions[currentVersions.length - 1];

  const isOriginal = selectedIndex === 0;
  const isLatest = selectedIndex === currentVersions.length - 1;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-primary" />
            Choose Version — {blockLabel}
          </DialogTitle>
          <DialogDescription>
            {currentVersions.length} version{currentVersions.length > 1 ? 's' : ''} available. Pick the one you want to use.
          </DialogDescription>
        </DialogHeader>

        {/* Main preview */}
        <div className="relative rounded-lg overflow-hidden border border-border bg-black aspect-[9/16] max-h-[50vh]">
          <img
            src={selected}
            alt={`Version ${selectedIndex + 1}`}
            className="w-full h-full object-contain"
          />

          {/* Version badge */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background/80 backdrop-blur-sm border border-border text-xs font-medium">
            {isOriginal ? (
              <><RotateCcw className="w-3 h-3" /> Original</>
            ) : (
              <><Sparkles className="w-3 h-3 text-primary" /> Edit {selectedIndex}</>
            )}
          </div>

          {/* Nav arrows */}
          {currentVersions.length > 1 && (
            <>
              <button
                onClick={() => setSelectedIndex(Math.max(0, selectedIndex - 1))}
                disabled={selectedIndex === 0}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors disabled:opacity-30"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSelectedIndex(Math.min(currentVersions.length - 1, selectedIndex + 1))}
                disabled={selectedIndex === currentVersions.length - 1}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-background transition-colors disabled:opacity-30"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Thumbnails */}
        {currentVersions.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {currentVersions.map((url, i) => (
              <button
                key={i}
                onClick={() => setSelectedIndex(i)}
                className={`relative flex-shrink-0 w-16 h-28 rounded-lg overflow-hidden border-2 transition-all ${
                  i === selectedIndex
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'border-border hover:border-muted-foreground/50'
                }`}
              >
                <img src={url} alt={`v${i + 1}`} className="w-full h-full object-cover" />
                <div className="absolute bottom-0 inset-x-0 bg-background/80 text-[10px] text-center py-0.5 font-medium">
                  {i === 0 ? 'Original' : `Edit ${i}`}
                </div>
                {i === selectedIndex && (
                  <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-primary-foreground" />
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
            Cancel
          </button>
          <button
            onClick={() => onSelect(selected)}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Check className="w-3.5 h-3.5 inline mr-1.5" />
            Use This Version
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
