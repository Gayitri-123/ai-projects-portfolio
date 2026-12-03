-- SpendWise AI — schema
--
-- Every user-owned row has a user_id that references auth.users and cascades
-- on account deletion. Money is BIGINT minor units (paise / cents), never
-- floating point. Composite foreign keys (child.parent_id, child.user_id) →
-- parent(id, user_id) make it impossible to attach a row to another user's
-- record, independently of Row Level Security.

create extension if not exists "pgcrypto";

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY')),
  default_monthly_budget_minor bigint check (default_monthly_budget_minor is null or default_monthly_budget_minor between 1 and 100000000000),
  budget_warn_threshold smallint not null default 80 check (budget_warn_threshold between 50 and 99),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  notify_budget_alerts boolean not null default true,
  notify_weekly_summary boolean not null default true,
  notify_goal_milestones boolean not null default true,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ──────────────────────── categories ────────────────────────
-- Built-in categories have user_id NULL and are readable by every signed-in
-- user. Rows with a user_id are that user's own (reserved for custom
-- categories; the app doesn't create any yet).
create table public.categories (
  id text primary key check (id ~ '^[a-z0-9_-]{2,40}$'),
  user_id uuid references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'tag' check (char_length(icon) <= 40),
  created_at timestamptz not null default now()
);
create index categories_user_idx on public.categories (user_id);

insert into public.categories (id, label, type, icon) values
  ('salary', 'Salary', 'income', 'briefcase'),
  ('freelance', 'Freelance', 'income', 'pen-tool'),
  ('investments', 'Investments', 'income', 'trending-up'),
  ('gifts', 'Gifts', 'income', 'gift'),
  ('other_income', 'Other income', 'income', 'plus-circle'),
  ('rent', 'Rent & housing', 'expense', 'home'),
  ('food', 'Food & dining', 'expense', 'coffee'),
  ('groceries', 'Groceries', 'expense', 'shopping-cart'),
  ('transport', 'Transport', 'expense', 'navigation'),
  ('utilities', 'Bills & utilities', 'expense', 'zap'),
  ('shopping', 'Shopping', 'expense', 'shopping-bag'),
  ('entertainment', 'Entertainment', 'expense', 'film'),
  ('subscriptions', 'Subscriptions', 'expense', 'repeat'),
  ('health', 'Healthcare', 'expense', 'heart'),
  ('education', 'Education', 'expense', 'book-open'),
  ('travel', 'Travel', 'expense', 'map'),
  ('other_expense', 'Other', 'expense', 'more-horizontal');

-- ─────────────────────── transactions ───────────────────────
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount_minor bigint not null check (amount_minor between 1 and 100000000000),
  category_id text not null references public.categories (id),
  occurred_on date not null check (occurred_on >= date '2000-01-01'),
  description text not null check (char_length(btrim(description)) between 1 and 80),
  payment_method text not null default 'upi' check (payment_method in ('upi', 'card', 'cash', 'bank_transfer', 'wallet', 'other')),
  notes text check (notes is null or char_length(notes) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_user_category_idx on public.transactions (user_id, category_id);

-- ────────────────────────── budgets ─────────────────────────
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  category_id text references public.categories (id), -- NULL = overall monthly budget
  limit_minor bigint not null check (limit_minor between 1 and 100000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index budgets_one_per_month on public.budgets (user_id, month, coalesce(category_id, '__overall__'));

-- ─────────────────────── savings goals ──────────────────────
-- No "saved" column: the saved amount is always the sum of contributions.
create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  target_minor bigint not null check (target_minor between 1 and 100000000000),
  target_date date, -- optional deadline
  icon text not null default 'target' check (char_length(icon) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index savings_goals_user_idx on public.savings_goals (user_id);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  kind text not null check (kind in ('deposit', 'withdrawal')),
  amount_minor bigint not null check (amount_minor between 1 and 100000000000),
  occurred_on date not null check (occurred_on >= date '2000-01-01'),
  note text check (note is null or char_length(note) <= 140),
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id, occurred_on, created_at);
create index goal_contributions_user_idx on public.goal_contributions (user_id);

-- ────────────────────────── receipts ────────────────────────
-- Only the reviewed summary of a scanned receipt is kept. The image and the
-- raw OCR text are never stored.
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid,
  merchant text check (merchant is null or char_length(merchant) <= 80),
  receipt_date date,
  total_minor bigint check (total_minor is null or total_minor between 1 and 100000000000),
  tax_minor bigint check (tax_minor is null or tax_minor >= 0),
  created_at timestamptz not null default now(),
  check (tax_minor is null or total_minor is null or tax_minor < total_minor),
  -- Deleting the transaction keeps the receipt summary but unlinks it.
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);
create index receipts_user_idx on public.receipts (user_id);
create index receipts_transaction_idx on public.receipts (transaction_id);
