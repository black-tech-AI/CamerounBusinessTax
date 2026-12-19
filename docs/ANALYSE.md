> **Mise à jour du 12/12/2026** : ce document a été écrit pour Firebase. La plateforme est désormais Express + Supabase (DECISIONS D31 à D37) ; le modèle de données est dans `supabase/migrations/0001_init.sql`, le contrat dans `docs/API.md`, le calendrier dans `docs/FEUILLE_DE_ROUTE.md`. Les besoins fonctionnels et les risques métier restent valables.

# Analyse des exigences : backend Cameroun Business Tax

Sources : *Cahier de conception Cameroun Business Tax* (référence fonctionnelle) et l'énoncé du cours INP3286 (recommandations techniques : Firebase ou Supabase, architecture par composants, démonstration des critères d'acceptation, publication sur le Play Store). Ce document est le livrable de la phase 1 « Analyse des exigences ».

## 1. Périmètre du backend

L'application mobile (React Native, développée séparément) saisit toujours d'abord en local, puis synchronise. Le backend Firebase fournit : l'authentification, la persistance, les règles métier protégées, les contrôles de cohérence, la génération et l'export de la DSF préparatoire (PDF et Excel), et la synchronisation. Exclu : la transmission à l'administration fiscale (mention obligatoire « Document préparatoire, non transmis à l'administration »).

## 2. Entités métier

| Entité | Rôle | Relations |
|--------|------|-----------|
| Utilisateur | Compte identifié par un numéro +237 | possède 1..n entreprises |
| Entreprise | Nom, activité, numéro de contribuable, régime | possède 1..n exercices, clients, catégories |
| Exercice | 12 mois ; porte le cycle de vie de la DSF | regroupe opérations et alertes, 0..1 DSF |
| Opération (Vente, Achat, Dépense) | Montant en FCFA, moyen de paiement, catégorie | appartient à un exercice ; 0..5 justificatifs |
| Justificatif | Photo (Cloud Storage) | appartient à une opération |
| Client | Acheteur d'une vente | rattaché à l'entreprise |
| Catégorie | Compte SYSCOHADA (standard ou personnalisée) | classe les opérations |
| Alerte | Résultat d'un contrôle, Bloquant ou Avertissement | appartient à un exercice |
| DSF | Document préparatoire, fichiers PDF et Excel | appartient à un exercice |

## 3. Matrice fonctionnalités / dépendances

| UC | Fonctionnalité | Exigence | Dépend de | Services Firebase | État |
|----|----------------|----------|-----------|-------------------|------|
| UC1 | S'inscrire | EF1 | — | Auth, Firestore | Fait |
| UC2 | Se connecter / se déconnecter | EF2 | UC1 | Auth, Firestore | Fait |
| UC3 | Réinitialiser le mot de passe (SMS) | EF2 | UC1 | Auth (téléphone) | Fait |
| UC15 | Entreprises et exercices | EF12 | UC1 | Firestore | Fait |
| UC9 | Catégories | EF7 | UC15 | Firestore | Fait |
| UC4 | Enregistrer une vente | EF3 | UC15, UC9 | Firestore | Fait |
| UC5 | Enregistrer un achat ou une dépense | EF4 | UC15, UC9 | Firestore | Fait |
| UC6 | Ajouter un justificatif | EF4 | UC4/UC5 | Storage, Firestore | Fait |
| UC7 | Consulter, modifier, annuler | EF5 | UC4/UC5 | Firestore | Fait |
| UC8 | Tableau de bord | EF6 | UC4/UC5 | Firestore | Fait |
| UC10 | Contrôles de cohérence | EF8 | UC4 à UC9 | Firestore | À faire (règles du domaine prêtes) |
| UC11 | Corriger les alertes | EF8 | UC10 | Firestore | À faire |
| UC12 | Préparer et générer la DSF | EF9 | UC10 | Firestore | À faire (contenu du domaine prêt) |
| UC13 | Exporter en PDF et Excel | EF10 | UC12 | Storage | À faire |
| UC14 | Synchroniser | EF11 | UC4 à UC7 | Firestore | À faire |
| — | Suppression de compte (exigence Google Play) | — | tout | Auth, Firestore, Storage | À faire |

Chemin critique : UC1 → UC15 → UC9 → UC4/UC5 → UC10 → UC12 → UC13.

## 4. Modèle Firestore et Storage

Tout ce qui appartient à une personne est sous `users/{uid}` : l'isolation entre comptes est structurelle. Les clients n'accèdent jamais à Firestore directement (règles : tout refusé) ; toutes les lectures et écritures passent par les fonctions, qui vérifient le propriétaire.

| Chemin | Contenu | Accès client |
|--------|---------|--------------|
| `credentials/{uid}` | Hash scrypt du mot de passe, compteur d'échecs, verrou | Aucun |
| `users/{uid}` | Profil : téléphone, entreprise active | Aucun (via `getProfile`) |
| `users/{uid}/businesses/{id}` | Entreprise | Aucun (via fonctions) |
| `…/businesses/{id}/fiscalYears/{id}` | Exercice et son statut | Aucun |
| `…/businesses/{id}/operations/{id}` | Opération, justificatifs inclus, version | Aucun |
| `…/businesses/{id}/categories/{code}` | Catégories personnalisées | Aucun |
| `…/businesses/{id}/customers/{id}` | Clients | Aucun |
| `…/fiscalYears/{id}/alerts/{id}` *(à venir)* | Alertes de contrôle | Aucun |
| `…/fiscalYears/{id}/dsf/current` *(à venir)* | Métadonnées de la DSF et chemins des fichiers | Aucun |
| Storage `users/{uid}/receipts/*` | Photos de justificatifs (≤ 5 Mo, JPEG/PNG/WebP) | Dépôt et lecture par le propriétaire |
| Storage `users/{uid}/exports/*` *(à venir)* | PDF et Excel de la DSF | Lecture par le propriétaire ; écriture serveur seule |

Requêtes : uniquement des filtres d'égalité sur un champ, donc aucun index composite à déployer (D14).

## 5. Risques

| Risque | Gravité | Réponse |
|--------|---------|---------|
| **Play Store : un compte développeur personnel récent exige un test fermé de 12 testeurs pendant 14 jours consécutifs avant la demande de production** ([page officielle Google](https://support.google.com/googleplay/android-developer/answer/14151465)) | **Critique pour le 04/01** | Avoir un backend déployé et une application installable au plus tard vers le 19/12 ; vérifier dès maintenant le type et la date de création du compte Play |
| Les émulateurs Firebase ne se téléchargent pas dans l'environnement de développement de Claude : adaptateurs non exécutés contre Firestore | Élevé | Tests d'intégration écrits, à lancer par vous (Java 21) ; premier déploiement testé sur un projet de développement |
| Rôle IAM manquant : `createCustomToken` échoue en production (D24) | Élevé | Étape obligatoire du README |
| Coût SMS Firebase (réinitialisation), région Cameroun à autoriser | Moyen | Politique SMS de la console, quota gratuit à surveiller |
| Plan Blaze obligatoire pour les Cloud Functions | Moyen | Carte bancaire nécessaire ; alerte de budget conseillée |
| Calculs en mémoire sur un exercice (D16) | Faible | Adapté à quelques milliers d'opérations par an |
| Abus des fonctions publiques `register` / `login` | Moyen | Limite de 5 essais (D19), instances plafonnées ; App Check à activer avant publication |

## 6. Feuille de route vers janvier 2027

Aujourd'hui : 11/12/2026. Présentation : 04 au 08/01/2027.

| Période | Objectif |
|---------|----------|
| 11 → 13/12 | Contrôles (UC10, UC11), DSF (UC12), exports PDF et Excel (UC13) |
| 14 → 15/12 | Synchronisation (UC14), suppression de compte, règles de sécurité, tests d'intégration, contrat d'API complet |
| 15 → 16/12 | **Premier déploiement Firebase** (vous), début de l'intégration avec l'application |
| 17 → 19/12 | Corrections d'intégration, build Android, **mise en test fermé sur Google Play** |
| 20/12 → 03/01 | Test fermé (14 jours, 12 testeurs), corrections, revue sécurité et coûts |
| 03/01 | Demande d'accès à la production ; préparation de la démonstration |
| 04 → 08/01 | Présentation |

Si l'accès à la production n'est pas accordé à temps, la démonstration peut se faire avec la version du test fermé : à confirmer avec l'enseignant.
