export interface StyleSeed {
  hex: string | string[];
  lightingStyle: 'studio' | 'natural' | 'dramatic' | 'neon' | 'golden-hour';
  cameraAngle: 'front' | 'hero' | '45-degree' | 'top-down' | 'close-up';
  mood: 'premium' | 'playful' | 'minimal' | 'bold' | 'organic';
}

/** Get the primary (first) hex color from a StyleSeed */
export function getPrimaryHex(hex: string | string[]): string {
  if (Array.isArray(hex)) return hex[0] || '#7C3AED';
  return hex || '#7C3AED';
}

export interface LandingSection {
  id: string;
  type: 'hero' | 'comparison' | 'evidence' | 'features' | 'cta';
  content: Record<string, any>;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  targetCountry: string;
  price: string;
  currency: string;
  language: string;
  imageUrl?: string;
  styleSeed: StyleSeed;
  sections: LandingSection[];
  status: 'draft' | 'generating' | 'ready' | 'published' | 'pending_payment';
  slug?: string;
  createdAt: string;
  updatedAt: string;
}

export type LandingPageType = 'simple' | 'detailed' | 'advanced';

export const LP_TYPES: { value: LandingPageType; label: string; description: string; blocks: number; credits: number }[] = [
  { value: 'simple', label: 'Simple', description: 'Clean & effective — 3 rich blocks with all essentials, straight to the point.', blocks: 3, credits: 5 },
  { value: 'detailed', label: 'Detailed', description: '4 detailed blocks with comparisons, testimonials, specs & trust signals.', blocks: 4, credits: 8 },
  { value: 'advanced', label: 'Advanced', description: '5 premium blocks — the complete package with every detail and maximum impact.', blocks: 5, credits: 10 },
];

export interface IntakeFormData {
  productUrl: string;
  productName: string;
  productDescription: string;
  imageFile?: File;
  imageUrl?: string;
  productImageBase64?: string;
  targetCountry: string;
  price: string;
  currency: string;
  language: string;
  brandColor?: string[];
  lpType?: LandingPageType;
  // Advanced optional fields
  offer?: string;
  delivery?: string;
  variants?: string;
  compareToPrice?: string;
  specialRequest?: string;
}

export const LIGHTING_STYLES: StyleSeed['lightingStyle'][] = ['studio', 'natural', 'dramatic', 'neon', 'golden-hour'];
export const CAMERA_ANGLES: StyleSeed['cameraAngle'][] = ['front', 'hero', '45-degree', 'top-down', 'close-up'];
export const MOODS: StyleSeed['mood'][] = ['premium', 'playful', 'minimal', 'bold', 'organic'];

export const COUNTRIES = [
  'Morocco', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France',
  'Japan', 'Australia', 'Brazil', 'India', 'Mexico', 'Spain', 'Italy',
  'Netherlands', 'South Korea', 'Saudi Arabia', 'UAE', 'Turkey', 'Algeria', 'Tunisia',
];

export const CURRENCIES = ['MAD', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'BRL', 'INR', 'MXN'];

export const LANGUAGES = [
  'Arabic (Darija)', 'Arabic', 'French', 'English', 'Spanish', 'German', 'Japanese', 'Portuguese',
  'Korean', 'Italian', 'Dutch', 'Turkish', 'Hindi',
];
