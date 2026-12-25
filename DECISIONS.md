# Décisions de conception : écarts avec le cahier de conception

> **Note (12/12/2026)** : le projet est passé de Firebase à Express + Supabase. Les décisions D01 à D25 qui mentionnent Firebase (fonctions callable, Firestore, IAM, SMS Firebase) sont remplacées par D31 à D37 ; les règles métier qu'elles décrivent restent valables. Elles seront reformatées à la livraison finale.

Ce document liste tout ce qui est **différent ou précisé** par rapport au *Cahier de conception Cameroun Business Tax* (Dec 8, 2026). Il est mis à jour à chaque phase. Le code et les identifiants sont en anglais ; la documentation est en français.

Légende : **Écart** = on s'éloigne du cahier ; **Précision** = le cahier ne tranchait pas, on a choisi ; **Validé** = validé explicitement par l'utilisateur.

---

## A. Architecture et technologies

### D01 · Firebase au lieu du serveur de synchronisation propre — *Écart, Validé*
- **Cahier :** un serveur de synchronisation propre (API REST HTTPS, base serveur, service SMS).
- **Décision :** Firebase (Authentication, Firestore, Cloud Functions, Cloud Storage), comme le suggère le PDF du projet.
- **Raison :** pas de serveur à administrer, déploiement simple, cohérent avec l'énoncé INP3286.

### D02 · TypeScript, Node 22, Cloud Functions v2 « callable », région `europe-west1` — *Précision*
- Chaque cas d'utilisation est exposé comme une fonction *callable* (appel via le SDK Firebase du téléphone, jeton d'identité ajouté automatiquement). Pas d'API REST écrite à la main.
- Région `europe-west1` (Belgique) : la plus proche du Cameroun parmi les régions Functions disponibles. À changer dans `functions/src/interface/config.ts` si besoin ; le frontend doit utiliser la même région.

### D03 · Clean Architecture en 4 couches, contrôlée par l'outillage — *Précision*
- `domain` → `application` → `infrastructure` / `interface`. La règle « les dépendances pointent vers l'intérieur » est **vérifiée par ESLint** (`npm run lint` échoue si le domaine importe Firebase, Zod ou une couche externe).
- Le code qui tourne en production n'utilise que des adaptateurs réels (Firestore, Auth, Storage, PDFKit, ExcelJS). Les doublures en mémoire n'existent que dans `functions/test/support` pour les tests unitaires.

---

## B. Authentification (EF1, EF2 ; UC1, UC2, UC3)

### D04 · Pas d'e-mail technique : mot de passe haché côté serveur + jeton personnalisé — *Écart par rapport au plan annoncé le 10/12*
- **Plan annoncé :** identité technique `2376XXXXXXXX@…` dans Firebase Auth.
- **Décision finale :** le compte Firebase Auth est identifié par le **numéro de téléphone** (E.164, `+2376XXXXXXXX`). Le mot de passe est haché avec **scrypt** (module `crypto` de Node, sans dépendance native) et stocké dans `credentials/{uid}`, collection **inaccessible aux clients**. La connexion passe par la fonction `login`, qui vérifie le mot de passe puis renvoie un **jeton personnalisé** que l'app échange via `signInWithCustomToken`.
- **Raison :** c'est ce que demande le cahier (« mot de passe stocké sous forme hachée côté serveur », verrouillage 5 échecs). Comme aucun mot de passe n'existe dans Firebase Auth, un client ne peut pas contourner le verrouillage en appelant directement Firebase.

### D05 · Politique de mot de passe — *Précision*
- 8 à 128 caractères, au moins une lettre et un chiffre. Le cahier ne fixe pas de règle.

### D06 · Format du numéro — *Précision*
- Acceptés : `6XXXXXXXX`, `+2376XXXXXXXX`, `2376XXXXXXXX`, `002376XXXXXXXX`, avec espaces ou tirets. Normalisé en `+2376XXXXXXXX`. Seuls les mobiles (commençant par 6) sont acceptés car la récupération se fait par SMS.
- Message d'erreur : « Ce numéro ne semble pas correct » (A1 de UC2).

### D07 · Verrouillage 5 échecs / 15 minutes — *Conforme, précisé*
- Compteur stocké dans `credentials/{uid}` et mis à jour **dans une transaction Firestore** (des tentatives parallèles ne contournent pas le compteur). Un succès remet le compteur à zéro ; l'expiration du verrou aussi.
- Un numéro inconnu et un mauvais mot de passe renvoient la même erreur (`INVALID_CREDENTIALS`) pour ne pas révéler quels numéros ont un compte.

### D08 · Réinitialisation par SMS : Firebase Phone Authentication — *Écart, Validé (plan)*
- **Cahier :** un service SMS externe envoie un code à 6 chiffres.
- **Décision :** l'app utilise **Firebase Phone Authentication** (SMS réels envoyés par Firebase). Après saisie du code, l'app est connectée par téléphone et appelle `resetPassword(newPassword)`. Le serveur exige un jeton obtenu **par téléphone** (`sign_in_provider = phone`) et **récent** (moins de 5 minutes). Aucun service SMS à intégrer. Le code est à usage unique et expire (gérés par Firebase).
- Si le numéro n'a aucun compte, Firebase crée un utilisateur vide ; `resetPassword` le détecte, le supprime et répond `ACCOUNT_NOT_FOUND`.
- **Coût :** les SMS Firebase sont facturés au-delà du quota gratuit ; la région Cameroun doit être autorisée dans la politique SMS de la console.

### D09 · Inscription sans vérification SMS — *Conforme, limite connue*
- Conforme au cahier (UC1). Limite : quelqu'un peut inscrire un numéro qui n'est pas le sien ; le vrai propriétaire reprend la main par la réinitialisation SMS. Une vérification à l'inscription pourra être ajoutée plus tard (coût SMS).

### D10 · Déconnexion — *Précision*
- La déconnexion est faite par le SDK sur le téléphone. La fonction `logout` révoque en plus les jetons de rafraîchissement côté serveur. L'inactivité (déconnexion automatique) est gérée par l'app mobile.

---

## C. Données et conventions

### D11 · Montants, dates, horodatages — *Précision*
- Montants : **entiers en FCFA**, strictement positifs, ≤ 1 000 000 000 000. Dates calendaires : texte `YYYY-MM-DD` (le format `JJ/MM/AAAA` est une présentation à faire côté app). Horodatages : millisecondes epoch (UTC). Fuseau métier : `Africa/Douala` (UTC+1, sans heure d'été).

### D12 · Données par utilisateur sous `users/{uid}/…` — *Précision*
- Toutes les données d'un compte vivent sous `users/{uid}`. L'isolation entre comptes est structurelle, et un identifiant d'opération choisi par un client ne peut jamais entrer en collision avec celui d'un autre compte.

### D13 · Accès aux données uniquement par les fonctions — *Précision*
- Les règles Firestore **refusent tout** accès client. Storage : un client peut déposer un justificatif (image ≤ 5 Mo) dans `users/{uid}/receipts/` et lire ses fichiers ; les exports `users/{uid}/exports/` sont écrits par le serveur uniquement.

### D14 · Pas d'index composite Firestore — *Précision*
- Les requêtes sont conçues pour n'utiliser que les index automatiques : aucun déploiement d'index n'est nécessaire (`firestore.indexes.json` est vide) et les émulateurs ne peuvent pas masquer une erreur d'index.

### D15 · Pas de transaction multi-documents — *Précision*
- Écrire une opération puis mettre à jour le statut de l'exercice sont deux écritures indépendantes. L'ordre est choisi pour que chaque étape soit **rejouable sans doublon** ; un statut d'exercice en retard est corrigé au prochain contrôle.

### D16 · Calculs sur l'exercice chargé en mémoire — *Précision, limite connue*
- Tableau de bord, contrôles et DSF chargent les opérations d'un exercice et calculent dans le domaine (fonctions pures, très testables). Adapté à de petites entreprises (quelques milliers d'opérations par an) ; au-delà, il faudrait des agrégats incrémentaux.

---

## D. Fonctionnel

*(sections complétées au fil des phases : opérations, catégories, contrôles, DSF, synchronisation)*

### D17 · Cycle de vie unique exercice + DSF — *Précision*
- Le cahier a un `StatutExercice`, un `StatutDSF` et un diagramme 5.2 « Cycle de vie de la DSF d'un exercice » qui mélange les deux. Nous retenons **une seule machine à états** portée par l'exercice : `OPEN → IN_PREPARATION → BLOCKED | READY → GENERATED → EXPORTED → CLOSED`, exactement les transitions du diagramme 5.2.
- **Ajout :** `EXPORTED → IN_PREPARATION` (réouverture) est autorisé, car modifier une opération après export doit invalider la DSF. Un exercice `CLOSED` reste définitif.

---

## E. Précisions de la phase 3 (accès et entreprises)

### D18 · Un premier exercice est ouvert avec l'entreprise — *Précision*
- Le cahier (UC4) exige « un exercice ouvert » pour saisir une vente, mais n'indique pas qui le crée. `createBusiness` ouvre donc automatiquement un exercice de 12 mois (du 01/01 de l'année en cours, ou de la date `firstFiscalYearStart` fournie). L'entrepreneur peut saisir tout de suite. `openFiscalYear` ajoute les exercices suivants : sans date, il commence le lendemain de la fin du dernier exercice.
- La première entreprise créée devient l'entreprise active ; les suivantes ne changent pas la sélection tant que `selectBusiness` n'est pas appelé (UC15 : « en changer »).

### D19 · Chaque tentative de connexion est comptée avant la vérification du mot de passe — *Précision de D07*
- La tentative est enregistrée dans une transaction **avant** de comparer le mot de passe, et seul un succès remet le compteur à zéro. Sans cela, 1 000 requêtes simultanées pourraient toutes tester un mot de passe avant que le blocage s'applique. Maximum : 5 essais par fenêtre de 15 minutes, même en parallèle (testé).
- Message de mot de passe faux : « Mot de passe incorrect, réessayez » (texte du cahier, UC2-A2), identique pour un numéro inconnu. À la 5e erreur, la réponse est directement `ACCOUNT_LOCKED` avec `retryAfterSeconds`.
- Le message « Ce numéro ne semble pas correct » (A1) est renvoyé avant toute recherche de compte.

### D20 · Mots de passe hachés avec scrypt (Node, sans dépendance) — *Précision*
- Le cahier demande « bcrypt ou équivalent ». scrypt (module `crypto` de Node) est un équivalent reconnu et évite une dépendance native à compiler pour Cloud Functions. Paramètres : N = 2^15, r = 8, p = 1 (32 Mio par hachage), écrits dans chaque hash (`scrypt$N$r$p$sel$hash`) : on pourra les augmenter plus tard sans casser les comptes existants.
- Les fonctions qui hachent (`register`, `login`, `resetPassword`) ont 1 Gio de mémoire et une concurrence limitée à 16.

### D21 · Contrat d'erreur unique pour le frontend — *Précision*
- Toute erreur arrive sous la forme d'une `HttpsError` Firebase dont `message` est une phrase française **prête à afficher** et dont `details` vaut `{ code, field?, ... }`. Le `code` est stable (`INVALID_PHONE`, `ACCOUNT_LOCKED`, `BUSINESS_NAME_TAKEN`...) : l'app peut s'en servir pour placer le message **sous le champ** `field`. Les erreurs inattendues sont journalisées côté serveur et ne laissent rien filtrer (`INTERNAL`).
- Correspondance : validation → `invalid-argument`, introuvable → `not-found`, conflit → `already-exists`, verrouillé → `resource-exhausted`, précondition → `failed-precondition`, non connecté → `unauthenticated`.

### D22 · Fonctions exposées à ce stade — *Précision*
- Région `europe-west1`. Publiques : `register`, `login`. Connecté : `resetPassword`, `logout`, `getProfile`, `createBusiness`, `updateBusiness`, `selectBusiness`, `listFiscalYears`, `openFiscalYear`. Le détail des entrées et sorties sera dans `docs/API.md` (phase 6).
- `getProfile` remplace le « choix de l'entreprise après connexion » du cahier (UC2/UC15) : l'app l'appelle juste après `signInWithCustomToken` ; si `activeBusinessId` est nul et qu'il y a plusieurs entreprises, elle affiche la liste.

### D23 · Connexion hors ligne (UC2-A3) — *Conforme, côté mobile*
- Le jeton Firebase est conservé par le SDK sur le téléphone et se renouvelle seul : tant que la session n'est pas révoquée, l'app s'ouvre sans réseau. Le backend n'intervient pas.

### D24 · Configuration IAM requise pour la connexion — *Point d'attention, à faire par vous*
- `createCustomToken` (utilisé pour `register` et `login`) exige que le compte de service des fonctions ait le rôle **« Créateur de jetons du compte de service »** (`roles/iam.serviceAccountTokenCreator`) et que l'API **IAM Service Account Credentials** soit activée. Sans cela, la connexion échoue en production avec une erreur de permission. Les étapes exactes seront dans le README (phase 6).

### D25 · Suppression de compte — *Ajout nécessaire pour le Play Store*
- Google Play impose qu'une application qui permet de créer un compte propose aussi sa **suppression** (dans l'app et via une page web). Le cahier n'en parle pas. Une fonction `deleteAccount` (efface compte, entreprises, opérations, justificatifs) sera ajoutée en phase 6.

### D26 · Identité d'authentification : numéro de téléphone + jeton personnalisé — *Écart avec la consigne « e-mail dérivé », À CONFIRMER*
- **Problème** : la consigne parle d'un identifiant e-mail dérivé du numéro. Or l'authentification native e-mail/mot de passe de Firebase ne permet pas d'appliquer exactement le blocage du cahier (5 échecs en 15 minutes) ni de compter les tentatives avant vérification.
- **Alternatives** : (A) e-mail dérivé + `signInWithEmailAndPassword` (limitation de débit propre à Firebase, pas de rôle IAM, mais blocage non conforme) ; (B) téléphone + hash scrypt côté serveur + `login` renvoyant un jeton personnalisé (solution actuelle) ; (C) hybride.
- **Choix actuel** : B. Aucun e-mail fictif n'est créé ; l'UID Firebase est la clé du profil `users/{uid}`.
- **Justification** : blocage exact, aucun mot de passe en clair, contrat simple pour le frontend.
- **Conséquences** : rôle IAM `serviceAccountTokenCreator` requis (D24).
- **Limites** : décision en attente de votre confirmation ; si vous préférez A, `register`, `login` et `resetPassword` seront à adapter.

### D27 · Rôle unique et profil géré par le serveur — *Précision*
- Le cahier ne prévoit qu'un type d'utilisateur (l'entrepreneur) : pas de rôles ni d'administrateur. Les rôles envoyés par le client ne sont jamais lus ; chaque accès est restreint à `users/{uid}` du jeton vérifié. Aucune fonction de modification du profil : ses champs sont gérés par le serveur (changement de numéro hors périmètre).

### D28 · Prettier et ESLint d'architecture — *Précision*
- Prettier (120 colonnes) et ESLint avec `no-restricted-imports` font respecter la Clean Architecture automatiquement (`npm run format:check`, `npm run lint`).

### D29 · Contrat d'API documenté dans `docs/API.md` — *Précision*
- Un seul document décrit les 22 fonctions actuelles et celles à venir. Tout changement de contrat y est consigné.

### D30 · Idempotence des opérations et clients — *Précision*
- L'identifiant d'une opération est choisi par le téléphone (hors ligne) ; rejouer `createOperation` avec le même identifiant renvoie l'opération existante. Un client saisi avec une vente est créé après validation de l'opération.

> Note : D01 à D25 sont dans un format plus court ; elles seront reformatées (problème, alternatives, choix, justification, conséquences, limites) à la livraison finale.

### D31 · Changement de plateforme : Express + Supabase au lieu de Firebase — *Écart avec D01 (approuvé par vous le 12/12/2026)*
- **Problème** : le plan Blaze de Firebase (obligatoire pour Cloud Functions) exige un moyen de paiement que vous n'avez pas.
- **Alternatives** : Firebase avec carte empruntée ; Supabase Edge Functions (Deno, limite de 2 s de CPU, compatibilité de PDFKit et ExcelJS non garantie) ; Express + SQLite (pas de disque persistant gratuit) ; API Node/Express gratuite + Supabase.
- **Choix** : API Node/Express (hébergement gratuit) + Postgres et Storage de Supabase gratuit.
- **Conséquences** : réécriture des couches `infrastructure` et `interface` ; `domain` et `application` conservés.
- **Limites** : service gratuit qui s'endort (~1 min de redémarrage) ; Supabase met en pause un projet peu actif (activité régulière nécessaire).

### D32 · Récupération du mot de passe par code de récupération — *Écart avec le cahier (UC3) et la consigne, approuvé le 12/12/2026*
- **Problème** : un SMS réel exige un fournisseur payant.
- **Alternatives** : SMS via Twilio ou équivalent ; pas de réinitialisation.
- **Choix** : code de 12 caractères généré à l'inscription, affiché une fois, seul son haché est conservé ; renouvelé à chaque réinitialisation ; essais limités comme la connexion.
- **Conséquences** : le numéro reste l'identifiant de connexion mais n'est plus vérifié par SMS.
- **Limites** : code et mot de passe perdus = compte perdu.

### D33 · Authentification maison (numéro + mot de passe scrypt, jeton signé) — *Remplace D26*
- Le numéro de téléphone reste l'identifiant ; pas d'e-mail dérivé. Le blocage de 5 échecs en 15 minutes est conservé. Le rôle IAM de D24 n'est plus nécessaire.

### D34 · Entités stockées en documents JSONB avec colonnes clés — *Précision (modèle PostgreSQL)*
- **Problème** : décrire chaque champ de chaque entité en colonne SQL ralentirait fortement la livraison.
- **Alternatives** : tables entièrement normalisées ; tout en JSONB sans clés réelles.
- **Choix** : colonnes réelles pour les clés, le propriétaire, les relations (clés étrangères composites `owner_id, business_id`) et le filtre par exercice ; le reste de l'entité dans `data jsonb`.
- **Justification** : isolation par propriétaire garantie par les contraintes, requêtes simples, dépôts identiques aux anciens.
- **Conséquences** : filtres fins (type, montant, texte) appliqués par le domaine sur l'exercice chargé ; à normaliser si les volumes le demandent.
- **Limites** : pas de contraintes SQL sur le contenu des documents (validé par le domaine).

### D35 · API REST sous `/v1` ; contrat dans `docs/API.md` — *Remplace D22 et D29*
- Les 22 fonctions deviennent des routes REST (voir `docs/API.md`). Format d'erreur `{ error: { code, message, field?, ... } }` ; statuts 400/401/404/409/422/429/500. Les identifiants de l'URL l'emportent sur ceux du corps. Les justificatifs passent par une adresse d'envoi temporaire (`POST /v1/receipts/upload-url`) : l'application n'a aucun accès direct au stockage.

### D36 · Supabase Auth garde le mot de passe ; notre serveur garde blocage et code de récupération — *Précise D33*
- **Problème** : la consigne impose Supabase Auth pour l'identité, mais le blocage de 5 essais/15 min du cahier n'existe pas nativement.
- **Choix** : le serveur crée l'identité avec `phone_confirm: true` (aucun SMS), vérifie le mot de passe via Supabase Auth **après** avoir compté la tentative dans une transaction PostgreSQL (`for update`), et renvoie la session Supabase. Le hachage scrypt ne sert plus qu'au code de récupération. Le numéro n'est pas vérifié par SMS.
- **Conséquences** : le jeton de l'application est un vrai jeton Supabase, vérifié à chaque requête (`getUser`, qui rejette aussi les sessions fermées). Aucun rôle IAM Google nécessaire (D24 caduc).
- **Limites** : le flux « téléphone + mot de passe sans SMS » de Supabase doit être confirmé sur un vrai projet ; la documentation ne le précise pas. Si Supabase refuse, repli : identité interne gérée par un e-mail technique, à décider avec vous.

### D37 · Points connus à revoir avant la production
- Connexion PostgreSQL en TLS sans vérification du certificat (`rejectUnauthorized: false`) : à remplacer par le certificat racine Supabase.
- `npm audit` signale des vulnérabilités dans des dépendances indirectes d'ExcelJS (`unzipper`, `uuid`, `glob`) : l'API n'utilise ExcelJS qu'en écriture ; à réévaluer en phase 6.

### D38 · Exports générés côté serveur, stockés en privé, téléchargés par lien temporaire — *Précision (UC13)*
- **Problème** : l'application ne doit contenir ni logique de génération ni clé de stockage.
- **Choix** : PDFKit et ExcelJS dans l'API ; le fichier est écrit dans le bucket privé `exports` (`users/{uid}/exports/{exercice}/DSF-….pdf|xlsx`), un lien signé de 10 minutes est renvoyé. La mention figure sur chaque page du PDF et dans le pied de page de chaque feuille Excel. L'export est refusé si l'exercice a été rouvert (DSF périmée).
- **Limites** : lien signé = quiconque le possède peut télécharger pendant 10 minutes ; aucune conservation d'historique des exports (le fichier est remplacé).

### D39 · PDFKit 0.17.2 (et non 0.21) — *Précision*
- **Problème** : PDFKit 0.21 dépend d'un module ESM que Jest ne peut pas charger sous Node 22 ; les tests de génération auraient été impossibles.
- **Choix** : version 0.17.2 (stable, `fontkit` 2 en CommonJS). À réévaluer si Jest gère l'ESM.

### D40 · Suppression de compte par `POST /v1/me/delete` avec mot de passe — *Précision (exigence Google Play)*
- Le mot de passe est redemandé et compté comme une tentative de connexion ; les fichiers sont supprimés d'abord, puis l'identité Supabase (la suppression se propage aux tables par `on delete cascade`). Un `POST` est utilisé car certains clients HTTP mobiles ne transmettent pas toujours un corps dans un `DELETE`.
- **Limite** : si la suppression des fichiers réussit mais pas celle de l'identité, le compte reste, sans fichiers ; recommencer la suppression est sûr.

### D41 · Identifiant technique `<numéro>@phone.cbt.local` pour Supabase Auth — *Écart par rapport à la consigne « pas d'e-mail dérivé »*
- **Problème** : le fournisseur Phone de Supabase Auth exige un service SMS (Twilio) payant. Sans lui, `signInWithPassword({ phone })` échoue avec `phone_provider_disabled` (constaté lors du premier test réel, 13/12/2026). L'utilisateur n'a pas de carte bancaire.
- **Alternatives** : (a) Twilio (payant, refusé) ; (b) abandonner Supabase Auth et écrire notre propre authentification (risque de sécurité, retard) ; (c) identifiant technique côté serveur.
- **Choix** : (c), validé par l'utilisateur le 13/12/2026. Supabase reçoit `237699123456@phone.cbt.local` (e-mail créé confirmé, jamais envoyé). Le vrai numéro reste dans `public.users`. L'application mobile ne voit jamais cet identifiant. Seul `SupabaseIdentityProvider` change.
- **Conséquences** : aucune modification du domaine, des cas d'utilisation ou du contrat REST. Si de vrais SMS sont un jour souhaités, seul cet adaptateur change.
- **Limite** : le domaine `phone.cbt.local` n'est pas routable, donc aucun e-mail Supabase ne peut aboutir ; ne pas activer d'envoi d'e-mails à ces adresses.
- **Inscription réparable** : si une étape échoue après la création de l'identité, l'identité est supprimée (propagation par `on delete cascade`) pour permettre de réessayer.

### D42 · Synchronisation par lot et curseur `(modifiedAt, id)` (UC14)
- **Problème** : synchroniser sans doublon ni perte, avec des téléphones hors ligne.
- **Alternatives** : horodatage simple `modifiedAt > since` (perd ou répète les changements de la même milliseconde entre deux pages) ; sync par appels REST un à un (pas de rapport par changement).
- **Choix** : lot ordonné avec résultat par changement + curseur composé `modifiedAt:id`. Le serveur fait autorité, dernier reçu gagne, une opération annulée reste annulée, la rejouabilité repose sur `operationId` et `mutationId`.
- **Limite** : seules les opérations sont synchronisées (catégories et entreprises par leurs routes). Les suppressions n'existent pas (annulation seulement), donc pas de « tombstone » nécessaire.

### D43 · Démo « Demander le paiement » MTN MoMo (sandbox) — *ABANDONNÉE le 17/12/2026 (aucun code écrit) ; reprise sous une autre forme par D53 (Campay)*
- **Problème** : l'utilisateur souhaite montrer un paiement Mobile Money à la soutenance. Le sandbox MTN fournit un faux environnement (EUR, numéros de test).
- **Alternatives** : (a) ne rien faire (le mode de paiement reste un libellé) ; (b) champ « référence de transaction » seul ; (c) démo sandbox derrière un interrupteur ; (d) intégration réelle (exige un compte marchand par commerçant, KYC MTN ; écartée).
- **Choix** : (c), décidé le 15/12/2026. Suivi par lecture à la demande (sans callback), ventes uniquement, une demande en cours par vente, interrupteur `PAYMENTS_DEMO_ENABLED` (faux par défaut), réponses marquées `demo: true`. Détail : `docs/PLAN_DEMO_PAIEMENT.md`.
- **Limites** : faux argent en EUR ; aucune valeur en production réelle ; un seul opérateur ; passage en production impossible sans compte marchand de chaque utilisateur.

### D44 · Côté administrateur du PDF du cours : écart identifié le 16/12/2026 — *Résolu le 17/12/2026 : on construit le portail (D45 à D50)*
- **Constat** : le cahier de conception n'a aucun administrateur (acteurs : entrepreneur et 3 systèmes ; D27 en a tiré « rôle unique »). Le PDF du cours (Projet 2) liste pourtant un profil **Administrateur** (« gérer les paramètres et modèles »), une couche **Administration** (« interface web équivalente : paramètres, modèles et utilisateurs ») et une DSF « selon le modèle configuré » (entités `TaxRule`, `FiscalProfile`). Ce conflit n'avait pas été signalé en phase 1 : D27 ne s'appuyait que sur le cahier.
- **État** : aucun rôle administrateur ni configuration par l'administrateur n'existe ; catégories SYSCOHADA, règles de contrôle et modèle de DSF sont fixés dans le code.
- **Décision** : en attente de l'utilisateur (périmètre et priorité). Proposition : voir `PROGRESSION.md`.

### D45 · Périmètre du portail d'administration (spécification `docs/ADMINISTRATION.md`) — *Ajout, décidé le 17/12/2026*
- **Contexte** : le PDF du cours prévoit une couche « Administration : interface web équivalente ». L'utilisateur a produit 25 maquettes HTML et une spécification (81 exigences, 3 rôles : `super_admin`, `support`, `fiscaliste`). Le cahier de conception n'a pas d'administrateur ; l'écart avec D27 (« rôle unique ») est assumé : l'entrepreneur reste le seul rôle de l'application mobile.
- **Retiré par l'utilisateur** : MTN MoMo (D43) et tout envoi de SMS (module « Fournisseur SMS », SMS OTP, rappels SMS).
- **Principes retenus** : l'administrateur ne crée ni ne modifie jamais de donnée comptable (aucune route d'écriture d'opération sous `/v1/admin`, testé) ; toute action est journalisée (journal append-only) ; les règles deviennent des données de référence éditables (paramètres, règles, modèle DSF).
- **Tri exigence par exigence** : voir `docs/FEUILLE_DE_ROUTE_ADMIN.md` (garder, adapter, reporter, abandonner, avec les raisons).
- **Limites** : tout ce qui dépend de l'application mobile (notifications push, tickets, informations d'appareil) attend une évolution de l'application React Native.

### D46 · Comptes administrateurs séparés, 2FA par le TOTP natif de Supabase — *Proposée ; le choix du second facteur est remplacé par D51 (le reste de D46 reste en vigueur)*
- **Problème** : les administrateurs ont besoin d'e-mail, de mot de passe et d'un second facteur ; aucun SMS n'est possible.
- **Alternatives** : (a) TOTP natif de Supabase Auth (inscription d'un facteur, défi, niveau d'assurance `aal2` dans le jeton) ; (b) TOTP écrit par nous avec une bibliothèque et un secret chiffré en base ; (c) pas de 2FA.
- **Choix proposé** : (a). Les identités sont de vraies identités Supabase (e-mail + mot de passe) ; le rôle vit dans `public.admins` (source de vérité) ; le middleware exige un jeton `aal2` et un admin actif. Le blocage de 5 essais / 15 min est compté par nous, comme pour les entrepreneurs.
- **Aucun e-mail n'est envoyé au MVP** (l'envoi par défaut de Supabase est très limité et exigerait un SMTP) : les comptes sont créés par un script d'amorçage ou par un Super admin avec un mot de passe provisoire affiché une fois ; « mot de passe oublié » = réinitialisation par un Super admin.
- **À vérifier avant de coder la suite** : l'inscription et le défi TOTP sur votre vrai projet Supabase (je ne peux pas l'atteindre). Repli : (b).
- **Limite** : un changement de rôle n'affecte pas les jetons déjà émis ; la désactivation d'un admin révoque ses sessions.

### D47 · Accès admin aux données : dépôts dédiés, lecture seule, rôle vérifié — *Précise D44 de la spécification*
- Notre API lit déjà la base avec une connexion serveur qui ne dépend pas de la RLS (D34) ; chaque requête entrepreneur filtre sur le propriétaire. Les cas d'usage admin vivent dans `application/admin/*` avec des dépôts séparés (requêtes d'agrégat sur toutes les entreprises) ; aucun endpoint entrepreneur n'y touche.
- La RLS reste activée sans politique ; l'admin n'y change rien.
- La suspension écrit un seul champ de statut du compte entrepreneur, lu par la connexion, la synchronisation et les envois de justificatifs (`ACCOUNT_SUSPENDED`, 403).

### D48 · Règles de contrôle : un petit langage sur les agrégats réellement calculés — *Adaptation de la spécification (RGL)*
- **Constat** : les règles maquettées R-01 (équilibre actif/passif) et R-04 (TVA collectée) supposent un bilan et une TVA que le backend ne calcule pas. Les règles existantes sont celles du cahier (écart ventes/encaissements, pièce manquante, catégorie manquante).
- **Choix** : le référentiel de règles est publié sur les agrégats que le serveur calcule aujourd'hui ; les règles existantes y sont rattachées (R-xx). R-01 et R-04 ne sont pas semées tant que le bilan et la TVA n'existent pas. Aucun `eval` : mini-langage compilé et évalué en bac à sable (erreur `INVALID_RULE`).
- **Limite** : décision en attente d'accord sur le périmètre exact (voir feuille de route, question 4).

### D49 · Modèle de DSF : sections réellement produites par le générateur — *Adaptation de la spécification (MDL)*
- **Constat** : le modèle maquetté contient « Bilan SYSCOHADA » et « Notes annexes & TVA » ; notre générateur produit : identification, compte de résultat, trésorerie, évolution mensuelle, justificatifs.
- **Choix** : le modèle contrôle l'ordre, le titre, l'applicabilité par régime, les instructions et l'activation des sections que le générateur sait produire ; les sections sans contenu calculable ne sont pas proposées (aucune section vide ou factice). Publication = version figée, mémorisée dans chaque DSF générée.

### D50 · Pas de planificateur interne fiable : calculs à la demande — *Adaptation de la spécification (§9.5)*
- **Constat** : le plan gratuit de Render endort le service après environ 15 minutes ; un `setInterval` n'y tourne donc pas pendant le sommeil.
- **Choix** : KPI et agrégats calculés en SQL à la demande, avec un petit cache ; la table `stats_daily` n'est utilisée que si les performances l'exigent, alimentée au réveil par rattrapage (jamais par une tâche supposée régulière). Le balayage des règles est lancé à la demande (bouton) et après une synchronisation, pas chaque nuit.
- **Limite** : un tableau de bord très volumineux serait plus lent ; acceptable pour la taille visée.

### D51 · Second facteur administrateur : TOTP écrit par nous, sessions propres au portail — *Décidée le 17/12/2026, remplace le choix (a) de D46 par son repli (b)*
- **Problème** : D46 proposait le TOTP natif de Supabase, « à valider sur le vrai projet ». Je ne peux pas l'atteindre et l'utilisateur ne souhaite pas arbitrer ce détail ; or un mot de passe Supabase valide délivre déjà un jeton `aal1` utilisable ailleurs, et le niveau `aal2` dépend d'un comportement que je ne peux pas vérifier ici.
- **Alternatives** : (a) TOTP natif Supabase (non vérifiable hors de votre projet) ; (b) TOTP RFC 6238 écrit avec `node:crypto` (aucune dépendance), testé contre les vecteurs de la RFC ; (c) pas de 2FA.
- **Contrôle de non-contradiction** : D46 prévoyait déjà (b) comme repli ; la règle du prompt « Supabase Auth pour l'identité » reste respectée (les mots de passe et les identités restent chez Supabase Auth, avec de vraies adresses e-mail) ; D45 (tout est journalisé, l'admin n'écrit jamais de donnée comptable) et D47 sont inchangées.
- **Choix** :
  1. Connexion en deux étapes : `POST /v1/admin/auth/login` vérifie le mot de passe auprès de Supabase puis **supprime aussitôt la session Supabase** ; il ne renvoie qu'un jeton provisoire (10 min, `PENDING_2FA`) qui ne sert qu'à configurer ou donner le code. `POST /auth/totp/verify` ouvre la vraie session.
  2. Sessions propres au portail : jeton opaque de 256 bits, **seul son hachage SHA-256 est stocké** (`admin_sessions`) ; expiration à 30 min d'inactivité et 8 h au maximum ; la désactivation d'un admin ou un changement de mot de passe révoque les sessions ; un jeton Supabase n'ouvre jamais le portail, et une session admin n'ouvre pas l'API des entrepreneurs (testé dans les deux sens).
  3. Secret TOTP de 160 bits chiffré en AES-256-GCM avec `ADMIN_ENCRYPTION_KEY` (32 octets, serveur uniquement) ; un code n'est accepté qu'une fois (`lastTotpStep`) ; tolérance ±1 pas de 30 s.
  4. Verrouillage 5 échecs / 15 min compté **avant** la vérification, mot de passe et code confondus, remis à zéro seulement après une connexion complète : un mot de passe volé ne donne pas d'essais illimités sur le code.
  5. Journal `audit_log` en ajout seul (déclencheur qui interdit UPDATE, DELETE et TRUNCATE), alimenté à chaque connexion, échec et appel authentifié (code HTTP inclus, jamais de mot de passe ni de jeton) ; lisible par le Super admin seul.
  6. Mot de passe admin : 12 caractères minimum, une lettre, un chiffre.
  7. Sans `ADMIN_ENCRYPTION_KEY`, `/v1/admin` répond 503 `ADMIN_DISABLED` : le déploiement actuel n'est pas affecté.
- **Conséquences** : migration `0005_admin.sql` ; nouvelles variables `ADMIN_ENCRYPTION_KEY` et `ADMIN_ALLOWED_ORIGINS` ; scripts `npm run admin:key`, `bootstrap:admin`, `smoke:admin`.
- **Limites** : si `ADMIN_ENCRYPTION_KEY` est perdue ou changée, les secrets TOTP deviennent illisibles (il faut réinitialiser le second facteur de chaque admin, ce que le Super admin pourra faire à l'étape D) ; un changement de rôle s'applique à la requête suivante (le rôle est relu en base à chaque requête, pas mis en cache dans le jeton) ; pas de e-mail envoyé : « mot de passe oublié » = réinitialisation par un Super admin.

### D52 · Portail web : le serveur fournit l'API, l'interface reste celle de l'utilisateur — *Décidée le 17/12/2026*
- **Problème** : l'utilisateur ne peut pas me transmettre ses maquettes HTML (pas de téléversement de zip) ; il précise que l'admin est une interface web, non soumise au délai de l'application mobile.
- **Contrôle de non-contradiction** : le prompt de projet réserve l'interface à l'utilisateur (je ne développe pas le frontend) ; la spécification demande un portail web ; D45 ne dit pas qui écrit les pages. Je ne code donc pas les écrans.
- **Choix** : je livre l'API d'administration complète, documentée (`docs/API_ADMIN.md`) écran par écran à partir de `docs/ADMINISTRATION.md`, et l'accès navigateur : **CORS limité à `/v1/admin`**, liste blanche exacte `ADMIN_ALLOWED_ORIGINS`, jetons dans l'en-tête `Authorization` (pas de cookie, donc pas de CSRF), l'API mobile reste sans CORS. Le portail peut être hébergé n'importe où (hébergement statique gratuit) ou ouvert en local.
- **Calendrier** : le portail passe après la livraison mobile : les étapes B à D s'exécutent sans bloquer le test fermé Google Play ; seule l'étape E (sécurité, zips finaux) reste avant le 04/01/2027.
- **Limite** : tant que l'utilisateur n'a pas branché ses écrans, la recette de bout en bout du portail se fait par `npm run smoke:admin`.

### D53 · Paiement Mobile Money avec Campay, en environnement de démonstration — *Décidée le 20/12/2026 ; démo uniquement confirmée par l'utilisateur le même jour (« aucun sou dépensé »)*
- **Problème** : l'utilisateur veut intégrer Campay (MTN + Orange) avant de poursuivre l'admin. D43 écartait l'intégration réelle (compte marchand et KYC par commerçant) et abandonnait la démo MTN directe le 17/12.
- **Contrôle de non-contradiction** : (1) la règle « aucune donnée simulée en exécution » reste respectée : `demo.campay.net` est une vraie API tierce, étiquetée `demo: true`, comme le prévoyait D43 ; (2) le mode de paiement des opérations reste un libellé tant que Campay n'a pas répondu `SUCCESSFUL` ; (3) la migration `0005` est prise par l'admin (D51) : celle des paiements est `0006` ; (4) la limite de D43 « un compte marchand par utilisateur » ne s'applique plus de la même façon (un seul compte d'application Campay), mais elle est remplacée par un autre problème : l'argent encaissé arrive chez la plateforme, qui devrait le retirer au commerçant, donc devenir intermédiaire financier. Ce point ferme la production.
- **Alternatives** : (a) démo Campay (choisie) ; (b) production Campay avec retraits vers les commerçants (intermédiaire financier : hors de portée) ; (c) liens de paiement par carte ; (d) champ « référence de transaction » seul.
- **Choix** : (a), détail dans `docs/FEUILLE_DE_ROUTE_CAMPAY.md` : ventes uniquement, une demande en cours par vente (index unique partiel), succès appliqué une fois dans une transaction verrouillée, **lecture à la demande comme source de vérité** et rappel signé (JWT HS256) seulement comme accélérateur, après relecture chez Campay ; interrupteur `PAYMENTS_ENABLED` faux par défaut.
- **Confirmation** : l'utilisateur refuse toute dépense : sandbox et comptes de test uniquement, donc pas de production Campay (point (b) définitivement écarté).
- **Limites** : faux argent ; aucune valeur en production ; frais, conditions de passage en production et adresse de production non vérifiés ; dépend de la disponibilité de `demo.campay.net`.

**Mise en œuvre de D53 (20/12/2026, code écrit, non vérifié contre le vrai Campay)** :
- Couches : `domain/payments/payment-request.ts` (règles), `application/ports/payments.ts` (ports `PaymentProvider` et `PaymentRequestRepository`), `application/use-cases/payments/payments.ts` (`RequestPayment`, `GetPaymentStatus`, `HandlePaymentCallback`), `infrastructure/campay/campay-payment-provider.ts` (HTTP Campay, jeton mis en cache, vérification JWT HS256 sans dépendance), `infrastructure/postgres/payment-repositories.ts`, migration `0006`.
- **Précision issue du code** : le cahier compte une vente sans `amountReceived` comme encaissée en totalité ; on n'a pas changé cette règle. La demande de paiement exige donc `amountReceived` défini (0 ou partiel) : erreur `NOTHING_TO_COLLECT` sinon.
- Application atomique : la transition `PENDING → SUCCESSFUL` et le crédit de la vente se font dans une seule transaction verrouillant la demande et la vente (vérifié sur PostgreSQL 16 : 4 validations simultanées, une seule appliquée). Index uniques : une demande `PENDING` par vente ; une référence Campay par demande.
- Une modification de vente ne peut pas effacer l'argent encaissé en ligne (`AMOUNT_BELOW_ONLINE_PAYMENTS`) : protège contre une synchronisation hors ligne périmée (D42, pas de `baseVersion`).
- Un paiement dont le montant relu chez Campay diffère du montant demandé est refusé (`AMOUNT_MISMATCH`) ; un paiement arrivé après annulation de la vente est enregistré mais ne crédite rien (`SALE_NOT_ACTIVE`).
- Nouveau type d'erreur de domaine `unavailable` → HTTP 502 (`PAYMENT_PROVIDER_UNAVAILABLE`).
- **Limites** : si l'appel d'envoi échoue de façon ambiguë (réseau coupé après réception par Campay), la demande est marquée échouée sans pouvoir savoir si Campay l'a créée ; en démo sans conséquence. Le rappel Campay exige `?k=<secret>` ; sa signature n'est vérifiée que si `CAMPAY_WEBHOOK_KEY` est défini et que Campay l'envoie.

**Constat réel du 21/12/2026 sur `demo.campay.net`** (première vérification avec le vrai service) : l'envoi, la lecture et le statut `SUCCESSFUL` fonctionnent ; en revanche la transaction renvoie `amount = "0.00"` et `app_amount = "0.00"` (faux argent), `operator_reference = ""` et `reason = "None"` (le texte). Conséquences : (1) un montant à zéro est traité comme « non communiqué » et non comme un paiement nul ; la comparaison avec le montant demandé ne s'applique que si Campay renvoie un montant positif (en démo elle ne s'applique donc pas ; elle protégerait une production) ; (2) la référence de paiement de la vente est le `code` de la transaction quand la référence de l'opérateur est vide ; (3) le texte « None » n'est pas un motif d'échec. L'étape 1 (`AMOUNT_MISMATCH` sur 0.00) est ainsi corrigée.

### D54 · Portail d'administration, étape B : consultation en lecture seule — *Décidée le 22/12/2026*
- **Problème** : donner au portail les écrans de consultation (comptes, entreprises, exercices, opérations, suivi des DSF, alertes, vue d'ensemble, recherche, paiements, administrateurs) sans jamais écrire dans les données des entrepreneurs (D47, OPS-05).
- **Contrôle de non-contradiction** : (1) **audit** : la spécification (matrice §2.1) ouvre le journal d'audit aux trois rôles ; l'étape A l'a réservé au super_admin (D51) par moindre privilège, car il montre les adresses e-mail et IP des autres administrateurs. **Conservé tel quel** ; à rouvrir seulement si vous le demandez ; (2) la spécification écrit `/businesses/{id}` et `/operations/{id}` alors que l'identifiant n'est unique que par propriétaire (clé primaire propriétaire + id, D35) : les routes portent `ownerId/businessId[/operationId]` ; (3) la spécification montre un nom complet et un statut « suspendu » pour les comptes : un compte n'a que son numéro, et la suspension est l'étape C ; le statut vaut donc `ACTIVE` ou `LOCKED` ; (4) un lien de téléchargement des justificatifs (OPS-02) demande un nouveau port de stockage : reporté à l'étape D.
- **Alternatives** : (a) dépôts de lecture dédiés + cas d'usage fins (choisie) ; (b) réutiliser les dépôts de l'entrepreneur (liés à un propriétaire, pas de vues transverses) ; (c) vues SQL en base (logique hors du code testé, migration en plus).
- **Choix** : un port unique `AdminDirectory` (application) et son adaptateur `PostgresAdminDirectory` ; cas d'usage dans `application/use-cases/admin/directory.ts` ; routes `GET` uniquement dans `interface/http/routes/admin-directory.ts`, montées après l'authentification admin donc **toutes tracées**. L'audit enregistre en plus la cible consultée (identifiants de l'URL) et les termes de recherche : lire des données personnelles est une action à tracer.
- **Rôles** : lecture pour les trois ; `/payments` réservé à super_admin et support (numéros de payeurs, masqués : indicatif et trois derniers chiffres) ; `/admins` au super_admin.
- **Sécurité** : requêtes paramétrées uniquement (aucune valeur dans le texte SQL) ; recherche par `strpos` (les `%` et `_` sont des caractères ordinaires) ; pagination bornée (100 lignes, décalage 10 000) ; identifiants validés (UUID, `^[A-Za-z0-9_-]{8,64}$`) avant la requête ; pas de noms de clients, de chemins de fichiers ni d'identifiants de mutation dans les réponses ; aucune route d'écriture (test structurel sur le routeur).
- **Totaux d'exercice** : calculés à la demande avec le calcul du tableau de bord de l'entrepreneur (une seule règle, pas de seconde version).
- **Vérification** : 438 tests unitaires ; **16 tests d'intégration sur un vrai PostgreSQL 16** (`test/integration/admin-directory.test.ts`, activés par `TEST_DATABASE_URL`) dont un parcours HTTP complet sur la vraie base ; la section « 3b » de `smoke:admin` a tourné contre un serveur local branché sur ce PostgreSQL.
- **Limites** : le total de chaque liste est un `count(*)` (acceptable pour la taille du projet ; index à ajouter si le volume grandit) ; recherche par sous-chaîne sans index (parcours séquentiel, idem) ; pas de tri choisi par le portail hors `users` ; pas encore vérifié sur votre Supabase.

### D55 · Portail d'administration, étape C : actions sur les comptes — *Décidée le 23/12/2026*
- **Problème** : permettre à `super_admin` et `support` de verrouiller, déverrouiller, suspendre et réactiver un compte d'entrepreneur, et de voir son historique de connexion, sans affaiblir la sécurité de l'API des entrepreneurs.
- **Contrôle de non-contradiction** : (1) la spécification range la suspension dans `users.status` ; nous la stockons sur `credentials` (données de sécurité réservées au serveur, colonnes `suspended_at/by/reason`, contrainte « tout ou rien ») : `users` reste le profil que l'application lit et modifie ; (2) la spécification ne fixe pas la durée d'un verrouillage manuel : **24 h** (`MANUAL_LOCK_MS`), levable à tout moment ; (3) un verrouillage ne coupe pas un jeton d'accès déjà émis (durée courte), alors que la suspension le coupe dès la requête suivante (vérification à chaque requête authentifiée) : elle couvre donc plus que « synchronisation et envois » de la spécification, ce qui est le sens voulu ; (4) la spécification ne dit pas si un compte suspendu peut se supprimer : **oui** (`POST /me/delete` et déconnexion restent permis : droit à l'effacement) ; (5) USR-05 prévoit une liste d'appareils : non faite, aucun identifiant d'appareil n'est collecté ; l'historique de connexion (IP, agent utilisateur, version) en tient lieu ; (6) le code HTTP de `ACCOUNT_LOCKED` reste **429** (déjà documenté pour l'application).
- **Alternatives** : suspension dans `users.status` (rejetée, voir 1) ; suspension par simple révocation de sessions (rejetée : un jeton valide continuerait de servir) ; rôle `fiscaliste` autorisé aux actions (rejeté : moindre privilège).
- **Choix** : priorité `SUSPENDED` > `LOCKED` > `ACTIVE` (fonction de domaine `accountStatus`) ; ports `AccountControl` et `LoginHistory` ; mises à jour en une seule instruction SQL (deux administrateurs simultanés : un seul gagne, l'autre reçoit `409`) ; motif de 3 à 300 caractères obligatoire, écrit dans l'audit, **jamais montré à l'entrepreneur** ; révocation des sessions « au mieux » ; à la connexion, un compte suspendu n'est révélé que si le mot de passe est bon (aucune fuite) ; historique : résultat, IP, agent (≤ 200), version (≤ 30), 100 entrées par compte, écriture « au mieux », numéros inconnus non notés.
- **Vérification** : 457 tests unitaires ; 5 tests d'intégration sur PostgreSQL 16 jetable (suspension/réactivation, contrainte « tout ou rien », filtres et compteurs de l'annuaire, nom de l'administrateur, écrêtage et élagage de l'historique) ; migration 0007 rejouée sans effet (idempotente).
- **Limites** : non vérifié sur votre Supabase tant que `npm run migrate` n'a pas été exécuté ; le jeton d'accès d'un compte seulement verrouillé reste valable jusqu'à son expiration ; durée du verrou manuel non réglable (étape D).

### D56 · Portail d'administration, étape D (premier lot) : gestion des administrateurs — *Décidée le 24/12/2026*
- **Problème** : permettre au super admin de créer, modifier, désactiver et réactiver les comptes d'administration, de réinitialiser un mot de passe ou un authentificateur perdu (ADM-02 à 04, et AUTH-04 sous la forme décidée en 17/12), sans qu'un administrateur puisse se retirer ses propres garde-fous.
- **Contrôle de non-contradiction** : (1) la spécification prévoit une **invitation par e-mail** : abandonnée dès la feuille de route du 17/12 (aucun envoi de messages) ; le super admin fixe donc un mot de passe initial et le transmet hors application, la personne le change à sa première connexion ; (2) pas de suppression d'un administrateur : la désactivation suffit et l'audit garde la trace de ses actions (la colonne d'audit n'a volontairement pas de clé étrangère, D51) ; (3) rôles inchangés (D51) ; (4) l'audit reste réservé au super_admin (D51/D54) ; (5) la liste `GET /admins` de l'étape B n'est pas modifiée.
- **Alternatives** : lien d'invitation à usage unique (rejeté : demande un canal d'envoi) ; autoriser l'auto-modification (rejeté : un super admin pourrait se rétrograder ou se désactiver par erreur) ; suppression physique (rejeté, voir 2).
- **Choix** : cas d'usage dans `application/use-cases/admin/management.ts` (règles : jamais soi-même, jamais le dernier super admin actif, fermeture des sessions quand le rôle change, qu'on désactive ou qu'on réinitialise) ; ports `AdminRepository.create/countActiveSuperAdmins` et `AdminIdentity.createIdentity/deleteIdentity` ; création en deux temps (identité Supabase puis ligne `admins`) avec **nettoyage de l'identité** si la seconde étape échoue ; le mot de passe n'apparaît ni dans les réponses ni dans le journal.
- **Vérification** : 16 tests de routes (rôles, validations, sessions fermées, mot de passe jamais journalisé, auto-protection) ; règle du dernier super admin testée au niveau du cas d'usage ; 2 tests d'intégration sur PostgreSQL 16 (création unique par e-mail, créateur enregistré, rôle/nom/statut persistés, comptage).
- **Limites** : la règle du « dernier super admin » est vérifiée avant la modification, sans verrou global : deux super admins qui se désactivent mutuellement **au même instant** pourraient tous deux réussir (cas rarissime, réparable par `npm run bootstrap:admin`) ; non vérifié sur votre Supabase (la création d'identité utilise l'API d'administration de Supabase Auth, comme le script d'amorçage).

### D57 · Portail d'administration, étape D (lot 2) : exports CSV — *Décidée le 25/12/2026*
- **Problème** : exporter en CSV les comptes, entreprises, exercices et opérations avec les filtres courants (USR-07, EXP-02, OPS-04), exports tracés.
- **Contrôle de non-contradiction** : la spécification (§2.3) fait passer les exports par la chaîne UC13/D38 : fichier généré, déposé dans un bucket privé, **lien signé de 10 minutes**. Écart décidé : le CSV est **renvoyé directement dans la réponse** de la requête authentifiée. Raisons : au plus 10 000 lignes de texte (quelques centaines de ko) ; aucune copie de données personnelles ne reste dans le stockage ; pas de lien partageable ; le jeton de session et le rôle sont vérifiés à chaque téléchargement ; la trace d'audit est la même. La chaîne signée reste le bon choix pour les PDF et Excel volumineux (étapes suivantes). Les autres exports de la spécification (journal d'audit, paiements, DSF) ne sont pas faits dans ce lot.
- **Alternatives** : bucket + lien signé (rejeté : complexité et rétention sans bénéfice à cette taille) ; JSON seulement côté portail (rejeté : la demande est un fichier ouvrable dans Excel).
- **Choix** : séparateur `;`, UTF-8 avec BOM, CRLF (Excel en français) ; protection contre l'injection de formules sur les seuls textes libres (un numéro `+237…` reste intact) ; plafond de 10 000 lignes avec `X-Export-Truncated` ; relecture page par page (100 lignes) des cas d'usage de liste existants : **mêmes filtres, mêmes droits et même minimisation** que l'écran ; aucune route d'écriture ajoutée.
- **Vérification** : 9 tests (format, guillemets, formules, pagination complète, plafond, droits, filtres invalides, audit avec nombre de lignes) ; section 3b du smoke complétée (4 exports).
- **Limites** : lecture de 100 requêtes au plus par export (acceptable à l'échelle d'un projet gratuit) ; une personne ayant le droit de lister peut exporter (le fiscaliste voit donc les numéros de téléphone des comptes, comme à l'écran) ; l'export est tracé mais pas limité en fréquence au-delà de la limite de débit générale.
