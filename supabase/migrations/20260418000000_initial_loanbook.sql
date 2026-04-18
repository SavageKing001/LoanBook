-- LoanBook: loans + payments with per-user RLS (matches Expo app expectations)

create extension if not exists "pgcrypto";

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  borrower_name text not null,
  phone text not null default '',
  principal numeric not null default 0,
  interest_rate numeric not null default 0,
  interest_type text not null default 'simple',
  rate_frequency text not null default 'monthly',
  repayment_type text,
  duration text,
  start_date date not null,
  notes text,
  status text not null default 'active',
  loan_type text not null default 'loan',
  property_address text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loan_id uuid not null references public.loans (id) on delete cascade,
  amount numeric not null,
  payment_date date not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists loans_user_id_idx on public.loans (user_id);
create index if not exists loans_user_created_idx on public.loans (user_id, created_at desc);
create index if not exists payments_user_id_idx on public.payments (user_id);
create index if not exists payments_loan_id_idx on public.payments (loan_id);

alter table public.loans enable row level security;
alter table public.payments enable row level security;

drop policy if exists "loans_select_own" on public.loans;
drop policy if exists "loans_insert_own" on public.loans;
drop policy if exists "loans_update_own" on public.loans;
drop policy if exists "loans_delete_own" on public.loans;

create policy "loans_select_own"
on public.loans for select
using (user_id = (select auth.uid()));

create policy "loans_insert_own"
on public.loans for insert
with check (user_id = (select auth.uid()));

create policy "loans_update_own"
on public.loans for update
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "loans_delete_own"
on public.loans for delete
using (user_id = (select auth.uid()));

drop policy if exists "payments_select_own" on public.payments;
drop policy if exists "payments_insert_own" on public.payments;
drop policy if exists "payments_update_own" on public.payments;
drop policy if exists "payments_delete_own" on public.payments;

create policy "payments_select_own"
on public.payments for select
using (user_id = (select auth.uid()));

create policy "payments_insert_own"
on public.payments for insert
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.loans l
    where l.id = loan_id and l.user_id = (select auth.uid())
  )
);

create policy "payments_update_own"
on public.payments for update
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.loans l
    where l.id = loan_id and l.user_id = (select auth.uid())
  )
);

create policy "payments_delete_own"
on public.payments for delete
using (user_id = (select auth.uid()));
