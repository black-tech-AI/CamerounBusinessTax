# Feuille de route révisée (12/12/2026)

Changement de pile (voir DECISIONS D31 à D33) : API Node + TypeScript + Express hébergée gratuitement, base Postgres et stockage Supabase, authentification maison avec code de récupération. Les couches `domain` et `application` (273 tests) sont conservées.

## Contrainte directrice
Google Play (compte personnel récent) : test fermé de 12 testeurs pendant 14 jours consécutifs avant la production. Pour finir le 03/01/2027, le test doit démarrer **au plus tard le 20/12/2026**, avec une application qui s'inscrit, se connecte et saisit des opérations. Les contrôles, la DSF et les exports peuvent arriver pendant le test.

## Calendrier
| Dates | Travail | Sortie (zip) |
|---|---|---|
| Sam 12 | Documents (D31 à D33), vous : projet Supabase + compte hébergeur | Checkpoint doc |
| Dim 13 - Lun 14 | Socle Express, schéma SQL, dépôts Postgres, Supabase Storage, tests | |
| Mar 15 | Authentification maison (jeton, scrypt, blocage, code de récupération) | |
| Mer 16 | Routes UC1 à UC9 et UC15, `docs/API.md` mis à jour, déploiement | |
| Jeu 17 | Test sur le service déployé, suppression de compte, contrat remis au frontend | Phase 4 (socle) |
| Ven 18 - Sam 19 | Vous : intégration React Native, build Android ; moi : corrections | Phase 5 (intégration socle) |
| **Dim 20** | **Début du test fermé Google Play** | |
| 21 - 24 | Contrôles et alertes (UC10/UC11), DSF (UC12), clôture d'exercice | |
| 26 - 29 | Exports PDF et Excel (UC13), synchronisation (UC14) | Phase 4 (complète) |
| 30 - 31 | Revue sécurité, coûts, performance, tests d'intégration | Phase 6 |
| 01 - 02 jan | Documentation finale, reformatage des décisions, archive finale | Phase 7 |
| 03 jan | Fin du test fermé ; demande d'accès à la production | |
| 04 - 08 jan | Présentation | |

## Risques
- La publication en production avant le 04/01 dépend aussi du délai d'examen de Google, que je n'ai pas vérifié : à demander dès le 03/01 au plus tard, idéalement plus tôt si le test dépasse 12 testeurs.
- Service gratuit qui s'endort après 15 min (environ 1 min de redémarrage) : requête de réveil périodique et réveil avant la démonstration.
- Compte hébergeur : vérifier l'absence de carte bancaire à l'inscription.
- Les adaptateurs Postgres ne seront testés que contre un vrai projet Supabase de test (second projet gratuit).
- Perte du code de récupération et du mot de passe : compte irrécupérable, à signaler dans l'application.
