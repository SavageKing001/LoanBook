## Supabase setup for multi-user LoanBook (email + password)

This app now uses **Supabase Auth** for login and expects your data tables to be owned by the authenticated user via a `user_id` column.

### 1) Enable email/password auth

In Supabase Dashboard:
- **Authentication → Providers → Email**: enable
- (Recommended) Turn on **Confirm email** for production

### 2) Update database schema (required)

In Supabase SQL editor, run something like:

```sql
-- Loans: add owner column
alter table public.loans
add column if not exists user_id uuid references auth.users(id);

-- Payments: add owner column
alter table public.payments
add column if not exists user_id uuid references auth.users(id);

-- Optional but recommended: make ownership required
-- (Only do this after backfilling existing rows!)
-- alter table public.loans alter column user_id set not null;
-- alter table public.payments alter column user_id set not null;
```

### 3) Enable RLS + policies (required for “widely used by many users”)

```sql
alter table public.loans enable row level security;
alter table public.payments enable row level security;

-- Loans policies
create policy "loans_select_own"
on public.loans for select
using (user_id = auth.uid());

create policy "loans_insert_own"
on public.loans for insert
with check (user_id = auth.uid());

create policy "loans_update_own"
on public.loans for update
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "loans_delete_own"
on public.loans for delete
using (user_id = auth.uid());

-- Payments policies
create policy "payments_select_own"
on public.payments for select
using (user_id = auth.uid());

create policy "payments_insert_own"
on public.payments for insert
with check (user_id = auth.uid());

create policy "payments_update_own"
on public.payments for update
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "payments_delete_own"
on public.payments for delete
using (user_id = auth.uid());
```

### 4) Environment variables for Netlify (recommended)

Set these on Netlify (Site settings → Environment variables):
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Then consider removing the key from `app.json` for production.

