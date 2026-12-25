# Journal des changements du contrat d'API

À lire pour savoir **ce qui a changé** depuis votre dernière lecture. Chaque ligne : date, effet pour l'application mobile, document à relire. Tout changement du contrat y est noté (exigence du projet). Un changement « compatible » n'oblige à rien ; « à traiter » demande une action dans l'application.

## 23–24/12/2026 : compte suspendu
- **À traiter** : nouveau code d'erreur `ACCOUNT_SUSPENDED` (HTTP **403**), à la connexion **et** sur toute route connectée (sauf `POST /v1/auth/logout` et `POST /v1/me/delete`). Vider la session locale, afficher « Compte suspendu, contactez le support », ne pas réessayer. Juste après une suspension, un ancien jeton peut d'abord recevoir `401` ; le renouvellement échoue ; la reconnexion donne alors le `403`. → `GUIDE_FRONTEND.md` §6, `API.md` §3.
- **Compatible** : en-tête facultatif `X-App-Version` à la connexion (ex. `1.0.3`).
- **Précision** : `ACCOUNT_LOCKED` répond HTTP **429** (jamais 423), avec `retryAfterSeconds` ; un verrou posé par un administrateur dure 24 h.
- **Documentation** : `API.md` indique désormais que le code d'erreur est dans `error.code` (et non `details.code`) ; les statuts HTTP 403 et 502 sont ajoutés au tableau ; `EXEMPLES_API.md` ajouté.

## 20–21/12/2026 : paiement Mobile Money (démonstration)
- **Compatible** : routes `GET /v1/payments/config`, `POST` et `GET …/operations/{operationId}/payment-request` ; champs ajoutés aux ventes (`onlinePaid`, `paymentReference`) ; nouveaux codes d'erreur de paiement (`API.md` §14). Désactivé tant que le serveur n'a pas `PAYMENTS_ENABLED=true` : `GET /v1/payments/config` répond alors `{ enabled: false }`.
- **Précision** : une vente enregistrée sans `amountReceived` est considérée comme encaissée en totalité ; pour demander un paiement, enregistrer la vente avec `amountReceived: 0` ou un montant partiel.

## 17–19/12/2026 et avant
- Contrat initial de l'application (accès, entreprises, exercices, opérations, justificatifs, tableau de bord, catégories, contrôles, DSF, exports, synchronisation, suppression du compte). Aucun changement incompatible depuis.
- Le portail d'administration (`/v1/admin`) a son propre contrat, séparé : `API_ADMIN.md`. Il n'affecte pas l'application mobile.
