// Diagnoses the Supabase set-up step by step. Creates a temporary phone user, signs in, then deletes it.
// Usage (Windows CMD, from the api folder):  npm run check:supabase     (reads api\.env)
const fs = require("node:fs");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

if (fs.existsSync(".env")) process.loadEnvFile(".env");
const { DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const show = (error) => `${error.code ?? error.name ?? "error"} | status ${error.status ?? "-"} | ${error.message}`;
let failures = 0;
const ok = (message) => console.log(`  OK    ${message}`);
const ko = (message) => {
  failures += 1;
  console.log(`  ECHEC ${message}`);
};

async function main() {
  console.log("1. Variables d'environnement");
  for (const [name, value] of Object.entries({
    DATABASE_URL,
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
  })) {
    value ? ok(`${name} est defini`) : ko(`${name} est manquant`);
  }
  if (failures > 0) return;

  console.log("2. Connexion PostgreSQL et tables");
  const client = new Client({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    ok("connexion a la base");
    const { rows } = await client.query(
      "select table_name from information_schema.tables where table_schema = 'public' order by 1",
    );
    const names = rows.map((row) => row.table_name);
    for (const table of [
      "users",
      "credentials",
      "businesses",
      "fiscal_years",
      "operations",
      "categories",
      "customers",
      "alerts",
      "dsf_statements",
    ]) {
      names.includes(table) ? ok(`table ${table}`) : ko(`table ${table} absente : lancez npm run migrate`);
    }
  } catch (error) {
    ko(`connexion a la base impossible : ${error.message}`);
  }

  console.log("3. Supabase Auth : identifiant technique, sans SMS");
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, options);
  const publicClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, options);
  const phone = "+237699" + String(Math.floor(100000 + Math.random() * 899999));
  const email = `${phone.slice(1)}@phone.cbt.local`;
  const password = "Diagnostic1x";
  let userId = null;

  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) {
    ko(`createUser : ${show(created.error)}`);
  } else {
    userId = created.data.user.id;
    ok(`createUser (${email})`);
    try {
      const { rows } = await client.query("select email from auth.users where id = $1", [userId]);
      ok(`identifiant technique stocke : "${rows[0].email}"`);
    } catch (error) {
      ko(`lecture de auth.users : ${error.message}`);
    }
    const signedIn = await publicClient.auth.signInWithPassword({ email, password });
    signedIn.error ? ko(`signInWithPassword : ${show(signedIn.error)}`) : ok("signInWithPassword : session obtenue");
    const wrong = await publicClient.auth.signInWithPassword({ email, password: "Mauvais1x" });
    wrong.error?.code === "invalid_credentials"
      ? ok("mauvais mot de passe : invalid_credentials (attendu)")
      : ko(`mauvais mot de passe : reponse inattendue : ${wrong.error ? show(wrong.error) : "aucune erreur"}`);
    if (signedIn.data?.session) {
      const check = await admin.auth.getUser(signedIn.data.session.access_token);
      check.error ? ko(`getUser : ${show(check.error)}`) : ok("getUser : jeton verifie");
    }
  }

  console.log("4. Storage : buckets");
  const buckets = await admin.storage.listBuckets();
  if (buckets.error) ko(`listBuckets : ${show(buckets.error)}`);
  else
    for (const name of ["receipts", "exports"]) {
      buckets.data.some((bucket) => bucket.name === name)
        ? ok(`bucket ${name}`)
        : ko(`bucket ${name} absent : lancez npm run migrate`);
    }

  if (userId) {
    const removed = await admin.auth.admin.deleteUser(userId);
    removed.error
      ? ko(`nettoyage : ${show(removed.error)} (supprimez ${email} dans Authentication > Users)`)
      : ok("compte de test supprime");
  }
  await client.end().catch(() => undefined);
}

main()
  .catch((error) => {
    console.log(`Erreur inattendue : ${error.message}`);
    failures += 1;
  })
  .finally(() => {
    console.log(
      failures === 0 ? "\nTout est correct." : `\n${failures} probleme(s). Copiez ce resultat a l'assistant.`,
    );
    process.exit(failures === 0 ? 0 : 1);
  });
