-- Complete the existing confirmed removal in one transaction. Use the
-- current persisted cash and supplier totals instead of a browser snapshot.
create or replace function public.remove_supplier_account(p_supplier_id text)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  supplier public.suppliers%rowtype;
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  perform pg_advisory_xact_lock(20761206);
  select * into supplier from public.suppliers where id = p_supplier_id for update;
  if not found then return; end if;

  delete from public.raw_materials where supplier_id = p_supplier_id;
  delete from public.supplier_transactions where supplier_id = p_supplier_id;
  delete from public.suppliers where id = p_supplier_id;
  if not found then raise exception 'Supplier could not be removed'; end if;

  insert into public.factory_state as factory(id, cash_in_hand, cash_in_hand_usd, updated_at)
  values ('default', supplier.total_paid, supplier.total_paid_usd, now())
  on conflict (id) do update
  set cash_in_hand = factory.cash_in_hand + excluded.cash_in_hand,
      cash_in_hand_usd = factory.cash_in_hand_usd + excluded.cash_in_hand_usd,
      updated_at = now();
end;
$$;

revoke all on function public.remove_supplier_account(text) from public, anon;
grant execute on function public.remove_supplier_account(text) to authenticated;
