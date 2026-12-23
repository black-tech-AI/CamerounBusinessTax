// Creates the first Super admin (or any admin) directly in Supabase Auth + public.admins.
// Usage (Windows CMD, from the api folder; reads api\.env):
//   set ADMIN_EMAIL=you@example.org
//   set ADMIN_PASSWORD=A-long-password-with-1-digit
//   set ADMIN_NAME=Your Name
//   npm run bootstrap:admin
// Optional: set ADMIN_ROLE=super_admin | support | fiscaliste (default super_admin).
// The authenticator (TOTP) is enrolled at the first portal sign-in.
const fs = require("node:fs");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

if (fs.existsSync(".env")) process.loadEnvFile(".env");
const { DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = (process.env.ADMIN_NAME || "").trim();
const role = process.env.ADMIN_ROLE || "super_admin";

function fail(message) {
  console.error(`ECHEC ${message}`);
  process.exit(1);
}

async function main() {
  if (!DATABASE_URL || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) fail("variables DATABASE_URL / SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes (api\\.env)");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("ADMIN_EMAIL invalide");
  if (!name || name.length > 100) fail("ADMIN_NAME est obligatoire (100 caracteres maximum)");
  if (!["super_admin", "support", "fiscaliste"].includes(role)) fail("ADMIN_ROLE invalide");
  if (password.length < 12 || password.length > 128 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    fail("ADMIN_PASSWORD : 12 caracteres minimum, avec au moins une lettre et un chiffre");
  }

  const db = new Client({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  let userId = null;
  try {
    const table = await db.query("select to_regclass('public.admins') as t");
    if (!table.rows[0].t) fail("table admins absente : lancez d'abord npm run migrate");
    const known = await db.query("select 1 from public.admins where email = $1", [email]);
    if (known.rowCount > 0) fail("cet administrateur existe deja");

    const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) fail(`creation de l'identite impossible : ${error ? error.message : "pas d'utilisateur"}`);
    userId = data.user.id;
    await db.query("insert into public.admins (id, email, display_name, role) values ($1, $2, $3, $4)", [userId, email, name, role]);
    console.log(`OK    administrateur ${email} cree (${role}).`);
    console.log("      Connectez-vous au portail : l'application d'authentification sera configuree a la premiere connexion.");
    userId = null;
  } finally {
    if (userId) await supabase.auth.admin.deleteUser(userId).catch(() => undefined); // nothing half-created
    await db.end();
  }
}

main().catch((error) => fail(error.message));
