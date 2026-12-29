-- Payment review stays available to the signed-in admin and the server.
-- Anonymous callers can no longer approve top-ups, claim another user's wallet, or read receipts.

CREATE OR REPLACE FUNCTION public.sync_user_coin_wallet(p_user_id uuid, p_fallback_wallet_id text DEFAULT NULL::text)
 RETURNS TABLE(wallet_id text, balance integer, bonus_granted boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_wallet_id text;
  v_balance integer;
  v_updated_balance integer;
  v_bonus boolean := false;
  v_welcome_coins integer := 30;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Sign in to sync this wallet';
  end if;

  select cw.wallet_id, cw.balance into v_wallet_id, v_balance
  from public.coin_wallets cw
  where cw.user_id = p_user_id
  limit 1;

  if v_wallet_id is null and p_fallback_wallet_id is not null then
    update public.coin_wallets cw
    set user_id = p_user_id
    where cw.wallet_id = p_fallback_wallet_id
      and cw.user_id is null
    returning cw.wallet_id, cw.balance into v_wallet_id, v_balance;
  end if;

  if v_wallet_id is null then
    v_wallet_id := 'MK-' || upper(substr(md5(p_user_id::text || now()::text), 1, 6));
    insert into public.coin_wallets (wallet_id, balance, user_id, welcome_bonus_claimed)
    values (v_wallet_id, v_welcome_coins, p_user_id, true)
    returning coin_wallets.wallet_id, coin_wallets.balance into v_wallet_id, v_balance;
    v_bonus := true;
  else
    update public.coin_wallets cw
    set balance = cw.balance + v_welcome_coins,
        welcome_bonus_claimed = true
    where cw.wallet_id = v_wallet_id
      and cw.welcome_bonus_claimed = false
    returning cw.balance into v_updated_balance;

    if found and v_updated_balance is not null then
      v_balance := v_updated_balance;
      v_bonus := true;
    end if;
  end if;

  return query select v_wallet_id, coalesce(v_balance, 0), v_bonus;
end;
$function$;

CREATE OR REPLACE FUNCTION public.approve_coin_topup(p_topup_id uuid)
 RETURNS TABLE(topup_id uuid, topup_code text, wallet_id text, user_name text, coins integer, new_balance integer, already_processed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_topup public.coin_topups%ROWTYPE;
  v_new_balance integer;
  v_role text := coalesce(auth.jwt() ->> 'role', '');
BEGIN
  IF v_role <> 'service_role' AND NOT EXISTS (
    SELECT 1 FROM public.tarot_profiles tp
    WHERE tp.id = auth.uid() AND tp.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only an admin can approve a top-up';
  END IF;

  SELECT * INTO v_topup FROM public.coin_topups WHERE id = p_topup_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Top-up not found';
  END IF;

  IF v_topup.status = 'approved' THEN
    SELECT balance INTO v_new_balance
    FROM public.coin_wallets
    WHERE public.coin_wallets.wallet_id = v_topup.wallet_id;

    RETURN QUERY
      SELECT v_topup.id, v_topup.topup_code, v_topup.wallet_id, v_topup.user_name, v_topup.coins, COALESCE(v_new_balance, 0), true;
    RETURN;
  END IF;

  IF v_topup.status <> 'pending_verification' THEN
    RAISE EXCEPTION 'This top-up is no longer pending';
  END IF;

  UPDATE public.coin_topups
  SET status = 'approved', updated_at = now()
  WHERE id = p_topup_id;

  INSERT INTO public.coin_wallets (wallet_id, display_name, balance)
  VALUES (v_topup.wallet_id, v_topup.user_name, v_topup.coins)
  ON CONFLICT ON CONSTRAINT coin_wallets_pkey DO UPDATE
  SET balance = public.coin_wallets.balance + v_topup.coins,
      display_name = CASE WHEN v_topup.user_name <> '' THEN v_topup.user_name ELSE public.coin_wallets.display_name END,
      updated_at = now()
  RETURNING balance INTO v_new_balance;

  RETURN QUERY
    SELECT v_topup.id, v_topup.topup_code, v_topup.wallet_id, v_topup.user_name, v_topup.coins, v_new_balance, false;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_user_coin_wallet(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_user_coin_wallet(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_coin_topup(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_coin_topup(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Allow public update on coin_topups" ON public.coin_topups;
CREATE POLICY "Allow admin update on coin_topups"
  ON public.coin_topups
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tarot_profiles tp
      WHERE tp.id = auth.uid() AND tp.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tarot_profiles tp
      WHERE tp.id = auth.uid() AND tp.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Allow anon upsert tarot_settings" ON public.tarot_settings;
CREATE POLICY "Allow admin write tarot_settings"
  ON public.tarot_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tarot_profiles tp
      WHERE tp.id = auth.uid() AND tp.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tarot_profiles tp
      WHERE tp.id = auth.uid() AND tp.role = 'admin'
    )
  );

UPDATE storage.buckets
SET public = false
WHERE id = 'tarot-receipts';

DROP POLICY IF EXISTS "Public read tarot receipts" ON storage.objects;
CREATE POLICY "Admin read tarot receipts"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'tarot-receipts'
    AND EXISTS (
      SELECT 1 FROM public.tarot_profiles tp
      WHERE tp.id = auth.uid() AND tp.role = 'admin'
    )
  );
