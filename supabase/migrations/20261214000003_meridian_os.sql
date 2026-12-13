-- Meridian OS Extension Migration: Profiles, Workspaces, Categorization Rules, Split Transactions, Virtual Buckets & Allocation Plans

create table if not exists public.financial_profiles (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_type text not null check (profile_type in ('student','salaried','freelancer','business_owner','custom')),
  primary_income_type text not null,
  monthly_expected_income numeric(14,2) not null default 0,
  income_frequency text not null default 'monthly',
  income_stability text not null default 'fixed',
  existing_savings numeric(14,2) not null default 0,
  essential_monthly_expenses numeric(14,2) not null default 0,
  dependents_count integer not null default 0,
  preferred_currency text not null default 'INR',
  onboarding_completed boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.financial_workspaces (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('personal','business','freelance','household','custom')),
  currency text not null default 'INR',
  created_at timestamptz not null default now()
);

create table if not exists public.categorization_rules (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id text,
  name text not null,
  pattern text not null,
  match_field text not null check (match_field in ('title','merchant','notes')),
  category text not null,
  subcategory text,
  priority integer not null default 100,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.virtual_buckets (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id text not null default 'ws-personal',
  name text not null,
  category text not null,
  allocated_amount numeric(14,2) not null default 0,
  spent_amount numeric(14,2) not null default 0,
  rollover_balance numeric(14,2) not null default 0,
  target_amount numeric(14,2),
  priority integer not null default 1,
  reset_policy text not null default 'rollover' check (reset_policy in ('rollover','reset_monthly')),
  accent_hex text not null default '#0f52ba',
  updated_at timestamptz not null default now()
);

create table if not exists public.transaction_splits (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_id text not null,
  category text not null,
  subcategory text,
  amount numeric(14,2) not null check (amount > 0),
  notes text
);

alter table public.financial_profiles enable row level security;
alter table public.financial_workspaces enable row level security;
alter table public.categorization_rules enable row level security;
alter table public.virtual_buckets enable row level security;
alter table public.transaction_splits enable row level security;

create policy "profiles_owner_all" on public.financial_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "workspaces_owner_all" on public.financial_workspaces
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "rules_owner_all" on public.categorization_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "buckets_owner_all" on public.virtual_buckets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "splits_owner_all" on public.transaction_splits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
