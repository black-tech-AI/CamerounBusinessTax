# PROGRESSION : Cameroun Business Tax (backend)

Dernière mise à jour : 12/12/2026. Échéance : présentation du 4 au 8 janvier 2027 (calendrier : `docs/FEUILLE_DE_ROUTE.md`).

## Objectif
API REST Node.js 22 + TypeScript + Express (hébergement gratuit) avec Supabase (PostgreSQL, Auth, Storage), pour l'application React Native développée séparément. Clean Architecture, aucune donnée simulée en production. Documentation en français, code en anglais, commandes Windows CMD.

## Changement de plateforme (12/12/2026)
Firebase abandonné (plan Blaze impossible sans carte). Voir `DECISIONS.md` D31 à D37. Les anciennes entrées D01 à D25 qui parlent de Firebase sont remplacées par D31 à D36 ; l'archive `CamerounBusinessTax_Phase4_Implementation_Checkpoint1_INCOMPLETE.zip` contient l'ancien état Firebase.

## Phases (prompt maître)
| Phase | État |
|---|---|
| 1 Analyse | Terminée (`docs/ANALYSE.md`, écrit pour Firebase : le modèle de données est remplacé par `supabase/migrations/0001_init.sql`) |
| 2 Architecture | Refaite pour Express + Supabase (README §2, D34 à D36, `docs/API.md`) |
| 3 Initialisation | Terminée côté code (TS, Express, Jest, ESLint, Prettier, migration, `render.yaml`) ; **projets Supabase et Render non créés** |
| 4 Implémentation | **En cours** : UC1 à UC13, UC15 et suppression de compte en REST ; UC14 (synchronisation) codée au checkpoint 5 |
| 5, 6, 7 | À faire |

## Fait et vérifié (tests unitaires, sans réseau)
- Domaine et application inchangés, sauf l'authentification (code de récupération, `RefreshSession`, `RequestReceiptUpload`).
- Couche Express : 24 routes sous `/v1`, jetons Supabase vérifiés par `getUser`, erreurs uniformes, limite de débit sur `/v1/auth/*`, `helmet`, corps limité à 100 ko.
- UC10/UC11 (contrôles et alertes) : `POST .../checks`, `GET .../alerts`, migration `0002_alerts.sql`.
- UC12 (DSF, réouverture, clôture) : migration `0003_dsf.sql`. UC13 (exports PDF et Excel côté serveur, vérifiés visuellement pour le PDF). Suppression de compte `POST /v1/me/delete`. **Appliquer les 3 migrations avec `npm run migrate`.**
- Adaptateurs écrits : PostgreSQL (`infrastructure/postgres`), Supabase Auth et Storage (`infrastructure/supabase`).
- Schéma SQL avec RLS et buckets privés : `supabase/migrations/0001_init.sql`, script `api/scripts/migrate.js`.

## Tests (dernière exécution, 12/12/2026)
`format:check` OK, `tsc --noEmit` OK, `eslint` OK, `npm run build` OK, `jest --selectProjects unit` : **14 suites, 339 tests réussis** (dont HTTP avec Supertest, générateurs PDF/Excel réels, doublures en mémoire pour le reste).

## NON vérifié (aucun test réel n'a eu lieu)
- Les adaptateurs PostgreSQL, Supabase Auth et Storage n'ont jamais tourné contre un vrai projet Supabase (pas d'accès réseau vers Supabase depuis l'environnement de l'assistant). Hypothèses à tester en premier : (1) `createUser({ phone, password, phone_confirm: true })` puis `signInWithPassword({ phone, password })` fonctionnent sans fournisseur de SMS ; (2) `auth.users.phone` est stocké sans `+` ; (3) liste de fichiers du Storage (`describe`) renvoie `metadata.mimetype` et `size` ; (4) l'URL signée d'envoi accepte un `PUT` avec `Authorization: Bearer <token>`.
- Déploiement Render, réveil du service, connexion via le pooler.
- Envoi et lien de téléchargement des exports dans Supabase Storage (bucket `exports`) ; suppression récursive des dossiers de fichiers.
- `npm run migrate` sur un vrai projet.

## À faire (ordre)
1. **Vous** : créer le projet Supabase (+ un second pour les tests) et le compte Render ; remplir `api\.env` ; `npm run migrate` ; lancer `npm run dev` et tester `register`/`login` (README §5 et §7). Me communiquer le résultat ou l'erreur exacte.
2. Corriger les adaptateurs selon ce test réel ; écrire `test/integration` (Supabase de test).
3. Déployer sur Render ; test sur le service déployé. Préparer la page web publique de demande de suppression (Google Play).
4. ~~UC14 synchronisation~~ : codée et testée en mémoire (voir Checkpoint 5), **non testée sur le vrai Supabase**.
5. Revue sécurité (D37), coûts, performances ; documentation finale ; `CamerounBusinessTax_Final.zip`.

## Risques
- **Google Play** : test fermé de 12 testeurs pendant 14 jours avant la production (compte personnel récent) : démarrer au plus tard le 20/12/2026 ; délai d'examen de Google non vérifié.
- Service gratuit qui s'endort (environ 1 minute de réveil).
- Perte du mot de passe et du code de récupération = compte perdu (à signaler dans l'application).

## Fichiers principaux
`api/src/{domain,application,infrastructure,interface}`, `api/test`, `api/scripts/migrate.js`, `supabase/migrations/0001_init.sql`, `render.yaml`, `.env.example`, `README.md`, `DECISIONS.md`, `docs/{API,ANALYSE,FEUILLE_DE_ROUTE}.md`.

## Dernière étape vérifiée
Contrôles, DSF, exports et suppression de compte avec 330 tests verts. Archive : `CamerounBusinessTax_Phase4_Implementation_Checkpoint3_INCOMPLETE.zip`.

## Reprendre
```cmd
cd CamerounBusinessTax\api
npm install
npm run typecheck && npm run lint && npm test
```
Lire `README.md`, ce fichier et `DECISIONS.md`. Continuer par l'étape 1 ci-dessus (test réel avec Supabase) avant toute nouvelle fonctionnalité.


## Checkpoint 4 (13/12/2026)
- Premier test réel : `phone_provider_disabled` → passage à l'identifiant technique (D41). Inscription rendue réparable. Script `npm run check:supabase` ajouté.
- 331 tests verts, typecheck/lint OK. **Non vérifié** : adaptateurs contre un vrai Supabase (à confirmer par l'utilisateur avec `npm run check:supabase`).
- Prochaine étape : l'utilisateur supprime son compte de test (Authentication > Users), relance `npm run dev`, teste inscription/connexion ; puis stockage, migrations, UC14.
- Archive : `CamerounBusinessTax_Phase4_Implementation_Checkpoint4_INCOMPLETE.zip`.

## Checkpoint 5 (13/12/2026)
- Authentification confirmée fonctionnelle par l'utilisateur sur Supabase réel (health, register, login, reset, logout).
- UC14 : `POST /v1/businesses/{id}/sync` (lot de CREATE/UPDATE/CANCEL, résultats par changement) et `GET /v1/businesses/{id}/changes` (curseur `(modifiedAt, id)`). Migration `0004_sync_index.sql` à appliquer avec `npm run migrate`. Contrat dans `docs/API.md` §13.
- 339 tests verts, typecheck/lint/build OK. **Non vérifié** : requête SQL `listChangedSince` et migration 0004 sur Supabase réel.
- Prochaine étape : l'utilisateur lance `npm run migrate`, teste sync/changes, puis stockage (justificatifs, exports) ; ensuite tests d'intégration et Render.

## Checkpoint 6 (14/12/2026)
- Utilisateur : sync et changes testés sur Supabase réel, tout fonctionne.
- Ajout de `npm run smoke` (`api/scripts/smoke.js`) : parcours complet contre l'API en marche. Vérifié contre l'API de test en mémoire : tout passe sauf les 3 étapes qui exigent le vrai Supabase Storage (envoi de photo, téléchargement PDF/Excel), échec réseau attendu.
- **À faire par l'utilisateur** : `npm run dev` puis `npm run smoke`, et envoyer le résultat. Aucune nouvelle dépendance ni migration.
- Archive : `CamerounBusinessTax_Phase4_Implementation_Checkpoint6_INCOMPLETE.zip`.

## Checkpoint 7 (14/12/2026)
- **Déploiement Render vérifié** par l'utilisateur : `npm run smoke` avec `API_URL=https://camerounbusinesstax.onrender.com` : toutes les étapes OK (Storage, exports PDF/Excel, sync, récupération, suppression de compte). Premier appel après sommeil : `fetch failed` (réveil du service gratuit), le second passe.
- Documentation frontend : nouveau `docs/GUIDE_FRONTEND.md` (table des routes, client API avec renouvellement du jeton, parcours par écran, envoi des photos, export, hors ligne, tableau des erreurs, liste de contrôle). `docs/API.md` pointe vers lui et indique l'adresse de production.
- 339 tests verts (aucun code modifié depuis le checkpoint 6).
- **Non vérifié** : le code d'exemple du guide n'a pas été exécuté dans une vraie application React Native ; à valider lors de l'intégration (18-19/12).
- Prochaines étapes : intégration de l'application par l'utilisateur et corrections du contrat si besoin ; page web publique de demande de suppression de compte (Google Play) ; politique de confidentialité ; durcissement TLS (D37) ; revue `npm audit`.
- Archive : `CamerounBusinessTax_Phase4_Implementation_Checkpoint7_INCOMPLETE.zip`.

## Portail d'administration (17/12/2026)
- Le PDF du cours (Projet 2) prévoit un administrateur et une « interface web équivalente » ; le cahier n'en parle pas (D44, résolu : on construit le portail).

- **17/12/2026** : l'utilisateur abandonne MTN MoMo (D43) et les SMS et fournit la spécification `docs/ADMINISTRATION.md` (25 maquettes, 81 exigences). Feuille de route : `docs/FEUILLE_DE_ROUTE_ADMIN.md` ; décisions D45 à D52. Il précise que l'admin est web (délai distinct du mobile) et qu'il ne peut pas transmettre de zip : je décide d'après les documents (D51 TOTP maison, D52 API seule + CORS).
- **Étape A (socle) : CODÉE ET TESTÉE EN LOCAL, PAS ENCORE VÉRIFIÉE SUR LA VRAIE INFRASTRUCTURE.**
  - Fichiers créés : `supabase/migrations/0005_admin.sql` (admins, admin_sessions, audit_log en ajout seul) ; `api/src/domain/admin/admin.ts` ; `api/src/application/ports/admin.ts` ; `api/src/application/use-cases/admin/{auth,audit}.ts` ; `api/src/infrastructure/security/{totp,secret-box}.ts` ; `api/src/infrastructure/postgres/admin-repositories.ts` ; `api/src/infrastructure/supabase/supabase-admin-identity.ts` ; `api/src/interface/http/{admin-authenticate,admin-cors}.ts` ; `api/src/interface/http/routes/admin.ts` ; scripts `gen-admin-key.js`, `bootstrap-admin.js`, `smoke-admin.js` ; `docs/API_ADMIN.md` ; tests `test/unit/interface/admin.test.ts`, `test/unit/infrastructure/admin-security.test.ts`, `test/support/admin.ts`.
  - Fichiers modifiés : `container.ts`, `composition.ts`, `config.ts`, `app.ts`, `server.ts`, `schemas.ts`, `test/support/app.ts`, `package.json` (3 scripts), `render.yaml`, `.env.example`.
  - Vérifié ici : `tsc`, `eslint`, `prettier`, `npm run build`, **370 tests unitaires verts** (339 + 31 admin : vecteurs RFC 6238, chiffrement, verrouillage, expiration, rôles, audit, CORS, isolation admin/mobile) ; `npm run smoke:admin` OK contre un serveur local à ports en mémoire.
  - Vérifié aussi sur un vrai PostgreSQL 16 local (pas Supabase) : les migrations 0001 à 0005 s'appliquent, le journal refuse UPDATE/DELETE/TRUNCATE, les contraintes de rôle jouent, et les dépôts PostgreSQL admin (verrou, sessions, audit, horodatages) fonctionnent.
  - **Non vérifié** : migration 0005 sur le vrai Supabase ; `bootstrap:admin` ; `smoke:admin` contre Supabase/Render ; compatibilité de `ADMIN_ENCRYPTION_KEY` sur Render ; lecture du QR code par une vraie application d'authentification.
- **Pour vérifier l'étape A (CMD, dossier `api`)** : `npm run admin:key` → ajouter `ADMIN_ENCRYPTION_KEY` dans `.env` ; `npm run migrate` ; `set ADMIN_EMAIL=...` `set ADMIN_PASSWORD=...` `set ADMIN_NAME=...` puis `npm run bootstrap:admin` ; démarrer l'API ; `npm run smoke:admin`. Puis ajouter la même clé dans Render > Environment avant de redéployer.
- Prochaine tâche : étape B (consultation en lecture seule : utilisateurs, commerces, exercices, opérations, DSF, alertes, vue d'ensemble, recherche) — après retour de la vérification de l'étape A.


## Paiement Campay (20/12/2026)
- Demande de l'utilisateur : intégrer Campay avant de poursuivre l'admin ; **démo uniquement, aucune dépense** (confirmé). Feuille de route : `docs/FEUILLE_DE_ROUTE_CAMPAY.md` ; décision D53 (et sa mise en œuvre).
- **Étape 1 : CODÉE ET TESTÉE EN LOCAL, PAS VÉRIFIÉE contre le vrai `demo.campay.net`.**
  - Créés : `supabase/migrations/0006_payment_requests.sql` ; `api/src/domain/payments/payment-request.ts` ; `api/src/application/ports/payments.ts` ; `api/src/application/use-cases/payments/payments.ts` ; `api/src/infrastructure/campay/campay-payment-provider.ts` ; `api/src/infrastructure/postgres/payment-repositories.ts` ; `api/src/interface/http/routes/payments.ts` ; `api/scripts/check-campay.js` ; tests `test/unit/interface/payments.test.ts`, `test/unit/infrastructure/campay.test.ts`, `test/support/payments.ts` ; `docs/API.md` section 14 ; `docs/GUIDE_FRONTEND.md` section 4.8bis.
  - Modifiés : `domain/operations/operation.ts` (champs `onlinePaid`, `paymentReference`, `amountToCollect`, `applyOnlinePayment`, garde dans `updateOperation`), `domain/shared/errors.ts` (+ `unavailable`), `interface/{config,container,composition,schemas}.ts`, `interface/http/{app,errors}.ts`, `scripts/smoke.js` (section 6b), `package.json` (`campay:check`), `.env.example`, `render.yaml`, `README.md`.
  - Vérifié ici : `tsc`, `eslint`, `prettier`, `npm run build`, **411 tests unitaires verts** (370 + 41 : parcours complet, idempotence, une demande en cours par vente, refus et erreurs Campay, rappel avec secret et signature, montants, modification de vente, configuration) ; migrations 0001 à 0006 appliquées sur un vrai PostgreSQL 16 local, dépôt de paiements vérifié (index uniques, clé étrangère, 4 validations concurrentes → 1 application).
  - **Non vérifié** : appels réels à `demo.campay.net` (formats des erreurs et du rappel supposés d'après la documentation publique), section 6b de `npm run smoke`, migration 0006 sur Supabase, rappel reçu par Render.
- **À faire par l'utilisateur (étape 2, CMD, dossier `api`)** : créer le compte et l'application sur `demo.campay.net` ; mettre dans `api\.env` : `PAYMENTS_ENABLED=true`, `CAMPAY_USERNAME`, `CAMPAY_PASSWORD`, `CAMPAY_WEBHOOK_KEY`, `CAMPAY_CALLBACK_SECRET` (chaîne aléatoire d'au moins 16 caractères) ; `npm run migrate` (applique aussi 0005 admin et 0006) ; `npm run campay:check` ; démarrer l'API puis `npm run smoke` ; `npm run smoke:admin` (admin étape A, toujours à vérifier). Pour Render : mêmes variables dans Environment, adresse de rappel à enregistrer chez Campay : `https://camerounbusinesstax.onrender.com/v1/payments/campay/callback?k=<CAMPAY_CALLBACK_SECRET>`.
- Admin : étape A codée mais non vérifiée sur Supabase/Render. Étapes B à E après la validation du paiement.
- Prochaine tâche : corrections d'après vos résultats (étape 3), puis reprise de l'admin étape B.

- **21/12/2026 (premier essai réel de l'utilisateur)** : l'envoi de la demande, la configuration, l'idempotence et le refus du rappel sans secret fonctionnent contre le vrai `demo.campay.net`. **Échec observé** : la transaction est lue `SUCCESSFUL` mais la demande passe `FAILED` avec `AMOUNT_MISMATCH` : le montant que Campay renvoie n'est pas 100. Cause probable non confirmée : frais inclus ou format différent. Checkpoint 10 : la raison contient désormais le montant reçu (`AMOUNT_MISMATCH:<montant>`) et `npm run campay:check` affiche `amount`, `app_amount`, etc. Prochaine tâche : lire ces valeurs, puis décider de la règle (comparer à `amount` ou à un autre champ).
- Problème réseau de l'utilisateur le même jour : `ENOTFOUND` sur le pooler Supabase (DNS de son PC), non lié au code ; résolu ensuite puisque `smoke` section 6b a tourné.
- **21/12/2026 13:10** : `npm run campay:check` réussi sur le vrai `demo.campay.net` (paiement de test de 100 XAF, statut final `SUCCESSFUL`). Cause de l'échec du `smoke` identifiée : la démo renvoie `amount = "0.00"`. Corrigé (checkpoint 11) : un montant nul est traité comme non communiqué ; « None » n'est plus un motif. **À refaire par l'utilisateur** : copier le zip, relancer `npm run smoke` (section 6b attendue entièrement verte).

## Admin, étape B : consultation en lecture seule (22/12/2026)
- **Vérifié par l'utilisateur sur sa vraie installation (22/12)** : étape A complète (`npm run smoke:admin` tout vert : connexion en deux étapes, TOTP, session, journal d'audit, refus sur l'API des entrepreneurs). Smoke entrepreneur complet vert, section paiement Campay comprise (après checkpoint 11).
- **Étape B : CODÉE ET TESTÉE ICI, PAS ENCORE VÉRIFIÉE sur la base Supabase de l'utilisateur.** Décision D54.
  - Créés : `api/src/application/ports/admin-directory.ts`, `api/src/application/use-cases/admin/directory.ts`, `api/src/infrastructure/postgres/admin-directory.ts`, `api/src/interface/http/routes/admin-directory.ts`, `api/test/unit/interface/admin-directory.test.ts`, `api/test/unit/application/admin-directory.test.ts`, `api/test/integration/admin-directory.test.ts`.
  - Modifiés : `interface/container.ts`, `interface/composition.ts`, `interface/schemas.ts`, `interface/http/routes/admin.ts`, `interface/http/admin-authenticate.ts` (l'audit note la cible consultée et les termes de recherche), `test/support/admin.ts` (`RecordingDirectory`, `signInAdmin`), `scripts/smoke-admin.js` (section 3b), `docs/API_ADMIN.md`, `DECISIONS.md` (D54).
  - Routes (toutes GET) : `/overview`, `/search`, `/users`, `/users/:userId`, `/businesses`, `/businesses/:ownerId/:businessId`, `/fiscal-years`, `/dsf`, `/operations`, `/operations/:ownerId/:businessId/:operationId`, `/alerts`, `/payments` (super_admin, support), `/admins` (super_admin).
  - **Vérifié ici** : `tsc`, `eslint`, `prettier`, `npm run build` ; **438 tests unitaires verts** (412 + 26) ; **16 tests d'intégration verts sur un PostgreSQL 16 jetable** (données écrites par les vrais dépôts : listes, filtres, pagination, `%` et `_` traités comme des caractères ordinaires, tentative d'injection SQL sans effet, vue d'ensemble, parcours HTTP complet) ; `smoke:admin` section 3b jouée contre un serveur local branché sur ce PostgreSQL.
  - **Non vérifié** : le comportement sur votre Supabase (aucune migration nouvelle : l'étape B ne change pas le schéma) ; performances sur gros volumes (parcours séquentiels, voir limites de D54).
  - Écart à la spécification, à connaître : journal d'audit réservé au super_admin (D51), pas aux trois rôles.
- **À faire par l'utilisateur (CMD, dossier `api`)** : copier le zip, redémarrer `npm run dev`, puis `set ADMIN_EMAIL=...` `set ADMIN_PASSWORD=...` `set ADMIN_TOTP_SECRET=<secret enregistré à l'étape A>` et `npm run smoke:admin` ; la section « 3b. Consultation » doit être entièrement verte.
- Dernière étape vérifiée : tests locaux de l'étape B. Prochaine tâche : étape C (verrouiller/déverrouiller, suspendre un compte avec `ACCOUNT_SUSPENDED`, `login_history`), après retour de la vérification de l'étape B.
- Pour relancer les tests d'intégration en local (CMD) : `set TEST_DATABASE_URL=postgresql://utilisateur:motdepasse@hote:5432/base_de_test` puis `npm run test:integration` ; la base doit être jetable (migrations 0001 à 0006 appliquées, schéma `auth` présent).


## Admin, étape C : actions sur les comptes (23/12/2026)
- **CODÉE ET TESTÉE ICI, PAS ENCORE VÉRIFIÉE sur la base Supabase de l'utilisateur.** Décision D55 (Checkpoint 13). Étape B vérifiée par l'utilisateur sur Supabase.
  - Créés : `supabase/migrations/0007_account_control.sql`, `api/src/domain/admin/account.ts`, `api/src/application/ports/accounts.ts`, `api/src/application/use-cases/admin/accounts.ts`, `api/src/infrastructure/postgres/account-repositories.ts`, `api/test/unit/interface/admin-accounts.test.ts`, `api/test/integration/admin-accounts.test.ts`.
  - Modifiés : `domain/auth/login-attempts.ts`, `use-cases/auth/login.ts` et `errors.ts`, `interface/container.ts`, `composition.ts`, `app.ts`, `authenticate.ts` (`rejectSuspended`), `admin-authenticate.ts`, `routes/auth.ts`, `routes/admin-directory.ts`, `schemas.ts`, annuaire (statut `SUSPENDED`, compteurs), `test/support/*`, `scripts/smoke-admin.js` (section 3c), docs API, API_ADMIN, GUIDE_FRONTEND, README, DECISIONS (D55).
  - **Vérifié ici** : `tsc`, `eslint`, `prettier`, build ; **457 tests unitaires verts** ; **21 tests d'intégration verts** sur PostgreSQL 16 jetable ; migration 0007 appliquée et rejouée.
  - **Non vérifié** : migration 0007 sur Supabase ; section 3c de `smoke:admin` sur votre installation.
- **À faire par l'utilisateur (CMD, dossier `api`)** : copier le zip ; `npm run migrate` (applique 0007) ; redémarrer `npm run dev` ; `set SMOKE_ACCOUNT_ACTIONS=1` (avec `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_TOTP_SECRET`) puis `npm run smoke:admin` ; section « 3c » verte attendue ; relancer aussi `npm run smoke` (non-régression).
- Application mobile : traiter `ACCOUNT_SUSPENDED` (403), voir `docs/GUIDE_FRONTEND.md`.
- Dernière étape vérifiée : tests locaux de l'étape C. Prochaine tâche : étape D (réglages, règles en bac à sable, modèle DSF, création/désactivation d'administrateurs, exports CSV, lien de justificatif, réinitialisation TOTP).

## Admin, étape D, premier lot : gestion des administrateurs + documentation (24/12/2026)
- **CODÉE ET TESTÉE ICI, PAS ENCORE VÉRIFIÉE sur votre Supabase** (Checkpoint 14). Décision D56. Étape C : vérifiée par l'utilisateur sur Supabase (section 3c verte sauf un test trop strict du script, corrigé : l'ancien jeton peut recevoir 401 ou 403).
  - Créés : `api/src/application/use-cases/admin/management.ts`, `api/test/unit/interface/admin-management.test.ts`, `docs/EXEMPLES_API.md` (réponses réelles générées par le code), `docs/CHANGELOG_API.md`.
  - Modifiés : `ports/admin.ts`, `infrastructure/postgres/admin-repositories.ts` (création, comptage, rôle/nom enregistrés), `infrastructure/supabase/supabase-admin-identity.ts`, `domain/admin/admin.ts`, `interface/container.ts`, `routes/admin-directory.ts`, `schemas.ts`, `test/support/admin.ts`, `test/integration/admin-accounts.test.ts`, `scripts/smoke-admin.js` (3c corrigée, 3d), `docs/API_ADMIN.md`, `docs/API.md` (format d'erreur corrigé, 403 et 502), `docs/GUIDE_FRONTEND.md` (démarrage rapide, routes de paiement), README, DECISIONS (D56).
  - **Vérifié ici** : `tsc`, `eslint`, `prettier`, build ; **473 tests unitaires verts** ; **23 tests d'intégration verts** sur PostgreSQL 16 jetable.
  - **Non vérifié** : création d'un administrateur sur Supabase réel (section 3d du smoke) ; `npm run smoke:admin` section 3c après correction.
- **À faire par l'utilisateur (CMD, dossier `api`)** : copier le zip ; redémarrer `npm run dev` (pas de migration nouvelle) ; `set SMOKE_ACCOUNT_ACTIONS=1` et `set SMOKE_ADMIN_MANAGEMENT=1` avec les variables admin habituelles, puis `npm run smoke:admin` ; attendre « Tout est OK ».
- Reste de l'étape D (lots suivants) : paramètres éditables lus par le code (PAR), règles de contrôle en bac à sable (RGL), plan SYSCOHADA (SYS), modèle DSF (MDL), exports CSV, suivi de synchronisation (SYN), lien de téléchargement des justificatifs. Dernière étape vérifiée : tests locaux du premier lot de l'étape D.

## Admin, étape D, lot 2 : exports CSV (25/12/2026)
- **CODÉ ET TESTÉ ICI, PAS ENCORE VÉRIFIÉ sur votre Supabase** (Checkpoint 15). Décision D57. Lot 1 (gestion des administrateurs) : confirmé « tout est ok » par l'utilisateur le 25/12.
  - Créés : `api/src/interface/http/csv.ts`, `api/test/unit/interface/admin-exports.test.ts`.
  - Modifiés : `routes/admin-directory.ts` (`/users.csv`, `/businesses.csv`, `/fiscal-years.csv`, `/operations.csv`), `test/support/admin.ts`, `scripts/smoke-admin.js` (exports dans la section 3b), `docs/API_ADMIN.md`, `DECISIONS.md` (D57).
  - **Suivi de synchronisation (SYN-01 à 04) NON fait, volontairement** : le serveur ne conserve ni file de mutations en attente, ni conflits, ni versions successives d'une opération (la file est dans l'application mobile). Des chiffres affichés sans ces données seraient inventés. Cela demande d'abord SYN-05 (conservation des versions à chaque modification, nouvelle table) : décision à prendre avec l'utilisateur.
- **À faire par l'utilisateur** : copier le zip, redémarrer `npm run dev`, relancer `npm run smoke:admin` (les 4 lignes « export CSV » doivent être OK).
- Reste de l'étape D : paramètres éditables (PAR), règles en bac à sable (RGL), plan SYSCOHADA (SYS), modèle DSF (MDL), lien de téléchargement des justificatifs, conservation des versions (SYN-05).

## Correctif du smoke des exports et décision sur la synchronisation (25/12/2026)
- Résultat du Checkpoint 15 chez l'utilisateur : tout vert sauf les 4 lignes « export CSV ». Cause : **défaut du script de test**, pas du serveur : `fetch().text()` supprime silencieusement la marque d'ordre des octets (BOM) au début du texte, le test ne la voyait donc pas. Le script lit maintenant les octets bruts (affiche « BOM oui/NON » et le statut HTTP) ; un test unitaire vérifie sur les octets réellement envoyés que `EF BB BF` est présent. Sections 3c et 3d : entièrement vertes chez l'utilisateur sur Supabase (3d a laissé un administrateur de test désactivé, SQL de suppression affiché par le script).
- **Décision de l'utilisateur (25/12)** : le suivi de synchronisation (SYN-01 à 05) est **abandonné** pour l'instant ; ni écran d'activité, ni conservation des versions. Raison technique : le serveur ne conserve ni file, ni échecs, ni versions antérieures. À reprendre éventuellement après la présentation.
- Reste de l'étape D : lien de téléchargement des justificatifs, plan SYSCOHADA, modèle DSF, règles et paramètres éditables (à traiter un par un).
