# SpendWise AI

A personal finance app for tracking expenses, managing budgets, reaching savings goals and asking questions about your own spending. Built with **Expo (SDK 58) + React Native + TypeScript**, running on **iOS, Android and the web** from one codebase.

> **Status: prototype.** Everything in demo mode works end to end on-device. The Supabase backend (auth, database with Row Level Security) and the Claude-powered assistant are implemented but need your own Supabase project to run. No bank connections or payments exist, by design.

## What works today

| Area | Demo mode (no setup) | With Supabase configured |
|---|---|---|
| Sign up / sign in / password reset | Email forms validate but explain that a backend is needed; “Explore with sample data” / “Start an empty demo” buttons | Real email + password accounts, email confirmation, reset links |
| Data storage | On this device only (AsyncStorage / localStorage), seeded with 6 months of realistic INR data | Postgres, isolated per user by Row Level Security |
| Dashboard, transactions, budgets, goals, reports, settings | ✅ Fully functional | ✅ Fully functional |
| CSV / JSON export | ✅ Browser download on web, share sheet on mobile | ✅ |
| AI assistant | On-device analysis engine (deterministic, cites the figures and period it used) | Optional: Claude via the `assistant` Edge Function, receiving **aggregates only** |
| Push notifications | ❌ Not implemented; in-app alerts only (bell icon) | ❌ |

## Quick start

```bash
npm install
npm run web        # or: npm run ios / npm run android (Expo Go works; no custom native modules)
```

Open the app and choose **Explore with sample data**.

Other scripts:

```bash
npm test           # Vitest: money, finance, dates, validation, CSV, assistant engine, transaction service
npm run typecheck  # tsc --noEmit
```

## Enabling real accounts (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema: either paste `supabase/migrations/0001_init.sql` into the SQL editor, or
   ```bash
   npx supabase link --project-ref <your-ref>
   npx supabase db push
   ```
3. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API).
4. Under **Authentication → URL configuration**, add your redirect URLs: `http://localhost:8081/*` for web dev and `spendwise://*` for the native app.
5. Deploy account deletion (it needs the service role, which never leaves the server):
   ```bash
   npx supabase functions deploy delete-account
   ```
6. Restart with `npx expo start --clear`.

### Enabling the Claude assistant (optional)

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npx supabase functions deploy assistant
```

Then set `EXPO_PUBLIC_AI_REMOTE=true` in `.env`. The function uses `claude-opus-5-5` with low effort and server-side refusal fallback enabled (`fallbacks: "default"`). To use a cheaper model, change `MODEL` in `supabase/functions/assistant/index.ts`. If the call fails, the app falls back to on-device analysis and says so in the answer.

## Architecture

```
src/
  app/                 Expo Router routes (thin: each file renders a feature screen)
    (auth)/            welcome, sign-in, sign-up, reset-password
    (app)/             dashboard, transactions, budgets, goals, assistant, reports, settings,
                       onboarding, transaction/new, transaction/[id]
  features/            Screen components, one folder per area
  components/
    ui/                Design-system primitives: Text, Button, Card, TextField, AmountInput,
                       Segmented, Chip, Sheet, ConfirmDialog, pickers, progress, skeletons, empty states
    charts/            SVG charts (grouped bars, cumulative line, donut) via react-native-svg
    finance/           TransactionRow, BudgetRow, GoalCard, CategoryIcon, Amount
    layout/            AppShell (sidebar / bottom nav), Screen, responsive hooks
  lib/                 Pure business logic, no React:
    money.ts           exact minor-unit parsing/formatting (₹ lakh/crore grouping)
    finance.ts         totals, balance, budgets, goals, series, querying
    dates.ts           calendar-day helpers (no timezone drift)
    validation.ts      zod schemas shared by every form
    insights.ts        on-device assistant + the aggregate context sent to Claude
    csv.ts             CSV export with formula-injection protection
  data/                Repository interface + LocalRepository (demo) + SupabaseRepository; mock data
  services/            Supabase client, assistant routing, file export
  store/               Auth, app data and toast providers
  theme/               Design tokens (light + dark) and ThemeProvider
supabase/
  migrations/          Schema, constraints, RLS policies, upsert_budget RPC
  functions/           assistant (Claude) and delete-account Edge Functions
tests/                 Vitest unit tests
```

**Data flow:** screens → `useAppStore()` → a `FinanceRepository`. Transaction writes go through `services/transactionService.ts` (see below). Every figure on screen (balance, totals, budget usage, goal suggestions, charts) is derived on the fly from source transactions by `lib/finance.ts`; no totals are stored.

## Transactions module

- **Form:** React Hook Form + the shared zod schema. `features/transactions/useTransactionForm.ts` holds the logic, `TransactionFormFields.tsx` the reusable fields, and `TransactionFormScreen.tsx` the mobile and desktop layouts. Fields: type, amount, category, date, merchant/description, payment method, optional notes.
- **Shared service:** `services/transactionService.ts` is the only write path. It re-validates every input against `transactionInputSchema` (whole minor units, positive, within limits, category matches type, valid date, no unknown fields). It turns storage errors into generic messages that never echo amounts or descriptions.
- **No duplicate saves:** each new transaction gets one client-generated UUID per submission (`expo-crypto`). Repeat clicks are blocked by a synchronous lock in the form. Concurrent calls with the same id share one request in the service. Repositories treat an existing id as already saved: local storage returns the stored copy, and Supabase catches the primary-key conflict and returns the existing row. Edits and deletes for the same id run one at a time.
- **Repository interface:** `TransactionRepository` in `data/repository.ts` (`listTransactions`, `addTransaction(id, input)`, `updateTransaction`, `deleteTransaction`). `LocalRepository` persists to AsyncStorage (localStorage on web); `SupabaseRepository` implements the same interface.
- **List:** search (description and notes), filters (type, category, date range), sort by date or amount, pagination on desktop, "Load more" on mobile, and confirmation before delete, with Undo. Dashboard, budgets and reports derive from the same store, so they update as soon as a change is saved.

## Financial correctness

- All money is stored and summed as **integers in minor units** (paise, cents). Input is parsed from strings, never through floating point. The database uses `BIGINT`.
- **Available balance** = all recorded income − all recorded expenses up to the selected date. It is labelled as a recorded balance, not a bank balance.
- Budgets warn at **80 %** and flag **over budget** above 100 %. A month without its own overall budget uses the default from Settings.
- Suggested goal contributions are rounded **up** to whole currency units, so following them always reaches the target.
- Changing currency relabels amounts; it does not convert them. Switching to or from a currency with a different number of decimal places (JPY) is blocked once data exists.

## Security & privacy

- Row Level Security on every table: users can only read and write rows where `user_id = auth.uid()`. This was verified locally against Postgres 15: cross-user reads, updates, deletes and forged inserts are all blocked.
- CHECK constraints mirror client validation: positive amounts, a valid category for the type, date bounds, and saved ≤ target.
- Only the public anon key ships in the app. The service-role key and the Anthropic key exist only as Edge Function secrets.
- Native sessions are stored in the iOS Keychain / Android Keystore via `expo-secure-store`, chunked to stay under its size limit. Web uses the Supabase default (localStorage).
- The AI assistant receives only aggregates: monthly totals, category totals, budget usage and goal progress. It never receives descriptions, notes, names or emails.
- CSV export neutralises spreadsheet formula injection.

## Design system

- Colours: primary emerald `#087F5B`, secondary navy `#142D4E`, background `#F7F9FC`, cards `#FFFFFF`; muted red for expenses, amber for warnings. Dark theme has its own tuned tokens (`src/theme/tokens.ts`).
- Chart palette: fixed-order categorical slots, validated for colour-blind separation in both themes. Each category keeps its colour everywhere; categories beyond 8 fold into “Other”.
- Status is never colour-only: amounts carry +/− signs, and budget states pair an icon and a label with the colour.
- Inter font on web, system fonts on native; 12–18 px radii; Feather outline icons.
- Layouts: sidebar + top bar with a responsive card grid from 768 px up (collapsed sidebar on tablets). Below that: compact top bar, bottom tabs, a floating add button, full-screen forms and bottom sheets.
- Accessibility: roles/labels on controls, 44 pt touch targets, keyboard focus rings on web (keyboard only), live regions for toasts and errors, and Reduce Motion respected for the goal celebration.

## Known limitations / next steps

- The Edge Functions have not been deployed or run against a live Supabase project from this repo yet. The SQL migration was verified against plain Postgres with a stubbed `auth` schema.
- No offline sync or conflict handling for the Supabase repository; mutations need a connection.
- Weekly-summary notifications are stored as a preference only; delivery needs push notifications (e.g. `expo-notifications`) plus a scheduled job.
- Recurring transactions, receipt capture and multi-currency accounts are not included.
