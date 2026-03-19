/**
 * Centralized plan tier utilities.
 * Plan names stored in DB: free, quick_start, solo_seller, growth_master, agency_elite
 * Legacy names that may still appear: starter, tester, pro, expert, team, studio
 */

const BASIC_PLANS = ['free', 'starter', 'tester', 'quick_start'];
const SOLO_AND_ABOVE = ['solo_seller', 'growth_master', 'agency_elite', 'pro', 'expert', 'team', 'studio'];
const GROWTH_AND_ABOVE = ['growth_master', 'agency_elite', 'expert', 'team', 'studio'];

function normalize(plan?: string | null): string {
  return (plan || 'free').toLowerCase().trim();
}

/** User has no paid plan at all */
export function isFree(plan?: string | null): boolean {
  const p = normalize(plan);
  return p === 'free' || p === '';
}

/** User is on Basic tier (quick_start / tester) — most restrictive paid plan */
export function isBasic(plan?: string | null): boolean {
  const p = normalize(plan);
  return p === 'quick_start' || p === 'tester';
}

/** Solo Seller tier or above — unlocks all downloads, publishing, CRM */
export function isSoloSellerPlus(plan?: string | null): boolean {
  return SOLO_AND_ABOVE.includes(normalize(plan));
}

/** Growth tier or above — priority AI, premium support */
export function isGrowthPlus(plan?: string | null): boolean {
  return GROWTH_AND_ABOVE.includes(normalize(plan));
}

/** Can user download in the given format? Basic = WebP only */
export function canDownloadFormat(plan?: string | null, format?: string): boolean {
  if (isFree(plan)) return false;
  if (isBasic(plan)) return format === 'webp';
  return true; // Solo Seller+ gets all formats
}

/** Can user publish landing pages? Requires Solo Seller+ */
export function canPublish(plan?: string | null): boolean {
  return isSoloSellerPlus(plan);
}

/** Can user access CRM features (Pixels, Orders)? Requires Solo Seller+ */
export function canAccessCRM(plan?: string | null): boolean {
  return isSoloSellerPlus(plan);
}

/** Can user select the given LP type? Basic = simple only */
export function canSelectLPType(plan?: string | null, lpType?: string): boolean {
  if (lpType === 'simple') return true;
  // Free users can still select if they have credits (first LP free flow)
  if (isFree(plan)) return true;
  if (isBasic(plan)) return false; // Basic only gets simple
  return true;
}

/** List of download formats available for the user's plan */
export function availableFormats(plan?: string | null): ('png' | 'jpeg' | 'webp')[] {
  if (isFree(plan)) return [];
  if (isBasic(plan)) return ['webp'];
  return ['png', 'jpeg', 'webp'];
}

/** Get the plan tier label for display */
export function planTierLabel(plan?: string | null): string {
  const p = normalize(plan);
  if (p === 'quick_start' || p === 'tester') return 'Basic';
  if (p === 'solo_seller') return 'Solo Seller';
  if (p === 'growth_master' || p === 'pro') return 'Growth';
  if (p === 'agency_elite' || p === 'expert') return 'Agency ELITE';
  return 'Free';
}
