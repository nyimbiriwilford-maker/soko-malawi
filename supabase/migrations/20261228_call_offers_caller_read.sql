-- Callers need to see their own offers, otherwise their DELETE matches no rows
-- and the receiver cannot tell that the call was cancelled.
drop policy if exists call_offers_caller_read on public.call_offers;
create policy call_offers_caller_read on public.call_offers
  for select to authenticated
  using (auth.uid() = caller_id);
