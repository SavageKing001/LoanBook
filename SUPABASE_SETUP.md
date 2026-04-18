## Supabase setup for multi-user LoanBook (email + password)

The app uses **Supabase Auth** (email/password) and expects `loans` and `payments` rows scoped with `user_id`.

### 1) Enable email/password auth

In Supabase Dashboard:

- **Authentication → Providers → Email**: enable  
- (Recommended) Turn on **Confirm email** for production  

### 2) Database schema + RLS (required)

**New project (empty database):** open **SQL Editor**, paste the full contents of:

`supabase/migrations/20260418000000_initial_loanbook.sql`

Run it once. That file creates `public.loans` and `public.payments` (including `property_address` on loans), indexes, and row level security policies. Payment rows must belong to the signed-in user **and** reference one of that user’s loans.

**If you already created `loans` / `payments` manually:** do not run the whole migration (tables may already exist). Instead add missing columns (`user_id`, `property_address`, etc.) and enable RLS to match that migration, or reset the dev project and run the migration on a clean database.

**CLI (optional):** with [Supabase CLI](https://supabase.com/docs/guides/cli) linked to the project, you can apply the same SQL with `supabase db push` / migrations workflow.

### 3) Environment variables

Local: copy `.env.example` → `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

Netlify (web): **Site settings → Environment variables** — same two variables. Do not expose the service role key in the app.
