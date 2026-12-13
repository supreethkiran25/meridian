# Supabase Migration Deployment Runbook

Meridian SQL migrations live under `supabase/migrations/` in chronological order:

1. `supabase/migrations/20261214000001_meridian_initial.sql` — Core Phase 1-3 tables (`profiles`, `financial_accounts`, `transactions`, `budgets`, `goals`, `holdings`, `trades`, `sips`, `corporate_actions`, `recurring_bills`, `price_alerts`, `watchlist_items`, RLS policies).
2. `supabase/migrations/20261214000002_production_hardening.sql` — Phase 3.5 & Phase 4 tables & constraints (`subscriptions`, `financial_documents`, `reconciliation_logs`, `notification_preferences`, `notification_deliveries`, `admin_users`, `security_audit_logs`, `idempotency_key`, `version`, `is_refund`, `updated_at` triggers, and per-user RLS policies).

## Applying Migrations via Supabase CLI

```bash
# 1. Authenticate and link staging/production project
supabase login
supabase link --project-ref <your-project-ref>

# 2. Preview pending schema changes
supabase db diff --linked

# 3. Push migrations cleanly
supabase db push
```

## Verification Checks After Push

- Confirm RLS is enabled on all tables (`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';`).
- Confirm `auth.users` email verification is enabled in Authentication -> Providers -> Email.
- Confirm TOTP MFA is enabled in Authentication -> Multi-Factor Authentication.
- Insert initial operator UUIDs into `public.admin_users` manually via SQL Editor; never auto-grant admin in client code.
