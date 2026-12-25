# Contrat d'API REST pour l'application mobile

Toute modification de ce contrat doit être consignée ici et dans `DECISIONS.md` (D35).

> **Pour commencer** : lisez d'abord [`GUIDE_FRONTEND.md`](GUIDE_FRONTEND.md) (parcours écran par écran, client prêt à copier, travail hors ligne). Ce fichier-ci est la **référence exacte** de chaque route : types, champs, erreurs.
> **Adresse de production** : `https://camerounbusinesstax.onrender.com`.

## 1. Conventions générales

- **Protocole** : HTTPS, JSON (`Content-Type: application/json`). Aucun SDK Firebase ni Supabase n'est nécessaire dans l'application : elle appelle seulement cette API avec `fetch`.
- **Adresse de base** : `https://camerounbusinesstax.onrender.com`. Tous les chemins ci-dessous commencent par `/v1`, sauf `GET /health`.
- **Données** : montants en **FCFA entiers** ; dates calendaires `"AAAA-MM-JJ"` ; horodatages en **millisecondes** (UTC).
- **Authentification** : « Public » = aucune connexion ; « Connecté » = en-tête `Authorization: Bearer <accessToken>` obtenu par `register`, `login` ou `refresh`. Sans jeton valide : `401 AUTH_REQUIRED`.
- **Isolation** : l'identifiant du compte vient **uniquement du jeton** vérifié par le serveur. Un champ `ownerId` ou `userId` envoyé dans un corps est ignoré. Les identifiants de l'URL l'emportent sur ceux du corps.
- **Limites** : corps ≤ 100 ko ; les routes publiques `/v1/auth/*` sont limitées à 40 requêtes par 10 minutes et par adresse IP (`429 TOO_MANY_REQUESTS`).
- **Service gratuit** : l'hébergeur peut mettre le service en veille ; la première requête peut prendre environ une minute. Prévoir un délai d'attente de 90 s et un écran d'attente. `GET /health` réveille le service.

```ts
const API = "https://camerounbusinesstax.onrender.com";

async function api<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw data.error as ApiError;
  return data as T;
}
```

### Gestion de la session

```ts
interface Session { accessToken: string; refreshToken: string; expiresIn: number /* secondes, environ 3600 */ }
```
Conserver la session dans un stockage sécurisé (Keychain/Keystore). Quand une requête répond `401` avec `AUTH_REQUIRED`, appeler `POST /v1/auth/refresh` avec le `refreshToken` ; si cela échoue (`SESSION_EXPIRED`), retourner à l'écran de connexion. **Ouverture hors ligne** : l'application peut s'ouvrir avec les données locales sans réseau ; elle se reconnecte quand le réseau revient.

### Format des erreurs

```ts
interface ApiError {
  code: string;               // code stable : à utiliser pour décider quoi faire
  message: string;            // phrase française prête à afficher
  field?: string;             // champ concerné : afficher le message sous ce champ
  issues?: { field: string; message: string }[]; // INVALID_INPUT uniquement
  retryAfterSeconds?: number; // ACCOUNT_LOCKED uniquement (aussi dans l'en-tête Retry-After)
}
// Corps de toute réponse d'erreur : { "error": ApiError }
```

| Statut HTTP | Signification |
|-------------|---------------|
| 400 | Donnée invalide (`field` indique laquelle), JSON invalide |
| 401 | Non connecté, mot de passe faux, code de récupération faux, session expirée |
| 403 | Compte suspendu par l'administration (`ACCOUNT_SUSPENDED`) |
| 404 | Élément inexistant (ou appartenant à un autre compte), route inconnue |
| 409 | Conflit (numéro déjà inscrit, nom déjà pris, chevauchement) |
| 413 | Corps trop volumineux |
| 422 | Action impossible dans l'état actuel (exercice clôturé, catégorie incompatible...) |
| 429 | Compte verrouillé après 5 échecs, ou trop de requêtes |
| 500 | Erreur inattendue (`INTERNAL`) : réessayer plus tard |
| 502 | Service de paiement indisponible (`PAYMENT_PROVIDER_UNAVAILABLE`) |

Codes d'erreur métier (champ `error.code` du corps de réponse ; les codes propres au paiement sont listés en section 14.2) : `INVALID_INPUT`, `AUTH_REQUIRED`, `INVALID_PHONE`, `WEAK_PASSWORD`, `PHONE_ALREADY_REGISTERED`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `ACCOUNT_SUSPENDED`, `INVALID_RECOVERY_CODE`, `SESSION_EXPIRED`, `ROUTE_NOT_FOUND`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `TOO_MANY_REQUESTS`, `INTERNAL`, `USER_NOT_FOUND`, `REQUIRED_FIELD`, `FIELD_TOO_LONG`, `INVALID_TAXPAYER_NUMBER`, `INVALID_REGIME`, `BUSINESS_NOT_FOUND`, `BUSINESS_NAME_TAKEN`, `INVALID_DATE`, `FISCAL_YEAR_NOT_FOUND`, `FISCAL_YEAR_OVERLAP`, `FISCAL_YEAR_CLOSED`, `DATE_OUTSIDE_FISCAL_YEAR`, `INVALID_ID`, `INVALID_AMOUNT`, `INVALID_QUANTITY`, `AMOUNT_RECEIVED_TOO_HIGH`, `INVALID_PAYMENT_METHOD`, `INVALID_CATEGORY`, `CATEGORY_TYPE_MISMATCH`, `CATEGORY_NOT_FOUND`, `CATEGORY_ALREADY_EXISTS`, `INVALID_ACCOUNT_CODE`, `OPERATION_NOT_FOUND`, `OPERATION_ID_IN_USE`, `OPERATION_CANCELLED`, `OPERATION_TYPE_CANNOT_CHANGE`, `FISCAL_YEAR_MISMATCH`, `RECEIPT_NOT_UPLOADED`, `INVALID_RECEIPT_PATH`, `INVALID_RECEIPT_TYPE`, `RECEIPT_TOO_LARGE`, `RECEIPT_NOT_FOUND`, `TOO_MANY_RECEIPTS`, `INVALID_PAGE`, `NO_OPERATIONS_TO_CHECK`, `DSF_NOT_READY`, `BLOCKING_ALERTS_OPEN`, `DSF_NOT_FOUND`, `REOPEN_NOT_ALLOWED`, `EXPORT_REQUIRED_BEFORE_CLOSING`, `DSF_NOT_GENERATED`.


## 2. Types partagés

```ts
type PaymentMethod = "MTN_MOMO" | "ORANGE_MONEY" | "CASH";
type TaxRegime = "LIBERATORY_TAX" | "SIMPLIFIED" | "REAL";
type FiscalYearStatus = "OPEN" | "IN_PREPARATION" | "BLOCKED" | "READY" | "GENERATED" | "EXPORTED" | "CLOSED";

interface User { id: string; phone: string; createdAt: number; activeBusinessId: string | null }

interface Business {
  id: string; ownerId: string; name: string; activityType: string;
  taxpayerNumber: string | null; regime: TaxRegime | null; createdAt: number; modifiedAt: number;
}

interface FiscalYear {
  id: string; businessId: string; startDate: string; endDate: string; status: FiscalYearStatus;
  createdAt: number; modifiedAt: number; closedAt: number | null;
}

interface Receipt { id: string; storagePath: string; contentType: string; sizeBytes: number; addedAt: number }

interface OperationBase {
  id: string; businessId: string; fiscalYearId: string; date: string; amount: number;
  paymentMethod: PaymentMethod; categoryCode: string | null; receipts: Receipt[];
  status: "ACTIVE" | "CANCELLED"; cancelledAt: number | null; cancelReason: string | null;
  version: number; lastMutationId: string | null; createdAt: number; modifiedAt: number;
}
interface Sale extends OperationBase {
  type: "SALE"; customerId: string | null; customerName: string | null;
  product: string; quantity: number; unitPrice: number; amountReceived: number | null;
}
interface Purchase extends OperationBase { type: "PURCHASE"; supplier: string; description: string | null }
interface Expense extends OperationBase { type: "EXPENSE"; label: string }
type Operation = Sale | Purchase | Expense;

interface Category { code: string; label: string; type: "SALE" | "PURCHASE" | "EXPENSE"; accountCode: string; custom: boolean }
interface CustomCategory extends Category {
  custom: true; businessId: string; archived: boolean; createdAt: number; modifiedAt: number;
}

interface OperationResult { operation: Operation; fiscalYearStatus: FiscalYearStatus }
```

## 3. Accès (UC1 à UC3)

Le numéro de téléphone est l'identifiant de connexion. Il **n'est pas vérifié par SMS** (D32) : le compte est protégé par le mot de passe et par un **code de récupération** montré une seule fois.

### `POST /v1/auth/register` : Public (UC1)
Corps : `{ phone: string; password: string }`. Réponse `201` : `{ user: User; session: Session; recoveryCode: string }`.
Règles : numéro mobile camerounais (`6XXXXXXXX`, avec ou sans `+237`) ; mot de passe de 8 à 128 caractères avec au moins une lettre et un chiffre.
**`recoveryCode`** (`ABCD-EFGH-JKMN`) : à afficher **une seule fois**, en demandant de le noter ou le capturer. Le serveur n'en garde que l'empreinte : il ne peut pas le redonner.
Erreurs : `INVALID_PHONE`, `WEAK_PASSWORD`, `PHONE_ALREADY_REGISTERED` (409).

### `POST /v1/auth/login` : Public (UC2)
Corps : `{ phone: string; password: string }`. Réponse : `{ user: User; session: Session }`.
Erreurs : `INVALID_PHONE` (« Ce numéro ne semble pas correct »), `INVALID_CREDENTIALS` (« Mot de passe incorrect, réessayez »), `ACCOUNT_LOCKED` (HTTP 429 ; 5 échecs : bloqué 15 minutes, ou verrou posé par un administrateur : 24 h ; `retryAfterSeconds`), `ACCOUNT_SUSPENDED` (HTTP 403 : compte suspendu par l'administration, bon mot de passe uniquement). En-tête facultatif `X-App-Version` (ex. `1.0.3`) : noté dans l'historique de connexion.

### `POST /v1/auth/refresh` : Public
Corps : `{ refreshToken: string }`. Réponse : `{ session: Session }`. Erreur : `SESSION_EXPIRED` (401).

### `POST /v1/auth/reset-password` : Public (UC3)
Corps : `{ phone: string; recoveryCode: string; newPassword: string }` (le code est accepté avec ou sans tirets, en minuscules ou majuscules). Réponse : `{ recoveryCode: string }` : **le nouveau code**, à afficher à son tour une seule fois ; l'ancien ne fonctionne plus. Toutes les sessions sont fermées : retour à l'écran de connexion.
Erreurs : `INVALID_RECOVERY_CODE` (401, le même message pour un numéro inconnu), `WEAK_PASSWORD`, `ACCOUNT_LOCKED` (5 mauvais codes : bloqué 15 minutes ; la connexion par mot de passe reste possible).
**Sans mot de passe ni code de récupération, le compte est perdu** : l'application doit le dire clairement à l'inscription.

### `POST /v1/auth/logout` : Connecté
Corps : `{}`. Réponse : `{ ok: true }`. Ferme les sessions de tous les appareils ; l'application efface ensuite sa session locale.

## 4. Entreprises et exercices (UC15)

### `GET /v1/me` : Connecté
Réponse : `{ user: User; businesses: Business[]; activeBusinessId: string | null }`. À appeler juste après la connexion : plusieurs entreprises et aucune active → afficher la liste ; une seule → ouvrir l'accueil.

### `POST /v1/businesses` : Connecté
Corps : `{ name: string; activityType: string; taxpayerNumber?: string | null; regime?: TaxRegime | null; firstFiscalYearStart?: string }`.
Réponse `201` : `{ business: Business; fiscalYear: FiscalYear; activeBusinessId: string }`. Un premier exercice est ouvert (du 01/01 de l'année en cours par défaut). La première entreprise devient active.
Erreurs : `REQUIRED_FIELD`, `BUSINESS_NAME_TAKEN` (409, champ `name`), `INVALID_TAXPAYER_NUMBER`, `INVALID_REGIME`, `INVALID_DATE`.

### `PATCH /v1/businesses/{businessId}` : Connecté
Corps : `{ name?: string; activityType?: string; taxpayerNumber?: string | null; regime?: TaxRegime | null }`. Un champ absent ne change pas ; `null` efface le numéro ou le régime. Réponse : `Business`.

### `POST /v1/businesses/{businessId}/select` : Connecté
Corps : `{}`. Réponse : `{ activeBusinessId: string }`. Erreur : `BUSINESS_NOT_FOUND` (404).

### `GET /v1/businesses/{businessId}/fiscal-years` : Connecté
Réponse : `{ fiscalYears: FiscalYear[] }` (plus récent d'abord).

### `POST /v1/businesses/{businessId}/fiscal-years` : Connecté
Corps : `{ startDate?: string }`. Réponse `201` : `FiscalYear`. Sans date : commence le lendemain de la fin du dernier exercice. Erreur : `FISCAL_YEAR_OVERLAP` (409).

## 5. Opérations (UC4 à UC7)

### Identifiants créés par l'application
L'application choisit `operationId` (un UUID convient ; 8 à 64 caractères parmi lettres, chiffres, `-`, `_`). **Renvoyer la même opération (même `operationId`) ne crée jamais de doublon** : c'est ce qui rend la synchronisation hors ligne sûre. `mutationId` (optionnel) identifie une modification : la rejouer ne change rien.

```ts
type OperationInput =
  | { type: "SALE"; date: string; paymentMethod: PaymentMethod; categoryCode?: string | null;
      product: string; quantity: number; unitPrice: number; amountReceived?: number | null;
      customerName?: string | null; customerPhone?: string | null }
  | { type: "PURCHASE"; date: string; paymentMethod: PaymentMethod; categoryCode?: string | null;
      supplier: string; amount: number; description?: string | null }
  | { type: "EXPENSE"; date: string; paymentMethod: PaymentMethod; categoryCode?: string | null;
      label: string; amount: number };
```
Règles : total d'une vente = quantité × prix unitaire (calculé par le serveur) ; la date doit être dans l'exercice ; une vente sans catégorie reçoit `701` ; un achat ou une dépense peut rester sans catégorie (alerte bloquante plus tard) ; le client est retrouvé par son nom (sans tenir compte des accents ni de la casse) ou créé.


### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/operations` : Connecté (UC4, UC5)
Corps : `{ operationId: string; mutationId?: string; operation: OperationInput }`. Réponse `201` : `OperationResult` (la même réponse si l'opération existait déjà).
Erreurs : `INVALID_ID`, `FISCAL_YEAR_NOT_FOUND`, `FISCAL_YEAR_CLOSED` (422), `DATE_OUTSIDE_FISCAL_YEAR`, `INVALID_AMOUNT`, `INVALID_QUANTITY`, `AMOUNT_RECEIVED_TOO_HIGH`, `INVALID_PAYMENT_METHOD`, `INVALID_CATEGORY`, `CATEGORY_TYPE_MISMATCH`, `OPERATION_ID_IN_USE` (409).

### `PUT /v1/businesses/{businessId}/operations/{operationId}` : Connecté (UC7)
Corps : `{ mutationId?: string; operation: OperationInput }` (remplace tous les champs modifiables ; le type ne peut pas changer). Réponse : `OperationResult`.
Erreurs : `OPERATION_NOT_FOUND`, `OPERATION_CANCELLED`, `OPERATION_TYPE_CANNOT_CHANGE`, plus celles de la création.

### `POST /v1/businesses/{businessId}/operations/{operationId}/cancel` : Connecté (UC7)
Corps : `{ mutationId?: string; reason?: string | null }`. Réponse : `OperationResult`. Idempotent. L'opération reste consultable (ligne barrée) et sort des totaux.

### `GET /v1/businesses/{businessId}/operations/{operationId}` : Connecté
Réponse : `{ operation: Operation }`.

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/operations/search` : Connecté (UC7)
(un `POST` car le filtre est un objet.) Corps :
```ts
{ limit?: number /* 1..200, défaut 50 */; offset?: number;
  filter?: { type?: "SALE" | "PURCHASE" | "EXPENSE"; status?: "ACTIVE" | "CANCELLED"; categoryCode?: string;
             paymentMethod?: PaymentMethod; dateFrom?: string; dateTo?: string; minAmount?: number;
             maxAmount?: number; hasReceipt?: boolean; query?: string } }
```
Réponse : `{ items: Operation[]; total: number; nextOffset: number | null }` (plus récent d'abord). `query` cherche dans le produit, le client, le fournisseur, le libellé et la description. Corps vide `{}` accepté.

### Effet sur l'exercice
Toute création, modification, annulation ou changement de justificatif remet l'exercice à **`IN_PREPARATION`** (les contrôles doivent être relancés). La valeur est renvoyée dans `fiscalYearStatus`.

## 6. Justificatifs (UC6)

Les photos sont envoyées **à une adresse temporaire fournie par le serveur** ; l'application ne possède aucune clé d'accès au stockage.

1. `POST /v1/receipts/upload-url` avec `{ contentType: "image/jpeg" | "image/png" | "image/webp" }` : réponse `201` `{ storagePath: string; uploadUrl: string; token: string }`.
2. Envoyer la photo (≤ 5 Mo) à `uploadUrl` : requête `PUT`, corps = les octets de l'image, en-têtes `Content-Type: <contentType>` et `Authorization: Bearer <token>`. L'adresse est à usage unique et de courte durée.
3. `POST /v1/businesses/{businessId}/operations/{operationId}/receipts` avec `{ storagePath }` : le serveur relit le type et la taille réels du fichier stocké.

Réponse de l'étape 3 (`201`) : `OperationResult`. Au plus 5 justificatifs par opération ; ajouter deux fois la même photo est sans effet.
Erreurs : `INVALID_RECEIPT_TYPE`, `RECEIPT_NOT_UPLOADED`, `INVALID_RECEIPT_PATH`, `RECEIPT_TOO_LARGE`, `TOO_MANY_RECEIPTS`, `OPERATION_CANCELLED`.

### `DELETE /v1/businesses/{businessId}/operations/{operationId}/receipts/{receiptId}` : Connecté
Réponse : `OperationResult`. Supprime aussi la photo. Erreur : `RECEIPT_NOT_FOUND`.

## 7. Tableau de bord (UC8)

### `GET /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/dashboard` : Connecté
Réponse :

```ts
interface Dashboard {
  fiscalYearId: string; startDate: string; endDate: string; status: FiscalYearStatus;
  totals: { revenue: number; purchases: number; expenses: number; estimatedResult: number };
  treasury: { inflow: number; outflow: number; net: number;
              byPaymentMethod: { paymentMethod: PaymentMethod; inflow: number; outflow: number; net: number }[] };
  monthly: { month: string /* AAAA-MM */; revenue: number; purchases: number; expenses: number; result: number }[];
  spendingByCategory: { categoryCode: string | null; label: string; amount: number }[];
  counts: { sales: number; purchases: number; expenses: number; cancelled: number; uncategorized: number; withoutReceipt: number };
}
```
Les opérations annulées sont exclues de tous les totaux. `treasury.inflow` compte ce qui a réellement été encaissé (`amountReceived`, sinon le total de la vente).

## 8. Catégories (UC9)

### `GET /v1/businesses/{businessId}/categories` : Connecté
Réponse : `{ system: Category[]; custom: CustomCategory[] }`. Proposer à la saisie les catégories du bon `type` ; ne pas proposer les personnalisées `archived`.

### `POST /v1/businesses/{businessId}/categories` : Connecté
Corps : `{ label: string; type: "SALE" | "PURCHASE" | "EXPENSE"; accountCode: string }` (`accountCode` : un compte SYSCOHADA standard du même type). Réponse `201` : `CustomCategory`. Erreurs : `CATEGORY_ALREADY_EXISTS`, `INVALID_ACCOUNT_CODE`.

### `PATCH /v1/businesses/{businessId}/categories/{categoryCode}` : Connecté
Corps : `{ label: string }`. Réponse : `CustomCategory`.

### `POST /v1/businesses/{businessId}/categories/{categoryCode}/archive` : Connecté
Corps : `{}`. Réponse : `CustomCategory`. Une catégorie archivée disparaît des choix mais reste sur les opérations qui l'utilisent.

## 9. Contrôles et alertes (UC10, UC11)

```ts
type AlertSeverity = "BLOCKING" | "WARNING"; // bloquante (rouge) ou avertissement (orange)
type AlertCode = "MISSING_TAXPAYER_NUMBER" | "MISSING_CATEGORY" | "MISSING_RECEIPT" | "PAYMENT_GAP";
interface Alert {
  id: string; fiscalYearId: string; key: string; code: AlertCode; severity: AlertSeverity;
  message: string;             // phrase française prête à afficher
  operationId: string | null;  // opération à ouvrir pour corriger ; null = problème de l'entreprise
  resolved: boolean; createdAt: number; resolvedAt: number | null;
}
interface AlertSummary { blocking: number; warnings: number }
```
Règles : numéro de contribuable absent → bloquante ; achat ou dépense sans catégorie → bloquante ; achat ou dépense sans justificatif → avertissement ; vente dont le montant encaissé diffère du total → avertissement. Les opérations annulées sont ignorées.

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/checks` : Connecté (UC10)
Corps : `{}`. Réponse : `{ fiscalYearStatus: FiscalYearStatus; summary: AlertSummary; alerts: Alert[] }` (alertes ouvertes, bloquantes d'abord). L'exercice passe à `BLOCKED` (au moins une bloquante) ou `READY`. Un problème corrigé devient « résolu » et sort de la liste. Une fois la DSF générée, relancer les contrôles ne change plus l'état.
Erreur : `NO_OPERATIONS_TO_CHECK` (422) si l'exercice n'a aucune opération.

### `GET /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/alerts` : Connecté (UC11)
Paramètre facultatif : `?includeResolved=true` pour voir aussi les alertes corrigées. Réponse : `{ summary: AlertSummary; alerts: Alert[] }` (résultat du dernier contrôle ; vide avant le premier).

## 10. DSF préparatoire (UC12)

```ts
interface DsfLine { accountCode: string; label: string; amount: number }
interface DsfStatement {
  mention: string; // « Document préparatoire, non transmis à l'administration » : à afficher sur chaque écran de DSF
  generatedAt: number;
  identification: { businessName: string; taxpayerNumber: string | null; activityType: string; regime: string | null;
                    startDate: string; endDate: string };
  incomeStatement: { revenue: DsfLine[]; totalRevenue: number; purchases: DsfLine[]; totalPurchases: number;
                     expenses: DsfLine[]; totalExpenses: number; result: number;
                     resultType: "PROFIT" | "LOSS" | "BREAK_EVEN" };
  treasury: { inflow: number; outflow: number; net: number;
              byPaymentMethod: { paymentMethod: PaymentMethod; inflow: number; outflow: number; net: number }[] };
  monthly: { month: string; revenue: number; purchases: number; expenses: number; result: number }[];
  supportingDocuments: { operations: number; withReceipt: number; withoutReceipt: number };
  openWarnings: { code: AlertCode; message: string }[];
}
```

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/dsf` : Connecté
Corps : `{}`. Réponse `201` : `{ fiscalYearStatus: "GENERATED"; statement: DsfStatement }`. L'exercice doit être `READY` (contrôles lancés, aucune alerte bloquante). Les contrôles sont relancés par le serveur avant la génération.
Erreurs (422) : `DSF_NOT_READY` (relancer les contrôles ou rouvrir l'exercice), `BLOCKING_ALERTS_OPEN` (un problème est apparu depuis le dernier contrôle ; l'exercice repasse à `BLOCKED`).

### `GET /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/dsf` : Connecté
Réponse : `{ fiscalYearStatus; statement: DsfStatement }`, telle que générée. Erreur : `DSF_NOT_FOUND` (404).

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/reopen` : Connecté
Corps : `{}`. Réponse : `{ fiscalYearStatus: "IN_PREPARATION" }`. Seulement depuis `GENERATED` ou `EXPORTED` (`REOPEN_NOT_ALLOWED`, 422). Après correction : relancer les contrôles, puis régénérer.

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/close` : Connecté
Corps : `{}`. Réponse : `{ fiscalYearStatus: "CLOSED" }`. Seulement depuis `EXPORTED` (`EXPORT_REQUIRED_BEFORE_CLOSING`, 422). Un exercice clôturé n'accepte plus d'opération.

## 11. Exports PDF et Excel (UC13)

### `POST /v1/businesses/{businessId}/fiscal-years/{fiscalYearId}/dsf/export` : Connecté
Corps : `{ format: "PDF" | "EXCEL" }`. Réponse :
```ts
interface ExportResult {
  fiscalYearStatus: FiscalYearStatus; // "EXPORTED" (ou "CLOSED" si l'exercice est clôturé)
  format: "PDF" | "EXCEL";
  fileName: string;        // ex. "DSF-2026-01-01-2026-12-31.pdf"
  contentType: string;
  downloadUrl: string;     // adresse temporaire : télécharger tout de suite
  expiresInSeconds: number; // 600
}
```
Le fichier est généré par le serveur à partir de la DSF enregistrée (aucun calcul dans l'application) et la mention « Document préparatoire, non transmis à l'administration » figure sur chaque page du PDF et de chaque feuille Excel. Pour l'ouvrir ou le partager : télécharger `downloadUrl` (simple `GET`, sans en-tête `Authorization`) vers un fichier local, puis utiliser le partage du téléphone. Exporter plusieurs fois, dans les deux formats, est permis.
Erreurs : `DSF_NOT_GENERATED` (422 : générer d'abord la DSF ; un exercice rouvert doit être régénéré), `DSF_NOT_FOUND` (404), `INVALID_INPUT` (format inconnu).

## 12. Suppression du compte

### `POST /v1/me/delete` : Connecté
Corps : `{ password: string }`. Réponse : `{ ok: true }`. Supprime **définitivement** le compte, ses entreprises, exercices, opérations, alertes, DSF et tous ses fichiers (justificatifs, exports). Le mot de passe est redemandé et compte comme une tentative de connexion (`INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`). Après la réponse, effacer la session et les données locales. Cette route reste permise à un compte suspendu. Google Play exige aussi une adresse web publique de demande de suppression : à préparer avec la fiche de l'application.

## 13. Synchronisation hors ligne (UC14)

Principe : l'application saisit d'abord en local, puis **envoie** ses changements (`sync`) et **récupère** ceux du serveur (`changes`). Le serveur fait autorité : chaque changement appliqué incrémente `version` ; une opération annulée le reste.

### `POST /v1/businesses/{businessId}/sync` : Connecté
Corps : `{ mutations: SyncMutation[] }` (1 à 100, appliquées **dans l'ordre**).
```ts
type SyncMutation =
  | { kind: "CREATE"; fiscalYearId: string; operationId: string; mutationId?: string; operation: OperationInput }
  | { kind: "UPDATE"; operationId: string; mutationId?: string; operation: OperationInput }
  | { kind: "CANCEL"; operationId: string; mutationId?: string; reason?: string | null };

type SyncOutcome =
  | { index: number; operationId: string; status: "APPLIED"; operation: Operation; fiscalYearStatus: FiscalYearStatus }
  | { index: number; operationId: string; status: "REJECTED";
      error: { code: string; message: string; field?: string };
      operation: Operation | null }; // copie du serveur : l'application remplace sa copie locale
```
Réponse `200` : `{ results: SyncOutcome[] }` (même ordre que l'envoi). Un changement refusé ne bloque pas les suivants.
**Rejouer le même lot est sans danger** : une création déjà reçue renvoie l'opération existante ; une modification dont le `mutationId` est déjà appliqué ne change rien. Pour les modifier, donnez un `mutationId` unique à chaque UPDATE/CANCEL.
Erreurs du lot entier : `BUSINESS_NOT_FOUND` (404), `VALIDATION` (400, lot vide, > 100 changements ou forme invalide). Erreurs par changement : celles des sections 5 (`OPERATION_CANCELLED`, `OPERATION_NOT_FOUND`, `FISCAL_YEAR_CLOSED`, `DATE_OUTSIDE_FISCAL_YEAR`, etc.).

### `GET /v1/businesses/{businessId}/changes?cursor=&limit=` : Connecté
Paramètres : `cursor` (chaîne opaque reçue précédemment ; absent = depuis le début), `limit` (1 à 200, défaut 100).
Réponse : `{ operations: Operation[]; cursor: string | null; hasMore: boolean; serverTime: number }`.
Les opérations sont triées par date de modification ; une opération modifiée réapparaît avec sa nouvelle `version`. Boucle conseillée : appeler tant que `hasMore` vaut `true` en renvoyant le dernier `cursor`, et le conserver pour la prochaine synchronisation (inchangé s'il n'y a rien de nouveau).
Erreur : `INVALID_CURSOR` (400).

### Conflits : règle appliquée
Le dernier changement reçu par le serveur gagne, sauf pour une opération annulée (elle reste annulée : `OPERATION_CANCELLED` + copie du serveur). Les catégories et entreprises ne passent pas par `sync` : utilisez leurs routes habituelles.

## 14. Paiement Mobile Money avec Campay (UC16) : DÉMONSTRATION, faux argent

Décision D53 ; feuille de route `docs/FEUILLE_DE_ROUTE_CAMPAY.md`. **Environnement `demo.campay.net` uniquement : aucun argent réel.** Les routes répondent `404 PAYMENTS_DISABLED` tant que le serveur n'a pas `PAYMENTS_ENABLED=true`.

**Principe** : sur une vente, le commerçant saisit le numéro du client. Le client reçoit une demande sur son téléphone et confirme avec son code secret. L'application interroge ensuite le statut jusqu'au résultat. En cas de succès, **le serveur crédite lui-même la vente** (`amountReceived`, `onlinePaid`, `paymentMethod`, `paymentReference`) et la vente remonte par `/changes`.

**Règle importante** : une vente enregistrée **sans** `amountReceived` est considérée comme encaissée en totalité ; il n'y a donc rien à demander (`NOTHING_TO_COLLECT`). Pour demander un paiement, enregistrez la vente avec `amountReceived: 0` (vente à crédit) ou un montant partiel : le montant demandé est toujours `amount − amountReceived`.

### 14.1 Configuration : `GET /v1/payments/config`
Réponse : `{ enabled: boolean }` ou, si activé : `{ enabled: true, provider: "CAMPAY", demo: boolean, currency: "XAF" }`. À lire au démarrage de l'écran de vente ; afficher un bandeau « DÉMO – faux argent » quand `demo` est vrai.

### 14.2 Demander le paiement : `POST /v1/businesses/{businessId}/operations/{operationId}/payment-request`
Corps : `{ requestId: string, payerPhone: string }` — `requestId` : 8 à 64 caractères `A-Z a-z 0-9 _ -` (un UUID) choisi par l'application ; le rejouer renvoie la même demande sans envoyer un second message. `payerPhone` : numéro camerounais (`677777777`, `+237677777777`…).
Réponse `201` : `{ paymentRequest: PaymentRequest, operation: Operation }`.

```ts
interface PaymentRequest {
  id: string; operationId: string; payerPhone: string; // "+237…"
  amount: number; currency: "XAF";
  operator: "MTN" | "ORANGE" | null;
  status: "PENDING" | "SUCCESSFUL" | "FAILED";
  reason: string | null;            // raison de l'échec ou « SALE_NOT_ACTIVE » / « AMOUNT_MISMATCH »
  providerReference: string | null; createdAt: number; modifiedAt: number;
}
```

| Code | HTTP | Cas |
|---|---|---|
| `PAYMENTS_DISABLED` | 404 | paiements non activés sur le serveur |
| `OPERATION_NOT_FOUND` | 404 | vente inconnue (ou d'un autre compte) |
| `OPERATION_NOT_PAYABLE` | 422 | ce n'est pas une vente, ou elle est annulée |
| `NOTHING_TO_COLLECT` | 422 | vente déjà encaissée en totalité |
| `FISCAL_YEAR_CLOSED` | 422 | exercice clôturé |
| `PAYMENT_ALREADY_PENDING` | 409 | une demande est déjà en attente (`requestId` de celle-ci dans la réponse) : l'interroger |
| `INVALID_PHONE` / `INVALID_PAYER_PHONE` | 400 | numéro incorrect (par le serveur / refusé par Campay) |
| `UNSUPPORTED_OPERATOR` | 400 | autre opérateur que MTN ou Orange |
| `INVALID_ID` | 400 | `requestId` incorrect ou déjà utilisé pour une autre vente |
| `PAYMENT_PROVIDER_UNAVAILABLE` | 502 | Campay ne répond pas : réessayer plus tard avec un nouveau `requestId` |

### 14.3 Suivre le paiement : `GET /v1/businesses/{businessId}/operations/{operationId}/payment-request`
Réponse : `{ paymentRequest: PaymentRequest | null, operation: Operation }`. Tant que le statut est `PENDING`, **le serveur relit la transaction chez Campay** à chaque appel. Interrogez toutes les 3 secondes pendant 90 secondes au plus, puis affichez « toujours en attente, vérifiez plus tard » (la demande reste `PENDING` ; rouvrir l'écran la relit). Un échec (`FAILED`) ne modifie pas la vente ; une nouvelle demande est alors possible.

### 14.4 Rappel de Campay (pas pour l'application) : `POST|GET /v1/payments/campay/callback?k=<secret>`
Appelé par Campay, jamais par l'application. Le contenu n'est jamais cru : le serveur relit la transaction chez Campay. Réponse toujours vide (200), ou 404 si le secret est faux. Il accélère la prise en compte du paiement ; **la source de vérité reste la lecture à la demande**, car Campay n'envoie pas de nouveau rappel et Render peut dormir.

### 14.5 Champs ajoutés aux ventes
`onlinePaid?: number` (part encaissée en ligne) et `paymentReference?: string | null` (référence de l'opérateur). Une modification de la vente ne peut pas faire descendre le montant encaissé sous `onlinePaid` : erreur `422 AMOUNT_BELOW_ONLINE_PAYMENTS`.

### 14.6 Numéros de test Campay (démo)
MTN `677777777` (en attente puis **réussi**), `677777770` (en attente puis échec) ; Orange `699999999` (réussi), `699999990` (échec).
