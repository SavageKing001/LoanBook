-- Legacy public.users (custom passwords): deny anon/authenticated via PostgREST; use Supabase Auth.
drop policy if exists "users_no_access" on public.users;

create policy "users_no_access"
  on public.users for all
  to authenticated, anon
  using (false)
  with check (false);
