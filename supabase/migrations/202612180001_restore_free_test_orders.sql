begin;

create or replace function public.request_free_test_order(p_book_id uuid, p_address_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  book public.books;
  existing public.orders;
begin
  if uid is null or not exists (
    select 1 from auth.users where id=uid and encode(sha256(convert_to(lower(trim(email)), 'UTF8')), 'hex')='8de8e34163b1b89749c139df15f0e55a956be4a33e3df40896d6d00f78f5dbf2'
      and email_confirmed_at is not null
  ) then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  select * into book from public.books
    where id=p_book_id and user_id=uid and library_removed_at is null for update;
  if not found or book.status <> 'submitted' then
    raise exception 'Complete book required' using errcode='22023';
  end if;
  select * into existing from public.orders where book_id=book.id and user_id=uid;
  if found then
    if existing.status = 'requested' and existing.payment_amount is null
        and existing.toss_payment_key is null then
      return existing.id;
    end if;
    raise exception 'This book already has an order' using errcode='22023';
  end if;
  if (select count(*) from jsonb_array_elements(coalesce(book.draft->'bookPhotos','[]'::jsonb)) photo
      where coalesce(photo->>'photoId','') <> '') > 100 then
    raise exception 'Too many photos' using errcode='22023';
  end if;
  return public.request_book_order(p_book_id,p_address_id);
end;
$$;

revoke all on function public.request_free_test_order(uuid,uuid) from public, anon, authenticated;
grant execute on function public.request_free_test_order(uuid,uuid) to authenticated;

commit;
