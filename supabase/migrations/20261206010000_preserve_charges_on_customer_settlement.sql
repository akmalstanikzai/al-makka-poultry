-- The transaction trigger calls this existing helper after a raw-goods
-- settlement changes. Include customer charges in both currency balances.
create or replace function public._sync_customer_raw_settlement_totals(p_customer_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_afn numeric;
  v_usd numeric;
begin
  select coalesce(sum(amount) filter (where currency = 'AFN'), 0),
         coalesce(sum(amount) filter (where currency = 'USD'), 0)
    into v_afn, v_usd
  from public.customer_transactions
  where customer_id = p_customer_id
    and type = 'raw_goods_settlement'
    and coalesce(status, 'active') = 'active';

  update public.customers c
  set raw_settled_amount = v_afn,
      raw_settled_amount_usd = v_usd,
      balance_owed = greatest(c.total_purchased_amount + c.account_charges - c.total_paid - v_afn, 0),
      credit_balance = greatest(c.total_paid + v_afn - c.total_purchased_amount - c.account_charges, 0),
      balance_owed_usd = greatest(c.total_purchased_amount_usd + c.account_charges_usd - c.total_paid_usd - v_usd, 0),
      credit_balance_usd = greatest(c.total_paid_usd + v_usd - c.total_purchased_amount_usd - c.account_charges_usd, 0)
  where c.id = p_customer_id;
end;
$$;

revoke all on function public._sync_customer_raw_settlement_totals(text) from public, anon, authenticated;
