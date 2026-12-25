-- Apply with the Supabase CLI after linking a project. No banking credentials
-- or card authentication data is collected or stored by this schema.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  account_type text not null check (account_type in ('cash', 'savings', 'current', 'credit')),
  currency char(3) not null default 'INR',
  opening_balance numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('income', 'expense')),
  icon text,
  created_at timestamptz not null default now(),
  unique nulls not distinct (owner_id, name, kind)
);

insert into public.categories (name, kind) values
  ('Food & groceries', 'expense'), ('Shopping', 'expense'), ('Transport', 'expense'),
  ('Rent & housing', 'expense'), ('Utilities', 'expense'), ('Entertainment', 'expense'),
  ('Healthcare', 'expense'), ('Education', 'expense'), ('Travel', 'expense'),
  ('Insurance', 'expense'), ('Personal', 'expense'), ('Other', 'expense'),
  ('Salary', 'income'), ('Freelance', 'income'), ('Business', 'income'),
  ('Investments', 'income'), ('Rental income', 'income'), ('Other income', 'income')
on conflict do nothing;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 160),
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null default 'INR',
  occurred_on date not null default current_date,
  payment_method text check (payment_method in ('cash', 'upi', 'debit_card', 'credit_card', 'bank_transfer', 'other')),
  notes text check (length(notes) <= 2000),
  receipt_path text,
  is_credit_card_settlement boolean not null default false,
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, idempotency_key)
);

create or replace function public.validate_transaction_relationships()
returns trigger
language plpgsql
as $$
begin
  if new.account_id is not null and not exists (
    select 1 from public.accounts account
    where account.id = new.account_id and account.owner_id = new.owner_id
  ) then
    raise exception 'Transaction account must belong to the authenticated user';
  end if;

  if new.category_id is not null and not exists (
    select 1 from public.categories category
    where category.id = new.category_id
      and (category.owner_id is null or category.owner_id = new.owner_id)
  ) then
    raise exception 'Transaction category must be a default category or belong to the authenticated user';
  end if;

  return new;
end;
$$;

create trigger transactions_validate_relationships
  before insert or update on public.transactions
  for each row execute function public.validate_transaction_relationships();

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  amount numeric(14, 2) not null check (amount > 0),
  period_start date not null,
  period_end date not null,
  carry_forward boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount numeric(14, 2) not null check (amount <> 0),
  kind text not null check (kind in ('contribution', 'withdrawal')),
  occurred_on date not null default current_date,
  note text check (length(note) <= 500),
  created_at timestamptz not null default now()
);

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 160),
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null default 'INR',
  frequency text not null check (frequency in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_occurrence date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  category text not null default 'Other',
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null default 'INR',
  due_on date not null,
  frequency text not null check (frequency in ('weekly', 'monthly', 'quarterly', 'yearly', 'one_time')),
  status text not null default 'upcoming' check (status in ('upcoming', 'paid', 'overdue', 'cancelled')),
  paid_transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.validate_bill_payment_owner()
returns trigger
language plpgsql
as $$
begin
  if new.paid_transaction_id is not null and not exists (
    select 1 from public.transactions transaction_record
    where transaction_record.id = new.paid_transaction_id
      and transaction_record.owner_id = new.owner_id
  ) then
    raise exception 'Bill payment transaction must belong to the authenticated user';
  end if;

  return new;
end;
$$;

create trigger bills_validate_payment_owner
  before insert or update on public.bills
  for each row execute function public.validate_bill_payment_owner();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null default 'INR',
  frequency text not null check (frequency in ('monthly', 'quarterly', 'yearly')),
  next_renewal date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  issuer text,
  last_four char(4) check (last_four is null or last_four ~ '^[0-9]{4}$'),
  credit_limit numeric(14, 2) check (credit_limit is null or credit_limit > 0),
  outstanding_balance numeric(14, 2) not null default 0 check (outstanding_balance >= 0),
  statement_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  lender text,
  original_amount numeric(14, 2) not null check (original_amount > 0),
  outstanding_balance numeric(14, 2) not null check (outstanding_balance >= 0),
  emi_amount numeric(14, 2) check (emi_amount is null or emi_amount > 0),
  next_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.financial_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  period_start date not null,
  period_end date not null,
  format text not null check (format in ('csv', 'xlsx', 'pdf')),
  storage_path text,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.record_finance_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb;
  new_row jsonb;
  record_owner uuid;
  record_key uuid;
begin
  old_row := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  new_row := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  record_owner := coalesce((new_row ->> 'owner_id')::uuid, (old_row ->> 'owner_id')::uuid, auth.uid());
  record_key := coalesce((new_row ->> 'id')::uuid, (old_row ->> 'id')::uuid);

  insert into public.audit_events (owner_id, table_name, record_id, action, old_data, new_data)
  values (record_owner, tg_table_name, record_key, lower(tg_op), old_row, new_row);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'accounts', 'transactions', 'budgets', 'savings_goals', 'recurring_transactions',
    'bills', 'subscriptions', 'credit_cards', 'loans'
  ]
  loop
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.record_finance_audit()', table_name, table_name);
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy %I_owner_all on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', table_name, table_name);
  end loop;
end;
$$;

alter table public.categories enable row level security;
create policy "categories_read_own_or_defaults" on public.categories
  for select to authenticated using (owner_id is null or owner_id = (select auth.uid()));
create policy "categories_insert_own" on public.categories
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "categories_update_own" on public.categories
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "categories_delete_own" on public.categories
  for delete to authenticated using (owner_id = (select auth.uid()));

alter table public.goal_contributions enable row level security;
create policy "goal_contributions_owner_all" on public.goal_contributions
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.savings_goals goal
      where goal.id = goal_id and goal.owner_id = (select auth.uid())
    )
  );

alter table public.financial_reports enable row level security;
create policy "financial_reports_owner_all" on public.financial_reports
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

alter table public.audit_events enable row level security;
create policy "audit_events_read_own" on public.audit_events
  for select to authenticated using (owner_id = (select auth.uid()));

create index transactions_owner_date_idx on public.transactions (owner_id, occurred_on desc);
create index transactions_owner_category_idx on public.transactions (owner_id, category_id);
create index bills_owner_due_idx on public.bills (owner_id, due_on);
create index recurring_owner_next_idx on public.recurring_transactions (owner_id, next_occurrence) where active;
create index audit_events_owner_created_idx on public.audit_events (owner_id, created_at desc);
