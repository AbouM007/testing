
-- Delete all existing pricing plans
DELETE FROM pricing_plans;

-- Insert new plans
INSERT INTO pricing_plans (name, credits, price_mad, price_per_lp, is_popular, is_active, sort_order, billing_period, features)
VALUES
  ('quick_start', 10, 2.79, 0.28, false, true, 1, 'monthly',
   '["10 Credits + 1 FREE Welcome LP", "Simple LPs only (Detailed & Advanced locked 🔒)", "Download as WebP only (PNG/JPEG locked 🔒)", "AI edits at 1 credit per change", "Publishing, Pixels & Orders locked 🔒"]'::jsonb),

  ('solo_seller', 65, 12.99, 0.20, false, true, 2, 'monthly',
   '["65 Credits + 1 FREE Welcome LP", "Unlock Detailed & Advanced LPs", "All export formats (WebP, PNG, JPEG)", "One-click Publishing", "FB/TikTok Pixel integration", "Order Management & CSV export"]'::jsonb),

  ('growth_master', 150, 24.99, 0.17, true, true, 3, 'monthly',
   '["150 Credits + 1 FREE Welcome LP", "All Solo Seller features included", "Priority AI Queue — 2x faster generation", "Premium Direct Support", "All export formats & publishing unlocked"]'::jsonb),

  ('agency_elite', 450, 59.99, 0.13, false, true, 4, 'monthly',
   '["450 Credits + 1 FREE Welcome LP", "Largest credit bundle for massive scaling", "All advanced features, pixels & exports", "VIP Priority — Instant AI generation", "Dedicated premium support"]'::jsonb);
