# Feuille de route du portail d'administration

Établie le 17/12/2026 à partir de `docs/ADMINISTRATION.md` (spécification de l'utilisateur, 81 exigences, 25 maquettes) et de l'état réel du projet (migrations 0001 à 0004, 34 routes `/v1`, 339 tests, API déployée sur Render). Décisions associées : D45 à D50 dans `DECISIONS.md`. Hors périmètre, décidé le 17/12 : **MTN MoMo et tout envoi de SMS**.

## 1. Ce que le projet fournit déjà (à réutiliser)

| Existant | Usage pour l'administration |
|---|---|
| Contrat d'erreur `{ error: { code, message, field? } }`, statuts 400/401/403/404/409/422/429 | Inchangé ; ajout de `FORBIDDEN`, `ACCOUNT_SUSPENDED`, `INVALID_RULE`, `INVALID_SETTING` |
| Vérification de jeton Supabase (`getUser`) | Complétée par un contrôle de rôle et du niveau `aal2` |
| Blocage 5 essais / 15 min (compté avant la vérification) | Reproduit pour les administrateurs |
| Tables `users`, `businesses`, `fiscal_years`, `operations`, `alerts`, `dsf_statements` | Lues par des dépôts d'agrégat dédiés (lecture seule) |
| Contrôles de cohérence, tableau de bord, DSF, exports PDF/Excel, liens signés 10 min | Réutilisés pour les agrégats et les exports administrateur |
| Synchronisation UC14 (`sync`, `changes`, versions d'opérations) | Base du suivi de synchronisation |
| `npm run smoke`, déploiement Render | Un `npm run smoke:admin` est ajouté |

## 2. Ce qui n'existe pas encore et que la spécification suppose

| Manque | Conséquence |
|---|---|
| Aucun rôle ni compte administrateur | Tables `admins`, `audit_log`, `platform_settings` ; script d'amorçage du premier Super admin |
| Statut de compte (seul « verrouillé » existe, géré par compteur) | Ajout de `suspended` avec motif, lu par connexion, synchronisation et envoi de justificatifs |
| Aucune trace des connexions (IP, appareil) | Table `login_history` écrite par le serveur à chaque connexion |
| Aucune information d'appareil (modèle, version d'app) | Nécessite que l'application envoie des en-têtes optionnels (question 6) |
| Pas de région sur l'entreprise (l'activité est un texte libre) | Champ optionnel `region` à la création (question 5) |
| Pas de bilan ni de TVA calculés | Règles R-01 et R-04 non reprises (D48), sections Bilan et TVA du modèle non proposées (D49) |
| Pas d'historique des versions d'une opération ni de détection de conflit | Table `operation_versions` côté serveur ; la détection de conflit suppose un `baseVersion` optionnel envoyé par l'application (question 7) |
| Aucun canal de notification, aucun ticket côté application | Reportés tant que l'application ne les gère pas |

## 3. Tri de la spécification

**Garder (comme maquetté)** : Utilisateurs et détail, Entreprises et détail, Exercices, Opérations en lecture seule, Suivi des DSF (sans les rappels), Journal d'audit, Recherche globale, Administrateurs et rôles (sans invitation par e-mail), Profil (mot de passe, sessions).

**Adapter** :

| Module | Adaptation |
|---|---|
| Connexion (AUTH) | TOTP natif de Supabase (D46) ; pas de SMS ni de renvoi (AUTH-03 abandonné) ; « mot de passe oublié » = réinitialisation par un Super admin ; « appareil de confiance » reporté |
| Vue d'ensemble (KPI) | KPI calculés en SQL à la demande (D50). « Taux de synchronisation » et « durée moyenne » viennent d'un petit journal de lots `sync_batches` écrit par le serveur. « En attente » (files sur les téléphones) n'est pas observable par le serveur : libellé ou KPI à retirer |
| Opérations | Filtre « statut sync » limité à ce que le serveur connaît (opération reçue) ; historique des versions alimenté par `operation_versions` |
| Contrôles et règles | Référentiel sur les agrégats réellement calculés (D48) ; alertes lues dans la table `alerts` existante |
| Modèles de DSF | Sections réellement produites par le générateur (D49), publication versionnée |
| Plan SYSCOHADA | Les catégories système (aujourd'hui dans le code) deviennent des données ; catégories personnalisées rattachées au catalogue (défaut de la question Q7 de la spécification) |
| Paramètres | Seuls les réglages que le code lit vraiment : essais et durée de blocage, durées de session administrateur, date limite DSF, durée d'exercice. Le champ « validité des codes SMS » est retiré |
| Synchronisation | Métriques et file d'erreurs ; arbitrage de conflits en P1 si `baseVersion` est accepté |
| Sécurité | Comptes verrouillés, échecs de connexion 24 h, sessions administrateur ; « appareils suspects » reporté |

**Reporter (dépend de l'application mobile ou d'un service externe)** : notifications et campagnes (push), rappels DSF, tickets de support, statistiques par région et par secteur (dépendent du champ `region` et d'une liste fermée de secteurs), signal « appareil rooté ».

**Abandonner** : module « Fournisseur SMS », SMS OTP, rappels SMS, coût et quota SMS, mention « DGI Sync » (aucune transmission officielle).

## 4. Étapes et calendrier

L'utilisateur est pris par l'intégration React Native (18–19/12) et le test fermé Google Play (début avant le 20/12) : chaque étape est livrée avec un test qu'il peut lancer en une commande, et rien n'est supposé validé sans son retour.

| Étape | Dates | Contenu | Exigences (priorité P0 sauf mention) |
|---|---|---|---|
| **0. Documents** | 17/12 | Décisions D45–D50, cette feuille de route | n/a |
| **A. Socle** | 18–19/12 | Migration `0005_admin.sql` ; script `bootstrap-admin` ; connexion administrateur avec TOTP (essai sur le vrai Supabase d'abord) ; contrôle de rôle et `aal2` ; journal d'audit écrit à chaque action ; sessions ; changement de mot de passe ; `GET /v1/admin/health` | AUTH-01, 02, 05 ; ROL-01 à 03 ; AUD-02 ; PRF-01, 03 ; GLO-03 |
| **B. Consultation** | 20–22/12 | Utilisateurs (liste, détail), entreprises, exercices, opérations (lecture seule, test structurel : aucune route d'écriture), suivi des DSF, alertes, vue d'ensemble, recherche globale, lecture du journal d'audit, liste des administrateurs | USR-01 ; ENT-01, 02 ; OPS-01, 02, 05 ; DSF-01 ; RGL-03 ; KPI-01, 02 ; GLO-01 ; AUD-01 ; ADM-01 |
| **C. Actions sur les comptes** | 23–24/12 | Verrouiller, déverrouiller, suspendre, réactiver avec motif et audit ; la suspension bloque connexion, synchronisation et justificatifs (`ACCOUNT_SUSPENDED`) ; `login_history` ; `smoke:admin` ; **zip checkpoint** | USR-02, 03 ; USR-05 (partiel) |
| **D. Configuration (P1 choisi)** | 25–29/12 | Paramètres éditables et lus par le code ; règles de contrôle avec bac à sable ; plan SYSCOHADA ; modèle DSF et publication ; création et désactivation d'administrateurs ; exports CSV ; suivi de la synchronisation ; versions d'opérations | PAR-01, 02 ; RGL-01, 02, 04 ; SYS-01, 02 ; MDL-01, 02, 04 ; ADM-02 à 04 ; USR-07 ; SYN-01, 02, 05 |
| **E. Stabilisation** | 30/12–2/01 | Revue de sécurité (D37 : TLS de la base, `npm audit`), tests, documentation, zips des phases 6 et 7 | n/a |
| **Portail web** | en parallèle de B à D | Branchement des maquettes HTML aux routes (question 1) | n/a |

Les 26 exigences P0 de la spécification sont toutes couvertes par A à C, à une réserve : AUTH-04 (mot de passe oublié par e-mail) devient la réinitialisation par un Super admin. Les P1 non listés à l'étape D (tickets, campagnes, rappels, statistiques par région, arbitrage de conflits) restent en réserve et dépendent des réponses ci-dessous.

## 5. Questions ouvertes (réponse par défaut si silence)

Seules les **questions 1 et 2** conditionnent le démarrage de l'étape A.

1. **Portail web** : qui branche les maquettes HTML sur l'API ? *Défaut* : je prépare l'API d'abord ; ensuite, si vous m'envoyez les fichiers HTML (`admin.zip`), je les sers depuis le même service Express sous `/admin` (aucun hébergement supplémentaire) et je branche les écrans P0.
2. **Double authentification** : TOTP natif de Supabase (application d'authentification) ; je dois d'abord vérifier qu'il fonctionne sur votre projet (un script de contrôle vous sera fourni). *Défaut* : oui.
3. **E-mails** : aucun envoi au MVP. Les comptes administrateurs sont créés avec un mot de passe provisoire affiché une seule fois. *Défaut* : oui.
4. **Règles R-01 (bilan) et R-04 (TVA)** : non reprises tant que ni bilan ni TVA ne sont calculés. *Défaut* : oui.
5. **Région de l'entreprise** : champ optionnel `region` (liste fermée des 10 régions) ajouté à la création et à la modification d'une entreprise : petite évolution compatible du contrat de l'application. *Défaut* : oui, au moment de l'étape D.
6. **Informations d'appareil** : l'application enverrait trois en-têtes optionnels (`X-Device-Id`, `X-Device-Name`, `X-App-Version`) sur chaque appel. Sans eux, les écrans « Appareils » et « version d'application » resteront vides. *Défaut* : en-têtes optionnels, à ajouter côté React Native quand vous pouvez.
7. **Conflits de synchronisation** : un champ optionnel `baseVersion` dans les modifications de `sync` permettrait de détecter deux écritures concurrentes. *Défaut* : reporté en réserve (fin de l'étape D).
8. **Notifications, rappels, tickets** : reportés tant que l'application n'a pas de réception de notifications ni d'écran de support.

## 6. Risques

- **Calendrier** : l'étape A suppose que le TOTP de Supabase marche sur le plan gratuit ; repli prévu (TOTP écrit par nous, D46) qui coûterait environ un jour de plus.
- **Capacité de test** : vos tests réels sont indispensables (je ne peux pas atteindre Supabase) et se superposent à l'intégration React Native ; un retard de retour décale l'étape suivante, pas la précédente.
- **Sécurité** : le portail ouvre une surface sensible (lecture de toutes les entreprises). Contrôle de rôle sur chaque route, jeton `aal2` obligatoire, journal d'audit, aucune route d'écriture comptable (testée), exports tracés. Revue dédiée à l'étape E.
- **Étendue** : 81 exigences ne tiennent pas avant le 4 janvier ; la priorité est la démonstration complète du noyau P0, puis les P1 de l'étape D.


## Mise à jour du 17/12/2026 (soir)
- **Question 1 (portail)** : tranchée par D52 — l'interface reste celle de l'utilisateur (maquettes non transmissibles) ; le serveur fournit l'API et le CORS. Le portail web n'est pas soumis au délai du mobile.
- **Question 2 (TOTP)** : tranchée par D51 — TOTP écrit par nous (repli de D46), testé sans dépendre du projet Supabase.
- **Étape A : codée et testée en local** (370 tests). À vérifier sur la vraie infrastructure : `npm run migrate`, `npm run bootstrap:admin`, `npm run smoke:admin` (voir `docs/API_ADMIN.md`).
- Reste ouvert : questions 3 à 8, avec leurs valeurs par défaut ci-dessus.

## Mise à jour du 22/12/2026
- Étape A vérifiée par l'utilisateur sur sa vraie installation. Étape B codée et testée localement (D54) : en attente de sa vérification sur Supabase. Écarts à la spécification relevés et documentés dans D54 : audit réservé au super_admin, identifiants composés `ownerId/businessId`, statut de compte limité à `ACTIVE`/`LOCKED` avant l'étape C, lien de téléchargement des justificatifs reporté à l'étape D.


## Mise à jour du 23/12/2026
- Étape B vérifiée sur Supabase. Étape C (verrouiller, déverrouiller, suspendre, réactiver, historique de connexion) codée et testée localement (D55) : en attente de `npm run migrate` et de la section 3c de `smoke:admin`. Écarts à la spécification : suspension portée par `credentials`, verrou manuel de 24 h, liste d'appareils remplacée par l'historique de connexion.
