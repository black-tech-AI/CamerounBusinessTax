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
