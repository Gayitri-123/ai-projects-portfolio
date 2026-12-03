# SellMate AI

SellMate AI is a React/TypeScript demonstration of a multi-tenant WhatsApp sales workspace, with a Supabase schema and a fail-closed webhook verification scaffold.

## Run locally

```sh
npm install
npm run dev
```

The dashboard uses clearly labeled sample data. Product additions and deletions are temporary and customer export contains sample data. No WhatsApp messages, AI responses, subscriptions, or orders are sent or created by the demo.

## Supabase setup

Copy `.env.example` to `.env.local` and supply the Supabase project URL and public anon key. These are public client configuration values, not service-role credentials. Apply the migration in `supabase/migrations` using the Supabase CLI. Settings provides Supabase Auth signup, login, and password reset requests; live workspace provisioning and data binding are not yet implemented. Configure the Auth redirect URL in Supabase before using password reset.

The schema enables RLS for every business table and constrains related records to the same business. It currently supports one owner per business, not team membership. Sample plans do not activate a subscription. Test policies with multiple authenticated users before deployment.

## Integration status

The webhook function verifies Meta's challenge and HMAC-SHA256 signature with server-only `WHATSAPP_VERIFY_TOKEN` and `META_APP_SECRET` secrets. It deliberately returns 503 for valid incoming events because message processing is not implemented. Do not configure production webhooks until durable, idempotent event processing and retries are implemented.

This is not production-ready: live product/customer/order CRUD, workspace provisioning, password-update flow, AI inference, WhatsApp message handling and sending, follow-up scheduling and consent enforcement, analytics aggregation, team access, and billing are not implemented. Keep OpenAI, Meta access tokens, and Supabase service-role credentials server-side. Before enabling follow-ups, enforce consent, the customer-service window, and Meta-approved templates server-side. Implement secure secret storage, operational monitoring, automated RLS tests, and billing provider verification before launch.