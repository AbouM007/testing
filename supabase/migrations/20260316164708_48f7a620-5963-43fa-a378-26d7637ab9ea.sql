
UPDATE pricing_plans SET price_mad = 1.99 WHERE LOWER(name) = 'tester';
UPDATE pricing_plans SET price_mad = 9.99 WHERE LOWER(name) = 'starter';
UPDATE pricing_plans SET price_mad = 19.99 WHERE LOWER(name) = 'pro';
UPDATE pricing_plans SET price_mad = 49.99 WHERE LOWER(name) = 'expert';
