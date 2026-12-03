-- SpendWise AI — database security tests.
-- Run with: npm run test:db   (needs Docker; uses a throwaway postgres:15 container)
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null

create schema test;
create table test.results (n serial, label text, ok boolean, detail text);
grant usage on schema test to anon, authenticated;
grant insert, select on test.results to anon, authenticated;
grant usage on sequence test.results_n_seq to anon, authenticated;

-- Runs `stmt` as the current role and passes if it fails with an error containing `expected`.
create function test.expect_fail(label text, stmt text, expected text) returns void language plpgsql as $$
begin
  execute stmt;
  insert into test.results (label, ok, detail) values (label, false, 'statement succeeded but should have failed');
exception when others then
  insert into test.results (label, ok, detail) values (label, position(lower(expected) in lower(sqlerrm)) > 0, sqlerrm);
end;
$$;

-- Passes if `query` (returning one bigint) equals `expected`.
create function test.expect_eq(label text, query text, expected bigint) returns void language plpgsql as $$
declare got bigint;
begin
  execute query into got;
  insert into test.results (label, ok, detail) values (label, got is not distinct from expected, format('got %s, expected %s', got, expected));
exception when others then
  insert into test.results (label, ok, detail) values (label, false, sqlerrm);
end;
$$;
grant execute on all functions in schema test to anon, authenticated;

-- Two users. Inserting into auth.users fires the profile trigger.
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com', '{"display_name":"Asha"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com', '{}');

select test.expect_eq('signup creates a profile per user', 'select count(*) from public.profiles', 2);

-- ───────── User A creates data ─────────
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

insert into public.transactions (id, type, amount_minor, category_id, occurred_on, description)
values ('11111111-0000-0000-0000-000000000001', 'expense', 124950, 'groceries', current_date, 'DMart');
insert into public.transactions (type, amount_minor, category_id, occurred_on, description)
values ('income', 8500000, 'salary', current_date, 'Salary');
select public.upsert_budget(date_trunc('month', current_date)::date, null, 6000000);
select public.upsert_budget(date_trunc('month', current_date)::date, 'food', 800000);
select public.upsert_budget(date_trunc('month', current_date)::date, 'food', 900000);
insert into public.savings_goals (id, title, target_minor) values ('22222222-0000-0000-0000-000000000001', 'Emergency fund', 15000000);
insert into public.goal_contributions (goal_id, kind, amount_minor, occurred_on) values
  ('22222222-0000-0000-0000-000000000001', 'deposit', 500000, current_date - 10),
  ('22222222-0000-0000-0000-000000000001', 'withdrawal', 200000, current_date - 5);
insert into public.receipts (transaction_id, merchant, receipt_date, total_minor, tax_minor)
values ('11111111-0000-0000-0000-000000000001', 'DMart', current_date, 124950, 5950);
insert into public.categories (id, user_id, label, type) values ('a-pets', 'aaaaaaaa-0000-0000-0000-000000000001', 'Pets', 'expense');

select test.expect_eq('A sees own transactions', 'select count(*) from public.transactions', 2);
select test.expect_eq('upsert_budget updates instead of duplicating', 'select count(*) from public.budgets', 2);
select test.expect_eq('upsert_budget keeps the latest limit', $q$select limit_minor from public.budgets where category_id = 'food'$q$, 900000);
select test.expect_eq('A sees built-in + own categories', 'select count(*) from public.categories', 18);

-- ───────── Constraints and triggers (as A) ─────────
select test.expect_fail('rejects zero amount', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('expense', 0, 'food', current_date, 'x')$q$, 'check constraint');
select test.expect_fail('rejects category of the wrong type', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('income', 100, 'food', current_date, 'x')$q$, 'expense transactions');
select test.expect_fail('rejects unknown category', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('expense', 100, 'nope', current_date, 'x')$q$, 'unknown category');
select test.expect_fail('rejects blank description', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('expense', 100, 'food', current_date, '   ')$q$, 'check constraint');
select test.expect_fail('rejects dates far in the future', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('expense', 100, 'food', current_date + 400, 'x')$q$, 'year ahead');
select test.expect_fail('rejects budgets on income categories', $q$select public.upsert_budget(date_trunc('month', current_date)::date, 'salary', 100)$q$, 'expense categories only');
select test.expect_fail('rejects budget month not on the 1st', $q$insert into public.budgets (month, limit_minor) values (date '2026-10-15', 100)$q$, 'check constraint');
select test.expect_fail('rejects withdrawal larger than savings', $q$insert into public.goal_contributions (goal_id, kind, amount_minor, occurred_on) values ('22222222-0000-0000-0000-000000000001', 'withdrawal', 400000, current_date)$q$, 'exceed the amount saved');
select test.expect_fail('rejects deleting a deposit a later withdrawal depends on', $q$delete from public.goal_contributions where kind = 'deposit'$q$, 'exceed the amount saved');
select test.expect_fail('rejects tax not less than total', $q$insert into public.receipts (merchant, total_minor, tax_minor) values ('x', 100, 100)$q$, 'check constraint');
select test.expect_fail('rejects moving a row to another owner', $q$update public.transactions set user_id = 'bbbbbbbb-0000-0000-0000-000000000002' where amount_minor = 124950$q$, 'another account');

-- ───────── User B: must not see or touch A's data ─────────
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select test.expect_eq('B sees no transactions of A', 'select count(*) from public.transactions', 0);
select test.expect_eq('B sees no budgets of A', 'select count(*) from public.budgets', 0);
select test.expect_eq('B sees no goals of A', 'select count(*) from public.savings_goals', 0);
select test.expect_eq('B sees no contributions of A', 'select count(*) from public.goal_contributions', 0);
select test.expect_eq('B sees no receipts of A', 'select count(*) from public.receipts', 0);
select test.expect_eq('B sees only their own profile', 'select count(*) from public.profiles', 1);
select test.expect_eq('B sees built-ins but not A''s custom category', 'select count(*) from public.categories', 17);
select test.expect_eq('B cannot update A''s transactions', $q$with u as (update public.transactions set amount_minor = 1 returning 1) select count(*) from u$q$, 0);
select test.expect_eq('B cannot delete A''s transactions', $q$with d as (delete from public.transactions returning 1) select count(*) from d$q$, 0);
select test.expect_eq('B cannot update A''s profile', $q$with u as (update public.profiles set display_name = 'x' where id = 'aaaaaaaa-0000-0000-0000-000000000001' returning 1) select count(*) from u$q$, 0);
select test.expect_fail('B cannot insert rows owned by A', $q$insert into public.transactions (user_id, type, amount_minor, category_id, occurred_on, description) values ('aaaaaaaa-0000-0000-0000-000000000001', 'expense', 100, 'food', current_date, 'forged')$q$, 'row-level security');
select test.expect_fail('B cannot add to A''s goal', $q$insert into public.goal_contributions (goal_id, kind, amount_minor, occurred_on) values ('22222222-0000-0000-0000-000000000001', 'deposit', 100, current_date)$q$, 'foreign key');
select test.expect_fail('B cannot link a receipt to A''s transaction', $q$insert into public.receipts (transaction_id, merchant) values ('11111111-0000-0000-0000-000000000001', 'x')$q$, 'foreign key');
select test.expect_fail('B cannot use A''s custom category', $q$insert into public.transactions (type, amount_minor, category_id, occurred_on, description) values ('expense', 100, 'a-pets', current_date, 'x')$q$, 'unknown category');
select test.expect_eq('B cannot edit built-in categories', $q$with u as (update public.categories set label = 'x' where id = 'food' returning 1) select count(*) from u$q$, 0);
select test.expect_eq('B cannot delete built-in categories', $q$with d as (delete from public.categories where id = 'food' returning 1) select count(*) from d$q$, 0);
select test.expect_eq('built-in category unchanged by B', $q$select count(*) from public.categories where id = 'food' and label = 'Food & dining'$q$, 1);
-- A's existing id reused by B: rejected, nothing leaked.
select test.expect_fail('B reusing A''s transaction id is rejected', $q$insert into public.transactions (id, type, amount_minor, category_id, occurred_on, description) values ('11111111-0000-0000-0000-000000000001', 'expense', 100, 'food', current_date, 'x')$q$, 'duplicate key');

-- ───────── Logged-out (anon) ─────────
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.expect_fail('anon cannot read transactions', 'select count(*) from public.transactions', 'permission denied');
select test.expect_fail('anon cannot read profiles', 'select count(*) from public.profiles', 'permission denied');
select test.expect_fail('anon cannot call upsert_budget', $q$select public.upsert_budget(current_date, null, 100)$q$, 'permission denied');

-- ───────── Account deletion cascades ─────────
reset role;
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select test.expect_eq('deleting A removes all A''s rows',
  $q$select (select count(*) from public.transactions) + (select count(*) from public.budgets) + (select count(*) from public.savings_goals)
       + (select count(*) from public.goal_contributions) + (select count(*) from public.receipts) + (select count(*) from public.categories where user_id is not null)
       + (select count(*) from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001')$q$, 0);

-- ───────── Report ─────────
\o
\set QUIET 0
select format('%s %s', case when ok then 'PASS' else 'FAIL' end, label) as result, case when ok then '' else detail end as detail from test.results order by n;
do $$
declare failed int;
begin
  select count(*) into failed from test.results where not ok;
  if failed > 0 then raise exception '% database test(s) failed', failed; end if;
  raise notice 'All % database tests passed', (select count(*) from test.results);
end;
$$;
