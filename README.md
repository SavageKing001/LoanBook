# 📒 LoanBook

![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)

> Track personal loans, business loans, and property rentals — built for informal lenders.

---

## About

LoanBook is a mobile app designed for informal lenders, small business owners, and 
individuals who give out personal loans and need a simple way to track them. 
No spreadsheets, no confusion — just clean loan tracking with reminders.

---

## Features

- 💵 3 loan types: Personal Loan, Property Rental, Business Loan
- ✅ Monthly interest tracker with checkbox system
- 📱 WhatsApp reminder integration
- 🔢 Smart number formatting (₹2.0L, ₹1.5Cr)
- 🔒 Freemium model — 5 free active loans, upgrade via Razorpay
- 👥 Borrower management with grouped view
- 📊 Reports with monthly bar chart
- 🔐 Secure — each user sees only their own data

---

## Screens

1. Onboarding
2. Login
3. Dashboard
4. Add Loan
5. Loan Detail
6. Edit Loan
7. Borrowers
8. Reports
9. Settings
10. Payment History

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React Native + Expo |
| Backend | Supabase (Auth + Database) |
| Builds | EAS (Expo Application Services) |
| Payments | Razorpay |

---

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npx expo start

# Build APK for testing
eas build -p android --profile preview

# Build AAB for Play Store
eas build -p android --profile production
```

---

## Environment Setup

Configure these in your project before running:

- **Supabase URL** — your project URL from supabase.co
- **Supabase Anon Key** — from Supabase project settings
- **Razorpay Key** — replace test key with live key from dashboard.razorpay.com before production

---

## Design

- ⚫ Black and gold theme
- Custom bottom navigation with FAB
- No `Alert` used anywhere — all confirmations via custom Modal
- Custom date picker (no third-party library)
- Safe area aware on both iOS and Android

---

## License

MIT