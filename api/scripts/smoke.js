// End-to-end check of a RUNNING API (npm run dev) against the real Supabase project.
// It creates a temporary account, goes through every feature, then deletes the account.
// Usage (Windows CMD, from the api folder, API already started in another CMD):  npm run smoke
// Optional: set API_URL=https://your-service.onrender.com
const BASE = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
const PASSWORD = "Smoke-Test-1x";
const PHONE = "6" + String(Math.floor(10000000 + Math.random() * 89999999));
// 1x1 transparent PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

let failures = 0;
const ok = (message) => console.log(`  OK    ${message}`);
const ko = (message) => {
  failures += 1;
  console.log(`  ECHEC ${message}`);
};
const check = (condition, message, detail) =>
  condition ? ok(message) : ko(`${message}${detail ? " -> " + detail : ""}`);

let token = null;
async function call(method, path, body) {
  const response = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, body: json, text };
}
// Calls to Supabase Storage URLs: a network failure becomes a failed step instead of stopping the run.
async function external(url, init) {
  try {
    return await fetch(url, init);
  } catch (error) {
    return {
      ok: false,
      status: 0,
      text: async () => `reseau : ${error.cause?.code ?? error.message}`,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
  }
}
const brief = (res) =>
  `HTTP ${res.status} ${res.body?.error ? res.body.error.code + " " + res.body.error.message : res.text.slice(0, 120)}`;

async function main() {
  console.log(`Cible : ${BASE}   (compte de test : ${PHONE})`);

  console.log("1. Service et compte");
  const health = await call("GET", "/health");
  check(health.status === 200, "health", brief(health));
  if (health.status !== 200) return;

  const reg = await call("POST", "/v1/auth/register", { phone: PHONE, password: PASSWORD });
  check(reg.status === 201 && reg.body?.recoveryCode, "inscription + code de recuperation", brief(reg));
  if (reg.status !== 201) return;
  token = reg.body.session.accessToken;
  const login = await call("POST", "/v1/auth/login", { phone: PHONE, password: PASSWORD });
  check(login.status === 200, "connexion", brief(login));
  const me = await call("GET", "/v1/me");
  check(me.status === 200, "profil (/me)", brief(me));

  console.log("2. Entreprise, categories, operations");
  const biz = await call("POST", "/v1/businesses", { name: "Smoke Test " + PHONE, activityType: "Commerce" });
  check(biz.status === 201, "creation de l'entreprise", brief(biz));
  if (biz.status !== 201) return;
  const b = `/v1/businesses/${biz.body.business.id}`;
  const fy = biz.body.fiscalYear;
  const year = fy.startDate.slice(0, 4);
  const y = `${b}/fiscal-years/${fy.id}`;

  const cat = await call("POST", `${b}/categories`, { label: "Smoke carburant", type: "EXPENSE", accountCode: "605" });
  check(cat.status === 201, "categorie personnalisee", brief(cat));
  const cats = await call("GET", `${b}/categories`);
  check(cats.status === 200 && cats.body.system.length > 0, "liste des categories", brief(cats));

  const sale = await call("POST", `${y}/operations`, {
    operationId: "smoke-sale-001",
    operation: {
      type: "SALE",
      date: `${year}-03-10`,
      paymentMethod: "MTN_MOMO",
      product: "Riz 25 kg",
      quantity: 2,
      unitPrice: 15000,
    },
  });
  check(sale.status === 201 && sale.body.operation.amount === 30000, "vente (2 x 15000 = 30000)", brief(sale));
  const expense = await call("POST", `${y}/operations`, {
    operationId: "smoke-expense-01",
    operation: {
      type: "EXPENSE",
      date: `${year}-03-11`,
      paymentMethod: "CASH",
      label: "Transport",
      amount: 5000,
      categoryCode: "61",
    },
  });
  check(expense.status === 201, "depense", brief(expense));
  const again = await call("POST", `${y}/operations`, {
    operationId: "smoke-sale-001",
    operation: {
      type: "SALE",
      date: `${year}-03-10`,
      paymentMethod: "MTN_MOMO",
      product: "Riz 25 kg",
      quantity: 2,
      unitPrice: 15000,
    },
  });
  const search = await call("POST", `${y}/operations/search`, {});
  check(
    again.status === 201 && search.body?.items?.length === 2,
    "renvoi de la meme vente : pas de doublon",
    brief(search),
  );

  console.log("3. Justificatif (Supabase Storage)");
  const up = await call("POST", "/v1/receipts/upload-url", { contentType: "image/png" });
  check(up.status === 201 && up.body.uploadUrl, "adresse d'envoi signee", brief(up));
  if (up.status === 201) {
    const put = await external(up.body.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "image/png", Authorization: `Bearer ${up.body.token}` },
      body: PNG,
    });
    const putText = await put.text();
    check(put.ok, "envoi de la photo (PUT)", `HTTP ${put.status} ${putText.slice(0, 150)}`);
    if (put.ok) {
      const add = await call("POST", `${b}/operations/smoke-expense-01/receipts`, { storagePath: up.body.storagePath });
      check(
        add.status === 201 && add.body.operation.receipts.length === 1,
        "justificatif rattache (type et taille relus)",
        brief(add),
      );
      if (add.status === 201) {
        const del = await call(
          "DELETE",
          `${b}/operations/smoke-expense-01/receipts/${add.body.operation.receipts[0].id}`,
        );
        check(del.status === 200 && del.body.operation.receipts.length === 0, "justificatif supprime", brief(del));
      }
      // Leave one receipt on the sale so that the account deletion has a file to remove.
      const up2 = await call("POST", "/v1/receipts/upload-url", { contentType: "image/png" });
      if (up2.status === 201) {
        await external(up2.body.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "image/png", Authorization: `Bearer ${up2.body.token}` },
          body: PNG,
        });
        await call("POST", `${b}/operations/smoke-sale-001/receipts`, { storagePath: up2.body.storagePath });
      }
    }
  }

  console.log("4. Tableau de bord, controles, DSF");
  const dash = await call("GET", `${y}/dashboard`);
  check(
    dash.status === 200 && dash.body.totals.revenue === 30000 && dash.body.totals.expenses === 5000,
    "tableau de bord (CA 30000, charges 5000)",
    brief(dash),
  );
  const checks = await call("POST", `${y}/checks`, {});
  check(
    checks.status === 200 && checks.body.fiscalYearStatus === "BLOCKED",
    "controles : bloque (numero de contribuable absent)",
    brief(checks),
  );
  const patch = await call("PATCH", b, { taxpayerNumber: "M012345678901A", regime: "SIMPLIFIED" });
  check(patch.status === 200, "numero de contribuable renseigne", brief(patch));
  const checks2 = await call("POST", `${y}/checks`, {});
  check(checks2.status === 200 && checks2.body.fiscalYearStatus === "READY", "controles : pret", brief(checks2));
  const alerts = await call("GET", `${y}/alerts`);
  check(alerts.status === 200, "liste des alertes", brief(alerts));
  const dsf = await call("POST", `${y}/dsf`, {});
  check(
    dsf.status === 201 && dsf.body.statement.incomeStatement.result === 25000,
    "DSF generee (resultat 25000)",
    brief(dsf),
  );

  console.log("5. Exports (Supabase Storage)");
  for (const [format, magic] of [
    ["PDF", "%PDF"],
    ["EXCEL", "PK"],
  ]) {
    const exp = await call("POST", `${y}/dsf/export`, { format });
    check(exp.status === 200 && exp.body.downloadUrl, `export ${format}`, brief(exp));
    if (exp.status === 200) {
      const file = await external(exp.body.downloadUrl);
      const bytes = Buffer.from(await file.arrayBuffer());
      check(
        file.ok && bytes.subarray(0, magic.length).toString("latin1") === magic,
        `telechargement ${format} (${bytes.length} octets, ${exp.body.fileName})`,
        `HTTP ${file.status}`,
      );
    }
  }

  console.log("6. Synchronisation");
  const sync = await call("POST", `${b}/sync`, {
    mutations: [
      {
        kind: "CREATE",
        fiscalYearId: fy.id,
        operationId: "smoke-sync-0001",
        operation: { type: "EXPENSE", date: `${year}-04-01`, paymentMethod: "CASH", label: "Sync", amount: 1000 },
      },
    ],
  });
  check(sync.status === 200 && sync.body.results[0].status === "APPLIED", "sync : creation appliquee", brief(sync));
  const changes = await call("GET", `${b}/changes`);
  check(
    changes.status === 200 && changes.body.operations.length >= 3,
    "changes : operations recuperees",
    brief(changes),
  );

  console.log("6b. Paiement Mobile Money (Campay, environnement de demonstration)");
  const payConfig = await call("GET", "/v1/payments/config");
  check(payConfig.status === 200, "configuration des paiements", brief(payConfig));
  if (payConfig.body?.enabled) {
    check(payConfig.body.demo === true, "environnement de demonstration (faux argent)");
    const credit = await call("POST", `${y}/operations`, {
      operationId: "smoke-credit-01",
      operation: {
        type: "SALE",
        date: `${year}-05-02`,
        paymentMethod: "CASH",
        product: "Vente a credit",
        quantity: 1,
        unitPrice: 100,
        amountReceived: 0,
      },
    });
    check(credit.status === 201, "vente a credit (100 FCFA, rien encaisse)", brief(credit));
    const payer = process.env.CAMPAY_TEST_PAYER || "677777777"; // numero de test MTN : pending puis reussi
    const asked = await call("POST", `${b}/operations/smoke-credit-01/payment-request`, {
      requestId: "smoke-pay-0001",
      payerPhone: payer,
    });
    check(asked.status === 201 && asked.body.paymentRequest.status === "PENDING", "demande de paiement envoyee", brief(asked));
    const replay = await call("POST", `${b}/operations/smoke-credit-01/payment-request`, {
      requestId: "smoke-pay-0001",
      payerPhone: payer,
    });
    check(
      replay.status === 201 && replay.body.paymentRequest.providerReference === asked.body.paymentRequest?.providerReference,
      "meme requestId : pas de second paiement demande",
      brief(replay),
    );
    let last = null;
    for (let i = 0; i < 30; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      last = await call("GET", `${b}/operations/smoke-credit-01/payment-request`);
      if (last.body?.paymentRequest && last.body.paymentRequest.status !== "PENDING") break;
    }
    check(last?.body?.paymentRequest?.status === "SUCCESSFUL", "paiement confirme par Campay",
      last?.body?.paymentRequest ? `statut ${last.body.paymentRequest.status}, raison ${last.body.paymentRequest.reason}` : "aucune reponse",
    );
    check(
      last?.body?.operation?.amountReceived === 100 && last.body.operation.onlinePaid === 100,
      "la vente est creditee une seule fois",
      JSON.stringify(last?.body?.operation),
    );
    const noKey = await fetch(`${BASE}/v1/payments/campay/callback?k=mauvais`, { method: "POST" });
    check(noKey.status === 404, "le rappel sans le bon secret est refuse");
  } else {
    console.log("  --    paiements desactives (PAYMENTS_ENABLED=false) : etape ignoree");
  }

  console.log("7. Recuperation de mot de passe");
  const newPassword = "Smoke-Nouveau-2y";
  const reset = await call("POST", "/v1/auth/reset-password", {
    phone: PHONE,
    recoveryCode: reg.body.recoveryCode,
    newPassword,
  });
  check(reset.status === 200 && reset.body.recoveryCode, "reinitialisation avec le code", brief(reset));
  const oldLogin = await call("POST", "/v1/auth/login", { phone: PHONE, password: PASSWORD });
  check(oldLogin.status === 401, "ancien mot de passe refuse", brief(oldLogin));
  const newLogin = await call("POST", "/v1/auth/login", { phone: PHONE, password: newPassword });
  check(newLogin.status === 200, "nouveau mot de passe accepte", brief(newLogin));
  if (newLogin.status === 200) token = newLogin.body.session.accessToken;
  const out = await call("POST", "/v1/auth/logout", {});
  check(out.status === 200 || out.status === 204, "deconnexion", brief(out));
  const afterLogout = await call("GET", "/v1/me");
  check(afterLogout.status === 401, "ancien jeton refuse apres deconnexion", brief(afterLogout));
  const back = await call("POST", "/v1/auth/login", { phone: PHONE, password: newPassword });
  if (back.status === 200) token = back.body.session.accessToken;

  console.log("8. Suppression du compte");
  const del = await call("POST", "/v1/me/delete", { password: newPassword });
  check(del.status === 200, "compte supprime (donnees + fichiers)", brief(del));
  const gone = await call("POST", "/v1/auth/login", { phone: PHONE, password: newPassword });
  check(gone.status === 401, "connexion impossible apres suppression", brief(gone));
  if (del.status === 200) token = null;
}

main()
  .catch((error) => {
    console.log(`Erreur inattendue : ${error.message}`);
    failures += 1;
  })
  .finally(() => {
    if (token)
      console.log(
        `\nLe compte de test ${PHONE} n'a pas ete supprime : supprimez-le dans Supabase (Authentication > Users).`,
      );
    console.log(
      failures === 0 ? "\nTout est correct." : `\n${failures} probleme(s). Copiez ce resultat a l'assistant.`,
    );
    process.exit(failures === 0 ? 0 : 1);
  });
