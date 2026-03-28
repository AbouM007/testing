import { useState } from 'react';
import { X, Sparkles } from 'lucide-react';

export function RebrandBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="relative bg-gradient-to-r from-violet-600 via-primary to-blue-600 text-white text-center py-2.5 px-10 text-sm font-bold tracking-wide z-50">
      <span className="inline-flex items-center gap-2">
        <Sparkles className="w-4 h-4 shrink-0" />
        PageZ is becoming <span className="font-black">CreaX</span> — Stay tuned for the EVOLUTION
        <Sparkles className="w-4 h-4 shrink-0" />
      </span>
      <button
        onClick={() => setDismissed(true)}
        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/20 transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
