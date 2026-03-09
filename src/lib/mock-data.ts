import { Project, StyleSeed } from '@/types/project';

const STYLE_COLORS = ['#7C3AED', '#06B6D4', '#F43F5E', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];
const LIGHTING: StyleSeed['lightingStyle'][] = ['studio', 'natural', 'dramatic', 'neon', 'golden-hour'];
const ANGLES: StyleSeed['cameraAngle'][] = ['front', 'hero', '45-degree', 'top-down', 'close-up'];
const MOODS: StyleSeed['mood'][] = ['premium', 'playful', 'minimal', 'bold', 'organic'];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateStyleSeed(): StyleSeed {
  return {
    hex: pick(STYLE_COLORS),
    lightingStyle: pick(LIGHTING),
    cameraAngle: pick(ANGLES),
    mood: pick(MOODS),
  };
}

export function generateMockSections(name: string, description: string) {
  return [
    {
      id: '1',
      type: 'hero' as const,
      content: {
        headline: `Discover ${name}`,
        subheadline: description.slice(0, 120) + (description.length > 120 ? '...' : ''),
        cta: 'Get Started Today',
      },
    },
    {
      id: '2',
      type: 'evidence' as const,
      content: {
        stats: [
          { label: 'Customer Satisfaction', value: 98, suffix: '%' },
          { label: 'Products Delivered', value: 12500, suffix: '+' },
          { label: 'Countries Served', value: 45, suffix: '' },
          { label: 'Five-Star Reviews', value: 4800, suffix: '+' },
        ],
      },
    },
    {
      id: '3',
      type: 'comparison' as const,
      content: {
        title: 'Why Choose Us?',
        before: {
          label: 'Without ' + name,
          points: ['Wasted time on manual processes', 'Inconsistent results', 'High costs, low returns'],
        },
        after: {
          label: 'With ' + name,
          points: ['Automated, seamless workflow', 'Professional quality every time', 'Maximize ROI instantly'],
        },
      },
    },
    {
      id: '4',
      type: 'features' as const,
      content: {
        title: 'Built For Performance',
        features: [
          { title: 'Lightning Fast', desc: 'Optimized for speed and conversion' },
          { title: 'AI-Powered', desc: 'Smart content generation at scale' },
          { title: 'Mobile First', desc: 'Designed for social media traffic' },
          { title: 'Analytics Ready', desc: 'Track every interaction' },
          { title: 'SEO Optimized', desc: 'Rank higher, convert more' },
          { title: 'Export Anywhere', desc: 'React/Tailwind code export' },
        ],
      },
    },
    {
      id: '5',
      type: 'cta' as const,
      content: {
        headline: `Ready to Transform Your Presence?`,
        subtext: `Join thousands who trust ${name}`,
        buttonText: 'Start Free Trial',
      },
    },
  ];
}

export const MOCK_PROJECTS: Project[] = [
  {
    id: '1',
    name: 'BrewMaster Pro',
    description: 'Premium coffee maker with AI temperature control',
    targetCountry: 'United States',
    price: '299',
    currency: 'USD',
    language: 'English',
    styleSeed: { hex: '#7C3AED', lightingStyle: 'studio', cameraAngle: 'hero', mood: 'premium' },
    sections: generateMockSections('BrewMaster Pro', 'Premium coffee maker with AI temperature control'),
    status: 'ready',
    slug: 'brewmaster-pro',
    createdAt: '2026-03-01',
    updatedAt: '2026-03-08',
  },
  {
    id: '2',
    name: 'Zen Garden Kit',
    description: 'Minimalist desktop zen garden for stress relief',
    targetCountry: 'Japan',
    price: '4500',
    currency: 'JPY',
    language: 'Japanese',
    styleSeed: { hex: '#10B981', lightingStyle: 'natural', cameraAngle: '45-degree', mood: 'organic' },
    sections: generateMockSections('Zen Garden Kit', 'Minimalist desktop zen garden for stress relief'),
    status: 'published',
    slug: 'zen-garden-kit',
    createdAt: '2026-02-15',
    updatedAt: '2026-03-05',
  },
  {
    id: '3',
    name: 'HyperFit Band',
    description: 'Next-gen fitness tracker with real-time coaching',
    targetCountry: 'Germany',
    price: '149',
    currency: 'EUR',
    language: 'German',
    styleSeed: { hex: '#F43F5E', lightingStyle: 'dramatic', cameraAngle: 'close-up', mood: 'bold' },
    sections: generateMockSections('HyperFit Band', 'Next-gen fitness tracker with real-time coaching'),
    status: 'draft',
    createdAt: '2026-03-07',
    updatedAt: '2026-03-09',
  },
];
