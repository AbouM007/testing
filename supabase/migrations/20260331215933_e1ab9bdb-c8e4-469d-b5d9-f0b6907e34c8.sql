
-- Add referral_code to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code text UNIQUE;

-- Generate referral codes for existing users
UPDATE public.profiles SET referral_code = lower(substr(md5(id::text || now()::text), 1, 8)) WHERE referral_code IS NULL;

-- Make referral_code NOT NULL with default
ALTER TABLE public.profiles ALTER COLUMN referral_code SET DEFAULT lower(substr(md5(random()::text), 1, 8));

-- Track which user referred which user
CREATE TABLE public.affiliate_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL,
  referred_user_id uuid UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affiliate_referrals ENABLE ROW LEVEL SECURITY;

-- Track affiliate clicks
CREATE TABLE public.affiliate_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL,
  ip_hash text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affiliate_clicks ENABLE ROW LEVEL SECURITY;

-- Track commissions earned
CREATE TABLE public.affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL,
  referred_user_id uuid NOT NULL,
  transaction_description text,
  transaction_amount numeric NOT NULL DEFAULT 0,
  commission_rate numeric NOT NULL DEFAULT 0,
  commission_amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  eligible_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affiliate_commissions ENABLE ROW LEVEL SECURITY;

-- Track monthly payouts
CREATE TABLE public.affiliate_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  period_month text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;

-- RLS: affiliate_referrals
CREATE POLICY "Users can read own referrals" ON public.affiliate_referrals FOR SELECT TO authenticated USING (referrer_id = auth.uid());
CREATE POLICY "Admins can read all referrals" ON public.affiliate_referrals FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Service role can insert referrals" ON public.affiliate_referrals FOR INSERT TO public WITH CHECK (auth.role() = 'service_role');

-- RLS: affiliate_clicks
CREATE POLICY "Users can read own clicks" ON public.affiliate_clicks FOR SELECT TO authenticated USING (referrer_id = auth.uid());
CREATE POLICY "Admins can read all clicks" ON public.affiliate_clicks FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can insert clicks" ON public.affiliate_clicks FOR INSERT TO anon, authenticated WITH CHECK (true);

-- RLS: affiliate_commissions
CREATE POLICY "Users can read own commissions" ON public.affiliate_commissions FOR SELECT TO authenticated USING (referrer_id = auth.uid());
CREATE POLICY "Admins can read all commissions" ON public.affiliate_commissions FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update commissions" ON public.affiliate_commissions FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Service role can insert commissions" ON public.affiliate_commissions FOR INSERT TO public WITH CHECK (auth.role() = 'service_role');

-- RLS: affiliate_payouts
CREATE POLICY "Users can read own payouts" ON public.affiliate_payouts FOR SELECT TO authenticated USING (referrer_id = auth.uid());
CREATE POLICY "Admins can read all payouts" ON public.affiliate_payouts FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage payouts" ON public.affiliate_payouts FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));

-- Insert default commission rate in app_settings
INSERT INTO public.app_settings (key, value) VALUES ('affiliate_commission_rate', '30') ON CONFLICT DO NOTHING;
