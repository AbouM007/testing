UPDATE profiles 
SET stripe_customer_id = NULL, 
    stripe_subscription_id = NULL,
    updated_at = now()
WHERE stripe_customer_id IS NOT NULL OR stripe_subscription_id IS NOT NULL;