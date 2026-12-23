# Feuille de route : paiement Mobile Money avec Campay

Demandée le 20/12/2026. Décision : D53 (`DECISIONS.md`). **Aucun code n'est écrit** : ce document fixe le périmètre, les étapes et les points à trancher.
Sources lues le 20/12/2026 : documentation Postman de Campay (collection publique) et le SDK Go non officiel `campay-go-sdk` (adresses de base). **Non vérifié** : frais, conditions de passage en production, délai de validation du compte, adresse de production exacte (le SDK indique `https://www.campay.net`).

## 1. Ce que Campay apporte (faits lus dans la documentation)

| Sujet | Fait |
|---|---|
| Opérateurs | MTN et Orange Money (les deux, sans compte séparé) |
| Devise | **XAF**, montant entier : identique à nos montants en FCFA entiers |
| Environnement d'essai | `https://demo.campay.net`, compte et application créés sur ce site, numéros de test : MTN `237677777777` (en attente puis réussi) et `237677777770` (en attente puis échec) ; Orange `237699999999` (réussi) et `237699999990` (échec) |
| Authentification | jeton permanent (clé de l'application) ou jeton temporaire `POST /api/token/` (`username`, `password`, valable 3600 s) ; en-tête `Authorization: Token <jeton>` |
| Demander un paiement | `POST /api/collect/` : `amount` (texte entier), `currency`, `from` (téléphone avec 237), `description`, `external_reference` → `reference` (UUID), `ussd_code`, `operator` ; le client confirme avec son code secret sur son téléphone |
| Lire un paiement | `GET /api/transaction/{reference}/` → `status` : `PENDING`, `SUCCESSFUL`, `FAILED` ; `operator`, `operator_reference`, `reason`, `external_reference`, `app_amount` |
| Rappel (webhook) | URL réglée sur l'application, GET ou POST, envoyé à la réussite ou à l'échec, **jamais renvoyé automatiquement** ; champ `signature` = JWT HS256 signé avec la clé de webhook de l'application |
| Erreurs | `ER101` numéro invalide, `ER102` opérateur non pris en charge, `ER201` montant invalide, `ER301` solde insuffisant (retrait) |
| Autres services (hors périmètre) | retrait, paiement en masse, lien de paiement (carte), solde, historique, nom du titulaire d'un numéro |

> **Contrainte de coût confirmée le 20/12/2026 : aucune dépense.** Tout reste gratuit : Campay démo, Render gratuit, Supabase gratuit. Aucun compte Campay de production, aucun argent réel, aucun abonnement.

## 2. Décision structurante : où va l'argent ?

Avec Campay, un paiement encaissé arrive **dans le solde de l'application Campay** (celle de la plateforme), pas sur le téléphone du commerçant. Pour que le commerçant reçoive son argent, la plateforme devrait ensuite le lui **retirer vers son numéro** : elle deviendrait un intermédiaire qui détient l'argent d'autrui (obligations de vérification d'identité, de comptabilité, de responsabilité). C'est un autre projet qu'un devoir de L3.

**Choix par défaut (D53)** : intégration **en environnement de démonstration** `demo.campay.net`, comme D43 pour MTN : de la vraie API Campay, des numéros de test, **aucun argent réel**. Chaque réponse porte `demo: true`, l'application affiche « DÉMO ». Le passage en production n'est pas prévu ; il ne se ferait qu'avec un compte Campay validé et une décision explicite de l'utilisateur sur le circuit de l'argent. D43 (démo MTN directe, abandonnée) est remplacée par D53 : mêmes principes, un seul fournisseur qui couvre MTN et Orange.

## 3. Périmètre

**Dans le périmètre** : sur une vente active d'un exercice non clôturé, « Demander le paiement » ; suivi du statut ; en cas de succès, la vente est mise à jour (montant reçu, mode de paiement `MTN_MOMO` ou `ORANGE_MONEY` d'après l'opérateur renvoyé, référence de transaction) ; historique des demandes visible plus tard dans l'admin.

**Hors périmètre** : retrait vers le commerçant, paiement en masse, lien de paiement par carte, remboursement, abonnement payant de l'application elle-même (un paiement numérique intégré à l'application pourrait relever de Google Play Billing : à ne pas toucher), compte Campay par commerçant.

## 4. Conception

- **Domaine** : entité `PaymentRequest` (statuts `PENDING`, `SUCCESSFUL`, `FAILED`) ; règles : vente active, exercice non clôturé, **une seule demande en cours par vente**, montant = reste à encaisser (`amount − amountReceived`, supérieur à 0), numéro payeur valide (MTN ou Orange, préfixe 237).
- **Application** : port `PaymentProvider` (demander, lire) défini sans connaître Campay ; cas d'utilisation `RequestPayment`, `GetPaymentStatus`, `HandlePaymentCallback`.
- **Infrastructure** : adaptateur `CampayPaymentProvider` (jeton mis en cache et renouvelé avant expiration, conversion des statuts et des erreurs `ER…` vers nos codes, délai maximal de 15 s par appel), dépôt PostgreSQL, migration **`0006_payment_requests.sql`** (la 0005 est prise par l'admin) : table `payment_requests` (propriétaire, entreprise, opération, identifiant fourni par le client, référence Campay, statut, opérateur, montant, téléphone payeur, raison, horodatages), index sur la référence Campay et sur l'opération, **index unique partiel : une seule demande `PENDING` par opération**, RLS activée sans politique.
- **Référence externe** : l'identifiant de notre demande (UUID) est envoyé comme `external_reference` : on retrouve toujours la demande depuis Campay.
- **Succès appliqué une seule fois** : la transition `PENDING → SUCCESSFUL` et la mise à jour de la vente se font dans **une seule transaction avec verrou de ligne** ; rejouer la lecture ou recevoir deux rappels ne double jamais l'encaissement. La vente change de version et de `modifiedAt` : le téléphone la récupère par `/changes`. L'exercice repasse à `IN_PREPARATION` comme pour toute modification.
- **Pourquoi les deux circuits de statut** : le serveur Render gratuit s'endort et Campay **ne renvoie pas** un rappel manqué. Donc : (1) la **lecture à la demande** (`GET payment-request`) relit chez Campay tant que le statut est `PENDING` : c'est la source de vérité ; (2) le **rappel** (`POST /v1/payments/campay/callback`, route publique) ne sert qu'à accélérer : on **ne fait jamais confiance à son contenu**, on vérifie la signature JWT (HS256, `node:crypto`, sans dépendance) puis on **relit la transaction chez Campay** avant de rien écrire. Le rappel contient en plus un secret dans l'URL pour écarter le bruit.
- **Idempotence** : l'application envoie un `requestId` ; le rejouer renvoie la même demande.
- **Sécurité** : jeton, mot de passe et clé de webhook uniquement dans les variables d'environnement du serveur ; le téléphone payeur est une donnée personnelle (journal sans numéro complet) ; limite de débit sur la route de demande ; propriétaire vérifié à chaque requête ; interrupteur `PAYMENTS_ENABLED` faux par défaut (`404 PAYMENTS_DISABLED`).

## 5. Contrat prévu (à confirmer à l'étape 1)

- `GET /v1/payments/config` → `{ enabled; provider: "CAMPAY"; environment: "demo" | "live"; currency: "XAF"; demo: boolean }`
- `POST /v1/businesses/{id}/operations/{op}/payment-request` corps `{ requestId: string; payerPhone: string }` → `201 { paymentRequest }`
- `GET /v1/businesses/{id}/operations/{op}/payment-request` → `{ paymentRequest | null; operation }` (relit le statut tant que `PENDING`)
- `POST /v1/payments/campay/callback?k=<secret>` : appelée par Campay, pas par l'application ; répond toujours 200 vide.
- `PaymentRequest` : `{ id; operationId; payerPhone; amount; currency: "XAF"; operator: "MTN" | "ORANGE" | null; status; reason: string | null; providerReference: string | null; demo: boolean; createdAt; modifiedAt }`
- Erreurs : `PAYMENTS_DISABLED` (404), `PAYMENT_ALREADY_PENDING` (409), `OPERATION_NOT_PAYABLE` (422), `NOTHING_TO_COLLECT` (422), `INVALID_PAYER_PHONE` (400), `PAYMENT_PROVIDER_UNAVAILABLE` (502).

Variables serveur : `PAYMENTS_ENABLED`, `CAMPAY_BASE_URL` (`https://demo.campay.net`), `CAMPAY_USERNAME`, `CAMPAY_PASSWORD`, `CAMPAY_WEBHOOK_KEY`, `CAMPAY_CALLBACK_SECRET`.

## 6. Calendrier (dates du 20/12 au 04/01)

| Étape | Qui | Dates | Contenu |
|---|---|---|---|
| 0 | **Vous** (30 min) | 20–21/12 | Créer le compte sur `demo.campay.net`, une application, noter `username`/`password` de l'API et la **clé de webhook**. **Ne rien coller dans le chat.** Me dire si le test fermé Google Play a démarré. |
| 1 | Moi | 21–22/12 | Domaine, ports, adaptateur Campay, migration 0006, API, rappel signé, scripts `npm run campay:check`, tests Jest (adaptateur avec faux `fetch`, jamais dans le code d'exécution), section « paiement » de `npm run smoke`, documentation, **zip Checkpoint 9** |
| 2 | **Vous** (45 min) | 22–23/12 | Copier le zip, `npm run migrate` (applique 0005 admin **et** 0006), renseigner `.env` et Render, `campay:check`, `smoke`, **`smoke:admin` (toujours à vérifier)**. Me renvoyer les résultats. |
| 3 | Moi | 23/12 | Corrections d'après vos résultats, zip Checkpoint 10 |
| 4 | **Vous** | 23–26/12 | Écran React Native « Demander le paiement » (voir `docs/GUIDE_FRONTEND.md`, section ajoutée à l'étape 1) |
| Reprise admin | Moi | 24/12 → 02/01 | Admin étape B, C, D allégée, E ; le paiement s'y ajoute en consultation (demandes de paiement, alertes) |
| Phases 5 à 7 | Moi + vous | jusqu'au 02/01 | Sécurité, TLS (D37), `npm audit`, `Final.zip` |

**Ligne de coupure** : si l'étape 2 n'est pas validée le 24/12 au soir, les paiements restent désactivés (`PAYMENTS_ENABLED=false`) et ne bloquent rien. L'admin ne dépend pas de Campay.

## 7. Risques

- **Calendrier** : le paiement s'ajoute au test fermé Google Play, à l'intégration React Native et à l'admin : le chemin le plus court est de **regrouper vos vérifications** (une migration, un `smoke` complet).
- **Documentation Campay incomplète** : l'adresse de production, les frais et le passage en production ne sont pas confirmés ; je n'invente rien. L'étape 1 se limite à ce qui est documenté.
- **Disponibilité de `demo.campay.net`** : service externe tiers ; `PAYMENT_PROVIDER_UNAVAILABLE` le signale proprement ; le test final de la soutenance doit être répété la veille.
- **Rappel perdu pendant le sommeil de Render** : couvert par la lecture à la demande.
- **Google Play** : le formulaire « sécurité des données » et la politique de confidentialité devront mentionner le numéro de téléphone du payeur ; à vérifier au moment de la publication.
- **Frais Campay** : en démo sans effet ; en production, ils réduiraient le net reçu (`app_amount`) : non modélisés.

## 8. Questions (valeur par défaut si vous ne répondez pas)

1. **Démo uniquement ? — CONFIRMÉ par l'utilisateur le 20/12/2026 : sandbox et comptes de test, aucune dépense.** (D53). Un passage en production exigerait un compte Campay validé et un circuit de l'argent décidé par vous.
2. Les ventes uniquement ? Par défaut oui (les achats et dépenses sont des sorties d'argent : retrait, hors périmètre).
3. Remplir `paymentMethod` d'après l'opérateur renvoyé par Campay (MTN → `MTN_MOMO`, Orange → `ORANGE_MONEY`) ? Par défaut oui.
4. Autoriser un paiement partiel (reste à encaisser) ? Par défaut oui : le montant demandé est toujours `amount − amountReceived`. **Précision découverte en codant** : une vente sans `amountReceived` est déjà comptée comme encaissée en totalité (règle du cahier, inchangée) ; pour demander un paiement, l'application enregistre la vente avec `amountReceived: 0`.

## 9. État d'avancement (20/12/2026)
Étape 1 **codée et testée en local** (411 tests, dépôts PostgreSQL vérifiés sur PostgreSQL 16). **Non vérifiée** contre le vrai `demo.campay.net` : à faire à l'étape 2 (`npm run campay:check`, `npm run smoke`). Les formats exacts des erreurs et du rappel de Campay ne sont pas documentés : l'adaptateur les reconnaît de façon tolérante, à confirmer avec les vraies réponses.
