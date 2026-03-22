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

export type AdImageSize = '1:1' | '3:4' | '4:5' | '9:16';

export const AD_IMAGE_SIZES: { value: AdImageSize; label: string; description: string; width: number; height: number }[] = [
  { value: '1:1', label: 'Square', description: 'Facebook / Instagram Feed', width: 1024, height: 1024 },
  { value: '3:4', label: 'Portrait', description: 'Pinterest / Feed Ads', width: 768, height: 1024 },
  { value: '4:5', label: 'Tall', description: 'Instagram / Facebook Feed', width: 819, height: 1024 },
  { value: '9:16', label: 'Story', description: 'Stories / Reels / TikTok', width: 576, height: 1024 },
];

export const AD_IMAGE_CREDIT_COST = 3;

export interface AdIntakeFormData {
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
  imageSize: AdImageSize;
  // Advanced optional fields
  offer?: string;
  delivery?: string;
  variants?: string;
  compareToPrice?: string;
  specialRequest?: string;
}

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
