# Feuille de route

## Priorités (décision du propriétaire, 2026-12-11)

StudioFlow orchestre les Skills ; il ne développe plus de moteur de rendu maison (Scène 3D et Page animée figées).

| Priorité | Travail | Condition de sortie |
|---|---|---|
| P0 | Gestion universelle des Skills : import, analyse des capacités, profil d’exécution en données, dépendances, configuration | Un Skill sans profil livré s’exécute avec le profil générique ; un profil personnel suffit pour l’adapter |
| P0 | Exécution fidèle et complète des Skills approuvés | claude-animated-shorts et lemo-opuscar produisent chacun une vidéo vérifiée sur le PC du propriétaire |
| P0 | Scénarisation multiniche avancée (codes narratifs par niche, plusieurs hooks puis choix, 3 premières secondes, relances, anti-tournures IA, durée cible, balises ElevenLabs, vérification des chiffres, contraintes du Skill, apprentissage des performances) | Scripts comparés à l’aveugle meilleurs que la version actuelle sur 3 niches |
| P0 | Agents Scénariste et Critique indépendant (corrections demandées avant toute génération coûteuse) | Le critique bloque un script faible et obtient une version corrigée, plafonnée |
| P0 | Direction vocale émotionnelle ElevenLabs | Balises adaptées à la niche, essai réel court sur accord |
| P1 | Tendances et idées ; mémoire éditoriale par chaîne ; QA intelligente ; automatisation complète | Une série produite sans intervention hors validations choisies |
| P2 | Publication multiplateforme ; analyse et amélioration continue | Performances relues et réinjectées dans le scénariste |

État au 2026-12-11 soir : tout est construit et testé avec des doublures (voir TASKS.md). Restent les conditions de sortie réelles : deux Skills sur le PC du propriétaire, comparaison à l’aveugle des scripts, essai voix eleven_v3, comptes de publication.

## Phases d’origine (socle, conservées pour référence)

Chaque phase produit une démonstration vérifiable. Construire tôt un parcours vertical minimal, puis l’enrichir. Ne pas attendre la fin pour essayer le rendu réel.

| Phase | Travail | Condition de sortie |
|---|---|---|
| 01 | Socle Windows et étude des risques | Application lancée, diagnostic Claude et essai technique de rendu documentés |
| 02 | Interface | Accueil vide et création navigables au clavier |
| 03 | Chaînes et projets | Deux chaînes isolées après redémarrage |
| 04 | Claude Code | Mode autorisé vérifié ou transfert manuel testé |
| 05 | Skills | Deux imports inspectés, un premier rendu court réel |
| 06 | ElevenLabs | Une narration validée et réutilisée sans seconde facturation |
| 07 | Production | MP4 vertical lisible, métadonnées, progression et reprise |
| 08 | Agents et qualité | Un défaut injecté bloque la diffusion et déclenche une correction bornée |
| 09 | Bibliothèque | Comparaison de deux versions et export local sans connexion sociale |
| 10 | Autopilot | Planification locale, interruption et reprise sans doublon |
| 11 | Publication | Tests isolés des comptes, erreurs et accusés de réception |
| 12 | Analyse | Rapport sur données disponibles, état explicite si insuffisantes |
| 13 | Performance | Mesures CPU et AMF, repli testé, espace temporaire maîtrisé |
| 14 | Livraison | Installation Windows, test de bout en bout, mise à jour et conservation des projets |

## Jalons

- Prototype utilisable après la phase 05. Un style permet de produire un extrait.
- Première version locale après la phase 09. Le scénario du MASTER_PROMPT est reproductible.
- Version automatisée après la phase 12, dans les limites des comptes connectés.
- Livraison après la phase 14. Fournir l’installateur, son empreinte SHA-256, le guide d’installation, les limites connues et le rapport de tests. Indiquer si le binaire n’est pas signé.
