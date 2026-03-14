import { useState } from 'react';
import { Palette, X, Sparkles } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

const PRESET_COLORS = [
  '#7C3AED', '#06B6D4', '#F43F5E', '#10B981', '#F59E0B',
  '#8B5CF6', '#EC4899', '#3B82F6', '#EF4444', '#14B8A6',
  '#D946EF', '#F97316', '#6366F1', '#84CC16', '#0EA5E9',
];

const MAX_COLORS = 3;

interface ColorHarmonyPickerProps {
  value: string[];
  onChange: (colors: string[]) => void;
}

export function ColorHarmonyPicker({ value, onChange }: ColorHarmonyPickerProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const aiMode = value.length === 0;

  const toggleAiMode = (on: boolean) => {
    onChange(on ? [] : ['#7C3AED']);
  };

  const addColor = (hex: string) => {
    if (aiMode) return;
    // If already selected, remove it
    if (value.includes(hex)) {
      onChange(value.filter(c => c !== hex));
      return;
    }
    if (value.length >= MAX_COLORS) return;
    onChange([...value, hex]);
  };

  const removeColor = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
        <Palette className="w-4 h-4" /> Color Palette
      </label>

      {/* AI Auto Toggle */}
      <div className="flex items-center justify-between p-3 rounded-lg bg-secondary border border-border">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <div>
            <p className="text-sm font-medium text-foreground">Let AI choose colors</p>
            <p className="text-xs text-muted-foreground">AI picks the best palette for your product</p>
          </div>
        </div>
        <Switch checked={aiMode} onCheckedChange={toggleAiMode} />
      </div>

      {!aiMode && (
        <>
          <p className="text-xs text-muted-foreground">
            Pick 1–3 colors. The first one is the <strong>main</strong> color.
          </p>

          {/* Selected palette chips */}
          {value.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {value.map((hex, i) => (
                <div
                  key={`${hex}-${i}`}
                  className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-full border border-border bg-secondary"
                >
                  <div className="w-5 h-5 rounded-full shrink-0" style={{ background: hex }} />
                  <span className="text-xs font-mono text-foreground">{hex}</span>
                  {i === 0 && (
                    <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4">
                      Main
                    </Badge>
                  )}
                  {i > 0 && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                      Accent
                    </Badge>
                  )}
                  <button
                    type="button"
                    onClick={() => removeColor(i)}
                    className="p-0.5 rounded-full hover:bg-muted transition-colors"
                  >
                    <X className="w-3 h-3 text-muted-foreground" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Preset grid */}
          <div className="flex flex-wrap gap-2">
            {PRESET_COLORS.map((hex) => {
              const isSelected = value.includes(hex);
              const isFull = value.length >= MAX_COLORS && !isSelected;
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => addColor(hex)}
                  disabled={isFull}
                  className={`w-8 h-8 rounded-full border-2 transition-all hover:scale-110 active:scale-95 touch-manipulation ${isFull ? 'opacity-30 cursor-not-allowed' : ''}`}
                  style={{
                    background: hex,
                    borderColor: isSelected ? 'white' : 'transparent',
                    boxShadow: isSelected ? `0 0 0 2px ${hex}, 0 0 12px ${hex}60` : 'none',
                  }}
                  aria-label={`${isSelected ? 'Remove' : 'Select'} color ${hex}`}
                />
              );
            })}
            {/* Custom color input */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCustomOpen(!customOpen)}
                disabled={value.length >= MAX_COLORS}
                className="w-8 h-8 rounded-full border-2 border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Custom color"
              >
                <span className="text-xs font-bold">#</span>
              </button>
              {customOpen && value.length < MAX_COLORS && (
                <input
                  type="color"
                  defaultValue="#7C3AED"
                  onChange={(e) => {
                    const hex = e.target.value;
                    if (!value.includes(hex)) {
                      onChange([...value, hex]);
                    }
                    setCustomOpen(false);
                  }}
                  className="absolute top-10 left-0 w-10 h-8 cursor-pointer border-0 p-0 bg-transparent"
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
