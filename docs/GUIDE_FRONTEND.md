# Guide d'intégration React Native

Public : la personne qui développe l'application mobile. Ce guide explique **comment utiliser** l'API ; le **contrat exact** (types, champs, erreurs de chaque route) est dans [`API.md`](API.md). Les deux se lisent ensemble.

- **Adresse de l'API** : `https://camerounbusinesstax.onrender.com` (à mettre dans une seule constante de configuration).
- L'application n'a besoin d'**aucun SDK Firebase ni Supabase** et d'aucune clé : uniquement `fetch` et cette adresse. Ne mettez jamais de clé Supabase dans l'application.

## 0. Démarrage rapide (10 lignes)

1. Constante `API = "https://camerounbusinesstax.onrender.com"`. Au lancement : `GET {API}/health` (réveille le serveur gratuit, jusqu'à 1 minute).
2. Inscription : `POST /v1/auth/register` avec `{ phone, password }` → garder `session.accessToken` et `session.refreshToken`, **afficher `recoveryCode` une seule fois**.
3. Connexion (retour de l'utilisateur) : `POST /v1/auth/login` avec `{ phone, password }`.
4. Toute autre route : en-tête `Authorization: Bearer <accessToken>`. Sur `401`, renouveler avec `POST /v1/auth/refresh` puis rejouer la requête une fois.
5. Profil : `GET /v1/me` → liste des entreprises. Aucune ? `POST /v1/businesses` crée l'entreprise **et** son premier exercice.
6. Saisie : `POST /v1/businesses/{id}/fiscal-years/{fyId}/operations` avec un `operationId` UUID choisi par l'application.
7. Écran d'accueil : `GET …/fiscal-years/{fyId}/dashboard`.
8. En cas d'erreur : lisez `error.code` pour décider, affichez `error.message`.
9. Des **réponses réelles** de chacune de ces routes sont dans [`EXEMPLES_API.md`](EXEMPLES_API.md) ; les changements du contrat, datés, dans [`CHANGELOG_API.md`](CHANGELOG_API.md).

## 1. Ce qu'il faut retenir avant de commencer

1. **Toutes les routes commencent par `/v1`** (sauf `GET /health`).
2. **Connexion = numéro camerounais + mot de passe.** Aucun SMS n'est envoyé. À l'inscription le serveur renvoie un **code de récupération** (`ABCD-EFGH-JKMN`) affiché **une seule fois** : c'est le seul moyen de réinitialiser le mot de passe.
3. **Le jeton d'accès dure environ 1 heure.** Il faut le renouveler avec `POST /v1/auth/refresh` (voir le client ci-dessous).
4. **Le service gratuit s'endort** après 15 minutes sans requête : la première requête peut prendre jusqu'à une minute. Prévoir un délai d'attente de 90 s et un écran « Connexion au serveur… ». Appeler `GET /health` au lancement de l'application pour le réveiller.
5. **L'application choisit l'identifiant des opérations** (`operationId`, un UUID). Renvoyer la même opération ne crée jamais de doublon : c'est ce qui permet de réessayer sans risque après une coupure réseau.
6. **Tous les calculs sont faits par le serveur** (total d'une vente, tableau de bord, DSF, PDF, Excel). L'application affiche ce qu'elle reçoit.
7. **Montants** : entiers en FCFA (jamais de décimales). **Dates** : `"AAAA-MM-JJ"`. **Horodatages** : millisecondes.
8. Les messages d'erreur (`error.message`) sont **en français et prêts à afficher**. Pour décider quoi faire, utilisez `error.code`, qui est stable.

## 2. Toutes les routes en un coup d'œil

« Pub. » = sans connexion, « Conn. » = en-tête `Authorization: Bearer <accessToken>`.

| Méthode et chemin | Accès | Usage |
|---|---|---|
| `GET /health` | Pub. | Réveiller / vérifier le serveur |
| `POST /v1/auth/register` | Pub. | Inscription (renvoie le code de récupération) |
| `POST /v1/auth/login` | Pub. | Connexion |
| `POST /v1/auth/refresh` | Pub. | Renouveler la session |
| `POST /v1/auth/reset-password` | Pub. | Mot de passe oublié (avec le code) |
| `POST /v1/auth/logout` | Conn. | Déconnexion |
| `GET /v1/me` | Conn. | Profil et entreprises |
| `POST /v1/me/delete` | Conn. | Supprimer le compte |
| `GET /v1/payments/config` | Conn. | Paiements Mobile Money disponibles ? (démo) |
| `POST /v1/businesses/{id}/operations/{opId}/payment-request` | Conn. | Demander un paiement sur une vente (démo) |
| `GET /v1/businesses/{id}/operations/{opId}/payment-request` | Conn. | Suivre le paiement demandé |
| `POST /v1/businesses` | Conn. | Créer une entreprise (+ premier exercice) |
| `PATCH /v1/businesses/{id}` | Conn. | Modifier l'entreprise |
| `POST /v1/businesses/{id}/select` | Conn. | Choisir l'entreprise active |
| `GET/POST /v1/businesses/{id}/fiscal-years` | Conn. | Lister / ouvrir un exercice |
| `POST /v1/businesses/{id}/fiscal-years/{fy}/operations` | Conn. | Ajouter une opération |
| `PUT /v1/businesses/{id}/operations/{op}` | Conn. | Modifier une opération |
| `POST …/operations/{op}/cancel` | Conn. | Annuler une opération |
| `GET …/operations/{op}` | Conn. | Lire une opération |
| `POST …/fiscal-years/{fy}/operations/search` | Conn. | Liste filtrée et paginée |
| `POST /v1/receipts/upload-url` | Conn. | Obtenir l'adresse d'envoi d'une photo |
| `POST …/operations/{op}/receipts` | Conn. | Rattacher la photo envoyée |
| `DELETE …/operations/{op}/receipts/{id}` | Conn. | Supprimer un justificatif |
| `GET …/fiscal-years/{fy}/dashboard` | Conn. | Tableau de bord |
| `GET/POST …/businesses/{id}/categories` | Conn. | Lister / créer une catégorie |
| `PATCH …/categories/{code}` et `POST …/categories/{code}/archive` | Conn. | Renommer / archiver |
| `POST …/fiscal-years/{fy}/checks` | Conn. | Lancer les contrôles |
| `GET …/fiscal-years/{fy}/alerts` | Conn. | Lister les alertes |
| `POST/GET …/fiscal-years/{fy}/dsf` | Conn. | Générer / relire la DSF |
| `POST …/fiscal-years/{fy}/dsf/export` | Conn. | Exporter en PDF ou Excel |
| `POST …/fiscal-years/{fy}/reopen` et `…/close` | Conn. | Rouvrir / clôturer l'exercice |
| `POST /v1/businesses/{id}/sync` | Conn. | Envoyer les changements faits hors ligne |
| `GET /v1/businesses/{id}/changes` | Conn. | Récupérer les changements du serveur |

(`…` = `/v1/businesses/{id}`.)

## 3. Client API prêt à copier

Un seul fichier (`api.ts`) qui gère : l'adresse, le délai d'attente, le format d'erreur, et le **renouvellement automatique du jeton** (une seule demande de renouvellement à la fois, même si plusieurs écrans appellent l'API en même temps). Adaptez `loadSession` / `saveSession` à votre stockage sécurisé (Keychain / Keystore, par exemple `expo-secure-store` ou `react-native-keychain`).

```ts
export const API_URL = "https://camerounbusinesstax.onrender.com";

export interface Session { accessToken: string; refreshToken: string; expiresIn: number }
export interface ApiError {
  code: string; message: string; field?: string;
  issues?: { field: string; message: string }[]; retryAfterSeconds?: number;
}
export class ApiException extends Error {
  constructor(public status: number, public error: ApiError) { super(error.message); }
}

// À brancher sur votre stockage sécurisé.
declare function loadSession(): Promise<Session | null>;
declare function saveSession(session: Session | null): Promise<void>;
// À brancher sur votre navigation : appelé quand la session ne peut plus être renouvelée.
let onSessionLost: () => void = () => {};
export const setOnSessionLost = (callback: () => void) => { onSessionLost = callback; };

async function rawFetch(method: string, path: string, body?: unknown, token?: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000); // service gratuit : réveil lent
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  } catch {
    // Pas de réseau, ou délai dépassé : ce n'est PAS une erreur de l'API.
    throw new ApiException(0, { code: "NETWORK", message: "Impossible de joindre le serveur. Vérifiez votre connexion." });
  } finally {
    clearTimeout(timer);
  }
}

let refreshing: Promise<Session | null> | null = null;
function refreshSession(): Promise<Session | null> {
  refreshing ??= (async () => {
    const current = await loadSession();
    if (!current) return null;
    const { status, data } = await rawFetch("POST", "/v1/auth/refresh", { refreshToken: current.refreshToken });
    if (status !== 200) { await saveSession(null); return null; }
    await saveSession(data.session);
    return data.session as Session;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

/** `auth: false` pour les routes publiques (register, login, refresh, reset-password). */
export async function api<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  let session = auth ? await loadSession() : null;
  let { status, data } = await rawFetch(method, path, body, session?.accessToken);

  if (auth && status === 401 && data?.error?.code === "AUTH_REQUIRED") {
    session = await refreshSession();
    if (!session) { onSessionLost(); throw new ApiException(401, { code: "SESSION_EXPIRED", message: "Votre session a expiré, reconnectez-vous" }); }
    ({ status, data } = await rawFetch(method, path, body, session.accessToken));
  }
  if (status < 200 || status >= 300) throw new ApiException(status, data?.error ?? { code: "INTERNAL", message: "Une erreur est survenue, réessayez plus tard" });
  return data as T;
}
```

Usage :

```ts
const { user, session, recoveryCode } = await api<RegisterResponse>("POST", "/v1/auth/register", { phone, password }, false);
await saveSession(session);
const me = await api<MeResponse>("GET", "/v1/me");
```

Les interfaces TypeScript (`User`, `Business`, `Operation`, `Dashboard`, `DsfStatement`…) se copient depuis `API.md` section 2 et suivantes dans un fichier `types.ts`.

## 4. Parcours écran par écran

### 4.1 Lancement de l'application
1. Afficher un écran d'attente et appeler `GET /health` (réveille le serveur).
2. Charger la session locale. Absente → écran de connexion. Présente → `GET /v1/me` ; si l'erreur est `SESSION_EXPIRED`, retour à la connexion.
3. Si `businesses` est vide → écran « Créer mon entreprise ». Une seule entreprise → accueil. Plusieurs et `activeBusinessId` nul → liste à choisir (`POST …/select`).

### 4.2 Inscription
`POST /v1/auth/register` → enregistrer `session`, puis **afficher `recoveryCode` sur un écran bloquant** (« Notez ce code, il ne sera plus jamais affiché »), avec une case à cocher « Je l'ai noté » avant de continuer. Erreurs à afficher sous le champ : `INVALID_PHONE`, `WEAK_PASSWORD`, `PHONE_ALREADY_REGISTERED`.

### 4.3 Connexion
`POST /v1/auth/login`. `INVALID_CREDENTIALS` → message sous le champ mot de passe. `ACCOUNT_LOCKED` → désactiver le bouton pendant `retryAfterSeconds` (compte à rebours). `ACCOUNT_SUSPENDED` → message de suspension. Envoyer si possible l'en-tête `X-App-Version` (version de l'application). Après succès : `GET /v1/me` (voir 4.1).

### 4.4 Mot de passe oublié
Écran : numéro + code de récupération + nouveau mot de passe → `POST /v1/auth/reset-password`. La réponse contient un **nouveau** code de récupération : l'afficher comme à l'inscription. Toutes les sessions sont fermées : renvoyer vers la connexion.

### 4.5 Saisie d'une opération (vente, achat, dépense)
1. Générer `operationId` (UUID) **à l'ouverture de l'écran** et le garder jusqu'à l'enregistrement : si l'utilisateur appuie deux fois ou si la requête est rejouée, aucun doublon.
2. Proposer les catégories du bon `type` (`GET …/categories`, ne pas montrer les `archived`).
3. `POST …/fiscal-years/{fy}/operations`. Afficher le `amount` reçu (la vente = quantité × prix, calculée par le serveur).
4. Erreurs avec `field` → message sous le champ. `FISCAL_YEAR_CLOSED` / `DATE_OUTSIDE_FISCAL_YEAR` → message en haut de l'écran.

### 4.6 Photo d'un justificatif
```ts
async function addReceipt(businessId: string, operationId: string, localUri: string, contentType: "image/jpeg" | "image/png" | "image/webp") {
  // 1. Demander l'adresse d'envoi.
  const target = await api<{ storagePath: string; uploadUrl: string; token: string }>("POST", "/v1/receipts/upload-url", { contentType });
  // 2. Envoyer les octets de la photo (≤ 5 Mo) : PUT, SANS passer par api().
  const blob = await (await fetch(localUri)).blob();
  const put = await fetch(target.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType, Authorization: `Bearer ${target.token}` },
    body: blob,
  });
  if (!put.ok) throw new Error("Envoi de la photo impossible");
  // 3. Rattacher la photo à l'opération.
  return api<OperationResult>("POST", `/v1/businesses/${businessId}/operations/${operationId}/receipts`, { storagePath: target.storagePath });
}
```
L'opération doit **déjà exister sur le serveur** avant l'étape 3 (si elle a été saisie hors ligne, synchroniser d'abord). Réduire la photo avant l'envoi (largeur 1600 px, JPEG qualité 0,7) pour rester sous 5 Mo.

### 4.7 Tableau de bord
`GET …/fiscal-years/{fy}/dashboard` : afficher tel quel (`totals`, `treasury`, `monthly`, `spendingByCategory`, `counts`). Les opérations annulées sont déjà exclues.

### 4.8 Contrôles, DSF et export
1. Bouton « Vérifier mes comptes » → `POST …/checks`. Afficher `summary` et la liste `alerts` (rouge = `BLOCKING`, orange = `WARNING`). `operationId` de l'alerte → ouvrir l'opération à corriger ; `null` → écran de l'entreprise (numéro de contribuable). `NO_OPERATIONS_TO_CHECK` → message « Ajoutez d'abord des opérations ».
2. Bouton « Générer la DSF » **actif seulement si** `fiscalYearStatus === "READY"` → `POST …/dsf`. Afficher `statement` et la mention `statement.mention` sur chaque écran de DSF.
3. Export : `POST …/dsf/export` avec `{ format: "PDF" | "EXCEL" }`, puis télécharger `downloadUrl` (simple `GET`, **sans** en-tête `Authorization`) dans un fichier local et ouvrir la feuille de partage du téléphone. L'adresse expire après 10 minutes : télécharger tout de suite.
4. Après correction d'une opération, l'exercice repasse à `IN_PREPARATION` : refaire les contrôles, puis régénérer la DSF (`DSF_NOT_GENERATED` sinon).

### 4.8bis Demander le paiement Mobile Money (démo Campay)
1. Au chargement de l'écran de vente, `GET /v1/payments/config`. Si `enabled` est faux, ne montrez pas le bouton. Si `demo` est vrai, affichez le bandeau « DÉMO – faux argent ».
2. La vente doit être enregistrée avec `amountReceived: 0` (ou partiel) : sinon `NOTHING_TO_COLLECT`.
3. Bouton « Demander le paiement » : générez un UUID `requestId`, gardez-le tant que la demande n'est pas terminée, puis `POST …/operations/{id}/payment-request` avec le numéro du client.
4. Indicateur d'attente : `GET …/payment-request` toutes les 3 s pendant 90 s. `SUCCESSFUL` : mettez à jour la vente avec `operation` renvoyée. `FAILED` : affichez `reason` et proposez de réessayer (nouvel UUID). Toujours `PENDING` après 90 s : « en attente, vérifiez plus tard ».
5. Aucun appel à Campay depuis l'application : tout passe par le serveur.

### 4.9 Suppression du compte
`POST /v1/me/delete` avec le mot de passe, confirmation à deux étapes dans l'interface. Ensuite : effacer la session et toutes les données locales.

## 5. Travail hors ligne (synchronisation)

Règle simple : **l'application écrit d'abord dans sa base locale, puis synchronise**.

**Saisie hors ligne** : enregistrer l'opération en local avec son `operationId` et ajouter un changement à une file d'attente locale : `{ kind: "CREATE" | "UPDATE" | "CANCEL", operationId, mutationId, … }`. Donner un `mutationId` (UUID) unique à chaque modification.

**Synchroniser** (au retour du réseau, au lancement, et après chaque saisie en ligne) :
1. `POST /v1/businesses/{id}/sync` avec la file (jusqu'à 100 changements, dans l'ordre).
2. Pour chaque résultat : `APPLIED` → retirer de la file et remplacer la copie locale par `operation`. `REJECTED` → retirer de la file, **remplacer la copie locale par `operation`** (la version du serveur fait foi, si elle existe) et prévenir l'utilisateur avec `error.message`. Ne jamais renvoyer un changement refusé.
3. Si la requête échoue pour cause de réseau (`NETWORK`), **garder la file telle quelle** et réessayer plus tard : renvoyer le même lot est sans danger.
4. Puis boucle de récupération : `GET …/changes?cursor=<dernier curseur>`, remplacer/ajouter chaque opération reçue (par `id`, en gardant la plus grande `version`), enregistrer `cursor`, recommencer tant que `hasMore` est `true`. Premier lancement : pas de `cursor`.

Cas à connaître : une opération **annulée** reste annulée (une modification tardive reçoit `OPERATION_CANCELLED` et la copie du serveur) ; les photos ne s'envoient qu'une fois l'opération connue du serveur (voir 4.6). Les catégories personnalisées et l'entreprise ne passent pas par `sync` : créez-les en ligne.

## 6. Quoi faire selon l'erreur

| `error.code` | Affichage / action conseillés |
|---|---|
| `NETWORK` (créé par le client) | « Pas de connexion » ; en saisie, enregistrer en local et synchroniser plus tard |
| `AUTH_REQUIRED` | Renouveler la session (fait par `api()`), sinon connexion |
| `SESSION_EXPIRED` | Retour à l'écran de connexion |
| `INVALID_INPUT` | Parcourir `issues` : message sous chaque `field` |
| Tout code avec `field` | Message sous ce champ |
| `ACCOUNT_LOCKED` | Compte à rebours `retryAfterSeconds` |
| `ACCOUNT_SUSPENDED` (403, à la connexion **ou sur toute requête** ; juste après la suspension, un ancien jeton peut d'abord donner `401` : le renouvellement échoue, puis la reconnexion donne ce 403) | Vider la session locale, écran « Compte suspendu, contactez le support » ; ne pas réessayer. Seuls `POST /auth/logout` et `POST /me/delete` restent permis |
| `TOO_MANY_REQUESTS` (429) | « Trop de tentatives, patientez quelques minutes » |
| `FISCAL_YEAR_CLOSED` | « Cet exercice est clôturé » ; proposer d'ouvrir un nouvel exercice |
| `BLOCKING_ALERTS_OPEN`, `DSF_NOT_READY` | Renvoyer vers l'écran des alertes / relancer les contrôles |
| `DSF_NOT_GENERATED` | Proposer de régénérer la DSF |
| `INTERNAL` (500) | « Une erreur est survenue, réessayez plus tard » (l'équipe voit le détail dans les journaux du serveur) |

La liste complète des codes est dans `API.md` section 1.

## 7. Tester sans l'application

- Toute l'API se vérifie avec `npm run smoke` (voir `README.md`) : le script est aussi un exemple exécutable de chaque appel, dans l'ordre.
- Pour essayer une route à la main : `curl` en CMD, ou Postman / Insomnia (en-tête `Authorization: Bearer <jeton>`).
- Pendant le développement, utilisez des **numéros de test** réels du format `6XXXXXXXX`. Supprimez-les ensuite avec `POST /v1/me/delete` ou dans Supabase (Authentication > Users).
- Sur émulateur Android, `localhost` désigne l'émulateur : utilisez l'adresse Render, ou `http://10.0.2.2:3000` pour l'API lancée sur votre PC.

## 8. Liste de contrôle avant publication

- [ ] Aucune clé Supabase ni mot de passe dans le code de l'application.
- [ ] Adresse de l'API dans une seule constante (HTTPS en production).
- [ ] Délai d'attente de 90 s et écran « Connexion au serveur… ».
- [ ] Code de récupération affiché une fois, avec confirmation.
- [ ] Renouvellement du jeton testé (laisser l'application ouverte plus d'une heure).
- [ ] Mode avion : saisie → retour du réseau → synchronisation sans doublon.
- [ ] Mention « Document préparatoire, non transmis à l'administration » visible sur chaque écran de DSF.
- [ ] Suppression de compte accessible depuis l'application (exigence Google Play) et page web de demande de suppression.
