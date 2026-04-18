# LoanBook

LoanBook is an Expo React Native app for tracking personal loans, borrowers, monthly interest, and payment history.

It supports:
- Email/password authentication with Supabase Auth
- User-scoped data access (multi-user ready with RLS)
- Dashboard, borrowers, reports, and payment tracking
- Web support (deployable on Netlify)

## Tech Stack

- Expo SDK 55
- React Native + React Navigation
- Supabase (`@supabase/supabase-js`)
- TypeScript (strict mode)

## Prerequisites

- Node.js 18+
- npm
- Supabase project

## 1) Clone and install

```bash
git clone https://github.com/SavageKing001/LoanBook.git
cd LoanBook
npm install
```

## 2) Configure environment variables

Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

Set values:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## 3) Supabase setup (required)

Follow `SUPABASE_SETUP.md` completely:
- enable email provider
- add `user_id` columns on `loans` and `payments`
- enable RLS and apply policies

Without these DB changes, multi-user security is incomplete.

## 4) Run the app

```bash
npm run start
```

Then choose a target:
- `w` for web
- `a` for Android
- `i` for iOS (macOS required)

You can also run directly:

```bash
npm run web
npm run android
npm run ios
```

## Scripts

- `npm run start` - start Expo dev server
- `npm run web` - run web build in dev mode
- `npm run android` - run on Android
- `npm run ios` - run on iOS
- `npm run typecheck` - TypeScript checks
- `npm run lint` - Expo lint

## Authentication flow

- Sign up with email + password
- Login with email + password
- Password reset supported via reset email and update screen
- Session restored automatically on app launch

## Netlify deployment (web)

Set these environment variables in Netlify:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Build using Expo web export (recommended in CI):

```bash
npx expo export --platform web
```

Publish the generated web output directory in Netlify (for Expo SDK 55, typically `dist`).

## Notes

- Keep Supabase anon key in environment variables, not hardcoded in source.
- Production safety depends on correct RLS policies in Supabase.

