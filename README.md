# Cameroun Business Tax : backend

API REST de l'application mobile **Cameroun Business Tax** (INP3286 Développement Mobile, L3 ISI). Elle permet à un petit entrepreneur camerounais d'enregistrer ses ventes, achats et dépenses avec justificatifs, de suivre son activité, de corriger les incohérences et de préparer une **DSF préparatoire** (PDF et Excel).

> Document préparatoire, non transmis à l'administration. L'application ne transmet rien à l'administration fiscale.

| Document | Contenu |
|----------|---------|
| [`PROGRESSION.md`](PROGRESSION.md) | Où en est le projet et comment le reprendre |
| [`DECISIONS.md`](DECISIONS.md) | Écarts avec le cahier de conception et choix techniques |
| [`docs/API.md`](docs/API.md) | **Contrat d'API pour l'application React Native** |
| [`docs/ANALYSE.md`](docs/ANALYSE.md) | Analyse des exigences (phase 1) |
| [`docs/FEUILLE_DE_ROUTE.md`](docs/FEUILLE_DE_ROUTE.md) | Calendrier jusqu'à la présentation |

> **État : en construction.** Voir `PROGRESSION.md` pour ce qui est terminé et ce qui reste.

## 1. Technologies

| Composant | Choix |
|-----------|-------|
| Langage | TypeScript (code, identifiants et commentaires en anglais) |
| API | Node.js 22 + Express 5, un seul service |
| Hébergement de l'API | Service web gratuit (Render, voir D31) |
| Base de données | Supabase PostgreSQL |
| Authentification | Supabase Auth (identité et mot de passe) + blocage et code de récupération côté serveur |
| Fichiers | Supabase Storage (buckets privés) |
| Validation | Zod |
| Export | PDFKit 0.17 et ExcelJS, côté serveur |
| Tests | Jest + Supertest |
| Qualité | ESLint (avec contrôle de l'architecture) et Prettier |

## 2. Architecture (Clean Architecture)

```
api/src/
  domain/          règles métier pures, sans dépendance externe
  application/     cas d'utilisation + ports (interfaces des dépôts et services)
  infrastructure/  adaptateurs réels : postgres/, supabase/, security/ (scrypt)
  interface/       Express : routes, validation Zod, erreurs, jetons ; composition.ts = câblage réel
api/test/
  unit/            tests sans réseau (domaine, application, HTTP avec doublures en mémoire)
  integration/     tests contre un projet Supabase de test (à venir)
  support/         doublures de test, jamais déployées
api/scripts/migrate.js     applique supabase/migrations
supabase/migrations/       schéma SQL, RLS, buckets
docs/                      analyse, contrat d'API, feuille de route
render.yaml                configuration de déploiement Render
```

`npm run lint` échoue si une couche dépend d'une couche extérieure (par exemple le domaine qui importerait `pg`). Le code exécuté en production n'utilise que Supabase et PostgreSQL réels ; les doublures en mémoire n'existent que dans `api/test/support`.

**Sécurité en bref** : l'application ne parle qu'à l'API. L'API vérifie le jeton Supabase à chaque requête et en tire l'identifiant du compte ; chaque requête SQL filtre sur ce compte. Les tables ont la RLS activée sans aucune politique pour `anon` et `authenticated` : une clé publique divulguée ne donne accès à rien. La clé `service_role` ne vit que sur le serveur.

## 3. Prérequis (Windows)

- **Node.js 22** (https://nodejs.org). Vérifier : `node -v`
- Un compte **Supabase** gratuit (deux projets : un pour le développement, un pour les tests).
- Pour l'hébergement : un compte Render (ou équivalent). Vérifiez à l'inscription qu'aucune carte bancaire n'est demandée.
- Tous les exemples s'exécutent dans l'**invite de commandes Windows (cmd)**.

## 4. Installation

Après avoir extrait le zip :

```cmd
cd CamerounBusinessTax\api
npm install
```

Vérifications (toutes doivent réussir, sans compte Supabase) :

```cmd
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

## 5. Configuration Supabase

1. https://supabase.com > New project (choisissez une région proche, par exemple Europe de l'Ouest). Notez le mot de passe de la base.
2. **Fournisseur Phone : ne rien activer.** Il exige un service SMS payant (Twilio). L'API utilise un identifiant technique `237XXXXXXXXX@phone.cbt.local` créé déjà confirmé, jamais utilisé pour envoyer un e-mail (voir D41). Vérifiez que **Authentication > Sign In / Providers > Email** est activé (« Confirm email » peut rester activé : les comptes sont créés confirmés par le serveur).
3. **Project Settings > API** : copiez l'URL du projet, la clé `anon` et la clé `service_role`.
4. Bouton **Connect** > **Session pooler** : copiez la chaîne de connexion (`DATABASE_URL`).
5. Créez le fichier `api\.env` :

```cmd
cd CamerounBusinessTax
copy .env.example api\.env
notepad api\.env
```

Remplacez les valeurs d'exemple. **Ne partagez jamais `api\.env`** (il est exclu du zip et de Git).

6. Appliquez le schéma (tables, RLS, buckets) :

```cmd
cd api
set DATABASE_URL=postgresql://...votre chaine session pooler...
npm run migrate
```

Les migrations déjà appliquées sont ignorées. Vérifiez dans Supabase > Table Editor que les 9 tables existent, et dans Storage les buckets `receipts` et `exports`.

## 6. Variables d'environnement

| Variable | Rôle | Secret ? |
|----------|------|----------|
| `DATABASE_URL` | Connexion PostgreSQL (Session pooler) | Oui |
| `SUPABASE_URL` | Adresse du projet | Non |
| `SUPABASE_ANON_KEY` | Clé publique | Non |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé serveur | **Oui** |
| `PORT` | Port d'écoute (3000 par défaut) | Non |
| `NODE_ENV` | `development`, `test` ou `production` | Non |

En local, l'API lit `api\.env`. Pour définir une variable dans la fenêtre cmd en cours : `set PORT=4000`. Pour une valeur permanente : `setx PORT 4000` (visible dans une nouvelle fenêtre). En production, saisissez-les dans le tableau de bord de l'hébergeur.

## 7. Développement local

```cmd
cd CamerounBusinessTax\api
npm run dev
```

Puis, dans un autre cmd : `curl http://localhost:3000/health` doit répondre `{"status":"ok"}`. Depuis un émulateur Android, l'API est à `http://10.0.2.2:3000`.

## 8. Tests

```cmd
npm test
npm run test:coverage
npm run test:integration
```

`npm test` n'a besoin d'aucun compte. Les tests d'intégration (contre un projet Supabase de test) seront ajoutés avant la livraison finale.

## 9. Déploiement (Render)

1. Poussez le projet sur GitHub (sans `api\.env`).
2. Render > New > Blueprint (ou Web Service) > votre dépôt. `render.yaml` décrit le service ; renseignez les 4 variables secrètes dans l'interface.
3. Une fois déployé, ouvrez `https://<service>.onrender.com/health`.

**Service gratuit** : il s'endort après 15 minutes sans requête et met environ une minute à se réveiller. Voir `docs/FEUILLE_DE_ROUTE.md` pour les précautions. *Le déploiement n'a pas encore été vérifié.*

## 10. Intégration React Native

Tout est dans [`docs/API.md`](docs/API.md) (contrat), [`docs/EXEMPLES_API.md`](docs/EXEMPLES_API.md) (réponses réelles) et [`docs/CHANGELOG_API.md`](docs/CHANGELOG_API.md) (changements du contrat, datés). L'application appelle l'API avec `fetch` : aucun SDK Firebase ou Supabase, et surtout aucune clé `service_role` dans l'application.

## 11. Créer une archive

Depuis le dossier qui contient `CamerounBusinessTax`, sans les dossiers régénérables ni les secrets :

```cmd
tar -a -c -f CamerounBusinessTax.zip --exclude=node_modules --exclude=lib --exclude=coverage --exclude=.env CamerounBusinessTax
```


## Diagnostic Supabase (CMD)

```cmd
cd api
npm run check:supabase
```

Ce script crée un compte de test temporaire, vérifie la connexion à la base, les 9 tables, l'inscription et la connexion, les buckets, puis supprime le compte de test. Il lit `api\.env`. Ne collez jamais le contenu de `.env` dans une conversation.

## Test de bout en bout contre Supabase (CMD)

1. Dans un premier CMD : `cd api` puis `npm run dev` (l'API doit tourner).
2. Dans un second CMD :

```cmd
cd api
npm run smoke
```

Le script crée un compte de test temporaire, puis vérifie : inscription, connexion, entreprise, catégories, opérations (sans doublon), justificatifs (envoi vers Supabase Storage), tableau de bord, contrôles, DSF, exports PDF et Excel (téléchargement réel), synchronisation, récupération du mot de passe, déconnexion et suppression du compte. Chaque étape affiche `OK` ou `ECHEC`. Pour viser une API déployée : `set API_URL=https://votre-service.onrender.com` avant `npm run smoke`.

## Intégration React Native

- **Guide pratique** (client prêt à copier, parcours écran par écran, travail hors ligne) : [`docs/GUIDE_FRONTEND.md`](docs/GUIDE_FRONTEND.md).
- **Contrat exact** de chaque route (types, champs, erreurs) : [`docs/API.md`](docs/API.md).
- Adresse de production : `https://camerounbusinesstax.onrender.com`.


## Portail d'administration (API web)
L'API expose `/v1/admin` pour le portail web (connexion mot de passe + code TOTP, rôles, journal d'audit). Contrat complet et mise en route : `docs/API_ADMIN.md`. Nouvelles variables : `ADMIN_ENCRYPTION_KEY` (obligatoire pour activer le portail ; `npm run admin:key`) et `ADMIN_ALLOWED_ORIGINS` (origines du portail autorisées par CORS). Scripts : `npm run bootstrap:admin`, `npm run smoke:admin`. Migrations : `0005_admin.sql`, `0007_account_control.sql` (suspension, historique de connexion). Consultation en lecture seule (comptes, entreprises, exercices, opérations, DSF, alertes, vue d'ensemble, recherche, paiements) : section « Consultation » de `docs/API_ADMIN.md` ; actions sur les comptes (verrouiller, déverrouiller, suspendre, réactiver) : section « Actions sur les comptes » ; tests d'intégration SQL : `set TEST_DATABASE_URL=...` puis `npm run test:integration` (base jetable uniquement).


## Paiement Mobile Money (Campay, démonstration)
Sur une vente, le serveur peut demander un paiement MTN ou Orange via Campay **en environnement de démonstration (faux argent, gratuit)**. Décision D53, contrat `docs/API.md` section 14, parcours `docs/GUIDE_FRONTEND.md` section 4.8bis, feuille de route `docs/FEUILLE_DE_ROUTE_CAMPAY.md`. Désactivé par défaut (`PAYMENTS_ENABLED=false`).

Variables : `PAYMENTS_ENABLED`, `CAMPAY_BASE_URL` (`https://demo.campay.net`), `CAMPAY_USERNAME`, `CAMPAY_PASSWORD`, `CAMPAY_WEBHOOK_KEY` (facultative), `CAMPAY_CALLBACK_SECRET` (16 caractères minimum). Migration `0006_payment_requests.sql`. Vérifications (CMD, dossier `api`) : `npm run campay:check` (compte Campay), puis `npm run smoke` (section 6b, à relancer API démarrée avec les paiements activés).
