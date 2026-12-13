# Meridian Deployment Guide (Vercel + Supabase)

Meridian is a web-first React + TypeScript + Vite platform with Vercel Serverless API routes (`/api/quotes`, `/api/history`, `/api/health`) and Supabase Auth + PostgreSQL Row-Level Security.

## 1. Prerequisites

- Node.js 22+
- A Supabase project (PostgreSQL + Auth + Storage)
- A Vercel project connected to `https://github.com/supreethkiran25/meridian`
- Optional licensed market API credentials (`TWELVE_DATA_API_KEY` or `ALPHA_VANTAGE_API_KEY`) for intraday/equity quotes

## 2. Environment Variables

Configure these in **Vercel -> Settings -> Environment Variables** (never commit `.env.local` or `.env.production` secrets):

| Variable | Visibility | Scope | Description |
|---|---|---|---|
| `VITE_APP_ENV` | Public (Client) | Staging / Production | `staging` or `production` |
| `VITE_SUPABASE_URL` | Public (Client) | Staging / Production | Project URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Public (Client) | Staging / Production | Supabase anon/publishable key |
| `TWELVE_DATA_API_KEY` | **Secret (Server-only)** | Production / Staging | Licensed market data API key read only by `api/quotes.ts` and `api/history.ts` |
| `ALPHA_VANTAGE_API_KEY` | **Secret (Server-only)** | Production / Staging | Secondary licensed market API key read only on the server |

## 3. Security Headers & SPA Routing

`vercel.json` enforces:
- Strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.
- History fallback rewrites (`/((?!api/).*) -> /index.html`) so `/login`, `/privacy`, `/terms`, `/admin`, and `/app/*` routes load cleanly on direct refresh.

## 4. Verification Checklist Before Promoting to Production

1. Apply database migrations (`docs/SUPABASE_MIGRATIONS.md`).
2. Confirm `/api/health` returns `200 OK` with expected provider flags.
3. Verify Supabase Auth email confirmation & password reset redirect URLs include `https://<your-domain>/reset-password`.
4. Confirm `FEATURE_FLAGS.accountAggregator` and `FEATURE_FLAGS.brokerOrderExecution` remain `false` until institutional licensing is completed.
