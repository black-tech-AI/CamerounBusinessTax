// Checks the Campay DEMO account step by step (fake money). Usage (Windows CMD, from the api folder; reads api\.env):
//   npm run campay:check
// Sends ONE test payment request of 100 XAF to a Campay test number and waits for the result (up to 90 s).
// Optional: set CAMPAY_TEST_PAYER=699999999 (Orange test number) instead of the default MTN test number 677777777.
const fs = require("node:fs");
if (fs.existsSync(".env")) process.loadEnvFile(".env");

const base = (process.env.CAMPAY_BASE_URL || "https://demo.campay.net").replace(/\/$/, "");
const { CAMPAY_USERNAME, CAMPAY_PASSWORD, CAMPAY_CALLBACK_SECRET, CAMPAY_WEBHOOK_KEY } = process.env;
const payer = (process.env.CAMPAY_TEST_PAYER || "677777777").replace(/^\+/, "");
let failures = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const ko = (m) => {
  failures += 1;
  console.log(`  ECHEC ${m}`);
};
const show = (status, json) => `HTTP ${status} ${JSON.stringify(json).slice(0, 200)}`;

async function call(method, path, token, body) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Token ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function main() {
  console.log(`Cible : ${base}`);
  console.log("1. Configuration");
  if (!/\/\/demo\./.test(base)) ko("CAMPAY_BASE_URL n'est pas l'environnement de demonstration (demo.campay.net) : arret par prudence");
  CAMPAY_USERNAME && CAMPAY_PASSWORD ? ok("CAMPAY_USERNAME et CAMPAY_PASSWORD definis") : ko("CAMPAY_USERNAME / CAMPAY_PASSWORD manquants (api\\.env)");
  CAMPAY_CALLBACK_SECRET && CAMPAY_CALLBACK_SECRET.length >= 16
    ? ok("CAMPAY_CALLBACK_SECRET defini")
    : ko("CAMPAY_CALLBACK_SECRET manquant ou trop court (16 caracteres minimum)");
  CAMPAY_WEBHOOK_KEY ? ok("CAMPAY_WEBHOOK_KEY defini") : console.log("  --    CAMPAY_WEBHOOK_KEY absent : la signature des rappels ne sera pas verifiee (le serveur relit de toute facon la transaction)");
  if (failures > 0) return;

  console.log("2. Jeton");
  const tokenRes = await call("POST", "/api/token/", null, { username: CAMPAY_USERNAME, password: CAMPAY_PASSWORD });
  if (tokenRes.status !== 200 || !tokenRes.json.token) return ko(`jeton refuse : ${show(tokenRes.status, tokenRes.json)}`);
  ok(`jeton obtenu (expire dans ${tokenRes.json.expires_in} s)`);
  const token = tokenRes.json.token;

  console.log(`3. Demande de paiement de 100 XAF vers ${payer} (numero de test)`);
  const ref = `check-${Date.now()}`;
  const collect = await call("POST", "/api/collect/", token, {
    amount: "100",
    currency: "XAF",
    from: payer.startsWith("237") ? payer : `237${payer}`,
    description: "Verification Cameroun Business Tax",
    external_reference: ref,
  });
  if (collect.status !== 200 || !collect.json.reference) return ko(`demande refusee : ${show(collect.status, collect.json)}`);
  ok(`demande acceptee, reference ${collect.json.reference}, operateur ${collect.json.operator}`);

  console.log("4. Lecture de la transaction (jusqu'a 90 s)");
  let last = null;
  for (let i = 0; i < 30; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const read = await call("GET", `/api/transaction/${collect.json.reference}/`, token);
    last = read.json;
    console.log(`        statut : ${last.status}`);
    if (read.status !== 200) return ko(`lecture impossible : ${show(read.status, read.json)}`);
    if (last.status !== "PENDING") break;
  }
  last.status === "SUCCESSFUL" ? ok("paiement de test reussi") : ko(`statut final : ${last.status} (${last.reason || "sans raison"})`);
  console.log(`        champs recus : ${Object.keys(last).join(", ")}`);
  // Non-secret fields only: they show what Campay really reports (amount, fees...).
  for (const key of ["status", "amount", "app_amount", "currency", "operator", "code", "operator_reference", "reason", "endpoint", "external_reference"]) {
    if (key in last) console.log(`        ${key} = ${JSON.stringify(last[key])}`);
  }
  console.log(`        (montant demande : 100 ; si "amount" differe, c'est la cause d'un refus AMOUNT_MISMATCH)`);
}

main()
  .catch((error) => ko(error.cause?.code ?? error.message))
  .finally(() => {
    console.log(failures === 0 ? "\nTout est OK." : `\n${failures} verification(s) en echec.`);
    process.exit(failures === 0 ? 0 : 1);
  });
