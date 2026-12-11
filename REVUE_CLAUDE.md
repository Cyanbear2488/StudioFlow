# StudioFlow 0.3 · Revue de reprise pour Claude Code

## Consigne à exécuter

Pars de cette copie 0.3.0, pas du dossier historique 0.1. Vérifie la version dans package.json. Lis cette revue avant les anciens journaux. Compare le fonctionnement au PRD. Préserve les données, le mode guidé, le rendu intégré, les corrections de facturation et les tests. Travaille par petites étapes vérifiables. Commence par P0. Consigne dans TASKS.md les preuves, le coût éventuel et les limites. Aucun appel payant, publication ou installation système sans autorisation du propriétaire. Ne demande pas au propriétaire de recréer un dépôt GitHub.

## État observé

La 0.1 savait déjà stocker les chaînes localement, générer un script, obtenir une narration, capturer du HTML, encoder, contrôler le fichier et versionner. Son import de Skills ne déroulait pas leurs chaînes de production. Une page animée inspirée d’un STYLE.md et un film produit par le Skill original sont deux résultats différents.

En 0.2, les substitutions de style sont bloquées avant la voix. Le dépassement du budget Autopilot suspend le créneau. Le calendrier peut demander des idées si la réserve est vide. Un fichier externe est repris après vérification. La terminaison des processus dispose d’un secours Windows.

En 0.3, une scène originale « Ville de nuit » est rendue automatiquement par Remotion et Three.js quand aucun Skill n’est sélectionné. Elle suit le minutage et affiche les phrases en groupes de mots. Le décor et le robot sont fixes d’un récit à l’autre. Ce prototype ne réalise pas encore une mise en scène spécifique à chaque histoire. Une option distincte existe dans le calendrier.

L’éditeur propose huit indications de jeu, une suggestion locale et la sélection par phrase. Les indications reconnues déclenchent eleven_v3, les autres textes utilisent le modèle configuré ou Multilingual v2. Les suggestions locales reposent sur la ponctuation et quelques mots. Les balises restent dans le script source pour réédition. Les sous-titres et la description sont nettoyés. L’Autopilot peut annoter une narration avant le calcul des caractères. Clé et quota ElevenLabs requis. Vérification du fournisseur effectuée avec doublures uniquement pour cette version.

## Reproduire sur Windows

1. Installer les dépendances verrouillées avec npm ci puis npm ci --prefix cinema. Conserver React 18 dans cinema et la version de React de l’interface dans la racine.
2. Vérifier ffmpeg -version et ffprobe -version. Chrome ou Edge doit être installé. Lancer npm run typecheck, npm run lint, npm test et npm run build. Laisser les variables de test de services réels désactivées.
3. Lancer npm run dev avec un profil de test. Créer une chaîne française et un brouillon sans Skill. Choisir Ville de nuit et test muet. Essayer « [whispers] La ville se réveille. » puis « [excited] Enfin ! ». Contrôler absence de balises dans le MP4, le SRT et la description. Vérifier que le script les conserve.
4. Tester le moteur seul depuis cinema avec node render.cjs test.json preview.mp4. Créer l’installateur avec npm run dist:win. Le hook build/pack-cinema.cjs doit inclure les modules même si electron-builder ignore les node_modules imbriqués. Vérifier le fichier final après installation sur profil isolé.
5. Tests locaux de cette livraison : 94 réussites avec FFmpeg et ffprobe, tests real-* exclus. Contrôles TypeScript et lint réussis. Extrait synthétique muet réel 1080 × 1920. Ne pas extrapoler à une validation du parcours complet dans l’interface ou à un test payant.

## P0 · Rendu fidèle et coûts

- src/main/production/runner.ts, skillAccess.ts, steps.ts et src/main/skills/registry.ts. Remplacer les booléens par un choix explicite de moteur versionné avec migration. Distinguer Essentiel, adaptation HTML, scène intégrée, fichier guidé et adaptateur natif. Vérifier dépendances, espace, permissions et voix avant toute dépense. Un Skill indisponible ne doit pas consommer de narration.
- Adapter séparément lemomo-ai/lemo-opuscar et mromidev/claude-animated-shorts. Examiner la révision réellement importée, épingler son empreinte et autoriser uniquement les outils validés. Isoler l’exécution et interdire l’accès aux secrets. Ne jamais exécuter automatiquement du code GitHub lors de l’import. Pour le second Skill, mapper script, plan de plans, personnages, caméra et chronologie vers la composition React. Pour Lemo, distinguer styles et plugin. Accepter uniquement des médias autorisés et conserver voix et effets seuls en l’absence de piste fournie. Critère : deux rendus distincts reproductibles et manifeste contenant moteur, révision, ressources et versions.
- cinema/scene.jsx et render.cjs. Prévoir un storyboard JSON validé, plusieurs décors et actions motivées par le récit. Éviter la répétition de position à 42 secondes. Minuter les mots sur l’alignement réel et adapter les lignes à la largeur. Tester 60 secondes, écrans 9:16, titres longs, accents et emojis. Remonter le pourcentage, estimer le temps restant, vérifier l’arrêt des processus Chromium, éviter les écritures dans Program Files. Distinguer rendu logiciel et accélération matérielle mesurée.
- src/main/production/voice.ts, steps.ts, service.ts et src/shared/emotions.ts. Tester sur accord un très court extrait Eleven v3 avec horodatage. Contrôler les alignements manquants, décalés ou normalisés, les caractères Unicode, les quotas et erreurs 401/402/429. Conserver une réponse audio reçue même si le minutage échoue. Empêcher une seconde facturation après erreur de décodage. Vérifier les factures réelles plutôt que d’assimiler les caractères aux crédits. Aucune rétrogradation automatique vers un modèle qui prononcerait les balises. Vérifier la documentation avant d’étendre la liste.
- src/main/autopilot/scheduler.ts et db/autopilot.ts. Sauvegarder le script en attente quand le budget manque, réserver le montant dans une transaction avec la création vidéo, réconcilier usage réel et cache, empêcher les doublons après panne. Ajouter un bouton de reprise du créneau. Ne pas consommer de quota en boucle sur des idées refusées.

## P1 · Édition, agents et qualité

- src/shared/agents.ts et src/main/adapters/claude.ts. Implémenter Researcher avec sources et incertitudes, Critic avec observations et une révision bornée. Aucun score de viralité présenté comme certain. Rendre les étapes facultatives et traçables.
- Ajouter une mémoire par chaîne avec personnages, vocabulaire, historique des sujets, corrections, styles et stratégies versionnées. Tester l’isolation stricte entre deux chaînes.
- src/renderer/src/views/RevisionPanel.tsx et NewVideoView.tsx. Partager l’éditeur d’émotions, proposer une écoute courte avec confirmation du coût. Invalider uniquement les scènes sourcées par les modifications. Éviter de refaire une narration entière pour une correction visuelle.
- src/main/production/steps.ts. Contrôler les captures aux transitions, repérer texte tronqué, séquences figées, dérive audio et silences anormaux. Une sonde absente signifie « à vérifier ». Bloquer la diffusion en cas de défaut critique. Remplacer le fichier hashtags vide par des métadonnées éditables.
- Ajouter des tests Playwright couvrant choix du moteur, édition des balises, annulation et reprise depuis un vrai exécutable. Vérifier la mise à jour 0.1 vers 0.3 avec sauvegarde de la base, chemins accentués et installation sans droits administrateur.

## P2 · Diffusion et analyse

- Ajouter un adaptateur de publication facultatif, par exemple Upload-Post, après validation de ses capacités courantes. Gérer coffre Windows, comptes, programmation par fuseau, reçus distants, idempotence, échec réseau et révocation. L’application doit rester utilisable sans abonnement social. Commencer avec un serveur simulé.
- Distinguer statistiques locales et audience dans src/shared/stats.ts. Collecter uniquement les métriques accessibles. Programmer l’analyse par chaîne toutes les 72 h si activée. Radar, Hook, Trend, Analyst et Strategist doivent produire observations, hypothèses et propositions réversibles. Attendre assez de données comparables.
- Compléter la gestion des performances CPU/GPU, les profils d’encodage, la récupération après veille, la signature de l’installateur et le suivi des licences. Vérifier les conditions Remotion applicables avant toute distribution.

## Livrable de chaque session

Fournir les fichiers modifiés, les commandes exécutées, les tests qui ont échoué ou été ignorés, un exemple reproductible et la prochaine tâche précise. Conserver les décisions de sécurité. Ne pas déclarer un Skill intégré sur la seule base de son import ou du rendu du robot intégré.
