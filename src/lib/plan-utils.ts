/**
 * Centralized plan tier utilities.
 * Plan names stored in DB: free, quick_start, solo_seller, growth_master, agency_elite
 * Legacy names that may still appear: starter, tester, pro, expert, team, studio
 *
 * FREE-plan credit tiers:
 *   ≥10 credits → full access (like Solo Seller+)
 *   5–9 credits → Basic access (Simple LP, WebP only)
 *   <5 credits  → fully locked (redirect to choose-plan)
 */

const BASIC_PLANS = ['free', 'starter', 'tester', 'quick_start'];
const SOLO_AND_ABOVE = ['solo_seller', 'growth_master', 'agency_elite', 'pro', 'expert', 'team', 'studio'];
const GROWTH_AND_ABOVE = ['growth_master', 'agency_elite', 'expert', 'team', 'studio'];

function normalize(plan?: string | null): string {
  return (plan || 'free').toLowerCase().trim();
}

/** Resolve effective tier for free users based on credits */
function freeEffectiveTier(credits: number): 'full' | 'basic' | 'locked' {
  if (credits >= 10) return 'full';
  if (credits >= 5) return 'basic';
  return 'locked';
}

/** User has no paid plan at all */
export function isFree(plan?: string | null): boolean {
  const p = normalize(plan);
  return p === 'free' || p === '';
}

/** User is on Basic tier (quick_start / tester) — most restrictive paid plan */
export function isBasic(plan?: string | null, credits?: number): boolean {
  const p = normalize(plan);
  if (isFree(p) && credits !== undefined) {
    return freeEffectiveTier(credits) === 'basic';
  }
  return BASIC_PLANS.includes(p) && !isFree(p);
}

/** Solo Seller tier or above — unlocks all downloads, publishing, CRM */
export function isSoloSellerPlus(plan?: string | null, credits?: number): boolean {
  const p = normalize(plan);
  if (isFree(p) && credits !== undefined) {
    return freeEffectiveTier(credits) === 'full';
  }
  return SOLO_AND_ABOVE.includes(p);
}

/** Growth tier or above — priority AI, premium support */
export function isGrowthPlus(plan?: string | null): boolean {
  return GROWTH_AND_ABOVE.includes(normalize(plan));
}

/** Is the free user fully locked (< 5 credits)? */
export function isFreeLocked(plan?: string | null, credits?: number): boolean {
  if (!isFree(plan)) return false;
  return freeEffectiveTier(credits ?? 0) === 'locked';
}

/** Can user download in the given format? */
export function canDownloadFormat(plan?: string | null, format?: string, credits?: number): boolean {
  const p = normalize(plan);
  if (isFree(p)) {
    if (credits === undefined) return false;
    const tier = freeEffectiveTier(credits);
    if (tier === 'locked') return false;
    if (tier === 'basic') return format === 'webp';
    return true; // full
  }
  if (isBasic(p)) return format === 'webp';
  return true; // Solo Seller+ gets all formats
}

/** Can user publish landing pages? */
export function canPublish(plan?: string | null, credits?: number): boolean {
  if (isFree(plan) && credits !== undefined) {
    return freeEffectiveTier(credits) === 'full';
  }
  return isSoloSellerPlus(plan);
}

/** Can user access CRM features (Pixels, Orders)? */
export function canAccessCRM(plan?: string | null, credits?: number): boolean {
  if (isFree(plan) && credits !== undefined) {
    return freeEffectiveTier(credits) === 'full';
  }
  return isSoloSellerPlus(plan);
}

/** Can user select the given LP type? */
export function canSelectLPType(plan?: string | null, lpType?: string, credits?: number): boolean {
  if (lpType === 'simple') return true;
  const p = normalize(plan);
  if (isFree(p)) {
    if (credits === undefined) return true; // allow for first LP flow
    const tier = freeEffectiveTier(credits);
    if (tier === 'locked') return false;
    if (tier === 'basic') return false;
    return true; // full
  }
  if (isBasic(p)) return false;
  return true;
}

/** List of download formats available for the user's plan */
export function availableFormats(plan?: string | null, credits?: number): ('png' | 'jpeg' | 'webp')[] {
  const p = normalize(plan);
  if (isFree(p)) {
    if (credits === undefined) return [];
    const tier = freeEffectiveTier(credits);
    if (tier === 'locked') return [];
    if (tier === 'basic') return ['webp'];
    return ['png', 'jpeg', 'webp'];
  }
  if (isBasic(p)) return ['webp'];
  return ['png', 'jpeg', 'webp'];
}

/** Get the plan tier label for display */
export function planTierLabel(plan?: string | null): string {
  const p = normalize(plan);
  if (p === 'quick_start' || p === 'tester' || p === 'starter') return 'Starter';
  if (p === 'solo_seller' || p === 'seller') return 'Seller';
  if (p === 'growth_master' || p === 'pro' || p === 'growth') return 'Growth';
  if (p === 'agency_elite' || p === 'expert' || p === 'agency') return 'Agency';
  return 'Free';
}
