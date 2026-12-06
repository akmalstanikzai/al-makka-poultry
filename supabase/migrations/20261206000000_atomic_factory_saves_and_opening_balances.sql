alter table public.customers add column if not exists opening_balances jsonb not null default '{}'::jsonb;
alter table public.suppliers add column if not exists opening_balances jsonb not null default '{}'::jsonb;

-- Keep the existing table permissions and RLS. One RPC call is one transaction.
create or replace function public.save_factory_changes(batches jsonb, expected jsonb)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  allowed constant text[] := array[
    'suppliers', 'supplier_transactions', 'raw_materials', 'customers',
    'customer_transactions', 'counter_customers', 'counter_sales',
    'counter_customer_transactions', 'formulas', 'production_batches',
    'processed_stock', 'sales', 'raw_material_purchases', 'expenses', 'factory_state'
  ];
  table_name text;
  entry record;
  actual jsonb;
  payload jsonb;
  columns text;
  assignments text;
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  if exists (select 1 from jsonb_object_keys(batches) as k(key) where not (k.key = any(allowed))) then
    raise exception 'Unsupported factory table';
  end if;
  perform pg_advisory_xact_lock(20761206);

  foreach table_name in array array['suppliers','customers','factory_state'] loop
    for entry in select * from jsonb_each(coalesce(expected->table_name, '{}'::jsonb)) loop
      execute format('select to_jsonb(t) from public.%I t where id = $1 for update', table_name)
        into actual using entry.key;
      if actual is null and table_name = 'factory_state' then
        actual := '{"cash_in_hand":0,"cash_in_hand_usd":0}'::jsonb;
      end if;
      if entry.value = 'null'::jsonb then
        if actual is not null then raise exception 'Record already exists: %. Refresh and try again.', entry.key; end if;
      elsif actual is null or exists (
        select 1 from jsonb_each(entry.value) as field
        where coalesce(nullif(actual->field.key, 'null'::jsonb), 'null'::jsonb)
          is distinct from field.value
      ) then
        raise exception 'Account or cash balance changed: %. Refresh and try again.', entry.key;
      end if;
    end loop;
  end loop;

  foreach table_name in array allowed loop
    for payload in select value from jsonb_array_elements(coalesce(batches->table_name, '[]'::jsonb)) loop
      select string_agg(format('%I', key), ', ' order by key),
             string_agg(format('%1$I = excluded.%1$I', key), ', ' order by key) filter (where key <> 'id')
        into columns, assignments from jsonb_object_keys(payload) as k(key);
      if payload->>'id' is null or assignments is null then raise exception 'Incomplete factory record'; end if;
      execute format(
        'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)
         on conflict (id) do update set %3$s',
        table_name, columns, assignments
      ) using payload;
    end loop;
  end loop;
end;
$$;

revoke all on function public.save_factory_changes(jsonb,jsonb) from public, anon;
grant execute on function public.save_factory_changes(jsonb,jsonb) to authenticated;
