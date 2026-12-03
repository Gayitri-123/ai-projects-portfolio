-- Mana Current: tariffs with version history, admin roles, usage analytics, site content and contact messages.

-- ---------- Admins ----------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create policy "admins see the admin list" on public.admins for select using (public.is_admin());

-- ---------- Tariff versions ----------
-- Every save is a new row; rows are never updated in place except for their status, so the history is complete.
-- schedule_key groups the versions of one schedule (e.g. tg-fy2026-27).
create table public.tariff_versions (
  id uuid primary key default gen_random_uuid(),
  schedule_key text not null check (schedule_key ~ '^[a-z0-9-]{3,60}$'),
  state text not null check (state in ('AP', 'TG')),
  version integer not null check (version > 0),
  data jsonb not null,
  effective_from date not null,
  effective_to date,
  order_url text not null check (order_url ~ '^https?://'),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  change_note text not null default '' check (length(change_note) <= 2000),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (schedule_key, version),
  check (effective_to is null or effective_to >= effective_from),
  check (data ->> 'state' = state)
);
create unique index one_published_per_schedule on public.tariff_versions (schedule_key) where status = 'published';
create index tariff_versions_state on public.tariff_versions (state, status);
alter table public.tariff_versions enable row level security;

create policy "anyone reads published tariffs" on public.tariff_versions for select using (status = 'published' or public.is_admin());
create policy "admins add draft versions" on public.tariff_versions for insert
  with check (public.is_admin() and status = 'draft' and created_by = auth.uid());
-- No update or delete policies: status changes go through publish_tariff_version(), and history is never deleted.

create or replace function public.publish_tariff_version(version_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.tariff_versions;
begin
  if not public.is_admin() then raise exception 'Only an admin can publish tariffs'; end if;
  select * into v from public.tariff_versions where id = version_id for update;
  if not found then raise exception 'No such tariff version'; end if;
  update public.tariff_versions set status = 'archived'
    where schedule_key = v.schedule_key and status = 'published' and id <> v.id;
  update public.tariff_versions set status = 'published', published_at = now() where id = v.id;
end $$;
revoke all on function public.publish_tariff_version(uuid) from public, anon;
grant execute on function public.publish_tariff_version(uuid) to authenticated;

-- ---------- Calculator usage analytics (anonymous, no personal data) ----------
create table public.calculator_events (
  id bigint generated always as identity primary key,
  calculator text not null check (calculator in ('bill', 'quick', 'appliance', 'compare', 'solar')),
  state text check (state in ('AP', 'TG')),
  category text check (category is null or category ~ '^[a-z0-9-]{1,60}$'),
  units_bucket text check (units_bucket is null or units_bucket ~ '^[0-9+-]{1,15}$'),
  created_at timestamptz not null default now()
);
create index calculator_events_created on public.calculator_events (created_at);
alter table public.calculator_events enable row level security;
create policy "anyone records a calculation" on public.calculator_events for insert to anon, authenticated with check (true);
create policy "admins read analytics" on public.calculator_events for select using (public.is_admin());

-- ---------- Website content managed by admins ----------
create table public.site_content (
  key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);
alter table public.site_content enable row level security;
create policy "anyone reads site content" on public.site_content for select using (true);
create policy "admins write site content" on public.site_content for insert with check (public.is_admin());
create policy "admins update site content" on public.site_content for update using (public.is_admin()) with check (public.is_admin());

-- ---------- Contact form ----------
create table public.contact_messages (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 100),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  topic text not null default 'general' check (topic in ('general', 'tariff_error', 'feedback', 'partnership')),
  message text not null check (length(message) between 5 and 4000),
  created_at timestamptz not null default now(),
  handled boolean not null default false
);
alter table public.contact_messages enable row level security;
create policy "anyone sends a message" on public.contact_messages for insert to anon, authenticated with check (handled = false);
create policy "admins read messages" on public.contact_messages for select using (public.is_admin());
create policy "admins mark messages handled" on public.contact_messages for update using (public.is_admin()) with check (public.is_admin());

-- Analytics summary for the admin dashboard (admins only).
create or replace function public.calculator_usage(days integer default 30)
returns table (day date, calculator text, state text, total bigint)
language sql stable security definer set search_path = public as $$
  select date_trunc('day', created_at)::date, calculator, state, count(*)
  from public.calculator_events
  where public.is_admin() and created_at >= now() - make_interval(days => greatest(1, least(days, 365)))
  group by 1, 2, 3 order by 1;
$$;
revoke all on function public.calculator_usage(integer) from public, anon;
grant execute on function public.calculator_usage(integer) to authenticated;
