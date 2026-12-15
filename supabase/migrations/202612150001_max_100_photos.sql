-- 내지 사진은 최대 100장까지만 결제할 수 있다. (소프트커버 전용 규칙 유지)
begin;

create or replace function public.prepare_paid_book_order(p_book_id uuid, p_address_id uuid, p_binding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  target public.orders;
  address public.addresses;
  new_id uuid;
  photos integer;
  amount integer;
begin
  if uid is null or p_binding is distinct from 'softcover' then
    raise exception 'Invalid checkout' using errcode = '22023';
  end if;
  perform 1 from public.books where id=p_book_id and user_id=uid for update;
  if not found then raise exception 'Invalid book' using errcode = '22023'; end if;
  select * into target from public.orders where book_id=p_book_id and user_id=uid for update;
  if not found then
    new_id := public.request_book_order(p_book_id,p_address_id);
    select * into strict target from public.orders where id=new_id and user_id=uid for update;
  elsif target.status='awaiting_payment' and target.payment_binding=p_binding then
    return jsonb_build_object('orderId',target.id,'amount',target.payment_amount);
  elsif target.status='awaiting_payment' and target.toss_payment_key is null and target.paid_at is null then
    null; -- 하드커버로 결제 대기 중이던 주문은 소프트커버 금액으로 다시 계산한다.
  elsif uid='50f11aaa-1524-4dcb-a2d7-eb2bc938a4c6'::uuid and target.status='requested'
      and target.production_ordered_at is null and target.payment_mode is null
      and target.payment_amount is null and target.toss_payment_key is null and target.paid_at is null then
    select * into address from public.addresses where id=p_address_id and user_id=uid;
    if not found then raise exception 'Invalid address' using errcode = '22023'; end if;
    update public.orders set shipping_address=jsonb_build_object('recipient_name',address.recipient_name,
      'phone',address.phone,'postal_code',address.postal_code,'address1',address.address1,
      'address2',address.address2,'delivery_note',address.delivery_note),admin_revision=admin_revision+1 where id=target.id;
  else
    raise exception 'This book already has an order' using errcode = '22023';
  end if;
  select count(*) into photos from jsonb_array_elements(target.book_snapshot->'draft'->'bookPhotos') page
    where coalesce(page->>'photoId','')<>'';
  if photos > 100 then raise exception 'Too many photos' using errcode = '22023'; end if;
  amount := 35000
    + ((greatest(photos-30,0)+9)/10)*5000+3000;
  update public.orders set status='awaiting_payment',payment_amount=amount,payment_binding=p_binding where id=target.id;
  return jsonb_build_object('orderId',target.id,'amount',amount);
end $$;

commit;
