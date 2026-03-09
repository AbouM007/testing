import { useState } from 'react';
import { Palette } from 'lucide-react';

const PRESET_COLORS = [
  '#7C3AED', '#06B6D4', '#F43F5E', '#10B981', '#F59E0B',
  '#8B5CF6', '#EC4899', '#3B82F6', '#EF4444', '#14B8A6',
  '#D946EF', '#F97316', '#6366F1', '#84CC16', '#0EA5E9',
];

interface ColorHarmonyPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

export function ColorHarmonyPicker({ value, onChange }: ColorHarmonyPickerProps) {
  const [customOpen, setCustomOpen] = useState(false);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
        <Palette className="w-4 h-4" /> Color Harmony
      </label>
      <p className="text-xs text-muted-foreground">
        Pick one base color — it sets the background, accents & buttons for all AI images.
      </p>
      <div className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className="w-8 h-8 rounded-full border-2 transition-all hover:scale-110 active:scale-95 touch-manipulation"
            style={{
              background: hex,
              borderColor: value === hex ? 'white' : 'transparent',
              boxShadow: value === hex ? `0 0 0 2px ${hex}, 0 0 12px ${hex}60` : 'none',
            }}
            aria-label={`Select color ${hex}`}
          />
        ))}
        {/* Custom color input */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setCustomOpen(!customOpen)}
            className="w-8 h-8 rounded-full border-2 border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-foreground transition-colors"
            aria-label="Custom color"
          >
            <span className="text-xs font-bold">#</span>
          </button>
          {customOpen && (
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="absolute top-10 left-0 w-10 h-8 cursor-pointer border-0 p-0 bg-transparent"
            />
          )}
        </div>
      </div>
      {/* Current color display */}
      <div className="flex items-center gap-2 mt-1">
        <div className="w-4 h-4 rounded-sm" style={{ background: value }} />
        <span className="text-xs font-mono text-muted-foreground">{value}</span>
      </div>
    </div>
  );
}
