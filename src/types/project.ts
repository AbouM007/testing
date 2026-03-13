export interface StyleSeed {
  hex: string;
  lightingStyle: 'studio' | 'natural' | 'dramatic' | 'neon' | 'golden-hour';
  cameraAngle: 'front' | 'hero' | '45-degree' | 'top-down' | 'close-up';
  mood: 'premium' | 'playful' | 'minimal' | 'bold' | 'organic';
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
  status: 'draft' | 'generating' | 'ready' | 'published';
  slug?: string;
  createdAt: string;
  updatedAt: string;
}

export type LandingPageType = 'simple' | 'detailed' | 'advanced';

export const LP_TYPES: { value: LandingPageType; label: string; description: string; blocks: number; credits: number }[] = [
  { value: 'simple', label: 'Simple', description: 'Clean & effective — 4 rich blocks with all essentials, straight to the point.', blocks: 4, credits: 5 },
  { value: 'detailed', label: 'Detailed', description: '8 blocks with more details, comparisons, testimonials & trust signals.', blocks: 8, credits: 8 },
  { value: 'advanced', label: 'Advanced', description: '10 blocks — the complete package with every section and maximum impact.', blocks: 10, credits: 10 },
];

export interface IntakeFormData {
  productUrl: string;
  productName: string;
  productDescription: string;
  imageFile?: File;
  imageUrl?: string;
  targetCountry: string;
  price: string;
  currency: string;
  language: string;
  brandColor?: string;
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
