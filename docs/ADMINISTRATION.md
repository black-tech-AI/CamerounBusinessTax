# ADMINISTRATION.md — Spécification fonctionnelle du portail d'administration

**Projet :** Cameroun Business Tax (INP3286, Projet 2) — couche « Administration »
**Version :** 1.0 — 16/12/2026
**Base d'analyse :** les 25 maquettes HTML du portail (`admin.zip`), le cahier des charges INP3286 (Projet 2), `DECISIONS.md` (D01–D42) et `PROGRESSION.md` (état au 14/12/2026).
**Destinataire principal :** développement backend (API Express + Supabase existante, 24 routes sous `/v1`, UC1 à UC15 livrés).

Chaque exigence porte un identifiant stable (par exemple `AUTH-03`, `USR-05`) réutilisable dans `docs/API.md`, dans les décisions et dans les tests. Les priorités proposées : **P0** = indispensable pour la démonstration du 4–8 janvier 2027, **P1** = attendu à la livraison finale, **P2** = souhaitable si le temps le permet.

---

## 1. Objet et périmètre

Le cahier des charges INP3286 définit, dans l'architecture fonctionnelle du Projet 2, une couche **« Administration : interface web équivalente — paramètres, modèles et utilisateurs »**, et un profil **Administrateur** dont la valeur attendue est la « cohérence des règles ». Le portail décrit ici est cette interface web : il n'est **pas** une seconde application mobile, mais un back-office qui permet à l'équipe plateforme de superviser les entrepreneurs, de configurer les référentiels fiscaux (règles de contrôle, correspondances SYSCOHADA, modèles de DSF), de suivre la synchronisation hors-ligne et d'intervenir sur les comptes (verrouillage, suspension, déverrouillage).

Le périmètre couvre les **25 écrans** maquettés, de la connexion à la gestion des rôles internes. Trois principes structurants ressortent des maquettes et doivent être respectés par le backend :

1. **L'administrateur ne fabrique jamais de donnée comptable.** Toutes les consultations d'opérations, d'exercices et de DSF sont en **lecture seule** (« Lecture seule (intégrité fiscale) » sur l'écran Opérations) : l'intégrité du grand livre reste la responsabilité exclusive de l'entrepreneur et des UC existants.
2. **Toute action sensible est journalisée.** Les maquettes le rappellent explicitement (modale de suspension : « Cette action est journalisée dans l'audit ») et l'écran Journal d'audit trace qui a fait quoi, sur quelle cible, depuis quelle adresse IP.
3. **Les règles sont des données de référence, pas du code.** Les seuils de verrouillage, la date limite DSF, les règles de contrôle R-xx, les correspondances SYSCOHADA et les modèles de DSF sont éditables dans le portail : ils deviennent des enregistrements en base, versionnés et audités, alors qu'aujourd'hui plusieurs d'entre eux sont codés en dur côté API.

Ce document ne redéfinit pas le fonctionnement de l'application mobile (UC1 à UC15 inchangés pour l'entrepreneur) ; il identifie en revanche, module par module, les **points de contact** avec le backend existant, les **écarts** par rapport à `DECISIONS.md` (notamment D27, D32, D42) et les **nouveaux cas d'utilisation** proposés (numérotation UC16+).

---

## 2. Vue d'ensemble du portail

### 2.1 Cartographie des écrans

Le portail s'organise en quatre familles de modules accessibles depuis une barre latérale commune. Le tableau ci-dessous fait correspondre chaque module à sa maquette et à son accès par rôle ; les identifiants d'exigences de chaque module sont rappelés pour navigation rapide.

| # | Module (maquette) | Rôle fonctionnel | Super admin | Support | Fiscaliste | Exigences |
|---|---|---|---|---|---|---|
| 1 | Connexion (`connexion.html`) | Accès au portail | ✔ | ✔ | ✔ | AUTH |
| 2 | Vue d'ensemble (`vue-ensemble.html`) | Tableau de bord plateforme | V | V | V | KPI |
| 3 | Statistiques et rapports (`statistiques-rapports.html`) | Analyses agrégées + exports | V | V | V | STA |
| 4 | Utilisateurs (`utilisateurs.html`, `detail-utilisateur.html`) | Comptes entrepreneurs | V/C | V/C¹ | V² | USR |
| 5 | Entreprises (`entreprises.html`, `detail-entreprise.html`) | Dossiers entreprises | V | V | V | ENT |
| 6 | Exercices (`exercices.html`) | Exercices comptables globaux | V | V | V | EXP |
| 7 | Opérations (`operations.html`, `detail-operation.html`) | Grand livre en lecture seule | V | V | V | OPS |
| 8 | Suivi des DSF (`suivi-dsf.html`) | Avancement des déclarations | V/C³ | V | V | DSF |
| 9 | Modèles de DSF (`modeles-dsf.html`) | Édition des modèles | E | — | V | MDL |
| 10 | Contrôles de cohérence (`controles-coherence.html`) | Alertes plateforme | V | V | V | CTL |
| 11 | Règles de contrôle (`regles-controle.html`) | Configuration des règles | E | — | V | RGL |
| 12 | Plan SYSCOHADA (`plan-syscohada.html`) | Référentiel comptes | E | — | V | SYS |
| 13 | Synchronisation (`monitoring-sync.html`, `resolution-conflit.html`) | Files, conflits, arbitrage | V/C | C | — | SYN |
| 14 | Fournisseur SMS (`fournisseur-sms.html`) | Envois, quotas, abus | V | V | — | SMS |
| 15 | Notifications et rappels (`notifications-rappels.html`) | Campagnes push/SMS | E | E | — | NTF |
| 16 | Sécurité (`securite.html`) | Vigilance plateforme | V/C | C⁴ | — | SEC |
| 17 | Journal d'audit (`journal-audit.html`) | Traçabilité des actions | V | V | V | AUD |
| 18 | Support (`support.html`) | Tickets utilisateurs | V/C | V/C | V⁵ | SPP |
| 19 | Paramètres (`parametres-plateforme.html`) | Réglages plateforme | E | — | — | PAR |
| 20 | Administrateurs et rôles (`admins-roles.html`) | Comptes internes | E | — | — | ADM |
| 21 | Profil (`profil-admin.html`) | Mon compte admin | V/C (soi-même) | idem | idem | PRF |

Codes : **V** = consulter, **C** = agir sur les objets (déverrouiller, suspendre, rappeler, arbitrer…), **E** = éditer la configuration. ¹ Support agit sur les utilisateurs (verrouillage, déverrouillage, suspension, réinitialisation) sans voir la configuration. ² Lecture seule comptable. ³ Le rappel DSF individuel et global est réservé au Super admin (à confirmer, §11-Q6). ⁴ Déverrouillage et révocation de session. ⁵ Lecture des tickets publics.

### 2.2 Coque commune (shell)

Toutes les pages authentifiées partagent le même squelette, et le backend doit servir les données de ce squelette avec les mêmes contrats que le contenu : barre latérale, barre supérieure et état global de la plateforme. La barre latérale regroupe la navigation en quatre rubriques — **Pilotage** (Vue d'ensemble, Statistiques), **Comptes & Données** (Utilisateurs, Entreprises, Exercices, Opérations), **Fiscalité & DSF** (Suivi des DSF avec badge « 15/03 », Contrôles avec badge compteur d'alertes bloquantes, Plan SYSCOHADA) et **Plateforme** (Synchronisation, Fournisseur SMS, Sécurité & Audit, Support, Paramètres) — et se termine par un indicateur d'état « API & DGI Sync opérationnels ».

La barre supérieure comprend : le menu responsive (mobile), une **recherche globale** (placeholder : « Rechercher un utilisateur, un NIU, une entreprise, une DSF... »), le **centre de notifications** du back-office (badge « 4 ») et le **menu utilisateur** (« Jean-Paul Nkoa • Super admin ») menant au profil et à la déconnexion. Les badges de la barre latérale sont dynamiques : le « 37 » des Contrôles est le nombre d'alertes bloquantes ouvertes, et le « 15/03 » du Suivi DSF est la date limite configurée (§7.6).

- **GLO-01 (P0)** — La recherche globale renvoie des résultats groupés par type (utilisateurs par téléphone/nom, entreprises par nom/NIU/propriétaire, DSF par numéro) avec pagination légère (10 par groupe) : `GET /v1/admin/search?q=`.
- **GLO-02 (P1)** — Les notifications du back-office (alertes bloquantes nouvelles, échecs de sync en masse, échecs SMS, tickets non assignés) sont listées par `GET /v1/admin/notifications` et marquées lues via `POST /v1/admin/notifications/read`.
- **GLO-03 (P0)** — L'indicateur d'état du shell reflète la santé réelle : `GET /v1/admin/health` (base joignable, file de sync, fournisseur SMS configuré). Les termes « DGI Sync » sont une intention future sans périmètre MVP (aucune transmission officielle, cf. limite du cahier des charges).

### 2.3 Conventions transverses

Les conventions suivantes s'appliquent à tous les modules et évitent de les répéter écran par écran. Elles prolongent directement les décisions existantes D11 (formats), D21/D35 (contrat d'erreur) et D38 (exports côté serveur).

- **Pagination et tri** : toute liste est paginée (défaut 50 lignes, Bornes `page`, `pageSize` ≤ 200) avec total renvoyé (« Affichage de 1 à 4 sur 4 820 utilisateurs ») ; le tri est serveur (`sortBy`, `sortDir`) — la maquette Utilisateurs montre un tri sur « Entreprises ».
- **Filtres combinables** : chaque filtre d'écran correspond à un paramètre de requête nommé, documenté dans `docs/API.md` ; les compteurs affichés dans les listes déroulantes (ex. « Actif (4 692) ») proviennent d'un appel dédié `GET .../counts` ou d'un champ agrégé de la réponse de liste.
- **Formats** : montants affichés en FCFA entiers avec séparateur d'espaces ; dates affichées JJ/MM/AAAA, heures locales `Africa/Douala` (UTC+1, D11) ; stockage ISO `YYYY-MM-DD` et horodatages epoch UTC.
- **Erreurs** : le contrat D21/D35 s'applique tel quel (`{ error: { code, message, field? } }`, messages français prêts à afficher, statuts 400/401/403/404/409/422/429/500). L'ajout admin : **403 `FORBIDDEN`** pour un rôle non habilité (le portail masque les modules non habilités mais le backend doit aussi refuser).
- **Exports** : chaque bouton « Exporter CSV » (Utilisateurs, Entreprises, Exercices, Opérations, Suivi DSF, Journal d'audit) et les exports PDF/Excel des Statistiques passent par la chaîne UC13 existante (génération serveur, bucket privé, lien signé 10 minutes, D38) — la seule différence est le contenu du document et le fait que l'export lui-même est **tracé dans l'audit** (§7.6).
- **Journalisation** : tout appel d'action (POST/PATCH/DELETE) sur `/v1/admin/*` écrit une ligne d'audit append-only (§7.4) avec acteur, action, cible, détail JSONB, IP et agent utilisateur.
- **Chiffres de démonstration** : les chiffres des maquettes (4 820 utilisateurs, 3 145 entreprises…) sont des exemples ; le backend ne doit rien présupposer de leurs valeurs, mais les définitions exactes de chaque KPI/compteur sont données dans ce document pour que la démo affiche des chiffres cohérents entre écrans.

### 2.4 Rôles et modèle d'autorisation

Les maquettes introduisent **trois rôles administrateur**, affichés à la connexion (« Rôles habilités : Super admin / Support / Fiscaliste (lecture seule) ») et détaillés dans la table des administrateurs avec leurs « Permissions clés » : Super admin = « Accès complet plateforme & paramètres », Support = « Utilisateurs, déverrouillage, tickets », Fiscaliste = « Lecture comptable, DSF, plan SYSCOHADA ». C'est un **écart assumé avec D27** (aujourd'hui « pas de rôles ni d'administrateur ») : le rôle administrateur est ajouté sans toucher au modèle mobile — l'entrepreneur reste le seul rôle applicatif de l'app mobile. La matrice complète est en §2.1 ; elle doit être reflétée par un middleware `requireRole('super_admin' | 'support' | 'fiscaliste')` vérifié **après** la vérification du jeton (`getUser`), le rôle étant porté par la table `admins` (source de vérité) et répliqué dans le jeton à la connexion pour éviter une lecture base par requête.

- **ROL-01 (P0)** — Trois rôles figés au MVP : `super_admin`, `support`, `fiscaliste`. Pas de permissions personnalisées par individu (la colonne « Permissions clés » est descriptive).
- **ROL-02 (P0)** — Chaque route `/v1/admin/*` déclare son ou ses rôles autorisés ; le refus renvoie 403 `FORBIDDEN` sans filtrer l'existence de la ressource.
- **ROL-03 (P0)** — Le rôle d'un admin est modifiable uniquement par un Super admin (écran ADM), l'action est auditée (avant/après).
- **ROL-04 (P1)** — La 2FA est **obligatoire** pour les trois rôles (colonne « 2FA : Activée » de la table des admins) ; un admin sans 2FA activée ne peut consulter que les écrans de configuration de sa 2FA (PRF) jusqu'à activation.

---

## 3. Authentification et gestion des administrateurs

### 3.1 Connexion administrateur (`connexion.html`)

La connexion admin est volontairement plus stricte que la connexion entrepreneur : après l'identifiant et le mot de passe, un **code à 6 chiffres de double authentification** est exigé (« Requis »), généré par application d'authentification (TOTP) **ou reçu par SMS**, avec « 5 tentatives max avant verrouillage (15 min) » et un bouton « Renvoyer ». La page précise également « Session sécurisée • Expiration après 30 min d'inactivité ». L'e-mail de démonstration suit le schéma `prenom.nom@camerounbusinesstax.cm` — contrairement aux entrepreneurs (identité technique `<téléphone>@phone.cbt.local`, D41), les administrateurs ont des **identités e-mail réelles** dans Supabase Auth, ce qui simplifie la connexion et la récupération de mot de passe.

Flux attendu et exigences :

1. L'admin saisit e-mail + mot de passe ; le serveur **compte la tentative avant vérification** (mécanisme D19 réutilisé tel quel pour les comptes admins : 5 échecs → verrouillage 15 minutes, paramétrable §7.6).
2. Si les identifiants sont valides et la 2FA activée, le serveur passe en état « en attente de 2FA » (jeton éphémère de 5 minutes non habilité) et le client saisit le code TOTP/SMS.
3. Code valide → session admin créée (§3.3) et redirection vers la Vue d'ensemble ; code invalide → erreur décomptée dans la même fenêtre de 5 tentatives ; expiré → `CODE_EXPIRED` avec proposition de renvoi.
4. « Mot de passe oublié ? » envoie un lien de réinitialisation à l'e-mail réel (Supabase Auth natif) — la remise à zéro du compteur d'échecs suit les mêmes règles que côté entrepreneur.

- **AUTH-01 (P0)** — `POST /v1/admin/auth/login` (e-mail, mot de passe) : réponses `200` avec `pendingMfa: true` + `mfaTicket` (exp. 5 min), ou erreurs `INVALID_CREDENTIALS` / `ACCOUNT_LOCKED` (avec `retryAfterSeconds`, D19) sans jamais distinguer e-mail inconnu et mot de passe faux.
- **AUTH-02 (P0)** — `POST /v1/admin/auth/mfa` (`mfaTicket`, `code` à 6 chiffres) : vérifie TOTP (fenêtre ±1 pas de 30 s) ou code SMS à usage unique ; 5 échecs par fenêtre de 15 min verrouillent ; succès renvoie la session (jeton Supabase + rôle).
- **AUTH-03 (P1)** — `POST /v1/admin/auth/mfa/resend` : renvoie un code SMS (si SMS configuré) ; limité à 3 renvois / 15 min / compte (cohérent avec la limite anti-abus §7.2).
- **AUTH-04 (P0)** — « Renvoyer » et « Mot de passe oublié ? » sont fonctionnels : lien e-mail natif Supabase, page de réinitialisation dérivée, action auditée.
- **AUTH-05 (P0)** — La session admin expire après **30 minutes d'inactivité** et au maximum après **8 heures** (valeurs §7.6) ; `POST /v1/admin/auth/logout` révoque la session courante.
- **AUTH-06 (P1)** — Les tentatives de connexion admin (succès et échecs) alimentent l'écran Sécurité (compteur « Échecs connexion (24h) ») et le journal d'audit.
- **AUTH-07 (P2)** — Option « appareil de confiance » (cookie de 30 jours) pour éviter la 2FA à chaque connexion ; désactivable par paramètre plateforme.

### 3.2 Administrateurs et rôles (`admins-roles.html`)

Cet écran est la table des comptes internes : colonnes **Administrateur, E-mail, Rôle, Permissions clés, 2FA** (toutes « Activée » dans la maquette), bouton « **Inviter un administrateur** » en tête. L'invitation crée le compte sans mot de passe connu : un e-mail d'activation (Supabase) invite l'invité à poser son mot de passe puis activer sa 2FA à la première connexion. Le Super admin peut désactiver un admin (révocation immédiate des sessions) et changer son rôle ; aucune suppression physique (les lignes d'audit doivent rester rattachées à un acteur).

- **ADM-01 (P0)** — `GET /v1/admin/admins` : liste paginée (nom, e-mail, rôle, 2FA activée oui/non, statut actif/désactivé, dernière activité).
- **ADM-02 (P1)** — `POST /v1/admin/admins/invite` (e-mail professionnel, nom, rôle) : crée l'identité Supabase, envoie l'e-mail d'invitation ; doublon e-mail → 409 `EMAIL_TAKEN`.
- **ADM-03 (P1)** — `PATCH /v1/admin/admins/{id}` : changement de rôle, désactivation/réactivation ; interdit sur son propre compte pour la désactivation (anti-verrouillage collectif : au moins un Super admin actif doit rester).
- **ADM-04 (P1)** — La désactivation révoque immédiatement toutes les sessions de l'admin concerné ; les actions passées restent visibles dans l'audit.
- **ADM-05 (P2)** — Historique des invitations en attente avec relance.

### 3.3 Profil de l'administrateur (`profil-admin.html`)

Le profil regroupe les réglages personnels : **Changer le mot de passe** (mot de passe actuel + nouveau, « Minimum 12 caractères » — note : la politique entrepreneur est 8+ chez D05 ; l'admin est plus exigeant, à unifier dans un paramètre), **Double authentification** (« Activée via application TOTP et SMS de secours », badge Active) avec parcours d'activation QR + code de secours, et **Sessions actives (2)** listées par appareil, lieu, IP et date (« Chrome • Windows 11 (Douala) • 154.72.160.12 • Session actuelle • En ligne » ; « Safari • macOS (Yaoundé) ») avec bouton « Déconnecter » par session.

- **PRF-01 (P0)** — `PUT /v1/admin/me/password` (ancien, nouveau ≥ 12 caractères) ; les autres sessions restent actives ou sont révoquées au choix du client (paramètre `revokeOthers`).
- **PRF-02 (P1)** — Parcours 2FA : `POST /v1/admin/me/mfa/enroll` (génère le secret TOTP + QR + codes de secours), `POST /v1/admin/me/mfa/verify` (activation), `POST /v1/admin/me/mfa/disable` (Super admin seulement sur le compte d'autrui ; soi-même exigera le mot de passe). Le « SMS de secours » n'est actif que si un fournisseur SMS est configuré (§7.2) — sinon, codes de secours uniquement.
- **PRF-03 (P0)** — `GET /v1/admin/me/sessions` (appareil, IP, lieu approximative, dernier activité, session courante marquée) et `DELETE /v1/admin/me/sessions/{id}` ; toute révocation est auditée.

---

## 4. Pilotage

### 4.1 Vue d'ensemble (`vue-ensemble.html`)

Le tableau de bord agrège l'activité de la plateforme sous un titre daté (« Suivi en temps réel de l'activité comptable, des DSF et de la synchronisation mobile », date du jour). Six **cartes KPI** sont définies précisément afin que le backend calcule des valeurs cohérentes avec les autres écrans : (1) **Utilisateurs actifs** — comptes entrepreneur au statut Actif, avec variation sur 30 jours glissants (« 4 820 • +12,4 % sur 30 jours glissants » ; à noter, la maquette Utilisateurs compte elle « 4 820 comptes enregistrés » dont 4 692 actifs : la définition retenue est **enregistrés** pour le KPI avec sous-libellé actifs — voir §11-Q1) ; (2) **Entreprises enregistrées** avec création du mois (« 3 145 • +184 nouvelles PME ce mois ») ; (3) **Opérations saisies ce mois** (nombre d'écritures du mois calendaire en cours + volume cumulé FCFA ; périmètre montant à trancher, §11-Q2) ; (4) **DSF générées** avec échéance et taux (« 1 284 • Échéance 15/03 • 40,8 % des entreprises ») ; (5) **Taux de synchronisation** (« 99,2 % • 1,4 s moy. • 3 410 appareils actifs » — % des lots sync aboutis sur 24 h, latence moyenne des lots) ; (6) **Alertes bloquantes ouvertes** (« 37 • Action requise • Bloquent le dépôt DSF »), cliquable vers Contrôles.

Sous les KPI, deux graphiques : **Inscriptions mensuelles** (histogramme 12 mois de l'année en cours, nouveaux comptes validés par mois, badge « +18,6 % annuel ») et **Opérations par type** (répartition Recettes/Ventes 54 %, Dépenses & Achats 31 %, TVA & Taxes 10 %, Immobilisations 5 %, plus un indicateur « **Pièces jointes vérifiées : 86,4 %** » = part des opérations justifiables portant un justificatif). En bas, deux cartes : **Erreurs de synchronisation** (« File d'attente mobile hors-ligne • 14 erreurs » détaillées en « Conflits de version : 4 » et « Justificatifs corrompus : 10 — échec envoi photo sur réseau 3G ») avec lien « Résoudre les conflits » vers §7.1, et **Dernières activités** (table Date/Heure, Acteur, Événement, Statut — ex. « Boulangerie Étoile SARL • Génération DSF Exercice 2025 • Générée », « Mireille Tchoumi (Support) • Déverrouillage compte +237 699 42 18 05 • Audit ») avec lien « Voir le journal d'audit ».

- **KPI-01 (P0)** — `GET /v1/admin/overview` renvoie en une réponse : les 6 KPI (avec leurs sous-métriques), la série mensuelle d'inscriptions (12 points), la répartition des opérations par type, le taux de pièces jointes, le détail des erreurs de sync (conflits / justificatifs corrompus) et les N dernières activités (défaut 10). Période de référence : mois calendaire courant, fuseau `Africa/Douala`.
- **KPI-02 (P0)** — Les KPI se calculent en SQL agrégé (pas en chargeant les exercices en mémoire, cf. limite D16) ; les séries mensuelles s'appuient sur une table de comptage quotidienne alimentée par un job (voir §9.3) pour rester conforme à un hébergement gratuit.
- **KPI-03 (P1)** — « Dernières activités » = projection des 10 derniers événements d'audit des **deux** sources : actions admin (journal §7.6) et événements entrepreneur significatifs (génération/export DSF, alerte bloquante levée).

### 4.2 Statistiques et rapports (`statistiques-rapports.html`)

L'écran propose des analyses par **région camerounaise** (« Entreprises par région : Littoral (Douala) 44 %, Centre (Yaoundé) 31 %, Ouest (Bafoussam) 14 %, Nord & Extrême-Nord 11 % ») et par **secteur d'activité** (« Commerce général & détail 48 %, Prestations de services 27 %, Transport & Logistique 15 %, Artisanat & Restauration 10 % »), avec boutons **« Exporter PDF »** et **« Exporter Excel »** en tête. La période d'analyse reste à préciser dans la maquette (§11-Q3) : le backend exposera `period` (mois/trimestre/année) avec défaut « année en cours ».

- **STA-01 (P1)** — `GET /v1/admin/stats/businesses?by=region|sector&period=` : parts en pourcentage + effectifs absolus ; une entreprise est comptée une fois, la région et le secteur sont des attributs de l'entreprise (voir prérequis de données §11-Q4).
- **STA-02 (P1)** — Exports PDF (portrait A4, graphiques + tableaux) et Excel (une feuille par répartition + feuille de paramètres) via l'infrastructure UC13/D38, cible `admin/stats/{period}/…` dans le bucket `exports`, lien signé 10 minutes, export tracé dans l'audit.
- **STA-03 (P2)** — Autres répartitions utiles : par régime fiscal, par statut DSF, croissement région × régime ; ajout de filtre par exercice.

---

## 5. Comptes & Données

### 5.1 Utilisateurs (`utilisateurs.html`) et détail (`detail-utilisateur.html`)

La liste des entrepreneurs est le cœur du travail quotidien du rôle Support : « 4 820 comptes entrepreneurs enregistrés sur l'application mobile », recherche « Nom ou téléphone (+237...) », filtre par statut avec compteurs (« Tous / Actif (4 692) / Verrouillé (89) / Suspendu (39) »), **filtres enregistrés** en chips (« Comptes verrouillés », « Inscrits cette semaine ») et pagination (« Affichage de 1 à 4 sur 4 820 », pages 1–3). Colonnes : **Téléphone, Nom complet, Entreprises** (compteur, triable), **Inscription**, **Dernière connexion**, **Statut**, **Actions** — deux icônes par ligne selon le statut : `visibility` (ouvrir le détail) puis `lock` (verrouiller un actif), `lock_open` (déverrouiller un verrouillé) ou `check_circle` (réactiver un suspendu). Bouton « Exporter CSV » en tête.

Le **détail utilisateur** ouvre la fiche complète : en-tête (nom, badge statut, « +237 677 45 12 89 • Inscrite le 14/12/2026 »), **quatre actions sensibles** (« Réinitialiser mot de passe », « Verrouiller », « Déverrouiller », « Suspendre ») puis trois blocs : **Informations du compte** ; **Entreprises (2)** (cartes cliquables « Éts Bello Commerce Général • P051910293847B • Régime Simplifié », « Mercerie Moderne Akwa • P092184736201M • Impôt Libératoire », lien « Voir tout ») ; **Appareils mobiles (2)** (« Samsung Galaxy A54 • Android 14 • Sync 16/12/2026 • Principal », « Tecno Camon 20 • Android 13 • Sync 04/12/2026 • Secondaire ») ; **Historique de connexion** (table Date/Heure, Appareil avec version d'app « Samsung Galaxy A54 (v2.4.1) », Adresse IP, Résultat — « Succès (SMS OTP) », « Succès »). La **modale de confirmation de suspension** est maquettée avec un texte contractuel à reprendre tel quel : « Aminatou Bello (+237 677 45 12 89) ne pourra plus se connecter à l'application mobile ni synchroniser ses opérations. Cette action est journalisée dans l'audit. » — boutons « Annuler » / « Confirmer la suspension ».

- **USR-01 (P0)** — `GET /v1/admin/users?search=&status=&page=` avec compteurs par statut ; tri sur le nombre d'entreprises ; filtres enregistrés = combinaisons prédéfinies serveur (`preset=locked`, `preset=signup_7d`).
- **USR-02 (P0)** — Le **statut Suspendu est un nouvel état** distinct du verrouillage : verrouillé = mécanisme anti-forcebrute temporaire (5 échecs/15 min, D19) qui se lève seul ; suspendu = décision d'administration persistante qui bloque **connexion et synchronisation** jusqu'à réactivation, sans supprimer de données (la suppression de compte reste à l'initiative de l'utilisateur seul, D40). Les endpoints sync (UC14) et les uploads de justificatifs renvoient 403 `ACCOUNT_SUSPENDED` pour un compte suspendu.
- **USR-03 (P0)** — Actions : `POST /v1/admin/users/{id}/lock` (verrouillage manuel immédiat, révoque les sessions), `/unlock` (remet compteur et verrou à zéro — correspond à l'action « Déverrouillage compte » de l'audit), `/suspend`, `/reactivate` ; chacune exige un motif (`reason`) journalisé, et la suspension confirme via la modale maquettée (texte ci-dessus).
- **USR-04 (P1)** — « Réinitialiser mot de passe » : l'admin déclenche l'émission d'un **nouveau code de récupération** (mécanisme D32) communiqué hors bande, ou d'un SMS si le fournisseur est configuré (§11-Q5) ; l'action est auditée sans jamais exposer l'ancien mot de passe.
- **USR-05 (P1)** — Détail : `GET /v1/admin/users/{id}` (identité, statut, dates, entreprises avec NIU + régime, liens vers détail entreprise) ; `GET /v1/admin/users/{id}/devices` (appareils avec OS, version d'app, dernière sync, principal/secondaire) ; `GET /v1/admin/users/{id}/login-history` (20 derniers événements : date, appareil+version, IP, résultat).
- **USR-06 (P1)** — L'appareil « principal » est le dernier ayant synchronisé ; les appareils ne sont pas supprimables par l'admin au MVP (le retrait se fera par révocation de session à terme).
- **USR-07 (P1)** — Export CSV des utilisateurs (filtres courants appliqués), colonnes identiques à la liste ; export tracé.
- **USR-08 (P2)** — Recalcul forcé des compteurs de statut si nécessaire ; détection des comptes sans connexion depuis N jours (segment de ciblage §7.4).

### 5.2 Entreprises (`entreprises.html`) et détail (`detail-entreprise.html`)

La liste entreprises donne la vue dossier : « 3 145 entités économiques suivies pour l'impôt libératoire, le régime simplifié et le régime réel », recherche « Nom, NIU ou propriétaire... », filtre **régime fiscal** (Impôt Libératoire / Régime Simplifié / Régime Réel), pagination et « Exporter CSV ». Colonnes : **Nom de l'entreprise, Propriétaire, Activité, NIU, Régime, Exercices, Opérations, Actions** (`visibility`) ; les compteurs d'exercices et d'opérations sont des agrégats serveur (ex. Quincaillerie du Littoral : 3 exercices, 1 428 opérations).

Le **détail entreprise** affiche l'identification (« NIU : M041912784512A • Propriétaire : Samuel Fotso • Douala, Akwa » + badge « Régime Simplifié »), trois **totaux financiers de l'exercice en cours** calculés côté serveur avec les mêmes règles que le tableau de bord mobile (UC10/UC12 en SQL agrégé) : « Chiffre d'affaires (2025) : 38 450 000 FCFA • 812 écritures de ventes », « Charges & Achats (2025) : 26 120 000 FCFA • 616 écritures de dépenses », « Résultat net estimé : 12 330 000 FCFA • Avant régularisation TVA » ; puis le tableau **Exercices & DSF générées** (2025 Ouvert / DSF « En préparation » ; 2024 Clôturé / DSF « Exportée (11/03/2025) ») et **Alertes ouvertes (2)** (cartes « Bloquantes » : « R-04 • TVA collectée incohérente — Écart de 185 000 FCFA sur les factures d'octobre 2025 », « R-11 • Justificatif manquant — 3 achats supérieurs à 100 000 FCFA sans pièce jointe »), chaque alerte renvoyant vers Contrôles.

- **ENT-01 (P0)** — `GET /v1/admin/businesses?search=&regime=&page=` (champs de liste + compteurs `fiscalYears`, `operations`) ; export CSV.
- **ENT-02 (P0)** — `GET /v1/admin/businesses/{id}` : identification complète, totaux de l'exercice courant (recalculés à la demande, cache court), liste des exercices avec période, statut D17 et DSF associée (numéro + statut), alertes ouvertes triées par gravité.
- **ENT-03 (P1)** — Les liens NIU (14 caractères) et régime sont validés à l'affichage ; l'admin **ne modifie pas** les données d'identification (propriété de l'entrepreneur) — aucune route d'édition entreprise côté admin au MVP.

### 5.3 Exercices comptables globaux (`exercices.html`)

Vue transversale « Liste globale des exercices ouverts et clôturés avec leur DSF associée » : filtres **Année** (« Exercice 2025 / 2024 ») et **Statut** (Ouvert / Clôturé), « Exporter CSV ». Colonnes : **Entreprise, Exercice, Période (01/01/2025 - 31/12/2025), Statut, DSF associée (numéro + statut, ex. « DSF-2025-0419 (En préparation) »), Total écritures**. C'est un écran de consultation pure : l'ouverture, la clôture et la réouverture restent des actions de l'entrepreneur (machine à états D17) ; le portail ne propose aucun bouton de mutation — cohérent avec l'intégrité fiscale.

- **EXP-01 (P1)** — `GET /v1/admin/fiscal-years?year=&status=&page=` joint entreprise + DSF ; le filtre année porte sur l'année de début de période ; le statut affiché est l'état courant de la machine D17 (incluant « bloqué » dérivé des alertes, §6.1).
- **EXP-02 (P1)** — Export CSV identique aux colonnes ; tracé.

### 5.4 Opérations en lecture seule (`operations.html`, `detail-operation.html`)

La liste globale des écritures porte le badge « **Lecture seule (intégrité fiscale)** » : aucun bouton de création/modification/annulation n'existe sur ce portail — c'est un choix de conformité à préserver dans le code (aucune route d'écriture opération côté admin). Les filtres sont riches : **Type** (Recette / Dépense / TVA-Taxe), **Mode de paiement** (« MTN MoMo / Orange Money », Espèces, Virement bancaire), **Statut sync** (Synchronisée / En attente / En erreur), **Justificatif** (Avec pièce jointe / Sans justificatif), **Période** (plage 01/12/2026 - 16/12/2026). Colonnes : **Date, Entreprise, Type, Montant, Catégorie** (format « 701 • Ventes marchandises » — numéro SYSCOHADA + libellé, cf. §6.4), **Paiement, Sync** (OK/Erreur), **Justificatif** (icône `attach_file` ou `remove`), **Détail** (`visibility`). Export CSV en tête.

Le **détail opération** (« OP-2026-08412 • Recette • Synchronisée • Éts Bello Commerce Général • Saisie le 16/12/2026 à 08:14 ») présente les **Détails comptables** (montant 485 000 FCFA, catégorie, mode de paiement, justificatif téléchargeable via lien signé — les justificatifs restent dans le bucket privé `receipts`, D13/D38) et surtout l'**Historique des versions et modifications** : « Traçabilité complète (v1 → v2) depuis l'appareil mobile », v1 « Création hors-ligne — 16/12/2026 08:14 • Aminatou Bello (Samsung Galaxy A54) — Saisie initiale : Recette 458 000 FCFA • Compte 701 • MTN MoMo », v2 « Version actuelle — 16/12/2026 08:21 — passage de 458 000 à 485 000 FCFA et ajout du justificatif Facture_N1042.pdf ». Cette traçabilité suppose de conserver les versions successives (voir SYN-05, écart D42).

- **OPS-01 (P0)** — `GET /v1/admin/operations?businessId=&type=&payment=&syncStatus=&receipt=&from=&to=&page=` ; jointure entreprise et catégorie ; le statut sync est celui du dernier lot UC14 (D42).
- **OPS-02 (P0)** — `GET /v1/admin/operations/{id}` : fiche complète + lien signé (10 min) du justificatif + historique des versions (numéro, source « hors-ligne »/« sync », appareil, horodatage, deltas affichables).
- **OPS-03 (P1)** — Le justificatif est **vérifié** côté serveur (type MIME, taille ≤ 5 Mo — même règle que l'upload mobile) avant d'offrir le lien ; une pièce corrompue est marquée (cf. « Justificatifs corrompus », §7.1).
- **OPS-04 (P1)** — Export CSV avec les filtres courants ; tracé.
- **OPS-05 (P0)** — Aucune route d'écriture d'opération n'existe sous `/v1/admin/*` (garantie structurale, testée).

---

## 6. Fiscalité & DSF

### 6.1 Suivi des DSF (`suivi-dsf.html`)

C'est l'écran de pilotage de l'échéance légale : sous le titre « Avancement des Déclarations Statistiques et Fiscales par exercice comptable » s'affichent les actions « Exporter CSV », « Modèles de DSF » (vers §6.2) et « **Envoyer un rappel DSF** » (rappel de masse, §7.3), puis la **bannière d'échéance** : « Date limite légale de dépôt : 15/03/2026 — 1 284 générées • 642 prêtes ou exportées • 37 exercices bloqués par des alertes de cohérence — Exercice fiscal 2025 ». La liste est filtrable par recherche « Entreprise ou NIU... » et par **statut DSF** (« Tous / Ouverte / En préparation / Prête / Générée / Exportée / Clôturée ») avec pagination.

Les six statuts du filtre correspondent exactement à la machine à états unique de **D17** (`OPEN → IN_PREPARATION → BLOCKED | READY → GENERATED → EXPORTED → CLOSED`) : Ouverte = OPEN, En préparation = IN_PREPARATION, Prête = READY, Générée = GENERATED, Exportée = EXPORTED, Clôturée = CLOSED ; l'état BLOCKED n'apparaît pas dans le filtre car « bloqué » est présenté comme un **compteur dérivé** (« 37 exercices bloqués par des alertes de cohérence » = exercices non clôturés portant au moins une alerte bloquante ouverte). Colonnes du tableau : **Entreprise & NIU** (deux lignes : nom puis « M041912784512A • Régime Simplifié »), **Exercice**, **Statut DSF**, **Alertes bloquantes** (« 2 bloquantes » / « 0 alerte »), **Dernier rappel** (date), **Actions** : `send` (envoyer un rappel individuel) et `visibility` (ouvrir le détail entreprise/DSF).

- **DSF-01 (P0)** — `GET /v1/admin/dsf?year=2025&status=&search=&page=` : une ligne par (entreprise, exercice) portant une DSF, avec compteurs de la bannière (`generatedCount`, `readyOrExportedCount`, `blockedCount`).
- **DSF-02 (P1)** — `POST /v1/admin/dsf/{fiscalYearId}/reminder` : rappel individuel (push, et SMS si configuré) ; `POST /v1/admin/dsf/reminders` avec cible (tous les exercices de l'année, ou filtrés par statut) ; enregistre « Dernier rappel », respecte une limite anti-spam (1 rappel / entreprise / 7 jours sauf action Super admin), auditée.
- **DSF-03 (P1)** — La bannière est paramétrable : la date limite (15/03) et le millésime de l'exercice viennent des paramètres plateforme (§7.6), pas du code.
- **DSF-04 (P2)** — Téléchargement du dossier DSF d'un exercice depuis le détail (PDF/XLSX générés par UC13 dans le bucket `exports`, lien signé).

### 6.2 Modèles de DSF (`modeles-dsf.html`)

Écran d'édition du **modèle de document préparatoire** (« Édition des états financiers et des sections du document préparatoire DSF (millésime 2025) »), avec « Publier la version » en tête. La liste des **États et sections** est réordonnable par glisser-déposer (icônes `drag_indicator`) : « 01. Fiche d'identification & NIU — Tous régimes • Obligatoire — Actif », « 02. Bilan SYSCOHADA (Actif / Passif) — Régime Simplifié & Réel • 24 rubriques — Actif », « 03. Compte de résultat — Tous régimes • 18 rubriques — Actif », « 04. Notes annexes & État TVA — Régime Réel uniquement — Optionnel ». Chaque section s'édite dans le panneau « Éditer la section 01 » : **Titre de l'état** (texte), **Régimes concernés** (Tous les régimes / Régime Simplifié & Réel / Régime Réel uniquement), **Instructions DGI affichées** (texte long : « Vérifiez le numéro NIU à 14 caractères et le centre des impôts de rattachement avant exportation »), bouton « Mettre à jour la section ».

Le modèle ainsi défini doit devenir la **source du générateur UC13** : l'ordre des états, leur applicabilité par régime et les instructions insérées dans le PDF/Excel en découlent. La « publication » crée une **version figée** du modèle : les DSF déjà générées restent rattachées à la version qui les a produites (reproductibilité), et les générations suivantes utilisent la version publiée — ce qui répond à la règle D17/D38 « un exercice rouvert invalide la DSF » sans changer le mécanisme.

- **MDL-01 (P1)** — `GET /v1/admin/dsf-templates/current` (sections ordonnées avec tous leurs attributs) ; `PATCH /v1/admin/dsf-templates/sections/{id}` (titre, régimes, obligation/optionnalité, instructions, actif) ; `PATCH /v1/admin/dsf-templates/order` (nouvel ordre complet).
- **MDL-02 (P1)** — `POST /v1/admin/dsf-templates/publish` : crée la version publiée (numéro incrémental, millésime, horodatage, auteur) ; l'édition se fait toujours sur un brouillon, jamais directement sur la version publiée.
- **MDL-03 (P2)** — `GET /v1/admin/dsf-templates/versions` (historique des versions publiées + diff des sections) ; réactivation d'une version antérieure.
- **MDL-04 (P1)** — Le générateur UC13 lit la version publiée au moment de la génération et l'enregistre dans les métadonnées du document (« modèle vN ») ; les 4 sections par défaut sont semées par la migration initiale.

### 6.3 Contrôles de cohérence (`controles-coherence.html`) et règles (`regles-controle.html`)

Les **Contrôles** centralisent les alertes détectées sur toutes les comptabilités (« Alertes automatiques détectées sur les comptabilités avant la génération de la DSF ») : trois compteurs de synthèse (« Alertes bloquantes 37 », « Avertissements 124 », « Résolues (30j) 489 »), bouton « Configurer les règles » vers l'écran de règles, filtres **gravité** (Toutes / Bloquant uniquement / Avertissement) et **règle** (« Toutes les règles / R-01 • Équilibre Actif / Passif / R-04 • Cohérence TVA collectée / R-11 • Seuil justificatif obligatoire »). Le tableau liste : **Règle** (code), **Gravité**, **Entreprise & Exercice** (« Quincaillerie du Littoral SARL (2025) »), **Anomalie détectée** (message français explicite : « TVA collectée (19,25 %) inférieure au chiffre d'affaires taxable : écart 185 000 FCFA », « Déséquilibre Bilan : Total Actif ≠ Total Passif (42 500 FCFA) », « 2 écritures de charges ≥ 100 000 FCFA sans pièce justificative numérisée »), **Date**.

L'écran **Règles de contrôle** configure le référentiel : table **Code / Condition logique / Gravité / État** avec des conditions en pseudo-formule versionnable — `total_actif == total_passif`, `tva_collectee >= ca_taxable * 0.1925`, `depense >= 100000 => justificatif != null` — toutes « Activée ». Le formulaire « Ajouter ou modifier une règle » comporte : **Code règle** (R-18), **Condition** (zone de texte), **Gravité** (« Bloquant (empêche DSF) / Avertissement »), case « **Règle activée sur la plateforme** » et « Enregistrer la règle ». La gravité bloquante fait le lien avec UC10/UC12 : une alerte bloquante ouverte maintient l'exercice en BLOCKED et empêche la génération DSF.

Le backend exécute déjà les contrôles par exercice (UC10/UC11 : `POST .../checks`, `GET .../alerts`, migration `0002_alerts.sql`) ; le portail ajoute la **dimension plateforme** : exécution planifiée sur tous les exercices ouverts, persistance centralisée, filtrage et levée automatique quand l'entrepreneur corrige.

- **RGL-01 (P1)** — `GET /v1/admin/control-rules` ; `POST /v1/admin/control-rules` ; `PATCH /v1/admin/control-rules/{id}` (condition, gravité, activée) ; toute modification est versionnée (ancienne valeur conservée) et auditée.
- **RGL-02 (P1)** — Les conditions ne sont **pas évaluées par `eval`** : mini-langage contrôlé (identifiants des agrégats calculés : `total_actif`, `total_passif`, `ca_taxable`, `tva_collectee`, `depense`, `justificatif` ; opérateurs comparaison/arithmétique/ET-OU ; constantes numériques) compilé puis évalué en bac à sable ; syntaxe invalide → 422 `INVALID_RULE` avec position de l'erreur.
- **RGL-03 (P0)** — `GET /v1/admin/alerts?severity=&ruleId=&status=open&from=&to=&page=` + compteurs de synthèse ; une alerte porte : règle, gravité au moment de la détection, entreprise, exercice, message français (paramétré avec les valeurs chiffrées), date de détection, date de résolution.
- **RGL-04 (P1)** — Job de balayage : pour chaque exercice non clôturé, évaluer les règles activées (planifié quotidien + déclenchement après sync d'un lot) ; créer les alertes nouvelles, **lever** celles qui ne sont plus vérifiées (statut résolue, compteur « Résolues (30j) ») ; regrouper par (entreprise, exercice, règle) pour éviter le doublon.
- **RGL-05 (P2)** — La désactivation d'une règle n'efface pas ses alertes existantes (historique conservé) ; la réédition d'une condition invalide les alertes ouvertes de cette règle qui seront réévaluées au balayage suivant.

### 6.4 Plan SYSCOHADA (`plan-syscohada.html`)

Le référentiel « Correspondance entre les catégories simplifiées de l'app mobile et les numéros de comptes OHADA » se présente en table : **Catégorie mobile / Compte SYSCOHADA / Nature / Rubrique DSF** — « Ventes de marchandises → 701 → Produit → TA • Chiffre d'affaires », « Achats de stock → 601 → Charge → RA • Achats marchandises », « Loyer boutique / bureau → 622 → Charge → RG • Services extérieurs », « TVA facturée (collectée) → 4431 → Tiers → DK • Dettes fiscales ». Le formulaire « **Ajouter une correspondance** » saisit : Libellé app mobile (« Ex. Frais Mobile Money »), Numéro de compte SYSCOHADA (631), Rubrique DSF cible (« RH • Autres charges »), bouton « Enregistrer la catégorie ».

Cette table est le pont entre la saisie simplifiée du mobile et les états DSF : c'est elle qui alimente la colonne « Catégorie » de l'écran Opérations (« 701 • Ventes marchandises ») et le classement des lignes DSF (rubriques TA, RA, RG, DK, RH...). Aujourd'hui les catégories sont des données applicatives par entrepreneur (UC des catégories, D42 : « les catégories passent par leurs routes ») ; la maquette introduit un **catalogue de référence administré** — décision à trancher : le catalogue propose les correspondances standard, l'entrepreneur garde ses catégories personnalisées rattachées à une entrée du catalogue (voir §11-Q7).

- **SYS-01 (P1)** — `GET /v1/admin/account-mappings` ; `POST /v1/admin/account-mappings` (libellé unique 409 si doublon actif, numéro de compte validé par le pattern SYSCOHADA, rubrique DSF dans la liste fermée TA/RA/RG/DK/RH/… selon le millésime) ; `PATCH /v1/admin/account-mappings/{id}` (actif/inactif, correction) ; audit complet.
- **SYS-02 (P1)** — La désactivation d'une correspondance n'impacte pas les opérations historiques (leur compte reste figé dans la ligne DSF) ; elle retire seulement le libellé des propositions de l'app.
- **SYS-03 (P2)** — Import de masse d'un plan de correspondances (CSV) et gestion par millésime SYSCOHADA (la « Mise à jour SYSCOHADA v2.4 » citée dans l'historique des campagnes §7.4 suggère une évolution référentielle annoncée aux utilisateurs).

---

## 7. Plateforme

### 7.1 Monitoring de la synchronisation (`monitoring-sync.html`) et résolution de conflits (`resolution-conflit.html`)

Le monitoring expose cinq KPI : « **En attente 128** » (mutations dans les files hors-ligne non encore reçues/appliquées), « **En erreur 14** », « **Conflits à résoudre 4** », « **Durée moyenne 1,4 s** » (traitement d'un lot sync), « **Appareils connectés 3 410** » (appareils ayant vu le serveur sur 24 h). La table « **Conflits et erreurs à traiter** » liste : Entreprise/Appareil (« Quincaillerie du Littoral • Galaxy A54 »), **Type** (« Conflit version » / « Erreur réseau »), **Objet** (opération « OP-2026-08391 » ou « Justificatif #9912 »), **Horodatage**, **Action** — `Arbitrer` (vers la résolution de conflit) ou `Relancer` (rejouer la mutation/le téléversement).

L'écran de **résolution** compare côte à côte les deux versions d'une opération : « Version A • Mobile (Hors-ligne) — 16/12/2026 08:32 → Conserver la Version A (Mobile) » et « Version B • Serveur (Actuelle) — 15/12/2026 18:10 → Conserver la Version B (Serveur) », avec la règle de conservation : « La version non retenue reste archivée en lecture seule pendant 10 ans conformément aux obligations OHADA ».

C'est le principal **écart fonctionnel avec D42** (« le serveur fait autorité, dernier reçu gagne ») : le comportement automatique reste la voie normale, mais le serveur doit **conserver les deux versions** quand un conflit est détecté (deux écritures concurrentes sur la même opération depuis des bases differentes) au lieu d'écraser silencieusement, afin d'alimenter l'arbitrage manuel. Le conflit « en attente d'arbitrage » est rare par construction ; tant qu'il n'est pas arbitré, la version serveur reste effective côté comptabilité (le mobile est informé par le curseur `changes`).

- **SYN-01 (P1)** — `GET /v1/admin/sync/metrics` : les 5 KPI (fenêtres : file en attente = mutations acceptées non appliquées ; erreurs 24 h ; conflits ouverts ; latence moyenne des lots 24 h ; appareils actifs 24 h).
- **SYN-02 (P1)** — `GET /v1/admin/sync/queue?kind=conflict|error&page=` : file des conflits et erreurs avec objet, entreprise, appareil, horodatage.
- **SYN-03 (P1)** — `POST /v1/admin/sync/queue/{id}/retry` : rejoue la mutation en erreur (justificatif corrompu inclus : nouvelle demande d'upload URL) ; `GET /v1/admin/sync/queue/{id}` détail du dernier échec (erreur transport, code HTTP, taille).
- **SYN-04 (P1)** — `GET /v1/admin/sync/conflicts/{id}` : présentation structurée des deux versions (payloads diffés champ par champ, sources, horodatages) ; `POST /v1/admin/sync/conflicts/{id}/resolve` (`keep: A|B`, motif) : applique la version retenue comme nouvelle version courante, **archive la perdante** (lecture seule, rétention 10 ans), notifie l'appareil concerné via le flux `changes`, audit complet.
- **SYN-05 (P1)** — Conservation des versions : chaque application de mutation UC14 enregistre la version précédente (voir `operation_versions`, §9.3) — c'est ce qui rend possibles l'historique v1→v2 du détail opération (§5.4) et l'archivage OHADA.
- **SYN-06 (P2)** — Détection de l'intégrité des justificatifs (somme de contrôle à l'upload ; échec → « Justificatif corrompu » dans la file) et statistique de fiabilité réseau par opérateur.

### 7.2 Fournisseur SMS (`fournisseur-sms.html`)

L'écran supervise les envois SMS de la plateforme : « Journal des envois OTP et rappels DSF, suivi des quotas et protection anti-abus ». Quatre indicateurs : « **Quota mensuel utilisé 18 420 / 25 000** », « **Coût cumulé (Décembre) 368 400 FCFA** » avec « 20 FCFA / SMS envoyé », « **Alertes d'abus & Limite : 2 numéros bloqués** », « **Limite : 3 renvois / 15 min** ». Le **journal des SMS envoyés** liste : **Code / Type** (« OTP-••84 (Connexion) », « RAPPEL-DSF »), **Destinataire masqué** (« +237 677 •• •• 89 » — le numéro n'est jamais affiché en clair dans ce journal), **Statut** (« Délivré » / « Échec opérateur »), **Coût** (0 FCFA en échec), **Date**.

Point de décision majeur : le backend actuel n'envoie **aucun SMS** (D32 : codes de récupération ; D41 : identité technique sans SMS) alors que les maquettes supposent des SMS OTP de connexion (l'historique de connexion du détail utilisateur montre « Succès (SMS OTP) »), des rappels DSF SMS et un fournisseur facturé. Deux trajectoires possibles — (a) **TOTP d'abord** : la 2FA admin est TOTP-only au MVP (gratuit), le module SMS reste une maquette d'exploitation avec journal alimenté par les seuls rappels si un fournisseur est configuré plus tard ; (b) **fournisseur réel** : intégrer une API SMS (coût ~20 FCFA/SMS, quota à configurer) pour OTP, rappels et campagnes. Le choix conditionne AUTH-03, USR-04, DSF-02 et NTF-01 (détail §11-Q5).

- **SMS-01 (P2)** — Abstraction `SmsProvider` dans `infrastructure` (envoi, statut de délivrance, coût) avec implémentation factice journalisée tant qu'aucun fournisseur n'est retenu ; les limites anti-abus (3 renvois/15 min, blocage des numéros à répétition) s'appliquent **indépendamment** du fournisseur.
- **SMS-02 (P2)** — `GET /v1/admin/sms/metrics` (quota, coût, blocages) et `GET /v1/admin/sms/logs?type=&status=&page=` (destinataire masqué) ; configuration du plafond mensuel et de la limite de renvoi dans les paramètres plateforme (§7.6) avec coupure protectrice à l'échéance du quota.

### 7.3 Notifications et rappels (`notifications-rappels.html`)

L'outil de campagnes envoie « des rappels push mobiles et SMS ciblés » : le **composeur** comporte le **Ciblage des destinataires** (segments fermés : « DSF non générées (1 861 entreprises) », « Entreprises avec alertes bloquantes (37) », « Tous les utilisateurs actifs (4 820) »), le **Titre du message** (« Rappel : Échéance DSF le 15 mars 2026 ») et le **Contenu** (« Finalisez vos écritures 2025 et levez vos alertes de cohérence avant le 15/03/2026 pour générer votre DSF sans pénalité »), puis « **Envoyer la campagne** ». L'**Historique des envois** liste : titre, date, destinataires et canaux (« 15/12/2026 • 1 861 destinataires • Push + SMS », « 01/12/2026 • 4 820 destinataires • Push »), statut « Envoyé ».

Le push mobile suppose un canal de notifications (FCM) côté app — **hors périmètre backend actuel** : le backend ajoute l'envoi et la traçabilité, l'app mobile devra afficher (nouveau flux mobile à planifier, voir §11-Q8). Les segments sont des requêtes réutilisables : DSF non générées = exercices de l'année en cours sans DSF générée ; alertes bloquantes = entreprises avec ≥ 1 alerte bloquante ouverte ; actifs = comptes au statut Actif.

- **NTF-01 (P1)** — `POST /v1/admin/campaigns` (`target`, `title`, `body`, `channels: push|sms`) : calcule le ciblage, retourne le nombre de destinataires **avant** confirmation si `dryRun=true` ; l'envoi réel est asynchrone (file), quota SMS respecté, campagnes plafonnées (ex. 5 / jour) et auditées.
- **NTF-02 (P1)** — `GET /v1/admin/campaigns?page=` : historique (titre, date, canaux, destinataires visés/délivrés, statut Envoyé|Échec|En cours) ; détail par campagne avec compteur d'échecs par canal.
- **NTF-03 (P2)** — Segments personnalisés (par région, régime, dernière connexion ≥ N jours) ; planification d'envoi différé ; reprise d'une campagne échouée.

### 7.4 Sécurité de la plateforme (`securite.html`) et journal d'audit (`journal-audit.html`)

La **Sécurité** surveille « comptes verrouillés, tentatives échouées, sessions actives et appareils suspects » : quatre KPI (« Comptes verrouillés 89 », « Échecs connexion (24h) 142 », « Sessions admin actives 7 », « Appareils suspects 3 »), bouton « Journal d'audit », et une table « **Alertes de sécurité et tentatives suspectes** » : Date, Compte/Appareil (« +237 699 42 18 05 » / « Appareil rooté détecté (Infinix X68) »), Adresse IP, Événement (« Verrouillé (5 essais) » / « Appareil suspect »), **Action** (`Déverrouiller` / `Révoquer session`). Le **journal d'audit** (accès depuis « Retour à la sécurité ») liste : Date/Heure, Administrateur (« Mireille Tchoumi (Support) »), **Action** (« Déverrouillage compte », « Modification règle », « Export DSF CSV »), **Cible** (« +237 699 42 18 05 », « R-04 (TVA collectée) », « Lot Exercice 2025 »), **Adresse IP**, avec « Exporter CSV ».

Les événements à journaliser (liste contractuelle pour le middleware d'audit) : connexions admin (succès/échec/2FA), verrouillage manuel, déverrouillage, suspension/réactivation, réinitialisation de mot de passe par admin, création/modification/désactivation d'admin et changement de rôle, modification de règle de contrôle (avant/après), publication de modèle DSF, ajout/modification de correspondance SYSCOHADA, modification des paramètres plateforme, envoi de campagne, rappel DSF, export (CSV/PDF/Excel avec filtres), résolution de conflit, relance de mutation, révocation de session, réponse et changement de statut de ticket. Le journal est **append-only** (aucune route de modification), paginé, filtrable et exportable.

- **SEC-01 (P1)** — `GET /v1/admin/security/overview` : les 4 KPI + table des alertes récentes (verrouillages automatiques, appareils signalés) ; les « appareils suspects » s'appuient sur un signal d'intégrité transmis par l'app (P2 côté mobile, §11-Q9).
- **SEC-02 (P1)** — `POST /v1/admin/security/users/{id}/unlock` (raccourci de USR-03 depuis cet écran) ; `POST /v1/admin/security/sessions/{id}/revoke` (révocation d'une session entrepreneur ou admin) ; toutes deux auditées.
- **AUD-01 (P0)** — `GET /v1/admin/audit?actor=&action=&target=&from=&to=&page=` + export CSV ; rétention ≥ 1 an (la maquette fixe 10 ans pour les versions d'opérations archivées, obligation OHADA distincte).
- **AUD-02 (P0)** — Middleware d'audit sur toutes les routes `/v1/admin/*` d'action : écrit la ligne avant la réponse (statut inclus), jamais pour les GET de consultation (sauf exports).

### 7.5 Support utilisateurs (`support.html`)

Le module gère les « Tickets ouverts depuis l'application mobile, assignation et suivi des réponses » : une **liste de tickets** avec référence, statut, objet et demandeur (« #TK-2048 En cours — Erreur TVA sur DSF 2025 — Samuel Fotso • 16/12/2026 08:25 », « #TK-2047 Ouvert — Code SMS non reçu (MTN) — Chantal Mbarga », « #TK-2044 Résolu — Export PDF illisible — Aminatou Bello ») ; à droite, la **conversation** du ticket sélectionné : fil d'échanges horodatés (message utilisateur puis réponse Support), **Assigner à** (liste des admins : « Mireille Tchoumi (Support) », « Alain Kamga (Fiscaliste) »), **Statut du ticket** (En cours / Ouvert / Résolu), zone de réponse « Rédiger une réponse à l'utilisateur... » et bouton « **Envoyer la réponse** ».

Le backend ajoute : création de ticket (depuis l'app mobile, flux à prévoir : sujet + message + contexte technique embarqué : entreprise, exercice, version d'app), fil d'échanges bidirectionnel (la réponse est livrée à l'utilisateur par push/notification in-app ; canal SMS optionnel), cycle de vie Ouvert → En cours → Résolu (réouvert possible), assignation unique avec notification à l'assigné.

- **SPP-01 (P1)** — `GET /v1/admin/tickets?status=&assignee=&search=&page=` ; `GET /v1/admin/tickets/{id}` (fils complet) ; `POST /v1/admin/tickets/{id}/messages` (réponse) ; `PATCH /v1/admin/tickets/{id}` (statut, assigné) ; création côté mobile : `POST /v1/tickets` (route entrepreneur standard, pas admin).
- **SPP-02 (P2)** — Modèles de réponses ; métriques (délai première réponse, résolution) ; Pièce jointe à un ticket.

### 7.6 Paramètres de la plateforme (`parametres-plateforme.html`)

Un seul écran regroupe les réglages globaux sous le sous-titre « Règles de sécurité, validité des codes SMS et calendrier fiscal légal », avec un lien « Administrateurs & rôles » (vers §3.2) et deux groupes de champs : **Sécurité & Sessions** — « Durée maximale de session (heures) = 8 », « Délai d'inactivité (minutes) = 30 », « Essais avant verrouillage = 5 », « Durée du verrouillage (minutes) = 15 » — et **SMS & Calendrier fiscal** — « Validité des codes SMS OTP (minutes) = 10 », « Durée d'un exercice comptable (mois) = 12 », « Date limite annuelle de dépôt DSF = 15/03 » — puis « **Enregistrer les paramètres** ».

Ces valeurs existent pour certaines en dur dans l'API (5 essais / 15 minutes : D19 ; exercice de 12 mois : D18) : les rendre **éditables et auditées** est un changement de fond assumé — les constantes deviennent des valeurs par défaut semées en base, lues à chaque usage. Les effets sont immédiats pour les nouveaux événements (une session déjà ouverte garde sa durée), et la modification est interdite au rôle Support/Fiscaliste. Validation : entiers positifs bornés (session 1–24 h, inactivité 5–120 min, essais 3–10, verrouillage 5–1440 min, OTP 5–30 min, exercice 1–24 mois, date limite au format JJ/MM dans l'année courante).

- **PAR-01 (P1)** — `GET /v1/admin/settings` (dictionnaire typé) ; `PUT /v1/admin/settings` (partiel, diff journalisé dans l'audit avant/après) ; lecture par les autres modules via un cache court (60 s) pour ne pas ajouter une requête par requête.
- **PAR-02 (P1)** — Un paramètre inconnu ou hors bornes → 422 `INVALID_SETTING` avec `field` (contrat D21) ; l'écran affiche la dernière modification (qui, quand) sous le formulaire.

---

## 8. Exigences consolidées et priorisation

### 8.1 Récapitulatif par module

Le tableau suivant récapitule les 81 exigences numérotées du document, avec leur répartition par priorité et une estimation d'effort de développement backend (S = ½–1 jour, M = 2–3 jours, L = 4–5 jours, hors tests d'intégration). Cette estimation suppose la réutilisation directe du socle existant (contrat d'erreur, exports, vérification de jeton) décrite au §9.4.

| Module | Exigences | P0 | P1 | P2 | Effort |
|---|---|---|---|---|---|
| Coque & recherche globale (GLO) | 3 | 2 | 1 | 0 | M |
| Authentification admin (AUTH) | 7 | 4 | 2 | 1 | L |
| Administrateurs & rôles (ADM, ROL) | 9 | 4 | 4 | 1 | M |
| Profil admin (PRF) | 3 | 2 | 1 | 0 | S |
| Vue d'ensemble (KPI) | 3 | 2 | 1 | 0 | M |
| Statistiques (STA) | 3 | 0 | 2 | 1 | M |
| Utilisateurs (USR) | 8 | 3 | 4 | 1 | L |
| Entreprises (ENT) | 3 | 2 | 1 | 0 | M |
| Exercices (EXP) | 2 | 0 | 2 | 0 | S |
| Opérations (OPS) | 5 | 3 | 2 | 0 | M |
| Suivi DSF (DSF) | 4 | 1 | 2 | 1 | M |
| Modèles DSF (MDL) | 4 | 0 | 3 | 1 | M |
| Contrôles & règles (RGL) | 5 | 1 | 3 | 1 | L |
| Plan SYSCOHADA (SYS) | 3 | 0 | 2 | 1 | S |
| Synchronisation & conflits (SYN) | 6 | 0 | 5 | 1 | L |
| SMS (SMS) | 2 | 0 | 0 | 2 | M |
| Notifications (NTF) | 3 | 0 | 2 | 1 | M |
| Sécurité & audit (SEC, AUD) | 4 | 2 | 2 | 0 | M |
| Support (SPP) | 2 | 0 | 1 | 1 | S |
| Paramètres (PAR) | 2 | 0 | 2 | 0 | S |

Le **noyau P0** (26 exigences, démonstration du 4–8 janvier) : AUTH-01/02/04/05, ADM-01, PRF-01/03, ROL-01/02/03, GLO-01/03, KPI-01/02, USR-01/02/03, ENT-01/02, OPS-01/02/05, DSF-01, RGL-03, AUD-01/02. Il couvre le parcours démontrable complet : se connecter en 2FA, naviguer dans le shell, consulter les KPI, retrouver un utilisateur/une entreprise/une opération, suivre les DSF et les alertes, et prouver la traçabilité par le journal d'audit. Les actions sensibles (USR-03 verrouillage/suspension) sont incluses car elles sont le moment fort d'une démonstration, mais peuvent être jouées sur un compte de test.

### 8.2 Phasage proposé

Le phasage tient compte du calendrier réel : présentation du 4 au 8 janvier 2027, période de fin d'année peu productive, et le backend admin n'est pas bloquant pour le déploiement Play Store de l'application mobile (échéance 20/12/2026 pour le test fermé, indépendante de ce portail).

- **Étape 1 — Socle et consultation (P0, avant le 24/12/2026)** : migrations `0005`–`0006` (admins, rôles, sessions, audit, réglages semés), authentification admin avec TOTP, middleware `requireRole`, endpoints du shell et de la vue d'ensemble, listes Utilisateurs / Entreprises / Opérations en lecture seule avec leurs détails, Suivi des DSF, liste des alertes, journal d'audit. Tests unitaires selon la convention du projet (doublures en mémoire) + un parcours `npm run smoke` admin.
- **Étape 2 — Actions et configuration (P1, avant le 2/01/2027)** : actions utilisateur (verrouiller/déverrouiller/suspendre/réinitialiser), monitoring sync + arbitrage des conflits avec conservation des versions, éditeur de règles avec bac à sable, modèles DSF + publication, plan SYSCOHADA, paramètres plateforme, campagnes (push), sécurité, support, exports CSV/PDF/Excel.
- **Étape 3 — Exploitation (P2, après la présentation si nécessaire)** : fournisseur SMS réel, statistiques avancées et segments personnalisés, intégrité des appareils, versionnement complet des modèles, rétentions longues.

Chaque étape se termine par `npm run typecheck && npm run lint && npm test` verts et une mise à jour de `PROGRESSION.md` (convention des checkpoints du projet).

---

## 9. Implications backend (synthèse pour le développement)

### 9.1 Rôles, identités et accès aux données

L'ajout de l'administration ne change **rien** au modèle mobile : l'entrepreneur reste identifié par son numéro (D41) et ses données restent cloisonnées sous `users/{uid}` avec RLS. Les administrateurs sont des **identités Supabase Auth distinctes** portant de vrais e-mails `@camerounbusinesstax.cm`, décrits par une table `admins` (rôle, statut, métadonnées 2FA). Deux décisions nouvelles sont proposées pour `DECISIONS.md` :

- **D43 (proposée) — Identités admin séparées dans Supabase Auth, rôles dans `public.admins`** : *Problème* : D27 n'a prévu aucun rôle ; le portail exige trois profils aux habilitations différentes. *Choix* : comptes e-mail réels (par opposition à l'identité technique des entrepreneurs), rôle stocké en base et répliqué dans le jeton à la connexion ; middleware `requireRole` vérifié après `getUser`. *Conséquences* : aucune migration des données entrepreneur ; la colonne « Rôle » du jeton évite une lecture base par requête (cache 60 s au pire). *Limites* : un changement de rôle n'affecte pas les jetons déjà émis — révoquer les sessions de l'admin concerné (ADM-03) pour l'appliquer immédiatement.
- **D44 (proposée) — Accès admin par la connexion `service_role`, cloisonné dans les cas d'usage admin** : *Problème* : la RLS limite chaque accès au propriétaire du jeton ; un administrateur doit voir **tous** les comptes. *Choix* : les cas d'usage admin passent par l'adaptateur PostgreSQL service-role (bypass RLS) exclusivement après vérification du rôle, dans des dossiers `application/admin/*` séparés ; aucun endpoint entrepreneur n'utilise ce chemin. *Conséquences* : RLS inchangée pour les clients ; la surface d'attaque se réduit à l'API admin, protégée par 2FA + audit. *Limites* : une faille dans `requireRole` exposerait tout — d'où RGL-05, tests dédiés et revue sécurité prévue au §5 de `PROGRESSION.md`.

La suspension d'un entrepreneur (USR-02) est le seul cas où l'admin écrit dans les données entrepreneur : elle se limite à un champ de statut (`status = suspended`, avec `suspendedBy`/`suspendedAt`/`reason`) vérifié par les cas d'usage sync et auth existants — aucun contournement de RLS n'est nécessaire côté client mobile.

### 9.2 Routes REST proposées sous `/v1/admin`

Le tableau ci-dessous complète `docs/API.md` ; toutes les routes exigent un jeton admin valide (2FA passée), sauf les deux routes publiques d'authentification (rate-limitées). « Rôles » : **S** = super_admin, **P** = support, **F** = fiscaliste.

| Route | Méthode | Rôles | Exigence | Objet |
|---|---|---|---|---|
| `/v1/admin/auth/login` | POST | public (limité) | AUTH-01 | e-mail + mot de passe → ticket 2FA |
| `/v1/admin/auth/mfa` (+`/resend`) | POST | ticket | AUTH-02/03 | code 6 chiffres → session |
| `/v1/admin/auth/logout` | POST | S/P/F | AUTH-05 | révoque la session |
| `/v1/admin/auth/forgot-password` | POST | public (limité) | AUTH-04 | lien de réinitialisation |
| `/v1/admin/search?q=` | GET | S/P/F | GLO-01 | recherche globale groupée |
| `/v1/admin/notifications` (+`/read`) | GET/POST | S/P/F | GLO-02 | notifications back-office |
| `/v1/admin/health` | GET | S/P/F | GLO-03 | état API/sync/SMS |
| `/v1/admin/overview` | GET | S/P/F | KPI-01 | KPI + graphiques + activités |
| `/v1/admin/stats/businesses` | GET | S/P/F | STA-01 | répartitions région/secteur |
| `/v1/admin/admins` | GET | S | ADM-01 | liste des administrateurs |
| `/v1/admin/admins/invite` | POST | S | ADM-02 | invitation d'un admin |
| `/v1/admin/admins/{id}` | PATCH | S | ADM-03 | rôle, activation |
| `/v1/admin/me/password` | PUT | S/P/F | PRF-01 | changement de mot de passe |
| `/v1/admin/me/mfa/enroll`·`verify`·`disable` | POST | S/P/F | PRF-02 | gestion 2FA TOTP |
| `/v1/admin/me/sessions` (+DELETE `{id}`) | GET/DELETE | S/P/F | PRF-03 | sessions actives |
| `/v1/admin/users` | GET | S/P/F | USR-01 | liste + compteurs de statut |
| `/v1/admin/users/{id}` | GET | S/P/F | USR-05 | fiche utilisateur |
| `/v1/admin/users/{id}/devices`·`/login-history` | GET | S/P/F | USR-05 | appareils, connexions |
| `/v1/admin/users/{id}/lock`·`/unlock`·`/suspend`·`/reactivate` | POST | S/P | USR-03 | actions sur le compte |
| `/v1/admin/users/{id}/password-reset` | POST | S/P | USR-04 | réinitialisation pilotée |
| `/v1/admin/businesses` (+`/{id}`) | GET | S/P/F | ENT-01/02 | entreprises + détail |
| `/v1/admin/fiscal-years` | GET | S/P/F | EXP-01 | exercices globaux |
| `/v1/admin/operations` (+`/{id}`) | GET | S/P/F | OPS-01/02 | écritures en lecture seule |
| `/v1/admin/dsf` | GET | S/P/F | DSF-01 | suivi des DSF |
| `/v1/admin/dsf/{id}/reminder`, `/v1/admin/dsf/reminders` | POST | S | DSF-02 | rappels individuels/masse |
| `/v1/admin/dsf-templates/...` | GET/PATCH/POST | S (F lecture) | MDL-01/02 | sections, ordre, publication |
| `/v1/admin/control-rules` (+`/{id}`) | GET/POST/PATCH | S (F lecture) | RGL-01 | référentiel de règles |
| `/v1/admin/alerts` | GET | S/P/F | RGL-03 | alertes de cohérence |
| `/v1/admin/account-mappings` (+`/{id}`) | GET/POST/PATCH | S (F lecture) | SYS-01 | correspondances SYSCOHADA |
| `/v1/admin/sync/metrics`·`/queue` | GET | S/P/F | SYN-01/02 | KPI et file sync |
| `/v1/admin/sync/queue/{id}/retry` | POST | S/P | SYN-03 | relance d'une mutation |
| `/v1/admin/sync/conflicts/{id}` (+`/resolve`) | GET/POST | S (P lecture) | SYN-04 | arbitrage d'un conflit |
| `/v1/admin/sms/metrics`·`/logs` | GET | S/P | SMS-02 | quota, coûts, journal |
| `/v1/admin/campaigns` | GET/POST | S/P | NTF-01/02 | campagnes push/SMS |
| `/v1/admin/security/overview` | GET | S/P/F | SEC-01 | vigilance plateforme |
| `/v1/admin/security/users/{id}/unlock` | POST | S/P | SEC-02 | déverrouillage |
| `/v1/admin/security/sessions/{id}/revoke` | POST | S/P | SEC-02 | révocation de session |
| `/v1/admin/audit` | GET | S/P/F | AUD-01 | journal d'audit + export |
| `/v1/admin/tickets` (+`/{id}`, `/messages`, PATCH) | GET/POST/PATCH | S/P (F lecture) | SPP-01 | support |
| `/v1/tickets` | POST | entrepreneur | SPP-01 | création depuis le mobile |
| `/v1/admin/settings` | GET/PUT | GET: S/P/F · PUT: S | PAR-01 | paramètres plateforme |
| `/v1/admin/exports` | POST | selon type | §2.3/D38 | export signé (CSV/PDF/Excel) |

Deux invariants à conserver : l'identifiant de ressource vient de l'URL (D35), et **aucune** route `/v1/admin/*` ne crée, modifie ou annule une opération comptable (OPS-05) — la lecture seule est structurelle.

### 9.3 Migrations et modèle de données

Trois migrations continuent la numérotation existante (0001–0004). Chaque table suit la convention D34 (colonnes clés réelles + `data jsonb` pour le reste), avec `created_at`/`updated_at` en `timestamptz` UTC.

- **`0005_admin_auth.sql`** — `admins` (id, auth_uid unique, email unique, full_name, role ∈ {super_admin, support, fiscaliste}, status ∈ {active, disabled}, mfa_totp_enabled, invited_by, timestamps) ; `admin_sessions` (id, admin_id, device_label, ip, last_seen_at, revoked_at) ; `audit_log` (id, actor_type ∈ {admin, system}, actor_id, action, target_type, target_id, details jsonb, ip, user_agent, created_at — **append-only**, pas de UPDATE/DELETE via RLS) ; `platform_settings` (key, value jsonb, updated_by, updated_at) semée avec les 7 réglages PAR-01.
- **`0006_admin_fiscal.sql`** — `control_rules` (code unique, expression text, severity ∈ {blocking, warning}, enabled, version, updated_by) + `control_rule_revisions` (historique avant/après pour l'audit) ; extension des alertes existantes (0002) en alertes de plateforme : `platform_alerts` (rule_id, business_id, fiscal_year_id, severity, message, detected_at, resolved_at, status) ; `account_mappings` (mobile_label, syscohada_account, nature ∈ {produit, charge, tiers}, dsf_rubric, active) ; `dsf_template_sections` (draft_position, title, regimes, obligation, instructions, active) et `dsf_template_versions` (version, millesime, published_by, published_at, snapshot jsonb).
- **`0007_platform.sql`** — `users.status` + `suspended_by`/`suspended_at`/`suspend_reason` ; `user_devices` (user_id, device_name, os_version, app_version, kind ∈ {primary, secondary}, last_sync_at, integrity_flag) ; `login_history` (user_id, at, device, app_version, ip, result) ; `operation_versions` (operation_id, version_no, payload jsonb, source, device_label, created_at) ; `sync_conflicts` (operation_id, business_id, version_a jsonb, version_b jsonb, status ∈ {open, resolved}, resolution, resolved_by, resolved_at) ; `sms_messages` (kind, recipient_masked, status, cost_fcfa, provider_ref, created_at) ; `campaigns` (target, title, body, channels, recipients, status, sent_by, sent_at) ; `tickets` (ref unique, user_id, business_id, subject, status, assignee_id) + `ticket_messages` (ticket_id, author_type, author_id, body, created_at) ; `admin_notifications` (admin_id ou broadcast, type, payload, read_at) ; `stats_daily` (day, users_active, businesses, operations_count, operations_volume, dsf_generated, sync_rate, blocking_alerts) alimentée par le job interne quotidien.

Les données de référence sont **semées** par les migrations : les 3 règles R-01/R-04/R-11 maquettées, les 4 sections du modèle DSF, les correspondances SYSCOHADA 701/601/622/4431 et les 7 paramètres plateforme. Le compte du premier Super admin se crée par un script d'amorçage (`api/scripts/bootstrap-admin.js`) documenté dans le README — aucun endpoint public d'inscription admin.

### 9.4 Réutilisation du socle existant

Le portail ne réinvente rien de ce qui existe, ce qui raccourcit sensiblement l'effort : le contrat d'erreur D21/D35 et les codes nouveaux (`FORBIDDEN`, `ACCOUNT_SUSPENDED`, `INVALID_RULE`, `INVALID_SETTING`, `EMAIL_TAKEN`, `CODE_EXPIRED`) s'intègrent au format existant ; la vérification de jeton `getUser` est complétée par `requireRole` ; les limites de débit existantes sur `/v1/auth/*` sont dupliquées plus strictement sur `/v1/admin/auth/*` ; `helmet` et la limite de corps de 100 ko s'appliquent tels quels ; la chaîne d'exports D38 (PDFKit/ExcelJS → bucket privé → lien signé 10 min) sert tous les exports admin ; les contrôles UC10/UC11 fournissent les agrégats par exercice que le balayage plateforme réutilise ; UC14 se voit adjoindre la conservation des versions et la détection de conflit (SYN-05) sans changer le contrat du mobile ; le verrouillage D19 est réutilisé pour les comptes admins. Enfin, les rappels D37 restent applicables : certificat TLS Supabase à fixer avant la mise en production du portail, et `npm audit` ExcelJS à réévaluer puisque les exports admin augmentent l'usage d'ExcelJS.

### 9.5 Exécution planifiée et hébergement gratuit

Les jobs internes (balayage des règles, rollup quotidien des stats, expiration des sessions 2FA) tournent en process interne (`setInterval` au démarrage du serveur), à l'image de ce que le plan gratuit Render permet ; le réveil du service après inactivité (~1 min, D31) reste acceptable pour un back-office, et l'écran de santé GLO-03 doit refléter honnêtement l'état réel. Le volume des requêtes d'agrégation plateforme (toutes entreprises) est sans commune mesure avec les calculs par entrepreneur de D16 : les KPI passent obligatoirement par SQL agrégé et la table `stats_daily`, jamais par chargement d'exercices en mémoire (KPI-02).

---

## 10. Glossaire des statuts et états

Ce glossaire fixe la terminologie commune entre les écrans, l'API et la base — les libellés français affichés dans le portail sont la référence.

| Objet | Valeurs (libellé affiché ↔ code) | Portée et règles |
|---|---|---|
| Compte entrepreneur | Actif ↔ `active` ; Verrouillé ↔ `locked` ; Suspendu ↔ `suspended` | Verrouillé = anti-forcebrute temporaire (D19), se lève seul ; Suspendu = décision admin persistante (USR-02/03), bloque connexion et sync ; la suppression reste à l'initiative de l'utilisateur (D40) |
| Compte admin | Actif ↔ `active` ; Désactivé ↔ `disabled` | Désactivation = ADM-03, sessions révoquées, audit conservé |
| Exercice / DSF | Ouverte ↔ `OPEN` ; En préparation ↔ `IN_PREPARATION` ; Prête ↔ `READY` ; Générée ↔ `GENERATED` ; Exportée ↔ `EXPORTED` ; Clôturée ↔ `CLOSED` | Machine unique D17 ; « bloqué » = compteur dérivé des alertes bloquantes ouvertes (état `BLOCKED`) |
| Opération (sync) | Synchronisée ↔ `synced` ; En attente ↔ `pending` ; En erreur ↔ `error` | État du dernier lot UC14 (D42) |
| Opération (versions) | v1, v2, … | Chaque application de mutation archive la version précédente (SYN-05) ; la version non retenue d'un conflit est archivée 10 ans |
| Conflit de sync | Ouvert ↔ `open` ; Arbitré ↔ `resolved` | Arbitrage SYN-04 ; tant qu'ouvert, la version serveur reste effective |
| Règle de contrôle | Bloquant ↔ `blocking` ; Avertissement ↔ `warning` ; Activée ↔ `enabled` | Bloquant empêche la génération DSF (UC10/UC12) ; modifications versionnées |
| Alerte | Ouverte ↔ `open` ; Résolue ↔ `resolved` | Levée automatiquement au balayage quand la condition n'est plus vérifiée (RGL-04) |
| Ticket | Ouvert ↔ `open` ; En cours ↔ `in_progress` ; Résolu ↔ `resolved` | Cycle SPP-01 ; réouverture possible |
| Campagne | En cours ↔ `running` ; Envoyée ↔ `sent` ; Échec ↔ `failed` | File asynchrone NTF-01 ; canaux push et SMS |
| SMS | Délivré ↔ `delivered` ; Échec opérateur ↔ `operator_failed` ; Échec quota ↔ `quota_exceeded` | Journal masqué SMS-02 |

---

## 11. Questions ouvertes à trancher

Les maquettes laissent quelques ambiguïtés qu'il vaut mieux résoudre avant d'écrire le code ; les propositions ci-dessous constituent des défauts raisonnables en l'absence de réponse.

- **Q1 — Cohérence du KPI « Utilisateurs actifs »** : le tableau de bord affiche « Utilisateurs actifs 4 820 » pendant que la liste Utilisateurs compte « 4 820 comptes enregistrés dont 4 692 actifs ». Défaut proposé : le KPI affiche les **enregistrés** avec sous-libellé « dont X actifs (30 j) », la variation +12,4 % portant sur les connexions des 30 derniers jours.
- **Q2 — Périmètre du « volume cumulé » des opérations** : 412 850 000 FCFA sur 28 490 écritures — toutes écritures confondues, ou recettes seules ? Défaut proposé : volume des **recettes** seules (cohérent avec « Chiffre d'affaires » ailleurs), le nombre d'écritures restant toutes types confondus.
- **Q3 — Période des statistiques** : année en cours par défaut avec sélecteur mois/trimestre/année à ajouter au maquettage.
- **Q4 — Données de région** : la répartition par région suppose un attribut région (ou ville → région) sur l'entreprise, qui n'existe pas explicitement dans le modèle actuel. Défaut proposé : champ `region` renseigné par l'entrepreneur à la création (liste fermée des 10 régions du Cameroun), migration de compatibilité pour les entreprises existantes (valeur « Non renseignée »).
- **Q5 — SMS : TOTP seul ou fournisseur réel ?** Les maquettes supposent des SMS OTP, des rappels SMS et un coût de 20 FCFA/SMS, alors que D32/D41 ont éliminé le SMS faute de budget. Défaut proposé : 2FA admin en **TOTP uniquement** au MVP (gratuit, fiable), module SMS livré avec fournisseur factice journalisé ; le fournisseur réel devient un P2 avec choix de l'opérateur et plafond de dépense.
- **Q6 — Habilitation des rappels et campagnes** : qui peut envoyer les rappels DSF individuels et les campagnes ? Matrice proposée en §2.1 (rappels : Super admin ; campagnes : Super admin + Support) — à confirmer.
- **Q7 — Modèle des catégories après SYSCOHADA** : le catalogue admin devient-il la liste fermée des catégories de l'app mobile, ou une couche de correspondance au-dessus des catégories personnalisées existantes ? Défaut proposé : catalogue de référence + catégories personnalisées de l'entrepreneur rattachées à une entrée du catalogue (obligatoire à la création), sans rupture du contrat mobile existant.
- **Q8 — Volet mobile des nouveautés** : tickets (#TK), notifications push et statut « suspendu » à afficher exigent des évolutions de l'application React Native — à planifier avec l'équipe mobile pour que backend et mobile livrent ensemble.
- **Q9 — Signal « appareil rooté »** : l'événement « Appareil rooté détecté » suppose que l'app mobile transmette un indicateur d'intégrité ; politique proposée : signal informative au MVP (alerte + révocation manuelle), blocage automatique en P2.
- **Q10 — Rétention et confidentialité** : archivage des versions d'opérations 10 ans (OHADA) et journal d'audit ≥ 1 an sur un stockage gratuit — chiffrer le volume réel avant d'engager la rétention ; les exports CSV contenant des données personnelles restent dans le bucket privé avec liens de 10 minutes et export tracé.
- **Q11 — Statut « Ouverte » d'une DSF** : la maquette affiche un statut DSF « Ouverte » non distingué de l'absence de DSF ; défaut proposé : toute ligne de suivi existe dès l'ouverture de l'exercice (statut OPEN), ce qui donne 3 145 lignes pour 2025 comme le suggère la pagination de la maquette.


