-- New signed-in wallets receive 30 welcome coins once.
-- Wallets that already claimed the earlier bonus keep their current balance.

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
  -- Check if user already has a linked wallet
  select cw.wallet_id, cw.balance into v_wallet_id, v_balance
  from public.coin_wallets cw
  where cw.user_id = p_user_id
  limit 1;

  if v_wallet_id is null and p_fallback_wallet_id is not null then
    -- Link unowned fallback wallet if it exists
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
    -- Grant welcome coins if not yet claimed (preserve v_balance if already claimed)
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
