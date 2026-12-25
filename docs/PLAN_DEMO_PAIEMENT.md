> **Remplacé le 20/12/2026 par `docs/FEUILLE_DE_ROUTE_CAMPAY.md` (D53).**
>
> **ABANDONNÉ le 17/12/2026** : l'utilisateur renonce à la démo MTN MoMo et aux SMS pour le moment (voir D43). Ce plan est conservé pour mémoire ; aucun code n'a été écrit.

# Plan de route : démo « Demander le paiement » (MTN MoMo, sandbox)

Décidé avec l'utilisateur le 15/12/2026. **C'est une démonstration** : sandbox MTN, devise EUR, faux argent, aucun encaissement réel. Elle n'est pas dans le cahier de conception ; l'écart est consigné dans `DECISIONS.md` (D43).

## 1. Objectif et périmètre

Sur une **vente**, le commerçant saisit le numéro du client et appuie sur « Demander le paiement MTN MoMo ». Le serveur envoie la demande à MTN, suit son statut, et si elle réussit, enregistre l'encaissement dans la vente (montant reçu, mode MTN_MOMO, référence de transaction).

Hors périmètre : Orange Money, remboursements, décaissements, production MTN, un compte marchand par commerçant.

## 2. Décisions par défaut (modifiables avant l'étape 1)

| Sujet | Choix | Raison |
|---|---|---|
| Suivi du statut | **Lecture à la demande** (l'application interroge, le serveur relit chez MTN tant que c'est `PENDING`). Pas de callback. | Le callback n'est envoyé qu'une fois, sans nouvelle tentative ; il oblige à exposer une route publique non authentifiée. Plus simple et plus sûr. |
| Opérations concernées | Ventes actives d'un exercice non clôturé | Le paiement encaisse une vente. |
| Une demande à la fois | Une seule demande `PENDING` par vente | Évite le double paiement. |
| Idempotence | L'application envoie un `requestId` (UUID) ; le rejouer renvoie la même demande | Même principe que `operationId`. |
| Effet d'un succès | La vente reçoit `amountReceived` (+ montant payé), `paymentMethod = MTN_MOMO`, `paymentReference` = identifiant de transaction MTN | Les totaux et la trésorerie se mettent à jour ; l'exercice repasse à `IN_PREPARATION` comme pour toute modification. |
| Interrupteur | `PAYMENTS_DEMO_ENABLED=true/false` (faux par défaut). Désactivé : `404 PAYMENTS_DISABLED`. | Aucun faux paiement en production réelle sans activation volontaire. |
| Transparence | Chaque réponse porte `demo: true` ; l'application affiche « DÉMO – faux argent (EUR) » | Règle « pas de donnée simulée » : la démo est étiquetée, jamais déguisée. |
| Montant | Le montant en FCFA est envoyé tel quel avec la devise `EUR` du sandbox | Le sandbox n'accepte que l'EUR ; sans conséquence réelle. |
| Secrets | Variables d'environnement serveur uniquement | Jamais dans l'application, ni dans Git, ni dans un zip. |

## 3. Étapes

### Étape 0 : vous (15/12, 15 min)
1. Sur `momodeveloper.mtn.com`, abonnez-vous au produit **Collection** et notez où se trouve la clé d'abonnement primaire (profil). **Ne la collez pas dans le chat.**
2. Envoyez-moi le texte des pages de la documentation MTN : « Use Cases » > **Request To Pay** (en-têtes, corps, réponses, statuts) et « Getting Started » (adresse de base du sandbox, chemin du jeton). Je ne l'ai pas lue en entier : je ne dois pas deviner ces détails.

### Étape 1 : moi (15–16/12) → zip « Checkpoint 8 »
- **Domaine** : entité `PaymentRequest` (statuts `PENDING`, `SUCCESSFUL`, `FAILED`, `EXPIRED`), règles (vente active, une seule demande en cours, exercice non clôturé), cas d'utilisation `RequestPayment` et `GetPaymentStatus`.
- **Port** `PaymentProvider` (demande, lecture du statut) défini côté application ; adaptateur `MtnCollectionProvider` côté infrastructure (jeton OAuth mis en cache, en-têtes, mapping des statuts et des erreurs MTN vers nos codes).
- **Base de données** : migration `0005_payment_requests.sql` (table, clé composite propriétaire/entreprise, index, RLS activée sans politique).
- **Champ** `paymentReference` (optionnel) sur les opérations, compatible avec l'existant.
- **API** : `GET /v1/payments/config`, `POST …/operations/{op}/payment-request`, `GET …/operations/{op}/payment-request` (voir section 5).
- **Outils** : `npm run momo:provision` (crée l'API User et l'API Key du sandbox, affiche les valeurs à mettre dans `.env`) et `npm run momo:check` (jeton + une demande de test).
- **Tests Jest** : règles du domaine, cas d'utilisation avec un faux fournisseur, routes HTTP, adaptateur avec un faux `fetch` (les doubles de test n'existent qu'en test, jamais en exécution réelle). `npm run smoke` gagne une section « paiement démo » quand l'interrupteur est actif.
- **Documentation** : `API.md`, `GUIDE_FRONTEND.md` (écran de paiement), `README.md` (variables), `.env.example`, `DECISIONS.md` (D43), `PROGRESSION.md`.

### Étape 2 : vous (16/12, 30 min)
1. Copier le zip sur votre projet, `npm install` seulement si `package.json` a changé, `npm run migrate`.
2. `npm run momo:provision`, puis recopier les valeurs affichées dans `api\.env` (jamais dans le chat) avec `PAYMENTS_DEMO_ENABLED=true`.
3. `npm run momo:check`, puis `npm run dev` et `npm run smoke`. Envoyez-moi les résultats.
4. Sur Render : ajouter les mêmes variables, redéployer, relancer `smoke` avec `API_URL`.

### Étape 3 : moi (16–17/12)
Corrections d'après vos résultats réels, mise à jour des documents, zip « Checkpoint 9 ».

### Étape 4 : vous (18–19/12), dans l'intégration React Native
Écran « Demander le paiement » : numéro du client, bouton, indicateur d'attente, interrogation toutes les 3 s pendant 90 s, affichage du résultat, bandeau « DÉMO ».

## 4. Variables d'environnement prévues (serveur uniquement)

| Variable | Rôle |
|---|---|
| `PAYMENTS_DEMO_ENABLED` | `true` pour activer la démo (défaut `false`) |
| `MTN_BASE_URL` | Adresse de base de l'API MTN (sandbox) |
| `MTN_COLLECTION_SUBSCRIPTION_KEY` | Clé d'abonnement du produit Collection |
| `MTN_API_USER`, `MTN_API_KEY` | Créés par `npm run momo:provision` |
| `MTN_TARGET_ENVIRONMENT` | `sandbox` |
| `MTN_CURRENCY` | `EUR` (sandbox) |

## 5. Contrat prévu (à confirmer à l'étape 1)

- `GET /v1/payments/config` → `{ enabled: boolean; provider: "MTN_MOMO"; environment: "sandbox"; currency: "EUR"; demo: true }`
- `POST /v1/businesses/{id}/operations/{op}/payment-request` corps `{ requestId: string; payerPhone: string }` → `201 { paymentRequest: PaymentRequest }`
- `GET /v1/businesses/{id}/operations/{op}/payment-request` → `{ paymentRequest: PaymentRequest | null; operation: Operation }` (relit le statut chez MTN tant qu'il est `PENDING`)
- `PaymentRequest` : `{ id; operationId; payerPhone; amount; currency; status; reason: string | null; providerReference: string | null; demo: true; createdAt; modifiedAt }`
- Erreurs prévues : `PAYMENTS_DISABLED`, `PAYMENT_ALREADY_PENDING`, `OPERATION_NOT_PAYABLE`, `INVALID_PAYER_PHONE`, `PAYMENT_PROVIDER_UNAVAILABLE` (502).

## 6. Numéros de test MTN (sandbox, devise EUR)

Tout numéro inconnu réussit. Pour provoquer un résultat précis (demande de paiement) : `46733123450` échec, `46733123451` refusé, `46733123452` expiré, `46733123453` en cours, `46733123454` retardé.

## 7. Risques

- **Calendrier** : ceci s'ajoute à l'intégration React Native et au test fermé Google Play (début avant le 20/12). **Ligne de coupure** : si l'étape 2 n'est pas validée le 17/12 au soir, la démo est gelée désactivée et ne bloque rien (interrupteur à `false`).
- **Documentation MTN** : le détail exact des en-têtes et des corps vient de l'étape 0 ; sans lui, risque de corrections.
- **Disponibilité du sandbox MTN** : service externe, pannes possibles ; l'erreur `PAYMENT_PROVIDER_UNAVAILABLE` le signale proprement.
- **Sécurité** : les clés MTN restent côté serveur ; `payerPhone` validé ; limitation de débit sur la route ; propriétaire vérifié à chaque requête.
