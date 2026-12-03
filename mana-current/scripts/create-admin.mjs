// Creates (or promotes) an admin account. Public sign-up is disabled, so this is the only way in.
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-admin.mjs admin@example.com 'a-long-password'
// For the local stack, both values come from `npx supabase status`.
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!email || !password || !url || !key) {
  console.error("Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-admin.mjs <email> <password>");
  process.exit(1);
}
if (password.length < 12) {
  console.error("Use a password of at least 12 characters.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
let userId;
const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  const { data, error } = await db.auth.admin.listUsers();
  if (error) throw error;
  userId = data.users.find((u) => u.email === email)?.id;
  if (!userId) throw created.error;
  console.log("User already exists; making it an admin.");
} else {
  userId = created.data.user.id;
}
const { error } = await db.from("admins").upsert({ user_id: userId });
if (error) throw error;
console.log(`${email} is an admin.`);
