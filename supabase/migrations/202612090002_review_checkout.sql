begin;

alter table public.orders
  add column payment_mode text check (payment_mode = 'toss_test'),
  add column checkout_address_id uuid;

-- Keep the free-order snapshot builder private. New orders enter production through checkout.
revoke execute on function public.request_book_order(uuid,uuid) from public, anon, authenticated;

create function public.prepare_review_checkout(p_book_id uuid, p_address_id uuid, p_binding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  prepared jsonb;
  item public.orders;
  pages integer;
begin
  if auth.uid() is distinct from '50f11aaa-1524-4dcb-a2d7-eb2bc938a4c6'::uuid then
    raise exception 'Review account required' using errcode = '42501';
  end if;
  if p_address_id is null then raise exception 'Address required' using errcode = '22023'; end if;
  prepared := public.prepare_paid_book_order(p_book_id, p_address_id, p_binding);
  select * into strict item from public.orders where id = (prepared->>'orderId')::uuid for update;
  if item.checkout_address_id is not null and item.checkout_address_id <> p_address_id then
    raise exception 'Checkout address already selected' using errcode = '22023';
  end if;
  if item.payment_mode is null then
    update public.orders set payment_mode = 'toss_test', checkout_address_id = p_address_id where id = item.id;
  end if;
  select count(*) into pages from jsonb_array_elements(item.book_snapshot->'draft'->'bookPhotos') p
    where coalesce(p->>'photoId', '') <> '';
  return prepared || jsonb_build_object('photoPages', pages);
end $$;

revoke all on function public.prepare_review_checkout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.prepare_review_checkout(uuid,uuid,text) to authenticated;

create or replace function public.admin_order_list(p_stage text default 'todo',p_search text default '',p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_admin() then raise exception 'Admin required' using errcode='42501'; end if;
 if p_stage not in ('todo','progress','done') or p_offset<0 or p_offset>100000 or length(p_search)>100 then
  raise exception 'Invalid filter' using errcode='22023'; end if;
 with filtered as (
  select o.id,o.order_number,o.user_id,o.status,o.payment_mode,o.shipping_address,o.created_at,o.production_ordered_at,o.admin_revision,
   coalesce(p.display_name,'') customer_name,coalesce(p.phone,'') customer_phone,u.email,
   (o.book_snapshot->'draft'->>'recipientName') book_name,
   exists(select 1 from public.order_documents d where d.order_id=o.id) pdf_ready
  from public.orders o left join public.profiles p on p.id=o.user_id left join auth.users u on u.id=o.user_id
  where ((p_stage='todo' and o.status in ('requested','paid')) or
   (p_stage='progress' and o.status in ('producing','shipped')) or (p_stage='done' and o.status in ('delivered','cancelled')))
   and (p_search='' or strpos(lower(concat_ws(' ',o.order_number,p.display_name,p.phone,u.email,o.shipping_address->>'recipient_name',o.shipping_address->>'phone')),lower(p_search))>0)
 ), paged as (select * from filtered order by created_at asc,id asc limit 50 offset p_offset)
 select jsonb_build_object('orders',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at,t.id) from paged t),'[]'::jsonb),
  'total',(select count(*) from filtered),
  'counts',jsonb_build_object('todo',(select count(*) from public.orders where status in ('requested','paid')),
   'progress',(select count(*) from public.orders where status in ('producing','shipped')),
   'done',(select count(*) from public.orders where status in ('delivered','cancelled')))) into result;
 return result;
end $$;

commit;
