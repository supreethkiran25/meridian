# Meridian Codebase Audit (Phase 1 — Foundation)

## Scope Reviewed
- `src/types/finance.ts`, `src/services/storage.ts`, `src/services/marketApi.ts`
- `src/utils/calculations.ts`, `src/utils/formatters.ts`
- `src/App.tsx` and all views/modals (`OverviewView`, `TransactionsView`, `PortfolioView`, `ReportsView`, `SettingsView`)

## Key Findings & Remediation Plan

| # | Area | Finding in MVP | Remediation Implemented |
|---|---|---|---|
| 1 | **Identity & Auth** | Single anonymous IndexedDB blob (`india_ledger_v2`); no user accounts or session isolation. | Added `@supabase/supabase-js` Auth + offline-first local PBKDF2/WebCrypto Auth adapter with per-user IndexedDB namespaces (`MeridianDB_v3:<userId>`). |
| 2 | **Account-Based Ledger** | `Transaction.account` is a raw string; `cashBalance` is a single global number; no liabilities or transfers. | Introduced first-class `FinancialAccount` records (`checking`, `savings`, `upi_wallet`, `credit_card`, `loan`, `brokerage`, `cash`), `transfer` transactions linking source/destination accounts, and per-account balance reconciliation. |
| 3 | **Data Migration & Offline Sync** | No schema versioning or incremental sync queue for remote persistence. | Added automatic v1/v2 -> v3 migration preserving existing transactions/holdings, plus a persistent `SyncQueueItem` outbox in IndexedDB flushing to Supabase when online and configured. |
| 4 | **Market Data Integrity** | `fetchQuote()` silently falls back to `generateSimulatedQuote()` on API failure, mixing fabricated prices into real balances. | Enforced `accountMode: 'demo' | 'real'`. Real accounts disable simulated ticks (`provider !== 'simulated'` and no synthetic fallback), surfacing explicit `unavailable` / `last-verified` status instead of fake prices. |
| 5 | **Security Policies** | No PostgreSQL RLS policies, no CSV formula-injection escaping, no client input sanitization tests. | Created full Supabase PostgreSQL schema with strict `auth.uid() = user_id` RLS policies across all tables, CSV cell neutralization (`'=`, `+`, `-`, `@` prefix protection), and expanded security tests. |
| 6 | **Meridian 2.0 & Wealth** | Missing Goals, Credit Card Utilization/EMIs, Safe-to-Spend, Money Timeline, CSV Statement Import, Mutual Funds/SIPs, XIRR, and Corporate Actions. | Implemented across Phases 2 & 3 with Newton-Raphson XIRR, AMFI `api.mfapi.in` Mutual Fund NAVs, SIP execution, Stock Splits/Bonuses/Dividends, and CSV Statement Importer. |
