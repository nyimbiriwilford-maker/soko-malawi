-- Blocks messages to yourself, and messages tagged with an item
-- that neither the sender nor the receiver owns.
create or replace function public.guard_message_entry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pair uuid[] := array[new.from_user, new.to_user];
begin
  if new.from_user = new.to_user then
    raise exception 'You cannot message yourself' using errcode = '42501';
  end if;

  if (new.listing_id is not null and exists (select 1 from listings where id = new.listing_id and not coalesce(seller_id = any(pair), false)))
  or (new.service_id is not null and exists (select 1 from services where id = new.service_id and not coalesce(provider_id = any(pair), false)))
  or (new.shop_id is not null and exists (select 1 from shops where id = new.shop_id and not coalesce(owner_id = any(pair), false)))
  or (new.request_id is not null and exists (select 1 from buyer_requests where id = new.request_id and not coalesce(user_id = any(pair), false)))
  then
    raise exception 'This item does not belong to this chat' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_message_entry on public.messages;
create trigger guard_message_entry
  before insert on public.messages
  for each row execute function public.guard_message_entry();
