# Meridian — Personal Finance & Wealth Workspace

Meridian is an offline-first personal finance ledger, planning desk, and investment portfolio workspace built with React, TypeScript, Vite, and Supabase.

## Features

- **Unified Account Ledger**: Savings, checking, UPI wallets, brokerage cash, credit cards (limit & utilization), and loans (EMIs & remaining tenure), with income, expense, and inter-account transfer support.
- **Budgets, Bills & Safe-to-Spend**: Category monthly limits, recurring bill reminders with Web Notifications API support, Safe-to-Spend cash breakdown, and chronological Money Timeline.
- **CSV Statement Importer**: Client-side bank statement CSV parser with column mapping, Indian merchant auto-categorization, and SHA-256 duplicate detection.
- **Wealth, SIPs & XIRR**: Tracks Equities, ETFs, Mutual Funds (live AMFI NAVs via `api.mfapi.in`), Gold, Fixed Income, and Crypto using live feeds only (Yahoo Finance, AMFI, Alpha Vantage — zero simulated prices), Newton-Raphson XIRR, Mutual Fund SIP scheduling, and corporate actions (splits, bonuses, dividends).
- **Supabase Auth, RLS & Offline Sync**: Ready for Supabase Auth and PostgreSQL Row-Level Security (`supabase/migrations/20261214000001_meridian_core.sql`) with IndexedDB local persistence and an offline sync queue.

## Getting Started

```bash
npm install
cp .env.example .env # optional: add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev
```

## Scripts

- `npm run dev` — Start Vite dev server with `/api/yahoo` and `/api/mfapi` proxies
- `npm test` — Run unit tests (`node --experimental-strip-types tests/finance.test.ts`)
- `npm run build` — TypeScript check and production Vite bundle
