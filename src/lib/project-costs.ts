/**
 * Project cost mapping for the "projects" pricing model.
 * Each generation type has a cost in "projects" units.
 * 
 * For the "credits" model, use the existing credit costs in types/project.ts.
 */

export type ProjectType =
  | 'simple_lp' | 'detailed_lp' | 'advanced_lp'
  | 'ad_image'
  | 'video_10' | 'video_15' | 'video_20' | 'video_30' | 'video_40' | 'video_45' | 'video_50' | 'video_60'
  | 'ai_edit';

/** How many "projects" each generation type costs */
export const PROJECT_COSTS: Record<ProjectType, number> = {
  simple_lp: 1,
  detailed_lp: 2,
  advanced_lp: 3,
  ad_image: 1,
  video_10: 2,
  video_15: 3,
  video_20: 3,
  video_30: 5,
  video_40: 6,
  video_45: 8,
  video_50: 7,
  video_60: 9,
  ai_edit: 1,
};

/** Get project cost for a landing page type */
export function getLpProjectCost(lpType?: string): number {
  if (lpType === 'advanced') return PROJECT_COSTS.advanced_lp;
  if (lpType === 'detailed') return PROJECT_COSTS.detailed_lp;
  return PROJECT_COSTS.simple_lp;
}

/** Get project cost for a video by length */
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

/** Get project cost based on generation flow and intake inputs */
export function getProjectCostForFlow(flow: string | null, intakeInputs?: any): number {
  if (flow === 'video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'veo_video_ad' || flow === 'ugc_v2_ad' || flow === 'ugc_v3_ad') {
    return getVideoProjectCost(intakeInputs?.videoLength || 15);
  }
  if (flow === 'ad_image') return PROJECT_COSTS.ad_image;
  return getLpProjectCost(intakeInputs?.lpType || 'simple');
}

/** Fair usage table data for display */
export const FAIR_USAGE_TABLE = [
  { type: 'Simple Landing Page', type_ar: 'صفحة هبوط بسيطة', cost: 1 },
  { type: 'Detailed Landing Page', type_ar: 'صفحة هبوط مفصّلة', cost: 2 },
  { type: 'Advanced Landing Page', type_ar: 'صفحة هبوط متقدمة', cost: 3 },
  { type: 'Ad Image', type_ar: 'صورة إعلانية', cost: 1 },
  { type: '10s Video Ad (HeyGen)', type_ar: 'فيديو إعلاني 10 ثانية', cost: 2 },
  { type: '15-20s Video Ad', type_ar: 'فيديو إعلاني 15-20 ثانية', cost: 3 },
  { type: '30s Video Ad', type_ar: 'فيديو إعلاني 30 ثانية', cost: 5 },
  { type: '40s Video Ad', type_ar: 'فيديو إعلاني 40 ثانية', cost: 6 },
  { type: '45s Video Ad', type_ar: 'فيديو إعلاني 45 ثانية', cost: 8 },
  { type: '50s Video Ad', type_ar: 'فيديو إعلاني 50 ثانية', cost: 7 },
  { type: '60s Video Ad', type_ar: 'فيديو إعلاني 60 ثانية', cost: 9 },
  { type: 'AI Image Edit', type_ar: 'تعديل صورة بالذكاء الاصطناعي', cost: 1 },
];

/** Plan quota values for display */
export const PLAN_QUOTAS: Record<string, number> = {
  starter: 3, tester: 3, quick_start: 3,
  seller: 15, solo_seller: 15,
  growth: 30, pro: 30, growth_master: 30,
  agency: 80, agency_elite: 80, expert: 80,
};

export function getPlanQuota(planName?: string): number {
  if (!planName) return 0;
  return PLAN_QUOTAS[planName.toLowerCase()] || 0;
}
