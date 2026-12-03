// End-to-end check of the database rules against a running Supabase (local by default). It saves a draft copy of the
// live TG schedule as a new version and publishes it, so run it only on a local or staging database.
//   node scripts/check-db.mjs <API_URL> <ANON_KEY> <ADMIN_PASSWORD>
import { createClient } from "@supabase/supabase-js";
const [url, anon, pw] = process.argv.slice(2);
const admin = createClient(url, anon, { auth: { persistSession: false } });
const pub = createClient(url, anon, { auth: { persistSession: false } });
const { error: le } = await admin.auth.signInWithPassword({ email: "admin@manacurrent.local", password: pw });
console.log("admin login:", le ? le.message : "ok");
console.log("is_admin:", (await admin.rpc("is_admin")).data);
const { data: cur } = await admin.from("tariff_versions").select("*").eq("schedule_key", "tg-fy2026-27").eq("status", "published").single();
const user = (await admin.auth.getUser()).data.user;
const ins = await admin.from("tariff_versions").insert({ schedule_key: "tg-fy2026-27", state: "TG", version: cur.version + 1, data: cur.data, effective_from: cur.effective_from, effective_to: cur.effective_to, order_url: cur.order_url, status: "draft", change_note: "E2E test: identical copy", created_by: user.id }).select("id").single();
console.log("save draft v2:", ins.error ? ins.error.message : "ok");
const pubView = await pub.from("tariff_versions").select("version,status").eq("schedule_key", "tg-fy2026-27");
console.log("public sees:", JSON.stringify(pubView.data));
console.log("public publish attempt:", (await pub.rpc("publish_tariff_version", { version_id: ins.data.id })).error?.message ?? "ALLOWED (bad)");
console.log("admin publish:", (await admin.rpc("publish_tariff_version", { version_id: ins.data.id })).error?.message ?? "ok");
const after = await admin.from("tariff_versions").select("version,status").eq("schedule_key", "tg-fy2026-27").order("version");
console.log("history:", JSON.stringify(after.data));
console.log("public insert analytics:", (await pub.from("calculator_events").insert({ calculator: "bill", state: "TG", category: "tg-lt1-domestic", units_bucket: "101-200" })).error?.message ?? "ok");
console.log("public bad analytics:", (await pub.from("calculator_events").insert({ calculator: "evil", state: "XX" })).error ? "rejected" : "ACCEPTED (bad)");
console.log("public contact:", (await pub.from("contact_messages").insert({ name: "Test", email: "t@example.com", message: "Hello there" })).error?.message ?? "ok");
console.log("public read contact:", JSON.stringify((await pub.from("contact_messages").select("id")).data));
console.log("admin usage rpc rows:", (await admin.rpc("calculator_usage", { days: 30 })).data?.length);
console.log("admin reads messages:", (await admin.from("contact_messages").select("id")).data?.length);
