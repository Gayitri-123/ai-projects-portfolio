-- SpendWise AI — server-side rules (triggers and functions)
--
-- These repeat the app's validation in the database, so a modified client or
-- a direct API call can't store inconsistent data.

-- Profile row for every new account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(left(btrim(new.raw_user_meta_data ->> 'display_name'), 40), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- updated_at bookkeeping.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger touch_profiles before update on public.profiles for each row execute function public.touch_updated_at();
create trigger touch_transactions before update on public.transactions for each row execute function public.touch_updated_at();
create trigger touch_budgets before update on public.budgets for each row execute function public.touch_updated_at();
create trigger touch_goals before update on public.savings_goals for each row execute function public.touch_updated_at();

-- Rows can't be moved to another owner.
create or replace function public.prevent_owner_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Records can''t be moved to another account.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger keep_owner_transactions before update on public.transactions for each row execute function public.prevent_owner_change();
create trigger keep_owner_budgets before update on public.budgets for each row execute function public.prevent_owner_change();
create trigger keep_owner_goals before update on public.savings_goals for each row execute function public.prevent_owner_change();
create trigger keep_owner_contributions before update on public.goal_contributions for each row execute function public.prevent_owner_change();
create trigger keep_owner_receipts before update on public.receipts for each row execute function public.prevent_owner_change();
create trigger keep_owner_categories before update on public.categories for each row execute function public.prevent_owner_change();

-- A transaction's category must be built-in or the owner's own, and match its type.
create or replace function public.check_transaction_category()
returns trigger language plpgsql set search_path = '' as $$
declare
  cat record;
begin
  select type, user_id into cat from public.categories where id = new.category_id;
  if cat is null or (cat.user_id is not null and cat.user_id <> new.user_id) then
    raise exception 'Unknown category.' using errcode = 'P0001';
  end if;
  if cat.type <> new.type then
    raise exception 'That category is for % transactions.', cat.type using errcode = 'P0001';
  end if;
  if new.occurred_on > current_date + 366 then
    raise exception 'Date can be at most a year ahead.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger check_transaction_category before insert or update on public.transactions
  for each row execute function public.check_transaction_category();

-- Budgets only apply to the owner's visible expense categories.
create or replace function public.check_budget_category()
returns trigger language plpgsql set search_path = '' as $$
declare
  cat record;
begin
  if new.category_id is null then
    return new;
  end if;
  select type, user_id into cat from public.categories where id = new.category_id;
  if cat is null or (cat.user_id is not null and cat.user_id <> new.user_id) then
    raise exception 'Unknown category.' using errcode = 'P0001';
  end if;
  if cat.type <> 'expense' then
    raise exception 'Budgets apply to expense categories only.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger check_budget_category before insert or update on public.budgets
  for each row execute function public.check_budget_category();

-- A goal's running balance (deposits − withdrawals in date order) may never
-- go below zero. Checked after every change, for the affected goal.
create or replace function public.check_goal_ledger()
returns trigger language plpgsql set search_path = '' as $$
declare
  target uuid := coalesce(new.goal_id, old.goal_id);
  lowest bigint;
begin
  if new.occurred_on is not null and new.occurred_on > current_date + 1 then
    raise exception 'Contributions can''t be dated in the future.' using errcode = 'P0001';
  end if;
  select min(running) into lowest from (
    select sum(case when kind = 'deposit' then amount_minor else -amount_minor end)
             over (order by occurred_on, created_at, id) as running
    from public.goal_contributions
    where goal_id = target
  ) ledger;
  if lowest < 0 then
    raise exception 'Withdrawals can''t exceed the amount saved.' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create trigger check_goal_ledger after insert or update or delete on public.goal_contributions
  for each row execute function public.check_goal_ledger();

-- Upsert for budgets (a NULL category is "overall", which ON CONFLICT on a plain
-- column can't target). SECURITY INVOKER: RLS applies to the caller.
create or replace function public.upsert_budget(p_month date, p_category_id text, p_limit_minor bigint)
returns public.budgets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  result public.budgets;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  insert into public.budgets (user_id, month, category_id, limit_minor)
  values (auth.uid(), date_trunc('month', p_month)::date, p_category_id, p_limit_minor)
  on conflict (user_id, month, coalesce(category_id, '__overall__'))
  do update set limit_minor = excluded.limit_minor
  returning * into result;
  return result;
end;
$$;

revoke all on function public.upsert_budget(date, text, bigint) from public, anon;
grant execute on function public.upsert_budget(date, text, bigint) to authenticated;
