ALTER TABLE public.credit_transactions DROP CONSTRAINT IF EXISTS credit_transactions_type_check;

ALTER TABLE public.credit_transactions
ADD CONSTRAINT credit_transactions_type_check
CHECK (
  type = ANY (
    ARRAY[
      'usage'::text,
      'edit_usage'::text,
      'ad_usage'::text,
      'video_usage'::text,
      'purchase'::text,
      'admin_gift'::text,
      'admin_adjustment'::text,
      'subscription'::text,
      'refund'::text,
      'credit_purchase'::text,
      'yearly_refresh'::text,
      'plan_purchase'::text,
      'project_usage'::text
    ]
  )
);