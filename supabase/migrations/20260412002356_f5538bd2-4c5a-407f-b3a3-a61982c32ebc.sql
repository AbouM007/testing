-- Remove all duplicate plan_purchase transactions, keeping only the earliest per (user_id, description)
DELETE FROM credit_transactions
WHERE type = 'plan_purchase'
  AND id NOT IN (
    SELECT DISTINCT ON (user_id, description) id
    FROM credit_transactions
    WHERE type = 'plan_purchase'
    ORDER BY user_id, description, created_at ASC
  );

-- Now create the unique index to prevent future duplicates
CREATE UNIQUE INDEX idx_credit_transactions_idempotency 
ON credit_transactions (user_id, description) 
WHERE type = 'plan_purchase';