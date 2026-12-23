# API d'administration (portail web) — contrat

Base : `https://camerounbusinesstax.onrender.com/v1/admin` (en local : `http://localhost:3000/v1/admin`).
Décisions : D45 à D52 (`DECISIONS.md`). Spécification fonctionnelle : `docs/ADMINISTRATION.md`.
**État** : étape A (connexion, sessions, audit) implémentée et testée ; les routes de consultation (étape B) et d'action (étape C) seront ajoutées ici au fur et à mesure.

## Principes
- Jeton dans l'en-tête `Authorization: Bearer <jeton>` (jamais de cookie). Corps JSON.
- Erreurs : `{ "error": { "code", "message", ... } }`, `message` en français, `code` stable.
- Navigateur : l'origine du portail doit figurer dans `ADMIN_ALLOWED_ORIGINS` (sinon le navigateur bloque l'appel).
- Sans `ADMIN_ENCRYPTION_KEY` sur le serveur : toutes les routes répondent `503 ADMIN_DISABLED`.
- Chaque appel authentifié est écrit dans le journal d'audit.
- Un jeton d'administrateur ne fonctionne pas sur `/v1/*` (API mobile) et inversement.

## Connexion en deux étapes
```text
POST /auth/login            { email, password }            -> { stage, pendingToken, expiresInSeconds }
POST /auth/totp/enrol       (Bearer pendingToken)          -> { secret, otpauthUri }       // 1re connexion seulement
POST /auth/totp/verify      (Bearer pendingToken) { code } -> { sessionToken, expiresAt, admin }
```
- `stage` vaut `TOTP_ENROLMENT_REQUIRED` (afficher le QR code de `otpauthUri` / le `secret`, puis demander le premier code) ou `TOTP_REQUIRED` (demander le code à 6 chiffres).
- `pendingToken` : 10 minutes, ne donne accès à rien d'autre que ces deux routes.
- `sessionToken` : 30 min d'inactivité, 8 h au maximum.

```ts
type LoginStage = "TOTP_ENROLMENT_REQUIRED" | "TOTP_REQUIRED";
interface AdminSummary { id: string; email: string; displayName: string; role: "super_admin" | "support" | "fiscaliste" }
```

| Code | HTTP | Cas |
|---|---|---|
| `ADMIN_INVALID_CREDENTIALS` | 401 | e-mail inconnu, compte désactivé ou mot de passe faux (même réponse) |
| `ADMIN_LOCKED` | 429 | 5 échecs ; en-tête `Retry-After` (15 min) |
| `INVALID_TOTP_CODE` | 401 | code faux, mal formé ou déjà utilisé |
| `TOTP_NOT_ENROLLED` | 422 | `verify` avant `enrol` |
| `TOTP_ALREADY_ENROLLED` | 403 | `enrol` alors que le facteur existe |
| `ADMIN_AUTH_REQUIRED` | 401 | jeton absent, expiré, révoqué ou de mauvais type |
| `ADMIN_FORBIDDEN` | 403 | rôle insuffisant |
| `TOO_MANY_REQUESTS` | 429 | plus de 40 appels / 10 min / IP sur `/auth/*` |

## Session (jeton `sessionToken`)
| Méthode et route | Rôle | Réponse |
|---|---|---|
| `GET /me` | tous | `{ admin: AdminSummary }` |
| `GET /health` | tous | `{ status: "ok", role }` |
| `POST /auth/logout` | tous | `{ ok: true }` |
| `POST /me/password` `{ currentPassword, newPassword }` | tous | `{ ok: true }` ; les autres sessions sont fermées ; `WEAK_ADMIN_PASSWORD` (12 car. min., lettre + chiffre), `PASSWORD_UNCHANGED`, `ADMIN_INVALID_CREDENTIALS` |
| `GET /audit-log?limit=50&beforeId=` | super_admin | `{ entries: AuditRecord[], nextBeforeId: number \| null }` ; `limit` de 1 à 100 ; pagination par `beforeId` |

```ts
interface AuditRecord {
  id: number; at: number /* ms */; adminId: string | null; adminEmail: string | null;
  action: string; outcome: "SUCCESS" | "FAILURE"; statusCode?: number; ip?: string; details?: object;
}
```

## Consultation (étape B, lecture seule)

Toutes ces routes sont en **GET** : le portail consulte, il ne modifie rien. Il faut une session admin ouverte ; chaque appel est écrit dans le journal d'audit (action = route, `targetId` = identifiants de l'URL, `details.query` = termes de recherche).

**Listes paginées.** Réponse : `{ items, total, limit, offset }`. Paramètres : `limit` 1 à 100 (25 par défaut), `offset` 0 à 10 000. Une valeur hors bornes ou un filtre inconnu donne `400 INVALID_INPUT`.

| Route | Rôles | Filtres (query) | Réponse |
|---|---|---|---|
| `GET /overview` | tous | — | compteurs : comptes (total, 7 j, 30 j, verrouillés), entreprises, exercices par statut, opérations, alertes ouvertes, paiements |
| `GET /search?q=` | tous | `q` : 2 à 100 caractères (`SEARCH_TOO_SHORT` sinon) | `{ users: UserRow[], businesses: BusinessRow[] }` (5 au plus de chaque) |
| `GET /users` | tous | `search` (numéro), `status` (`ACTIVE`/`LOCKED`), `preset` (`locked`/`signup_7d`), `sort` (`createdAt`/`businesses`) | page de `UserRow` + `counts { all, active, locked }` |
| `GET /users/:userId` | tous | — | `{ user, businesses }` ; `404 USER_NOT_FOUND` |
| `GET /businesses` | tous | `search` (nom, numéro de contribuable, téléphone du propriétaire), `regime`, `ownerId` | page de `BusinessRow` |
| `GET /businesses/:ownerId/:businessId` | tous | — | `{ business, fiscalYears, openAlerts, currentYearTotals }` ; `404 BUSINESS_NOT_FOUND` |
| `GET /fiscal-years` | tous | `search`, `year`, `status` | page de `FiscalYearRow` |
| `GET /dsf` | tous | `search`, `year`, `status` | page de `FiscalYearRow` + `banner` + `year` |
| `GET /operations` | tous | `ownerId`, `businessId`, `fiscalYearId`, `type`, `paymentMethod`, `status`, `receipt` (`with`/`without`), `from`, `to` (`YYYY-MM-DD`) | page de `OperationRow` ; `INVALID_PERIOD` si `from` > `to` |
| `GET /operations/:ownerId/:businessId/:operationId` | tous | — | `{ businessName, ownerId, operation }` ; `404 OPERATION_NOT_FOUND` |
| `GET /alerts` | tous | `severity`, `includeResolved` (`true`/`false`, défaut `false`) | page de `AlertRow` |
| `GET /payments` | super_admin, support | `status` | page de `PaymentRow` (numéro du payeur **masqué**) |
| `GET /admins` | super_admin | — | `{ items: AdminRow[] }` |

Règles à connaître côté portail :
- **Identifiants composés.** Un identifiant d'entreprise n'est unique que par propriétaire : l'URL porte `ownerId` **et** `businessId` (la spécification écrivait `/businesses/{id}`). Chaque ligne de liste contient `ownerId` pour construire le lien.
- **Statut d'un compte** : `ACTIVE` ou `LOCKED` (verrou anti-force-brute en cours). `SUSPENDED` et la dernière connexion arrivent à l'étape C ; pas de nom complet : un compte n'a qu'un numéro.
- **Totaux de l'exercice courant** (`currentYearTotals`) : calculés à la demande avec les mêmes règles que le tableau de bord de l'entrepreneur ; `null` s'il n'y a aucun exercice. L'exercice courant est le plus récent non clos, sinon le plus récent.
- **Bandeau DSF** : `generatedCount` = exercices GENERATED, EXPORTED ou CLOSED ; `readyOrExportedCount` = READY ou EXPORTED ; `blockedCount` = exercices non clos ayant une alerte bloquante ouverte. L'échéance n'y figure pas (réglages : étape D).
- **Minimisation des données** : aucun nom de client, aucun chemin de fichier, aucun identifiant de mutation ; les justificatifs ne montrent que type, taille et date (le lien de téléchargement temporaire est reporté à l'étape D).
- **Pas d'écriture** : toute autre méthode que GET sur ces chemins est refusée.

```ts
interface Page<T> { items: T[]; total: number; limit: number; offset: number }
interface UserRow { id: string; phone: string; createdAt: number; businessCount: number; status: "ACTIVE" | "LOCKED" }
interface BusinessRow {
  ownerId: string; id: string; name: string; activityType: string; taxpayerNumber: string | null;
  regime: string | null; ownerPhone: string; createdAt: number; fiscalYearCount: number; operationCount: number;
}
interface FiscalYearRow {
  ownerId: string; businessId: string; businessName: string; taxpayerNumber: string | null; id: string;
  startDate: string; endDate: string; status: "OPEN" | "IN_PREPARATION" | "BLOCKED" | "READY" | "GENERATED" | "EXPORTED" | "CLOSED";
  closedAt: number | null; operationCount: number; openBlockingAlerts: number; dsfGeneratedAt: number | null;
}
interface OperationRow {
  ownerId: string; businessId: string; businessName: string; id: string; fiscalYearId: string; date: string;
  type: "SALE" | "PURCHASE" | "EXPENSE"; amount: number; categoryCode: string | null; categoryLabel: string | null;
  paymentMethod: string; status: "ACTIVE" | "CANCELLED"; receiptCount: number; version: number; createdAt: number; modifiedAt: number;
}
interface AlertRow {
  ownerId: string; businessId: string; businessName: string; fiscalYearId: string; id: string; code: string;
  severity: "BLOCKING" | "WARNING"; message: string; operationId: string | null; resolved: boolean; createdAt: number;
}
interface PaymentRow {
  ownerId: string; businessId: string; operationId: string; id: string; payerPhone: string /* "+237 *** 777" */;
  amount: number; operator: "MTN" | "ORANGE" | null; status: "PENDING" | "SUCCESSFUL" | "FAILED"; reason: string | null; createdAt: number;
}
interface AdminRow { id: string; email: string; displayName: string; role: "super_admin" | "support" | "fiscaliste"; status: string; totpConfirmed: boolean; createdAt: number }
```

Vérification sur votre installation : `npm run smoke:admin` contient désormais la section « 3b. Consultation ».

## Mise en route (Windows CMD, dossier `api`)
```cmd
npm run admin:key
```
Copiez la ligne affichée dans `api\.env` (`ADMIN_ENCRYPTION_KEY=...`) et dans Render > Environment. Puis :
```cmd
npm run migrate
set ADMIN_EMAIL=vous@exemple.org
set ADMIN_PASSWORD=UnMotDePasseLong1234
set ADMIN_NAME=Votre Nom
npm run bootstrap:admin
```
Vérification de bout en bout (affiche une seule fois le secret à ajouter à votre application d'authentification) :
```cmd
set API_URL=http://localhost:3000
npm run smoke:admin
```
