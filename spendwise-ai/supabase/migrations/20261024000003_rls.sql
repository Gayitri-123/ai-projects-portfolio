-- SpendWise AI — Row Level Security
--
-- RLS is enabled on every table. Signed-in users can only see and change rows
-- they own; anonymous (logged-out) requests get nothing. The service role
-- bypasses RLS and is only used inside Edge Functions, never in the app.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.goal_contributions enable row level security;
alter table public.receipts enable row level security;

-- Logged-out clients have no table access at all.
revoke all on public.profiles, public.categories, public.transactions, public.budgets,
  public.savings_goals, public.goal_contributions, public.receipts from anon;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories, public.transactions, public.budgets,
  public.savings_goals, public.goal_contributions, public.receipts to authenticated;

-- profiles: read and update your own; rows are created by the signup trigger.
create policy "profiles: read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- categories: built-ins (no owner) are readable by everyone signed in; custom ones by their owner only.
create policy "categories: read built-in and own" on public.categories for select to authenticated using (user_id is null or (select auth.uid()) = user_id);
create policy "categories: insert own" on public.categories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "categories: update own" on public.categories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "categories: delete own" on public.categories for delete to authenticated using ((select auth.uid()) = user_id);

-- Owned tables: the same four policies each.
do $$
declare
  t text;
begin
  foreach t in array array['transactions', 'budgets', 'savings_goals', 'goal_contributions', 'receipts'] loop
    execute format('create policy "%1$s: select own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;
