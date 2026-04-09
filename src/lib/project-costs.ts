/**
 * AI credit cost mapping.
 * Each generation type has a cost in "AI credits" units.
 */

export type ProjectType =
  | 'simple_lp' | 'detailed_lp' | 'advanced_lp' | 'test_lp'
  | 'ad_image'
  | 'video_10' | 'video_15' | 'video_20' | 'video_30' | 'video_40' | 'video_45' | 'video_50' | 'video_60'
  | 'ai_edit';

/** How many AI credits each generation type costs */
export const PROJECT_COSTS: Record<ProjectType, number> = {
  simple_lp: 5,
  detailed_lp: 8,
  advanced_lp: 10,
  test_lp: 2,
  ad_image: 3,
  video_10: 10,
  video_15: 15,
  video_20: 15,
  video_30: 30,
  video_40: 35,
  video_45: 40,
  video_50: 35,
  video_60: 45,
  ai_edit: 1,
};

/** Get AI credit cost for a landing page type */
export function getLpProjectCost(lpType?: string): number {
  if (lpType === 'advanced') return PROJECT_COSTS.advanced_lp;
  if (lpType === 'detailed') return PROJECT_COSTS.detailed_lp;
  if (lpType === 'test') return PROJECT_COSTS.test_lp;
  return PROJECT_COSTS.simple_lp;
}

/** Get AI credit cost for a video by length */
export function getVideoProjectCost(videoLength: number): number {
  if (videoLength >= 60) return PROJECT_COSTS.video_60;
  if (videoLength >= 50) return PROJECT_COSTS.video_50;
  if (videoLength >= 45) return PROJECT_COSTS.video_45;
  if (videoLength >= 40) return PROJECT_COSTS.video_40;
  if (videoLength >= 30) return PROJECT_COSTS.video_30;
  if (videoLength >= 20) return PROJECT_COSTS.video_20;
  if (videoLength >= 15) return PROJECT_COSTS.video_15;
  if (videoLength >= 10) return PROJECT_COSTS.video_10;
  return PROJECT_COSTS.video_15;
}

/** Get AI credit cost based on generation flow and intake inputs */
export function getProjectCostForFlow(flow: string | null, intakeInputs?: any): number {
  if (flow === 'video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'veo_video_ad' || flow === 'ugc_v2_ad' || flow === 'ugc_v3_ad') {
    return getVideoProjectCost(intakeInputs?.videoLength || 15);
  }
  if (flow === 'ad_image') return PROJECT_COSTS.ad_image;
  return getLpProjectCost(intakeInputs?.lpType || 'simple');
}

/** Fair usage table data for display */
export const FAIR_USAGE_TABLE = [
  { type: 'Simple Landing Page', type_ar: 'صفحة هبوط بسيطة', cost: 5 },
  { type: 'Detailed Landing Page', type_ar: 'صفحة هبوط مفصّلة', cost: 8 },
  { type: 'Advanced Landing Page', type_ar: 'صفحة هبوط متقدمة', cost: 10 },
  { type: 'Ad Image', type_ar: 'صورة إعلانية', cost: 3 },
  { type: '15s Video Ad', type_ar: 'فيديو إعلاني 15 ثانية', cost: 15 },
  { type: '30s Video Ad', type_ar: 'فيديو إعلاني 30 ثانية', cost: 30 },
  { type: '45s Video Ad', type_ar: 'فيديو إعلاني 45 ثانية', cost: 40 },
  { type: 'AI Image Edit', type_ar: 'تعديل صورة بالذكاء الاصطناعي', cost: 1 },
];

/** Plan quota values (AI credits) */
export const PLAN_QUOTAS: Record<string, number> = {
  starter: 15, tester: 15, quick_start: 15,
  seller: 80, solo_seller: 80,
  growth: 160, pro: 160, growth_master: 160,
  agency: 400, agency_elite: 400, expert: 400,
};

export function getPlanQuota(planName?: string): number {
  if (!planName) return 0;
  return PLAN_QUOTAS[planName.toLowerCase()] || 0;
}
