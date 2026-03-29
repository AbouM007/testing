import { useState } from 'react';
import { X, Sparkles } from 'lucide-react';

export function RebrandBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="relative bg-gradient-to-r from-violet-600 via-primary to-blue-600 text-white text-center py-2.5 px-4 sm:px-10 text-sm font-bold tracking-wide z-50">
      <span className="inline-flex items-center justify-center gap-2 pr-6">
        <Sparkles className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
        <span className="flex flex-col sm:flex-row sm:gap-1.5 items-center leading-tight">
          <span>Welcome to <span className="font-black">CreaX</span> — formerly PageZ</span>
          <span className="hidden sm:inline">—</span>
          <span className="text-white/80 sm:text-white">Stay tuned for the EVOLUTION</span>
        </span>
        <Sparkles className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
      </span>
      <button
        onClick={() => setDismissed(true)}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/20 transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
