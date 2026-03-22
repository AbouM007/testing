ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_generation_flow_valid;
ALTER TABLE public.projects ADD CONSTRAINT projects_generation_flow_valid 
  CHECK (generation_flow IS NULL OR generation_flow IN ('subscribe', 'watermark', 'ad_image', 'video_ad'));

ALTER TABLE public.credit_transactions DROP CONSTRAINT IF EXISTS credit_transactions_type_check;
ALTER TABLE public.credit_transactions ADD CONSTRAINT credit_transactions_type_check 
  CHECK (type IN ('usage', 'edit_usage', 'ad_usage', 'video_usage', 'purchase', 'admin_gift', 'admin_adjustment', 'subscription', 'refund', 'credit_purchase', 'yearly_refresh', 'plan_purchase'));