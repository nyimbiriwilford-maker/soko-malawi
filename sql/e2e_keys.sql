-- Run once in the Supabase SQL editor BEFORE deploying.
create table if not exists public.user_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  public_key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, device_id)
);
alter table public.user_devices enable row level security;
create policy "read public keys" on public.user_devices for select to authenticated using (true);
create policy "add own device" on public.user_devices for insert to authenticated with check (user_id = auth.uid());
create policy "remove own device" on public.user_devices for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.user_devices to authenticated;

-- Reports: the database only holds ciphertext, so keep the text the reporter shares.
alter table public.message_reports add column if not exists reporter_text text;
create or replace function public.copy_reported_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.status := 'open';
  select from_user, body, media_url
    into new.reported_user, new.message_body, new.media_url
    from public.messages where id = new.message_id;
  if new.message_body like 'e2e1:%' then
    new.message_body := new.reporter_text;
  end if;
  return new;
end $$;
