-- RLS for loans / payments / borrowers (LoanBook app uses authenticated JWT).
-- Rows with user_id IS NULL are legacy: visible to any signed-in user until you backfill user_id.

alter table public.borrowers enable row level security;
alter table public.loans enable row level security;
alter table public.payments enable row level security;

drop policy if exists "loans_select_own" on public.loans;
drop policy if exists "loans_insert_own" on public.loans;
drop policy if exists "loans_update_own" on public.loans;
drop policy if exists "loans_delete_own" on public.loans;

create policy "loans_select_own"
  on public.loans for select to authenticated
  using (user_id = (select auth.uid()) or user_id is null);

create policy "loans_insert_own"
  on public.loans for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "loans_update_own"
  on public.loans for update to authenticated
  using (user_id = (select auth.uid()) or user_id is null)
  with check (user_id = (select auth.uid()));

create policy "loans_delete_own"
  on public.loans for delete to authenticated
  using (user_id = (select auth.uid()) or user_id is null);

drop policy if exists "payments_select_own" on public.payments;
drop policy if exists "payments_insert_own" on public.payments;
drop policy if exists "payments_update_own" on public.payments;
drop policy if exists "payments_delete_own" on public.payments;

create policy "payments_select_own"
  on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or user_id is null);

create policy "payments_insert_own"
  on public.payments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.loans l
      where l.id = loan_id
        and (l.user_id = (select auth.uid()) or l.user_id is null)
    )
  );

create policy "payments_update_own"
  on public.payments for update to authenticated
  using (user_id = (select auth.uid()) or user_id is null)
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.loans l
      where l.id = loan_id
        and (l.user_id = (select auth.uid()) or l.user_id is null)
    )
  );

create policy "payments_delete_own"
  on public.payments for delete to authenticated
  using (user_id = (select auth.uid()) or user_id is null);

drop policy if exists "borrowers_select_own" on public.borrowers;
drop policy if exists "borrowers_insert_own" on public.borrowers;
drop policy if exists "borrowers_update_own" on public.borrowers;
drop policy if exists "borrowers_delete_own" on public.borrowers;

create policy "borrowers_select_own"
  on public.borrowers for select to authenticated
  using (user_id = (select auth.uid()) or user_id is null);

create policy "borrowers_insert_own"
  on public.borrowers for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "borrowers_update_own"
  on public.borrowers for update to authenticated
  using (user_id = (select auth.uid()) or user_id is null)
  with check (user_id = (select auth.uid()));

create policy "borrowers_delete_own"
  on public.borrowers for delete to authenticated
  using (user_id = (select auth.uid()) or user_id is null);
