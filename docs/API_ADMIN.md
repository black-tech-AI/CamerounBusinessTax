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
| `GET /overview` | tous | — | compteurs : comptes (total, 7 j, 30 j, verrouillés, suspendus), entreprises, exercices par statut, opérations, alertes ouvertes, paiements |
| `GET /search?q=` | tous | `q` : 2 à 100 caractères (`SEARCH_TOO_SHORT` sinon) | `{ users: UserRow[], businesses: BusinessRow[] }` (5 au plus de chaque) |
| `GET /users` | tous | `search` (numéro), `status` (`ACTIVE`/`LOCKED`/`SUSPENDED`), `preset` (`locked`/`suspended`/`signup_7d`), `sort` (`createdAt`/`businesses`) | page de `UserRow` + `counts { all, active, locked, suspended }` |
| `GET /users/:userId` | tous | — | `{ user, businesses }` (`user.status`, `lockedUntil` si verrouillé, `suspension { at, byEmail, reason }` si suspendu) ; `404 USER_NOT_FOUND` |
| `GET /users/:userId/login-history` | tous | — | `{ items: LoginEvent[] }` (20 dernières tentatives, la plus récente d'abord) ; `404 USER_NOT_FOUND` |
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
- **Statut d'un compte** : `SUSPENDED` (suspendu par un administrateur) l'emporte sur `LOCKED` (verrou en cours, automatique ou manuel), qui l'emporte sur `ACTIVE`. Pas de nom complet : un compte n'a qu'un numéro.
- **Totaux de l'exercice courant** (`currentYearTotals`) : calculés à la demande avec les mêmes règles que le tableau de bord de l'entrepreneur ; `null` s'il n'y a aucun exercice. L'exercice courant est le plus récent non clos, sinon le plus récent.
- **Bandeau DSF** : `generatedCount` = exercices GENERATED, EXPORTED ou CLOSED ; `readyOrExportedCount` = READY ou EXPORTED ; `blockedCount` = exercices non clos ayant une alerte bloquante ouverte. L'échéance n'y figure pas (réglages : étape D).
- **Minimisation des données** : aucun nom de client, aucun chemin de fichier, aucun identifiant de mutation ; les justificatifs ne montrent que type, taille et date (le lien de téléchargement temporaire est reporté à l'étape D).
- **Pas d'écriture** : toute autre méthode que GET sur ces chemins est refusée.

```ts
interface Page<T> { items: T[]; total: number; limit: number; offset: number }
interface UserRow { id: string; phone: string; createdAt: number; businessCount: number; status: "ACTIVE" | "LOCKED" | "SUSPENDED" }
interface LoginEvent { id: number; at: number; result: "SUCCESS" | "FAILURE" | "LOCKED" | "SUSPENDED"; ip: string | null; userAgent: string | null; appVersion: string | null }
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

## Exports CSV (étape D, lot 2)

`GET /users.csv`, `/businesses.csv`, `/fiscal-years.csv`, `/operations.csv` : **mêmes filtres** que les listes correspondantes (`search`, `status`, `regime`, `type`, `from`, `to`…), `limit` et `offset` ignorés ; tous les rôles, comme la liste. Le navigateur du portail appelle la route avec son jeton (`fetch` puis enregistrement du résultat en fichier), car un simple lien ne peut pas porter l'en-tête `Authorization`.

- Réponse `200` : fichier `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="entreprises-2026-12-25.csv"`, `Cache-Control: no-store`.
- Format pour Excel en français : séparateur **point-virgule**, UTF-8 avec marque d'ordre des octets, fins de ligne CRLF, dates en ISO 8601 UTC.
- **10 000 lignes au maximum** ; au-delà le fichier est coupé et l'en-tête `X-Export-Truncated: true` est présent (affiner les filtres).
- Les textes saisis par les entrepreneurs (nom d'entreprise, activité, NIU, libellé de catégorie) commençant par `= + - @` reçoivent une apostrophe en tête (**protection contre l'injection de formules**).
- Le journal d'audit contient la requête avec ses filtres et `details { rows, total, truncated }`.
- Colonnes : comptes (identifiant, téléphone, inscription, nombre d'entreprises, statut) ; entreprises (propriétaire, identifiant, nom, activité, NIU, régime, téléphone du propriétaire, création, exercices, opérations) ; exercices (entreprise, NIU, début, fin, statut, opérations, alertes bloquantes ouvertes, DSF générée le, clôturé le) ; opérations (date, entreprise, type, montant FCFA, catégorie, paiement, statut, justificatifs, version, modifiée le). Aucun nom de client ni chemin de justificatif (minimisation, D54).
- Non exportés pour l'instant : journal d'audit et paiements (numéros de payeurs).

## Actions sur les comptes (étape C)

Quatre routes **POST**, réservées à `super_admin` et `support` (`fiscaliste` : `403 FORBIDDEN`). Corps obligatoire : `{ "reason": string }` (3 à 300 caractères après suppression des espaces ; objet strict, tout autre champ donne `400 INVALID_INPUT`). Le motif est écrit dans le journal d'audit (`details.reason`) ainsi que l'identifiant du compte visé.

| Route | Effet | Réponse `200` | Erreurs |
|---|---|---|---|
| `POST /users/:userId/lock` | verrouille 24 h (`lockedUntil = maintenant + 24 h`) | `{ userId, status, lockedUntil }` | `404 USER_NOT_FOUND` |
| `POST /users/:userId/unlock` | remet le compteur d'échecs à zéro | idem | `404 USER_NOT_FOUND` |
| `POST /users/:userId/suspend` | suspend le compte et ferme ses sessions | `{ userId, status: "SUSPENDED", lockedUntil, sessionsEnded }` | `404 USER_NOT_FOUND`, `409 ACCOUNT_ALREADY_SUSPENDED` |
| `POST /users/:userId/reactivate` | lève la suspension | `{ userId, status, lockedUntil }` | `404 USER_NOT_FOUND`, `409 ACCOUNT_NOT_SUSPENDED` |

Effets côté entrepreneur (pour le portail et pour l'application mobile) :
- **Compte suspendu** : toute requête authentifiée reçoit `403 ACCOUNT_SUSPENDED`, y compris avec un jeton d'accès encore valide (vérification à chaque requête). Comme la suspension ferme aussi les sessions, un ancien jeton peut être refusé plus tôt par `401 AUTH_REQUIRED` : dans les deux cas l'accès est coupé. Exceptions : la déconnexion (`/auth/logout`) et `POST /me/delete` (le droit de supprimer son compte n'est pas suspendu). À la connexion, un bon mot de passe sur un compte suspendu ferme les sessions et donne `403 ACCOUNT_SUSPENDED` ; un mauvais mot de passe donne toujours `401 INVALID_CREDENTIALS` (le statut ne fuite pas).
- **Compte verrouillé** : la connexion donne `429 ACCOUNT_LOCKED` avec `retryAfterSeconds`. Le verrouillage ne coupe pas un jeton d'accès déjà émis (durée courte) ; seule la suspension le fait.
- **Historique de connexion** : chaque tentative sur un compte existant est notée (résultat, IP, agent utilisateur ≤ 200 caractères, en-tête facultatif `X-App-Version` ≤ 30) ; 100 entrées conservées par compte ; écriture « au mieux » (un échec d'écriture ne bloque jamais la connexion) ; numéros inconnus non notés.

Vérification sur votre installation : `npm run smoke:admin` avec `set SMOKE_ACCOUNT_ACTIONS=1` ajoute la section « 3c. Actions sur les comptes » (elle crée son propre compte jetable et le supprime ; elle n'agit jamais sur un vrai compte).

## Gestion des administrateurs (étape D, premier lot)

Routes réservées au **super_admin** (ADM-02 à 04). La liste est `GET /admins` (section Consultation). Chaque appel est audité ; **aucun mot de passe n'est jamais écrit dans le journal**.

| Route | Corps | Effet | Erreurs |
|---|---|---|---|
| `POST /admins` | `{ email, displayName (1–100), role, password }` | crée l'identité de connexion et le compte ; `201 { admin }` | `409 ADMIN_EMAIL_TAKEN`, `400 INVALID_EMAIL`, `400 INVALID_ROLE`, `400 WEAK_ADMIN_PASSWORD` |
| `PATCH /admins/:adminId` | `{ role?, displayName? }` (au moins un) | change le rôle ou le nom ; un **changement de rôle ferme les sessions** de la personne | `404 ADMIN_NOT_FOUND`, `403 CANNOT_CHANGE_OWN_ROLE`, `409 LAST_SUPER_ADMIN` |
| `POST /admins/:adminId/disable` | `{ reason }` | désactive : plus de connexion, sessions fermées | `403 CANNOT_DISABLE_SELF`, `409 LAST_SUPER_ADMIN`, `404` |
| `POST /admins/:adminId/enable` | `{ reason }` | réactive (compteur d'échecs remis à zéro) | `404` |
| `POST /admins/:adminId/reset-totp` | `{ reason }` | efface l'authentificateur : à la prochaine connexion la personne en enrôle un nouveau ; sessions fermées | `403 CANNOT_RESET_OWN_TOTP`, `404` |
| `POST /admins/:adminId/reset-password` | `{ password }` | pose un nouveau mot de passe (même règle : 12 caractères, une lettre, un chiffre) ; sessions fermées, échecs remis à zéro | `403 CANNOT_RESET_OWN_PASSWORD`, `400 WEAK_ADMIN_PASSWORD`, `404` |

Réponse des actions : `{ admin: { id, email, displayName, role, status, totpConfirmed } }`.

Règles :
- **Mot de passe initial** : fixé par le super admin à la création et transmis à la personne **hors de l'application** (pas d'envoi d'e-mail, voir D56). Elle le change dès sa première connexion avec `POST /me/password`, et enrôle son authentificateur à cette même connexion.
- **Personne ne s'applique ces actions à soi-même** (le changement de son propre mot de passe passe par la route existante).
- **Il reste toujours au moins un super admin actif** : une action qui laisserait la plateforme sans super admin est refusée (`LAST_SUPER_ADMIN`).
- Un administrateur désactivé n'est pas supprimé : son historique d'audit reste lisible.
- `disable`, `enable` et `reset-totp` exigent un `reason` (3 à 300 caractères), noté dans l'audit.

```ts
interface AdminRow { id: string; email: string; displayName: string; role: "super_admin" | "support" | "fiscaliste"; status: "ACTIVE" | "DISABLED"; totpConfirmed: boolean }
```

Vérification sur votre installation : `set SMOKE_ADMIN_MANAGEMENT=1` avant `npm run smoke:admin` ajoute la section « 3d » (elle crée un administrateur de test, le modifie, le désactive, réinitialise son TOTP et son mot de passe ; **il reste ensuite un compte administrateur désactivé** à retirer à la main, voir la fin de la section 3d du script).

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
