-- Run once: lets admins read and close message reports.
alter table public.message_reports
  add column if not exists status text not null default 'open'
  check (status in ('open', 'resolved', 'dismissed'));

drop policy if exists "Admins can view message reports" on public.message_reports;
create policy "Admins can view message reports"
on public.message_reports for select to authenticated
using (public.is_admin());

drop policy if exists "Admins can update message reports" on public.message_reports;
create policy "Admins can update message reports"
on public.message_reports for update to authenticated
using (public.is_admin()) with check (public.is_admin());

-- Admins may change the status only, never the evidence.
revoke update on public.message_reports from anon, authenticated;
grant update (status) on public.message_reports to authenticated;

-- New reports always start as open.
create or replace function public.copy_reported_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.status := 'open';
  select from_user, body, media_url
    into new.reported_user, new.message_body, new.media_url
    from public.messages where id = new.message_id;
  return new;
end $$;
