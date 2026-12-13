-- Meridian Core PostgreSQL Schema & Row-Level Security Policies
-- Covers Phases 1–3: Auth-scoped Accounts, Ledger, Goals, Liabilities, Wealth, SIPs, Corporate Actions, Offline Sync

create extension if not exists "pgcrypto";

-- 1. User Preferences & Profile Settings
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  account_mode text not null default 'real' check (account_mode in ('demo', 'real')),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  market_provider text not null default 'auto' check (market_provider in ('auto', 'yahoo', 'alphavantage', 'simulated')),
  bill_reminder_days integer not null default 5 check (bill_reminder_days between 1 and 30),
  volatility_alert_pct numeric(5,2) not null default 2.50,
  updated_at timestamptz not null default now()
);

-- 2. Unified Financial Accounts (Checking, Savings, UPI, Credit Cards, Loans, Brokerage)
create table if not exists public.financial_accounts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  institution text not null default '',
  account_type text not null check (account_type in ('checking', 'savings', 'upi_wallet', 'credit_card', 'loan', 'brokerage', 'cash')),
  mask text not null default '',
  balance numeric(14,2) not null default 0,
  credit_limit numeric(14,2),
  apr numeric(6,2),
  due_day integer check (due_day between 1 and 31),
  emi_amount numeric(14,2),
  remaining_emis integer,
  is_archived boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Account-Based Transactions (Income, Expense, Transfer)
create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null references public.financial_accounts(id) on delete cascade,
  to_account_id text references public.financial_accounts(id) on delete set null,
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  tx_type text not null check (tx_type in ('income', 'expense', 'transfer')),
  category text not null,
  tx_date date not null,
  notes text,
  bill_id text,
  goal_id text,
  external_hash text,
  updated_at timestamptz not null default now()
);

-- 4. Budget Categories
create table if not exists public.budget_categories (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  monthly_limit numeric(14,2) not null check (monthly_limit > 0),
  accent_hex text not null default '#0071e3',
  updated_at timestamptz not null default now()
);

-- 5. Financial Goals
create table if not exists public.financial_goals (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  monthly_contribution numeric(14,2) not null default 0,
  target_date date not null,
  linked_account_id text references public.financial_accounts(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 6. Recurring Bills
create table if not exists public.recurring_bills (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text references public.financial_accounts(id) on delete set null,
  title text not null,
  amount numeric(14,2) not null check (amount > 0),
  category text not null,
  due_date date not null,
  cadence text not null check (cadence in ('monthly', 'quarterly', 'yearly')),
  autopay boolean not null default false,
  last_paid_month text,
  notify_days_before integer not null default 5,
  updated_at timestamptz not null default now()
);

-- 7. Wealth Holdings (Equities, ETFs, Mutual Funds, Gold, Fixed Income, Crypto)
create table if not exists public.holdings (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text references public.financial_accounts(id) on delete set null,
  symbol text not null,
  scheme_code text,
  name text not null,
  sector text not null default 'Equity',
  asset_class text not null check (asset_class in ('Equity', 'ETF', 'Mutual Fund', 'Gold', 'Fixed Income', 'Crypto')),
  shares numeric(16,6) not null check (shares >= 0),
  avg_cost numeric(14,4) not null check (avg_cost >= 0),
  updated_at timestamptz not null default now()
);

-- 8. Trade & Cashflow Ledger (Powers XIRR & Cost Basis)
create table if not exists public.trades (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text references public.financial_accounts(id) on delete set null,
  symbol text not null,
  name text not null,
  side text not null check (side in ('buy', 'sell', 'sip', 'dividend')),
  shares numeric(16,6) not null,
  price numeric(14,4) not null,
  trade_date date not null,
  notes text,
  updated_at timestamptz not null default now()
);

-- 9. Mutual Fund SIP Plans
create table if not exists public.sip_plans (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  scheme_code text,
  fund_name text not null,
  monthly_amount numeric(14,2) not null check (monthly_amount > 0),
  day_of_month integer not null check (day_of_month between 1 and 28),
  account_id text references public.financial_accounts(id) on delete set null,
  active boolean not null default true,
  last_executed_month text,
  updated_at timestamptz not null default now()
);

-- 10. Corporate Actions (Splits, Bonuses, Dividends)
create table if not exists public.corporate_actions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  action_type text not null check (action_type in ('split', 'bonus', 'dividend')),
  ratio_num numeric(10,4) not null,
  ratio_den numeric(10,4) not null default 1,
  cash_per_share numeric(14,4) not null default 0,
  action_date date not null,
  notes text,
  created_at timestamptz not null default now()
);

-- 11. Price Alerts
create table if not exists public.price_alerts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  condition text not null check (condition in ('above', 'below', 'move_pct')),
  threshold numeric(14,4) not null,
  active boolean not null default true,
  last_triggered_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Indexes for fast per-user queries
create index if not exists idx_accounts_user on public.financial_accounts(user_id);
create index if not exists idx_transactions_user_date on public.transactions(user_id, tx_date desc);
create index if not exists idx_holdings_user on public.holdings(user_id);
create index if not exists idx_trades_user_date on public.trades(user_id, trade_date desc);

-- Enable Strict Row-Level Security (RLS) on Every Table
alter table public.user_profiles enable row level security;
alter table public.financial_accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.budget_categories enable row level security;
alter table public.financial_goals enable row level security;
alter table public.recurring_bills enable row level security;
alter table public.holdings enable row level security;
alter table public.trades enable row level security;
alter table public.sip_plans enable row level security;
alter table public.corporate_actions enable row level security;
alter table public.price_alerts enable row level security;

-- Owner-Only Policies (auth.uid() = user_id)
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
    'corporate_actions',
    'price_alerts'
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
