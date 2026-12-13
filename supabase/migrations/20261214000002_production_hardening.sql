-- Meridian Production Hardening & Phase 4-6 Schema Migration
-- Adds idempotency keys, versioned optimistic concurrency, subscriptions,
-- financial documents, notification delivery history, reconciliation logs,
-- audit logs, and restricted administrative roles.

-- 1. Harden existing tables with idempotency & version columns
alter table public.transactions
  add column if not exists idempotency_key text,
  add column if not exists version integer not null default 1,
  add column if not exists is_refund boolean not null default false;

create unique index if not exists idx_transactions_user_idempotency
  on public.transactions(user_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_transactions_user_external_hash
  on public.transactions(user_id, external_hash)
  where external_hash is not null;

alter table public.financial_accounts
  add column if not exists version integer not null default 1,
  add column if not exists last_reconciled_at timestamptz,
  add column if not exists last_reconciled_balance numeric(14,2);

-- 2. Recurring Subscriptions
create table if not exists public.subscriptions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text references public.financial_accounts(id) on delete set null,
  merchant_name text not null,
  amount numeric(14,2) not null check (amount > 0),
  cadence text not null check (cadence in ('weekly', 'monthly', 'quarterly', 'yearly')),
  category text not null,
  next_billing_date date not null,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  auto_detected boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Secure Financial Documents (Metadata referencing private Supabase Storage object paths)
create table if not exists public.financial_documents (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  doc_category text not null check (doc_category in ('statement', 'tax', 'policy', 'receipt', 'contract')),
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  linked_account_id text references public.financial_accounts(id) on delete set null,
  sha256_checksum text not null,
  created_at timestamptz not null default now()
);

-- 4. Account Reconciliation & Balance Audit Logs
create table if not exists public.reconciliation_logs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null references public.financial_accounts(id) on delete cascade,
  computed_balance numeric(14,2) not null,
  statement_balance numeric(14,2) not null,
  discrepancy numeric(14,2) not null,
  adjustment_tx_id text,
  reconciled_at timestamptz not null default now()
);

-- 5. Notification Preferences & Delivery History
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bill_reminders boolean not null default true,
  price_alerts boolean not null default true,
  budget_warnings boolean not null default true,
  sync_alerts boolean not null default true,
  browser_push_enabled boolean not null default false,
  quiet_hours_start integer check (quiet_hours_start between 0 and 23),
  quiet_hours_end integer check (quiet_hours_end between 0 and 23),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_deliveries (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel text not null check (channel in ('in_app', 'web_push')),
  kind text not null check (kind in ('bill', 'market', 'budget', 'system', 'sync')),
  title text not null,
  body text not null,
  delivered_at timestamptz not null default now(),
  read_at timestamptz
);

-- 6. Restricted Administrative Roles (Never stores user financial records)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'ops_readonly' check (role in ('ops_readonly', 'superadmin')),
  granted_at timestamptz not null default now()
);

-- 7. Security Audit Logs (Immutable append-only per user)
create table if not exists public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_subscriptions_user on public.subscriptions(user_id, next_billing_date);
create index if not exists idx_docs_user on public.financial_documents(user_id, created_at desc);
create index if not exists idx_notif_deliv_user on public.notification_deliveries(user_id, delivered_at desc);
create index if not exists idx_reconcile_user on public.reconciliation_logs(user_id, reconciled_at desc);

-- Enable Strict Row-Level Security
alter table public.subscriptions enable row level security;
alter table public.financial_documents enable row level security;
alter table public.reconciliation_logs enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.admin_users enable row level security;
alter table public.security_audit_logs enable row level security;

-- Owner-only policies for financial tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'subscriptions',
    'financial_documents',
    'reconciliation_logs',
    'notification_preferences',
    'notification_deliveries'
  ]
  loop
    execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
    execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);

    execute format('create policy %I_select_own on public.%I for select using (auth.uid() = user_id)', tbl, tbl);
    execute format('create policy %I_insert_own on public.%I for insert with check (auth.uid() = user_id)', tbl, tbl);
    execute format('create policy %I_update_own on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', tbl, tbl);
    execute format('create policy %I_delete_own on public.%I for delete using (auth.uid() = user_id)', tbl, tbl);
  end loop;
end $$;

-- Security audit logs: users can read and insert their own logs; never update or delete
drop policy if exists security_audit_logs_select_own on public.security_audit_logs;
drop policy if exists security_audit_logs_insert_own on public.security_audit_logs;
create policy security_audit_logs_select_own on public.security_audit_logs
  for select using (auth.uid() = user_id);
create policy security_audit_logs_insert_own on public.security_audit_logs
  for insert with check (auth.uid() = user_id);

-- Admin users: only user themselves can inspect their own admin flag; mutations require service_role
drop policy if exists admin_users_self_read on public.admin_users;
create policy admin_users_self_read on public.admin_users
  for select using (auth.uid() = user_id);

-- Updated_at automatic trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'user_profiles',
    'financial_accounts',
    'transactions',
    'budget_categories',
    'financial_goals',
    'recurring_bills',
    'holdings',
    'trades',
    'sip_plans',
    'price_alerts',
    'subscriptions',
    'notification_preferences'
  ]
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', tbl, tbl);
  end loop;
end $$;
