ALTER TABLE public.credit_transactions
DROP CONSTRAINT IF EXISTS credit_transactions_type_check;

ALTER TABLE public.credit_transactions
ADD CONSTRAINT credit_transactions_type_check
CHECK (
  type = ANY (ARRAY[
    'purchase'::text,
    'usage'::text,
    'admin_gift'::text,
    'edit_usage'::text,
    'admin_adjustment'::text,
    'plan_purchase'::text
  ])
);