begin;

alter table public.orders
  add column payment_amount integer check (payment_amount > 0),
  add column payment_binding text check (payment_binding in ('hardcover','softcover')),
  add column toss_payment_key text unique,
  add column paid_at timestamptz;

-- Use the existing order validation and immutable snapshot, then lock in the amount.
create function public.prepare_paid_book_order(p_book_id uuid, p_address_id uuid, p_binding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  order_id uuid;
  target public.orders;
  photos integer;
  amount integer;
begin
  if uid is null or p_binding is null or p_binding not in ('hardcover', 'softcover') then
    raise exception 'Invalid checkout' using errcode = '22023';
  end if;
  perform 1 from public.books where id = p_book_id and user_id = uid for update;
  if not found then raise exception 'Invalid book' using errcode = '22023'; end if;
  select * into target from public.orders where user_id = uid and book_id = p_book_id for update;
  if found then
    if target.status <> 'awaiting_payment' or target.payment_binding is distinct from p_binding then
      raise exception 'This book already has an order' using errcode = '22023';
    end if;
    return jsonb_build_object('orderId', target.id, 'amount', target.payment_amount);
  end if;
  order_id := public.request_book_order(p_book_id, p_address_id);
  select * into target from public.orders where id = order_id and user_id = uid for update;
  select count(*) into photos
    from jsonb_array_elements(target.book_snapshot->'draft'->'bookPhotos') page
    where coalesce(page->>'photoId', '') <> '';
  amount := (case when p_binding = 'hardcover' then 49000 else 29000 end)
    + ((greatest(photos - 30, 0) + 9) / 10) * 5000 + 3000;
  update public.orders set status = 'awaiting_payment', payment_amount = amount, payment_binding = p_binding
    where id = order_id;
  return jsonb_build_object('orderId', order_id, 'amount', amount);
end $$;

-- Called solely by the application server after checking a live Toss DONE response.
create function public.record_toss_order_payment(p_order_id uuid, p_user_id uuid, p_amount integer, p_payment_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target public.orders;
begin
  if p_payment_key is null or length(trim(p_payment_key)) not between 1 and 200 then return false; end if;
  select * into target from public.orders where id = p_order_id and user_id = p_user_id for update;
  if not found or target.payment_amount is null or target.payment_amount is distinct from p_amount then return false; end if;
  if target.toss_payment_key is not null then return target.toss_payment_key = p_payment_key; end if;
  if target.status <> 'awaiting_payment' then return false; end if;
  update public.orders set status = 'paid', toss_payment_key = p_payment_key, paid_at = now(),
    admin_revision = admin_revision + 1 where id = p_order_id;
  return true;
end $$;

create function public.guard_unpaid_order_production()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'awaiting_payment' and old.payment_amount is not null and new.status = 'producing' then
    raise exception 'Payment required before production' using errcode = '22023';
  end if;
  return new;
end $$;

create trigger guard_unpaid_order_production before update of status on public.orders
for each row execute function public.guard_unpaid_order_production();

revoke all on function public.prepare_paid_book_order(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.record_toss_order_payment(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.record_toss_order_payment(uuid,uuid,integer,text) to service_role;

commit;
