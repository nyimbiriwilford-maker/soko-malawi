-- Run this in the Supabase SQL editor before enabling CHAT_REPORT_PIN.
-- Message reports + one pinned message per chat. Pinning never updates the
-- messages table; it only points at an existing message.

create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('Scam', 'Abuse', 'Spam', 'Other')),
  note text,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create index if not exists message_reports_message_idx on public.message_reports(message_id);
create index if not exists message_reports_reporter_idx on public.message_reports(reporter_id);

alter table public.message_reports enable row level security;

-- Reporters can submit a report only for a message addressed to them.
drop policy if exists "Users can report messages sent to them" on public.message_reports;
create policy "Users can report messages sent to them"
on public.message_reports
for insert
to authenticated
with check (
  reporter_id = auth.uid()
  and exists (
    select 1
    from public.messages m
    where m.id = message_id
      and m.to_user = auth.uid()
  )
);

-- Users may only see their own reports; reports are not readable by others.
drop policy if exists "Users can view their own reports" on public.message_reports;
create policy "Users can view their own reports"
on public.message_reports
for select
to authenticated
using (reporter_id = auth.uid());

grant select, insert on public.message_reports to authenticated;

create table if not exists public.chat_pins (
  conversation_key text primary key,
  message_id uuid not null references public.messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default now()
);

create index if not exists chat_pins_message_idx on public.chat_pins(message_id);

alter table public.chat_pins enable row level security;

-- Only participants of the message's chat may see its pin.
drop policy if exists "Chat participants can view pins" on public.chat_pins;
create policy "Chat participants can view pins"
on public.chat_pins
for select
to authenticated
using (
  exists (
    select 1
    from public.messages m
    where m.id = message_id
      and auth.uid() in (m.from_user, m.to_user)
  )
);

-- Only participants of the pinned message's chat may pin it, as themselves.
drop policy if exists "Chat participants can pin messages" on public.chat_pins;
create policy "Chat participants can pin messages"
on public.chat_pins
for insert
to authenticated
with check (
  pinned_by = auth.uid()
  and exists (
    select 1
    from public.messages m
    where m.id = message_id
      and auth.uid() in (m.from_user, m.to_user)
  )
);

-- Replacing the single pin in a chat is allowed for either participant.
drop policy if exists "Chat participants can update pins" on public.chat_pins;
create policy "Chat participants can update pins"
on public.chat_pins
for update
to authenticated
using (
  exists (
    select 1
    from public.messages m
    where m.id = message_id
      and auth.uid() in (m.from_user, m.to_user)
  )
)
with check (
  pinned_by = auth.uid()
  and exists (
    select 1
    from public.messages m
    where m.id = message_id
      and auth.uid() in (m.from_user, m.to_user)
  )
);

-- Either participant can unpin.
drop policy if exists "Chat participants can unpin messages" on public.chat_pins;
create policy "Chat participants can unpin messages"
on public.chat_pins
for delete
to authenticated
using (
  exists (
    select 1
    from public.messages m
    where m.id = message_id
      and auth.uid() in (m.from_user, m.to_user)
  )
);

grant select, insert, update, delete on public.chat_pins to authenticated;
