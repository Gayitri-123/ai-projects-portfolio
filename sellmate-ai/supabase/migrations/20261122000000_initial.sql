create extension if not exists pgcrypto;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (owner_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(12,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  category text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  unique (business_id, id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null default '',
  phone text not null,
  lead_status text not null default 'New' check (lead_status in ('New', 'Interested', 'Converted', 'Lost')),
  notes text not null default '',
  consent_at timestamptz,
  consent_source text,
  created_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, phone)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  status text not null default 'open' check (status in ('open', 'escalated', 'closed')),
  last_customer_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, customer_id) references public.customers(business_id, id) on delete cascade
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  conversation_id uuid not null,
  direction text not null check (direction in ('inbound', 'outbound')),
  body text not null,
  provider_message_id text unique,
  created_at timestamptz not null default now(),
  foreign key (business_id, conversation_id) references public.conversations(business_id, id) on delete cascade
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  status text not null default 'Pending' check (status in ('Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, customer_id) references public.customers(business_id, id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  product_id uuid,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  foreign key (business_id, order_id) references public.orders(business_id, id) on delete cascade,
  foreign key (business_id, product_id) references public.products(business_id, id)
);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  scheduled_at timestamptz not null,
  template_name text,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent', 'cancelled', 'failed')),
  created_at timestamptz not null default now(),
  foreign key (business_id, customer_id) references public.customers(business_id, id) on delete cascade
);

create table public.subscription_plans (
  id text primary key,
  monthly_price_inr integer not null check (monthly_price_inr >= 0),
  conversation_limit integer not null check (conversation_limit > 0)
);
insert into public.subscription_plans values ('Starter', 999, 500), ('Growth', 2499, 2000), ('Business', 4999, 5000);

create table public.subscriptions (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  plan_id text references public.subscription_plans(id),
  status text not null default 'inactive' check (status in ('inactive', 'trialing', 'active', 'past_due', 'cancelled')),
  current_period_end timestamptz
);

create index products_business_idx on public.products(business_id);
create index customers_business_idx on public.customers(business_id);
create index conversations_business_idx on public.conversations(business_id);
create index messages_conversation_idx on public.messages(business_id, conversation_id, created_at);
create index orders_business_idx on public.orders(business_id);
create index follow_ups_business_idx on public.follow_ups(business_id);

alter table public.businesses enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.follow_ups enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;

create policy "Owners manage their business" on public.businesses for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Owners manage products" on public.products for all to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid())) with check (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners manage customers" on public.customers for all to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid())) with check (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners manage conversations" on public.conversations for all to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid())) with check (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners read messages" on public.messages for select to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners manage orders" on public.orders for all to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid())) with check (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners manage order items" on public.order_items for all to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid())) with check (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Owners read follow ups" on public.follow_ups for select to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));
create policy "Authenticated users read sample plans" on public.subscription_plans for select to authenticated using (true);
create policy "Owners read their subscription" on public.subscriptions for select to authenticated using (exists (select 1 from public.businesses where id = business_id and owner_id = auth.uid()));