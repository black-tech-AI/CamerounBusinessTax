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
