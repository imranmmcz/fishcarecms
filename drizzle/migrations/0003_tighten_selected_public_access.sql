-- Advertising: expose only the fields required for public ad display through a dedicated view.
DROP POLICY IF EXISTS "Anyone can view ad settings" ON public.ad_settings;
REVOKE SELECT ON public.ad_settings FROM anon;
DROP POLICY IF EXISTS "Admins can read ad settings" ON public.ad_settings;
CREATE POLICY "Admins can read ad settings"
  ON public.ad_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE OR REPLACE VIEW public.ad_settings_public WITH (security_barrier = true) AS
  SELECT id, ad_client_id, header_ad_enabled, header_ad_slot,
         sidebar_ad_enabled, sidebar_ad_slot, footer_ad_enabled, footer_ad_slot,
         in_article_ad_enabled, in_article_ad_slot,
         between_modules_ad_enabled, between_modules_ad_slot
  FROM public.ad_settings;
GRANT SELECT ON public.ad_settings_public TO anon, authenticated;

-- Market prices remain public through a safe, read-only projection.
ALTER TABLE public.market_prices ADD COLUMN IF NOT EXISTS user_id uuid;
REVOKE SELECT ON public.market_prices FROM anon;
GRANT SELECT, INSERT ON public.market_prices TO authenticated;
DROP POLICY IF EXISTS "Anyone can view market prices" ON public.market_prices;
DROP POLICY IF EXISTS "Authenticated users can submit market prices" ON public.market_prices;
DROP POLICY IF EXISTS "Admins and authors can view market prices" ON public.market_prices;
CREATE POLICY "Admins and authors can view market prices"
  ON public.market_prices FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR user_id = auth.uid());
CREATE POLICY "Contributors insert own market prices"
  ON public.market_prices FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE OR REPLACE VIEW public.market_prices_public WITH (security_barrier = true) AS
  SELECT id, fish_name, fish_name_bn, price_per_kg, min_price, max_price,
         division, district, upazila, market_name, price_date, created_at, updated_at
  FROM public.market_prices;
GRANT SELECT ON public.market_prices_public TO anon, authenticated;

-- Referral logging remains available to visitors, but attribution is derived from a real active code.
DROP POLICY IF EXISTS "Anyone can log click" ON public.partner_referral_clicks;
REVOKE INSERT ON public.partner_referral_clicks FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.log_partner_referral_click(
  p_code text,
  p_user_agent text DEFAULT NULL,
  p_referrer text DEFAULT NULL,
  p_landing_url text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_partner_id uuid;
BEGIN
  IF p_code IS NULL OR length(trim(p_code)) < 1 OR length(trim(p_code)) > 64 THEN
    RETURN;
  END IF;

  SELECT c.code, c.partner_id
    INTO v_code, v_partner_id
    FROM public.partner_referral_codes c
   WHERE upper(c.code) = upper(trim(p_code))
     AND c.is_active = true
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.partner_referral_clicks (code, partner_id, user_agent, referrer, landing_url)
  VALUES (v_code, v_partner_id, left(p_user_agent, 512), left(p_referrer, 2048), left(p_landing_url, 2048));
END;
$$;
REVOKE ALL ON FUNCTION public.log_partner_referral_click(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_partner_referral_click(text, text, text, text) TO anon, authenticated;

-- Blog image uploads are restricted to the caller's own top-level folder.
DROP POLICY IF EXISTS "Auth users can upload blog images" ON storage.objects;
CREATE POLICY "Auth users can upload blog images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'blog-images'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );