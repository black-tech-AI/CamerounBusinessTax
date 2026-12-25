// End-to-end check of the back-office against a running API (local or Render).
// Usage (Windows CMD, from api):
//   set API_URL=http://localhost:3000        (or https://camerounbusinesstax.onrender.com)
//   set ADMIN_EMAIL=you@example.org
//   set ADMIN_PASSWORD=...
//   set ADMIN_TOTP_SECRET=...                (only once the authenticator is enrolled)
//   set SMOKE_ACCOUNT_ACTIONS=1              (optional: also tests lock/suspend on a throwaway account it creates and deletes)
//   set SMOKE_ADMIN_MANAGEMENT=1             (optional: creates a test administrator, see section 3d; super_admin only)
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

  for (const name of ["users", "businesses", "fiscal-years", "operations"]) {
    const csv = await fetch(`${API}/v1/admin/${name}.csv`, { headers: { Authorization: `Bearer ${token}` } });
    // Read the raw bytes: fetch's text() silently drops a leading byte-order mark, which would hide it.
    const bytes = new Uint8Array(await csv.arrayBuffer());
    const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    check(
      csv.status === 200 && /text\/csv/.test(csv.headers.get("content-type") ?? "") && hasBom && text.includes(";"),
      `export CSV ${name} (${text.trimEnd().split("\r\n").length - 1} ligne(s), BOM ${hasBom ? "oui" : "NON"}, HTTP ${csv.status})`,
    );
  }

  if (process.env.SMOKE_ACCOUNT_ACTIONS && (role === "super_admin" || role === "support")) {
    console.log("3c. Actions sur les comptes (compte jetable cree puis supprime par le script)");
    const phone = "6" + String(Math.floor(10000000 + Math.random() * 89999999));
    const pwd = "Smoke-Test-1x";
    const pub = async (method, path, tok, body) => {
      const res = await fetch(`${API}/v1${path}`, {
        method,
        headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    };
    const reg = await pub("POST", "/auth/register", null, { phone, password: pwd });
    check(reg.status === 201, "compte jetable cree");
    if (reg.status === 201) {
      const userToken = reg.body.session.accessToken;
      const found = await call("GET", `/users?search=${phone}&limit=5`, token);
      const id = found.body.items?.[0]?.id;
      check(Boolean(id), "compte jetable retrouve dans la liste");
      const reason = { reason: "Verification automatique" };
      check((await call("POST", `/users/${id}/lock`, token, {})).status === 400, "motif obligatoire");
      const lock = await call("POST", `/users/${id}/lock`, token, reason);
      check(lock.status === 200 && lock.body.status === "LOCKED", "verrouillage");
      const locked = await pub("POST", "/auth/login", null, { phone, password: pwd });
      check(locked.status === 429 && locked.body.error?.code === "ACCOUNT_LOCKED", "connexion refusee (verrou)");
      const unlock = await call("POST", `/users/${id}/unlock`, token, reason);
      check(unlock.status === 200 && unlock.body.status === "ACTIVE", "deverrouillage");
      const susp = await call("POST", `/users/${id}/suspend`, token, reason);
      check(susp.status === 200 && susp.body.status === "SUSPENDED", "suspension");
      check((await call("POST", `/users/${id}/suspend`, token, reason)).status === 409, "double suspension refusee");
      const blocked = await pub("GET", "/me", userToken);
      // Suspension also revokes the sessions: Supabase may then reject the old token itself (401) before our
      // per-request check answers 403 ACCOUNT_SUSPENDED. Both mean "no access"; what matters is that it is refused.
      check(
        blocked.status === 401 || (blocked.status === 403 && blocked.body.error?.code === "ACCOUNT_SUSPENDED"),
        `requete refusee malgre le jeton (HTTP ${blocked.status} ${blocked.body.error?.code ?? ""})`,
      );
      const noLogin = await pub("POST", "/auth/login", null, { phone, password: pwd });
      check(noLogin.status === 403, "connexion refusee (suspendu)");
      const react = await call("POST", `/users/${id}/reactivate`, token, reason);
      check(react.status === 200 && react.body.status === "ACTIVE", "reactivation");
      const again = await pub("POST", "/auth/login", null, { phone, password: pwd });
      check(again.status === 200, "connexion de nouveau possible");
      const hist = await call("GET", `/users/${id}/login-history`, token);
      check(hist.status === 200 && hist.body.items.length >= 3, `historique de connexion (${hist.body.items?.length})`);
      const del = await pub("POST", "/me/delete", again.body.session?.accessToken, { password: pwd });
      check(del.status === 200, "compte jetable supprime");
    }
  }

  if (process.env.SMOKE_ADMIN_MANAGEMENT && role === "super_admin") {
    console.log("3d. Gestion des administrateurs (cree UN administrateur de test, laisse un compte desactive)");
    const testEmail = `smoke-${Date.now()}@example.org`;
    const testPassword = "Smoke-Admin-Test-12";
    const reason = { reason: "Verification automatique" };
    const created = await call("POST", "/admins", token, { email: testEmail, displayName: "Smoke Test", role: "support", password: testPassword });
    check(created.status === 201 && created.body.admin?.status === "ACTIVE", "administrateur de test cree");
    const id = created.body.admin?.id;
    if (id) {
      check(!JSON.stringify(created.body).includes(testPassword), "le mot de passe n'est pas renvoye");
      check((await call("POST", "/admins", token, { email: testEmail, displayName: "Doublon", role: "support", password: testPassword })).status === 409, "e-mail deja utilise refuse");
      check((await call("POST", "/admins", token, { email: "faible@example.org", displayName: "Faible", role: "support", password: "court1" })).status === 400, "mot de passe faible refuse");
      const first = await call("POST", "/auth/login", null, { email: testEmail, password: testPassword });
      check(first.status === 200, "le nouvel administrateur peut commencer la connexion");
      const promoted = await call("PATCH", `/admins/${id}`, token, { role: "fiscaliste" });
      check(promoted.status === 200 && promoted.body.admin?.role === "fiscaliste", "changement de role");
      check((await call("PATCH", `/admins/${me.body.admin.id}`, token, { role: "support" })).status === 403, "pas de changement de son propre role");
      check((await call("POST", `/admins/${me.body.admin.id}/disable`, token, reason)).status === 403, "pas de desactivation de soi-meme");
      const off = await call("POST", `/admins/${id}/disable`, token, reason);
      check(off.status === 200 && off.body.admin?.status === "DISABLED", "desactivation");
      check((await call("POST", "/auth/login", null, { email: testEmail, password: testPassword })).status === 401, "connexion refusee une fois desactive");
      check((await call("POST", `/admins/${id}/enable`, token, reason)).status === 200, "reactivation");
      check((await call("POST", `/admins/${id}/reset-totp`, token, reason)).status === 200, "reinitialisation de l'authentificateur");
      const newPwd = "Smoke-Admin-Nouveau-34";
      check((await call("POST", `/admins/${id}/reset-password`, token, { password: newPwd })).status === 200, "reinitialisation du mot de passe");
      check((await call("POST", "/auth/login", null, { email: testEmail, password: newPwd })).status === 200, "le nouveau mot de passe fonctionne");
      check((await call("POST", `/admins/${id}/disable`, token, reason)).status === 200, "compte de test desactive pour finir");
      console.log(`      A retirer a la main (SQL Editor Supabase) : delete from auth.users where id = '${id}';`);
    }
  }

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
