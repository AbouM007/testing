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

export type LandingPageType = 'simple' | 'detailed' | 'advanced' | 'test';

export type AdImageSize = '1:1' | '3:4' | '4:5' | '9:16';

export const AD_IMAGE_SIZES: { value: AdImageSize; label: string; description: string; width: number; height: number }[] = [
  { value: '1:1', label: 'Square', description: 'Facebook / Instagram Feed', width: 2048, height: 2048 },
  { value: '3:4', label: 'Portrait', description: 'Pinterest / Feed Ads', width: 1536, height: 2048 },
  { value: '4:5', label: 'Tall', description: 'Instagram / Facebook Feed', width: 1638, height: 2048 },
  { value: '9:16', label: 'Story', description: 'Stories / Reels / TikTok', width: 1152, height: 2048 },
];

export const AD_IMAGE_CREDIT_COST = 3;

// Video Ad types
export type VideoAdSize = '9:16' | '3:4' | '16:9';
export type VideoAdLength = 10 | 15 | 20 | 30 | 40 | 45 | 50 | 60;
export type VideoAdType = 'ugc' | 'review' | 'promotional' | 'unboxing' | 'dialog' | 'asmr' | 'how_to' | 'reaction';
export type PresenterGender = 'male' | 'female';
export type AgeRange = '18-25' | '25-35' | '35-45' | '45+';

export const VIDEO_AD_CREDIT_COST_15 = 15;
export const VIDEO_AD_CREDIT_COST_30 = 30;
export const VIDEO_AD_CREDIT_COST_45 = 40;
export const VIDEO_AD_CREDIT_COST = 15; // minimum (for access checks)
export function getVideoAdCreditCost(videoLength: number): number {
  if (videoLength >= 60) return 60;
  if (videoLength >= 50) return 50;
  if (videoLength >= 45) return VIDEO_AD_CREDIT_COST_45;
  if (videoLength >= 40) return VIDEO_AD_CREDIT_COST_45;
  if (videoLength >= 30) return VIDEO_AD_CREDIT_COST_30;
  if (videoLength >= 20) return 20;
  return VIDEO_AD_CREDIT_COST_15;
}

export const VIDEO_SIZES: { value: VideoAdSize; label: string; description: string }[] = [
  { value: '9:16', label: 'Story / Vertical', description: 'Stories, Reels, TikTok' },
  { value: '3:4', label: 'Portrait', description: 'Feed Ads' },
  { value: '16:9', label: 'Landscape', description: 'YouTube, Horizontal Ads' },
];

export const VIDEO_LENGTHS: { value: VideoAdLength; label: string; description: string }[] = [
  { value: 15, label: '15s', description: 'Quick hook ad' },
  { value: 30, label: '30s', description: 'Standard ad' },
  { value: 45, label: '45s', description: 'Extended ad' },
];

export const VIDEO_TYPES: { value: VideoAdType; label: string; description: string; icon: string }[] = [
  { value: 'ugc', label: 'UGC', description: 'User-generated content style', icon: '📱' },
  { value: 'review', label: 'Review', description: 'Product review & testimonial', icon: '⭐' },
  { value: 'promotional', label: 'Promotional', description: 'Brand promotional ad', icon: '🎯' },
  { value: 'unboxing', label: 'Unboxing', description: 'Unboxing experience', icon: '📦' },
];

export const AGE_RANGES: { value: AgeRange; label: string }[] = [
  { value: '18-25', label: '18–25' },
  { value: '25-35', label: '25–35' },
  { value: '35-45', label: '35–45' },
  { value: '45+', label: '45+' },
];

export const ARABIC_DIALECTS = [
  'Moroccan Darija', 'Egyptian Arabic', 'Saudi Arabic', 'Levantine Arabic',
  'Gulf Arabic', 'Tunisian Arabic', 'Algerian Arabic',
];

export interface VideoScript {
  title: string;
  tone: string;
  narration: string;
  sellingPoints: string[];
  productInteraction?: string;
  brollVisual?: string;
}

export interface VideoTimelineEntry {
  timestamp: string;
  visual: string;
  textOverlay?: string;
  narration?: string;
  transition?: string;
}

export interface VideoIntakeFormData {
  productUrl: string;
  productName: string;
  productDescription: string;
  imageFile?: File;
  imageUrl?: string;
  productImageBase64?: string;
  targetCountry: string;
  language: string;
  dialect?: string;
  price: string;
  currency: string;
  videoType: VideoAdType;
  videoSize: VideoAdSize;
  videoLength: VideoAdLength;
  presenterGender: PresenterGender;
  ageRange: AgeRange;
  brandColor?: string[];
  showCaptions?: boolean;
  showDesignElements?: boolean;
  // AI-generated
  scripts?: VideoScript[];
  selectedScript?: VideoScript;
  timeline?: VideoTimelineEntry[];
}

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

export const LP_TYPES: { value: LandingPageType; label: string; description: string; blocks: number; credits: number; adminOnly?: boolean }[] = [
  { value: 'simple', label: 'Simple', description: 'Clean & effective — 4 rich blocks with all essentials, straight to the point.', blocks: 4, credits: 5 },
  { value: 'detailed', label: 'Detailed', description: '5 detailed blocks with comparisons, testimonials, specs & trust signals.', blocks: 5, credits: 8 },
  { value: 'advanced', label: 'Advanced', description: '6 premium blocks — the complete package with every detail and maximum impact.', blocks: 6, credits: 10 },
  { value: 'test', label: 'Test LP', description: '3 ultra-tall 4K blocks (1:8 ratio) — internal testing only.', blocks: 3, credits: 2, adminOnly: true },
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
