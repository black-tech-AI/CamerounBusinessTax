// End-to-end check of the back-office against a running API (local or Render).
// Usage (Windows CMD, from api):
//   set API_URL=http://localhost:3000        (or https://camerounbusinesstax.onrender.com)
//   set ADMIN_EMAIL=you@example.org
//   set ADMIN_PASSWORD=...
//   set ADMIN_TOTP_SECRET=...                (only once the authenticator is enrolled)
//   npm run smoke:admin
// First run on a fresh admin: the script enrols the authenticator and PRINTS the secret once; add it to your
// authenticator app, then set ADMIN_TOTP_SECRET for the next runs. Wait 30 seconds between two runs (a code works once).
const crypto = require("node:crypto");

const API = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
let secret = process.env.ADMIN_TOTP_SECRET || "";
let failures = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const ko = (m) => {
  failures += 1;
  console.log(`  ECHEC ${m}`);
};
const check = (condition, message) => (condition ? ok(message) : ko(message));

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function decode(text) {
  let bits = 0, value = 0;
  const out = [];
  for (const c of text.toUpperCase()) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function code(secretText, offset = 1) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const h = crypto.createHmac("sha1", decode(secretText)).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, "0");
}
async function call(method, path, token, body) {
  const res = await fetch(`${API}/v1/admin${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function main() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("ADMIN_EMAIL et ADMIN_PASSWORD sont obligatoires");
  console.log(`Cible : ${API}`);
  console.log("1. Connexion (etape mot de passe)");
  const bad = await call("POST", "/auth/login", null, { email: ADMIN_EMAIL, password: "definitely-wrong-1" });
  check(bad.status === 401 && bad.body.error?.code === "ADMIN_INVALID_CREDENTIALS", "mauvais mot de passe refuse");
  const first = await call("POST", "/auth/login", null, { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (first.status === 503) throw new Error("portail desactive : definissez ADMIN_ENCRYPTION_KEY sur le serveur");
  check(first.status === 200 && first.body.pendingToken, "mot de passe accepte, aucun acces encore");
  if (first.status !== 200) throw new Error(JSON.stringify(first.body));
  const pending = first.body.pendingToken;
  const noAccess = await call("GET", "/me", pending);
  check(noAccess.status === 401, "le jeton provisoire ne donne aucun acces");

  console.log("2. Second facteur");
  if (first.body.stage === "TOTP_ENROLMENT_REQUIRED") {
    const enrol = await call("POST", "/auth/totp/enrol", pending);
    check(enrol.status === 200 && enrol.body.secret, "secret TOTP cree");
    secret = enrol.body.secret;
    console.log(`\n  >>> SECRET A AJOUTER A VOTRE APPLICATION D'AUTHENTIFICATION (affiche une seule fois) : ${secret}`);
    console.log(`  >>> ${enrol.body.otpauthUri}\n`);
  } else if (!secret) {
    throw new Error("authenticator deja configure : definissez ADMIN_TOTP_SECRET");
  }
  const wrong = await call("POST", "/auth/totp/verify", pending, { code: "000000" });
  check(wrong.status === 401, "mauvais code refuse");
  const verified = await call("POST", "/auth/totp/verify", pending, { code: code(secret) });
  check(verified.status === 200 && verified.body.sessionToken, "code accepte, session ouverte");
  if (verified.status !== 200) throw new Error(JSON.stringify(verified.body));
  const token = verified.body.sessionToken;

  console.log("3. Session");
  const me = await call("GET", "/me", token);
  check(me.status === 200 && me.body.admin?.email === ADMIN_EMAIL.toLowerCase(), `GET /me : ${me.body.admin?.role}`);
  const health = await call("GET", "/health", token);
  check(health.status === 200, "GET /health");
  if (me.body.admin?.role === "super_admin") {
    const audit = await call("GET", "/audit-log?limit=5", token);
    check(audit.status === 200 && audit.body.entries.length > 0, "journal d'audit lisible et non vide");
  }
  const entrepreneurApi = await fetch(`${API}/v1/businesses`, { headers: { Authorization: `Bearer ${token}` } });
  check(entrepreneurApi.status === 401, "la session admin est refusee par l'API des entrepreneurs");

  console.log("3b. Consultation (lecture seule)");
  const role = me.body.admin?.role;
  const overview = await call("GET", "/overview", token);
  check(overview.status === 200 && typeof overview.body.users?.total === "number", `vue d'ensemble (${overview.body.users?.total} comptes)`);
  const lists = ["/users", "/businesses", "/fiscal-years", "/dsf", "/operations", "/alerts"];
  const results = {};
  for (const path of lists) {
    const res = await call("GET", `${path}?limit=5`, token);
    results[path] = res;
    check(res.status === 200 && Array.isArray(res.body.items) && typeof res.body.total === "number", `liste ${path} (${res.body.total} ligne(s))`);
  }
  if (role === "super_admin" || role === "support") {
    check((await call("GET", "/payments?limit=5", token)).status === 200, "liste /payments (numeros masques)");
  }
  if (role === "super_admin") {
    const admins = await call("GET", "/admins", token);
    check(admins.status === 200 && Array.isArray(admins.body.items), `liste /admins (${admins.body.items?.length} administrateur(s))`);
  }
  const firstUser = results["/users"].body.items?.[0];
  if (firstUser) {
    const user = await call("GET", `/users/${firstUser.id}`, token);
    check(user.status === 200 && user.body.user?.id === firstUser.id, "fiche compte");
    check(!JSON.stringify(user.body).match(/recovery|hash|password/i), "la fiche compte ne contient aucun secret");
    const found = await call("GET", `/search?q=${encodeURIComponent(firstUser.phone.slice(-6))}`, token);
    check(found.status === 200 && found.body.users.some((u) => u.id === firstUser.id), "recherche globale par numero");
  }
  const firstBusiness = results["/businesses"].body.items?.[0];
  if (firstBusiness) {
    const business = await call("GET", `/businesses/${firstBusiness.ownerId}/${firstBusiness.id}`, token);
    check(business.status === 200 && Array.isArray(business.body.fiscalYears), "fiche entreprise");
  }
  const firstOperation = results["/operations"].body.items?.[0];
  if (firstOperation) {
    const operation = await call(
      "GET",
      `/operations/${firstOperation.ownerId}/${firstOperation.businessId}/${firstOperation.id}`,
      token,
    );
    check(operation.status === 200 && operation.body.operation?.id === firstOperation.id, "fiche operation");
  }
  check((await call("GET", "/users?limit=1000", token)).status === 400, "page trop grande refusee");
  check((await call("POST", "/users", token, {})).status >= 400, "aucune ecriture possible sur la consultation");

  console.log("4. Deconnexion");
  const out = await call("POST", "/auth/logout", token, {});
  check(out.status === 200, "deconnexion");
  check((await call("GET", "/me", token)).status === 401, "session invalidee");

  console.log(failures === 0 ? "\nTout est OK." : `\n${failures} verification(s) en echec.`);
  process.exit(failures === 0 ? 0 : 1);
}
main().catch((e) => {
  console.error(`ECHEC ${e.message}`);
  process.exit(1);
});
