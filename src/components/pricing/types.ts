export interface PricingPlan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
  price_per_lp: number;
  features: string[];
  is_popular: boolean;
  stripe_price_id: string | null;
  stripe_price_id_yearly: string | null;
  paddle_price_id: string | null;
  paddle_price_id_yearly: string | null;
  whop_plan_id: string | null;
  whop_plan_id_yearly: string | null;
  billing_period: string;
  quota_projects: number;
  fastspring_product_path: string | null;
  fastspring_product_path_yearly: string | null;
  dodo_product_id: string | null;
  dodo_product_id_yearly: string | null;
  admin_only: boolean;
  sort_order?: number | null;
}
