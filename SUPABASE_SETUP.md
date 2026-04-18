## Supabase setup for multi-user LoanBook (email + password)

The app uses **Supabase Auth** (email/password) and expects `loans` and `payments` rows scoped with **`user_id`** (UUID from `auth.users`).

### 1) Enable email/password auth

In Supabase Dashboard:

- **Authentication → Providers → Email**: enable  
- (Recommended) Turn on **Confirm email** for production  

### 2) Database schema + RLS

**Hosted project (SavageKing001’s Project / existing `borrowers` + `loans` + `payments`):** these migrations were applied via Supabase (see `supabase/migrations/`):

- `20260418060515_loanbook_schema_user_columns.sql` — adds `user_id` (nullable at first), `property_address` on loans, normalizes `user_phone`, sets `payments.loan_id` NOT NULL  
- `20260418060528_loanbook_rls_policies.sql` — RLS policies for `authenticated` on `loans`, `payments`, `borrowers`  
- `20260418060541_loanbook_lock_public_users_table.sql` — blocks API access to legacy `public.users` (use Auth instead)

**Legacy rows (`user_id` IS NULL):** until you backfill, **any signed-in user can see those rows**. After your **first** account exists in **Authentication → Users**, run in **SQL Editor** (single-operator / dev):

```sql
update public.loans
set user_id = (select id from auth.users order by created_at limit 1)
where user_id is null;

update public.payments p
set user_id = l.user_id
from public.loans l
where p.loan_id = l.id and p.user_id is null;
```

Then (optional, stricter DB) set NOT NULL when every row has `user_id`:

```sql
alter table public.loans alter column user_id set not null;
alter table public.payments alter column user_id set not null;
```

If you will have **multiple Auth users** and old loans used different `user_phone` values, you must map each loan to the correct `user_id` manually (no automatic link from `user_phone` to Auth).

**Brand-new empty database:** you can still use `supabase/migrations/20260418000000_initial_loanbook.sql` *only* if those tables do not exist yet; otherwise use the `202604180605*` migrations / SQL above.

### 3) Environment variables

Local: copy `.env.example` → `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

Netlify (web): **Site settings → Environment variables** — same two variables. Do not expose the service role key in the app.
