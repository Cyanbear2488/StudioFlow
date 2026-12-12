# StudioFlow 0.4.2 · scripteur « Éducatif à révélation » (2026-12-12)

Voir la section suivante.

# Scripteur « Éducatif à révélation » (2026-12-12)

SKILL.md fourni par le propriétaire (`.claude/skills/educational-reveal/SKILL.md`), intégré comme base permanente du format.

- [x] Profil intégré `educational-reveal` (60 s, 2,3 mots/s, accroche ≤ 12 mots, révélation ~80 %, format short, eleven_v3 sans balise) ; les autres identifiants et le format commun sont inchangés.
- [x] Storyboard JSON v1.0 du SKILL : schéma strict + contrôles chronologie / assets / sources / statut / scores / durée / moteur (`src/shared/educationalReveal.ts`), accepté à la reprise manuelle et converti ; `needs_review` = « non validé » (voix et Skill bloqués sans accord).
- [x] Adaptation au Skill complet `cartoon-3d-short` : capacités et limites listées (pas d’image-to-video ni d’images générées, un mot ou chiffre à l’écran).
- [x] 5 concepts d’évaluation sourcés (`essais/educational-reveal/`) : 4 prêts, 1 en relecture (Comet).
- Preuves : typecheck, lint OK ; vitest 184 réussis, 7 ignorés, 0 échec (nouveau `educational-reveal.test.ts`).
- Non vérifié : écriture réelle par Claude avec ce scripteur, voix chronométrée, rendu cartoon-3d-short des vues en coupe.
- [x] Décision du propriétaire (2026-12-12) : mots-clés courts (4 mots au plus) autorisés à l’écran quand le découpage les demande ; profil `cartoon-3d-short` mis à jour (sans effet sur les scripteurs qui n’en demandent pas).

# StudioFlow 0.4.1 · « La Recette » intégrée (2026-12-11, soir)

Guide fourni par le propriétaire (Toon Pilot, nov. 2026), règles transformées en valeurs par défaut indépendantes de la niche (`src/shared/recipe.ts`), réglables par scripteur (`recette`, `hookMaxWords`, `reversalAt`).

- [x] Scénariste : accroche ≤ 10 mots (3 familles), squelette accroche → contre-pied < 4 s → montée avec un chiffre qui revient → retournement ~60 % → fin vers le spectateur ; phrases courtes au « tu » ; consignes d’image ; légende qui commence par les mots de recherche ; hashtags 3 niche + 2 sujet.
- [x] Séries : nom + partie à l’écriture ; fin suspendue, « La suite demain », 3 parties suivantes (`suite-de-la-serie.md`), « Partie N » dans titre et légende.
- [x] Critique : critères `structure` et `fin_spectateur` ; contrôles locaux contre-pied, phrases moyennes, fin, chiffre qui revient (conseils), appâts (bloquant).
- [x] Skill complet : repères de rétention dans CONSIGNE.md, en recommandation (le style du Skill prime).
- [x] QA : ouverture noire, immobile > 3,5 s, rythme ~2 s. Paquet de publication : liste « Avant de publier » du guide, alerte TikTok < 61 s, Short > 3 min.
- [x] Chaîne : durée visée par défaut. Statistiques : restés à 3 s, abonnés gagnés ; rien jugé sous 100 vues, groupes de 3 vidéos, débuts comparés à part ; règles affichées.
- Preuves : typecheck, lint OK ; vitest 158 réussis, 7 ignorés, 0 échec (nouveau `recipe.test.ts`, QA ouverture noire).
- Non vérifié : effet réel sur la rétention (règles d’un guide commercial, chiffres de l’auteur non contrôlés) ; seuils TikTok/YouTube à revérifier sur les pages officielles.

# StudioFlow 0.4 · Plan du propriétaire terminé dans le code (2026-12-11, fin de journée)

Toutes les étapes P0, P1 et P2 de la vision sont construites et testées avec des doublures. Ce qui demande un compte, une clé ou un accord du propriétaire est construit jusqu'au branchement et signalé.

## Fait

- [x] **P0 · Scénariste multiniche** (`src/main/adapters/claude.ts`, `src/shared/niches.ts`) : 8 niches (horreur, histoire, storytelling, science, divertissement, motivation, mystères, business) avec promesse, hooks, relances, structure, pièges, rigueur des chiffres et émotions. Règle des 3 premières secondes (première phrase bornée au débit de la voix), 5 hooks puis choix, liste anti-tournures IA, contraintes narratives du Skill (`narrative` du profil), mémoire de la chaîne en données. Niche par chaîne, modifiable par vidéo. Le scénariste propose aussi légende et 3 à 5 hashtags.
- [x] **P0 · Critique indépendant** (`src/main/writing/critic.ts`, `pipeline.ts`) : contrôles locaux gratuits (`src/shared/scriptChecks.ts` : durée, hook long, 30 clichés, phrases longues, balises, chiffres non sourcés en niche stricte), puis second appel Claude qui note 9 critères sur 10, choisit le meilleur hook, demande des corrections. Verdict : chaque critère ≥ 6, moyenne ≥ 7,5, aucun contrôle bloquant. Au plus 2 réécritures ciblées. Rapport `rapport-critique.md/.json`. Voix ElevenLabs et Skill complet refusés si le critique rejette, sauf case « Produire quand même » ; l’Autopilot s’arrête et attend.
- [x] **P0 · Direction vocale** : règles de placement des balises dans le prompt (une phrase sur trois au plus, points de suspension, majuscules rares), émotions par niche, balises connues seulement, eleven_v3 imposé si balise.
- [x] **P0 · Analyse d’un Skill importé** (`src/main/skills/analyze.ts`, écran Skills) : technologies, livrable, conflits avec StudioFlow (problème, solution, règle imposée), profil proposé à enregistrer comme profil personnel. Lecture seule, aucun code du Skill exécuté.
- [x] **P1 · Mémoire éditoriale par chaîne** (`src/main/editorial/memory.ts`) : sujets et hooks déjà traités, hooks qui retiennent / décrochent (mesures réelles), reproches récurrents du critique, comparaisons mesurées. Donnée au scénariste comme données.
- [x] **P1 · Tendances** (`src/main/editorial/trends.ts`) : flux RSS Google Trends par pays (réglage de chaîne), données Viral Hunter (`videos.json`), cache 1 h, bouton « Voir les tendances » dans Idées, tendances passées aux suggestions d’idées.
- [x] **P1 · QA intelligente** (`src/main/production/qa.ts`) : rythme des plans, image figée, niveau sonore (−14 LUFS ±3, crête ≤ −0,5 dB), silences, verdict narratif du critique. Avertissements « À regarder » qui ne bloquent pas ; filtre FFmpeg absent → « Non mesuré ».
- [x] **P1 · Automatisation** : budget voix réservé dans une transaction avant la synthèse (plus de double dépense entre deux créneaux), libéré si la création échoue ; bouton « Relancer ce créneau » ; chaîne avec Skill → Skill complet.
- [x] **P2 · Publication** (`src/shared/publication.ts`, `src/main/publishing/adapters.ts`) : chaque export contient `publication/youtube.md`, `tiktok.md`, `instagram.md` (titre, légende avec hashtags, limites de la plateforme, liste de contrôle). Adaptateurs YouTube, TikTok, Instagram déclarés **non connectés**, avec ce qu’il faut pour les brancher. Statistiques › « Noter la publication » enregistre le lien et les chiffres.
- [x] **P2 · Analyse et amélioration continue** : rapport de performance (rétention moyenne par niche, Skill, scripteur, famille de hook, groupes de 2 vidéos mesurées ou plus) affiché dans Statistiques et donné au scénariste.

## Preuves

- `npm run typecheck`, `npm run lint` (1 avertissement ancien) : OK. `npx vitest run` : 150 réussis, 7 ignorés (tests réels sur accord), 0 échec. Nouveaux fichiers : writing-team (9), skill-analyze (2), editorial (2), trends (3), qa (2), publication (4).
- Aucun appel payant, aucune publication, aucune installation système.

## Bloqué ou non vérifié

- **Publication automatique** : il faut tes comptes et une application OAuth par plateforme (YouTube Data API, TikTok Content Posting API avec audit, Instagram Graph API avec compte pro). Sans audit, TikTok et YouTube gardent les envois privés [Likely]. Rien n’est envoyé.
- **Relevé automatique des statistiques** : mêmes comptes ; en attendant, saisie à la main.
- Flux Google Trends : format lu d’après la documentation, pas essayé en réel depuis le conteneur.
- Limites des plateformes (hashtags Instagram 5, légende TikTok 4000) : guides publics du 2026-12-11, à revérifier.
- Scénariste + critique avec un vrai Claude, voix eleven_v3 réelle, interface complète : **jamais essayés en réel**. Le critique double les appels Claude par script (2 à 6 appels).

## Prochaine action

Sur le PC du propriétaire : mettre à jour le dossier d’essai, créer une chaîne avec niche, écrire un script (scénariste + critique, mesurer le quota), test muet en Skill complet, puis voix eleven_v3 courte sur accord.

# StudioFlow 0.3.1 · Orchestrateur de Skills (2026-12-11, suite)

**Vision fixée par le propriétaire** (voir CLAUDE.md, PRD.md, ARCHITECTURE.md, ROADMAP.md) : StudioFlow orchestre les Skills, il ne fabrique pas ses propres rendus. Les moteurs maison sont figés.

## Fait

- [x] **Exécution universelle des Skills (moteur « Skill complet »).** Profil d’exécution en données (`src/shared/skillProfile.ts`, `src/main/skills/profiles/*.json`, `profiles.ts`) ; runner générique `src/main/production/skillRun.ts` : atelier par révision, brief par vidéo (script, plans, voix, mots minutés, consigne = étapes du profil + règles imposées + données de chaîne isolées), commande `claude` affichée par défaut, lancement automatique seulement avec l’autorisation globale ET l’accord coché pour la vidéo, vérification du format, voix posée ou mixage du Skill gardé, manifeste `rendu-skill.json`. Tout Skill importé avec un SKILL.md est accepté (profil générique) ; un profil personnel invalide est nommé avant la voix. Chemins de profil hors atelier refusés.
- [x] **Moteurs maison figés.** Nouvelle vidéo : « Skill complet » d’abord, puis Fichier guidé, Essentiel (aperçu technique) ; Page animée seulement en aperçu explicite d’un style ; Scène 3D seulement pour reprendre une ancienne vidéo. Case d’accord « Lancer Claude Code automatiquement ». Consignes de mise en scène 3D (`stage`) retirées du prompt et du schéma du scripteur (lues encore dans les anciennes données). Option Scène 3D retirée du Calendrier ; l’Autopilot d’une chaîne avec Skill prépare un « Skill complet » (brief + commande, pas de lancement de plusieurs heures sans accord).
- [x] **Consommation mesurée** : en lancement automatique, durée, tours, jetons et équivalent API (non facturé sur abonnement) lus dans la réponse JSON de Claude Code, écrits dans `consommation.json`, le manifeste et le compte rendu de Scènes. Lancement manuel : signalé « non mesuré » (/cost ou /usage dans Claude Code).
- [x] Documents mis à jour : CLAUDE.md (vision), PRD.md (positionnement), ARCHITECTURE.md (couches, exécution d’un Skill), ROADMAP.md (P0/P1/P2), SKILLS_SYSTEM.md (profils).

## Preuves

- `npm run typecheck`, `npm run lint` : OK. `npx vitest run` : 125 réussis, 6 ignorés, 0 échec. Nouveau `tests/unit/skillRun.test.ts` (6) : profils (ordre, invalide), atelier (copie, traversée refusée), consigne (règles, bloc de données non refermable), runner réel sans accord → commande donnée, puis MP4 déposé → vérifié et assemblé, aucune synthèse.
- E2E Linux (xvfb, sans « reprise » déjà connu) : 10 réussis, 1 échec propre à cet environnement (« assistant » : la case Réglages › Claude est grisée car Claude Code n’est pas connecté dans le conteneur).

## Essai réel (PC du propriétaire, Windows, 2026-12-11)

- `tests/unit/real-skill-run.test.ts` (STUDIOFLOW_REAL_SKILL_RUN=1) : moteur de production sans interface, script fixe de 4 phrases, test muet, Skill cartoon-3d-short lancé automatiquement par StudioFlow. **Réussi** : 21 min au total, MP4 1080 × 1920 H.264 30 i/s 18,5 s vérifié et exporté, style du Skill respecté, script suivi. Tests unitaires sous Windows : 129 réussis, 0 échec.
- Consommation réelle (journal) : ~117 k jetons écrits, 13,7 M relus du cache, Opus, équivalent API 7,58 $ (non facturé sur abonnement, décompté du quota).
- Défauts relevés et corrigés depuis : consommation lue sur le dernier échange au lieu de `modelUsage` ; nom de composition avec « _ » refusé par Remotion (→ `SF-`) ; copie du modèle par vidéo faite maintenant par StudioFlow (`perVideoCopy`), TEMP/TMP réglés, outils node/npx/mkdir autorisés ; consigne : retirer les restes du court modèle (pont), garder les raccords (couleurs, tailles).
- Non corrigeable par StudioFlow : le kit Kenney (`public/`, ~1,3 Go) n’est pas fourni avec le Skill ; la consigne demande de dessiner les accessoires en code s’il manque.
- Non testés : scripteur, voix ElevenLabs, interface, vidéo de 55 à 70 s.

## Prochaine action

1. Sur le PC du propriétaire : importer claude-animated-shorts, Nouvelle vidéo → Skill complet → test muet → lancer la commande affichée dans l’atelier, puis relancer Scènes. Mesurer durée et quota consommés.
2. Tranche P0 suivante : scénariste multiniche (codes narratifs par niche, plusieurs hooks puis choix, 3 premières secondes, relances, anti-tournures IA, durée cible, balises, chiffres, contraintes du Skill) + agent critique indépendant avant toute génération coûteuse.
3. Profil lemo-opuscar, écran Skills qui montre le profil et les règles imposées.

# StudioFlow 0.3.1 · Reprise par Claude (2026-12-11, première partie : moteur 3D, désormais figé)

Base : sources 0.3.0 de Codex (commit « Import StudioFlow 0.3.0 »), branche `claude/project-thread-mgpkbu`. Rien de Codex n'est retiré : Remotion/Three.js, émotions ElevenLabs, garde-fous de dépense, fichier guidé, tests.

## Fait dans cette session

- [x] **Scripteurs par niche (ancienne PR 1) fusionnés dans la 0.3.** Profils Markdown (intégrés + `<données>/scripteurs/*.md`), choix par chaîne et par vidéo, découpage par phrase (rôle, voix, plan), hooks/légende/vérification des chiffres exportés, format de scène short, images de chaîne.
- [x] **Balises d'émotion : une seule source, le script** (modèle Codex). Les balises reconnues proposées par le scripteur sont placées dans le script ; une balise inconnue n'est jamais envoyée (le texte reste nu). Toute balise reconnue impose eleven_v3, même si un autre modèle est configuré : aucune rétrogradation qui la prononcerait. Liste : documentation ElevenLabs consultée le 2026-12-11 (exemples officiels ; balises libres possibles, non activées).
- [x] **Voix : réponse conservée si l'alignement est normalisé.** Avant : erreur `voice.uncertain` après facturation, donc tentation de relancer (seconde facture). Maintenant : audio gardé, minutage proportionnel, observation « minutage approximatif ». Horodatage vide : erreur explicite, audio conservé.
- [x] **Mots minutés sur l'alignement réel** (`Segment.words`), balises exclues, points de code (accents, emojis).
- [x] **Moteur Scène 3D : mise en scène propre à chaque histoire.** `src/shared/storyboard.ts` (schéma zod validé : 9 décors, 4 personnages, 16 objets, 18 actions, 7 effets). Le scripteur peut proposer `stage` par plan ; sinon déduction locale reproductible (graine = titre + texte) à partir des mots de la phrase et du plan décrit. Angles jamais répétés d'un plan au suivant, coupes toutes les `shotSeconds` du scripteur (1,5 s par défaut), la boucle revient au décor du début. `storyboard.json` est écrit dans les sources de la vidéo et joint au brief.
- [x] **cinema/scene.jsx réécrit** (fonction pure du temps) : décors, personnages, objets et actions dessinés par le code ; un objet qui tombe atterrit vraiment (impact, poussière, héros aplati) ; cadrage qui tient le sujet en largeur et en hauteur dans le 9:16 ; objets géants derrière le héros, qui débordent du cadre au lieu de le rapetisser ; sous-titres par pages qui tiennent en largeur (2 lignes, mot courant surligné), affichés dès la première image ; flash, secousse, confettis, étincelles.
- [x] **Rendu 3D : progression et temps restant** affichés dans l'étape Scènes ; paquet Remotion dans le dossier temporaire (jamais Program Files) ; navigateur configurable (`STUDIOFLOW_BROWSER`) ; ANGLE sous Windows, logiciel ailleurs, mode noté dans le compte rendu ; arrêt du groupe de processus hors Windows (Chromium compris ; Windows : `taskkill /T` existant).
- [x] **Choix explicite et versionné du moteur** (`engine`, `engineVersion: 1`) : essentiel, page-claude, scene-3d, guide, natif. Les vidéos 0.3 sont lues sans réécriture de la base (`resolveEngine`), donc aucune migration SQL ni sauvegarde nécessaire. Sélecteur « Moteur de rendu » dans Nouvelle vidéo. Le moteur est vérifié **avant la voix** (modules du moteur 3D, Chrome/Edge, accès Claude de la page animée) : aucune narration facturée si le moteur est indisponible. `natif` est refusé à la création (pas encore d'adaptateur).
- [x] `isInside` applique les règles Windows aux chemins Windows : la suite passe aussi sous Linux.

## Preuves

- `npm run typecheck`, `npm run lint` : OK. `npx vitest run` : 119 réussis, 6 ignorés (tests real-* désactivés), 0 échec (Linux, Node 22.23, FFmpeg système).
- Nouveaux tests : `tests/unit/storyboard.test.ts` (8), `tests/unit/engines.test.ts` (4, dont un runner réel qui refuse l'étape Voix sans appeler la synthèse), `tests/unit/writers.test.ts` adapté (balises dans le script, alignement normalisé).
- Rendus réels muets du moteur 3D (Linux, Chromium headless, rendu logiciel) : histoire « tomate contre Bagger » 25 s (~100 s de rendu) et histoire « fusée » 64,7 s, 22 phrases, titre long, accents et emoji (241 s de rendu). 1080 × 1920, H.264, 30 i/s ; images regardées à 1 i/s ; aucun noir ni gel ≥ 1,5 s (blackdetect/freezedetect).
- Aucun appel payant (Claude, ElevenLabs), aucune publication, aucune installation système.

## Limites connues (non vérifié)

- Rendu 3D non mesuré sous Windows (ANGLE / RX 6950 XT) : temps et qualité à vérifier sur le PC de Seb.
- E2E Linux (xvfb) : 5 réussis, 1 échec déjà connu sur main (« reprise » : le montage finit avant que le test le voie en cours), 6 non lancés à la suite. Parcours Scène 3D dans l’interface non rejoué en e2e ; le sélecteur de moteur n’a pas encore de test Playwright.
- Personnages et objets volontairement « jouets » : lisibles, pas beaux. La déduction locale repose sur des mots-clés français ; la vraie variété viendra des propositions `stage` du scripteur (non essayées avec un vrai Claude dans cette session).
- Alignement eleven_v3 avec balises : comportement réel non vérifié (doublures seulement).

## P0 de la revue : état

- [x] Moteur explicite versionné + vérification avant dépense (dépendances, accès Claude). Reste : espace disque et permissions spécifiques au moteur (l'espace libre général est déjà vérifié).
- [ ] Adaptateurs séparés lemo-opuscar et claude-animated-shorts (épinglage d'empreinte, outils validés, isolation) : **non commencé**. `natif` est réservé et refusé proprement.
- [x] Storyboard JSON validé, plusieurs décors, actions motivées, plus de boucle de position à 42 s, mots minutés, lignes adaptées à la largeur, 60 s / titres longs / accents / emojis, progression + temps restant, arrêt de Chromium, pas d'écriture dans Program Files, rendu logiciel vs accéléré signalé.
- [~] Voix : réponse conservée si minutage incertain, pas de rétrogradation de modèle. Reste : essai court réel eleven_v3 (sur accord), contrôle des factures réelles.
- [ ] Autopilot : réservation transactionnelle du budget, bouton de reprise du créneau : **non commencé**.

**Prochaine action précise :** sur le PC de Seb, `npm ci && npm ci --prefix cinema`, puis Nouvelle vidéo → scripteur « Absurde des machines géantes » → moteur « Scène 3D » → test muet, et regarder le MP4. Ensuite seulement, un essai voix eleven_v3 court sur accord.

# StudioFlow 0.3.0 · Reprise

Lire REVUE_CLAUDE.md pour le mode d’emploi, les contrôles et les tâches ouvertes. Les notes ci-dessous concernent les versions antérieures. Installer les dépendances des deux dossiers avec npm ci puis npm ci --prefix cinema. FFmpeg, ffprobe et Chrome ou Edge sont nécessaires pour le parcours 3D. Le rendu automatique Ville de nuit est disponible sans Skill. Dans Direction de voix, sélectionner les émotions par phrase. Les indications reconnues activent Eleven v3 pour la synthèse. Tester en muet avant d’autoriser une dépense.

# StudioFlow 0.2.0 · Version de test

Les sections 0.1 ci-dessous décrivent la version précédente. Cette mise à jour supprime la substitution automatique du style et la bascule en muet hors budget. Dans Calendrier, le renouvellement des idées par Claude est facultatif et nécessite le lancement automatique autorisé.

## Rendu externe guidé

Dans Nouvelle vidéo, sélectionne un Skill approuvé puis coche Rendu externe guidé avant de lancer la production. Après la narration, Scènes signale le chemin attendu. Ce premier arrêt est normal. Ouvre le dossier indiqué et utilise rendu-skill.json, script.json et sous-titres.srt dans ton projet de rendu externe. Exporte scene-skill.mp4 en H.264 sans son, 1080 × 1920, exactement 30 images/s et durée du minutage à 0,15 seconde près. Intègre les sous-titres au rendu si souhaité. Relance la production sur cette même version. StudioFlow contrôle le fichier, assemble la voix et exporte. Vérifie visuellement les textes avant diffusion.

Le moteur externe reste manuel. Aucun script importé n’est lancé automatiquement. FFmpeg et ffprobe doivent être accessibles dans le PATH. Installateur non signé. Tests locaux sur MP4 synthétique, sans compte externe ni installation réelle.

# Suivi du développement

État : fin de la session 1 (2026-12-11).

- Le parcours local est testé de bout en bout (e2e, rendu réel). Une idée devient un texte, écrit par Claude via le transfert manuel ou le mode automatique optionnel. Le texte passe en test muet, puis en scènes. Le MP4 est vérifié avec deux corrections bornées au plus, puis exporté. Une version 2 est ensuite créée et comparée à la première.
- Skills importables et inspectés.
- Voix ElevenLabs testée en réel (compte gratuit, voix incluse « George »), révision « Raccourcis la première phrase » comprise.
- Rendu natif léger des styles de Skills testé en réel (woodcut).

**Prochaine action précise :** essayer le scripteur « Absurde des machines géantes » sur une vraie vidéo (Claude en lancement automatique, voix eleven_v3 après accord), puis comparer avec la vidéo 1. Publication (phase 11) volontairement non commencée : à faire seulement sur demande explicite du propriétaire, après vérification des conditions actuelles des plateformes. Pistes possibles : rôles Researcher et Critic, mémoire de chaîne, test de séquence d’un Skill.

## Première session

- [x] Relever les versions des outils (voir README). Windows 10 Pro 19045, Node 26.15.0, npm 11.21.3, FFmpeg/ffprobe 9.1, Claude Code 2.1.345 (connecté, forfait Pro, méthode claude.ai). Absents au départ : Git, Python (alias Microsoft Store seulement), Bash/WSL. **Installés le 2026-12-11 avec ton accord** : Python 3.12.10 et Git 2.56.1.2, Git Bash 5.3 compris.
- [x] Vérifier les modes Claude Pro utilisables (documentation légale lue le 2026-12-11). Constat ci-dessous. Parcours guidé de secours : implémenté et testé (transfert manuel).
- [x] Examiner les deux dépôts et choisir le premier essai (constat ci-dessous).
- [x] Initialiser Electron et React avec IPC limité, contrôles TypeScript et tests.
- [x] Créer une chaîne, sauvegarder une idée, relancer et vérifier la persistance (test e2e, test local réel).
- [x] Capturer le premier résultat de rendu : MP4 1080×1920, 120 images, h264_amf, contrôlé par ffprobe et un décodage complet ; image à 2 s inspectée visuellement.

## Constats de l’étude des risques

**Claude Pro.** https://code.claude.com/docs/en/legal-and-compliance : l’OAuth sert à « l’usage ordinaire » de Claude Code ; les tiers ne doivent ni proposer la connexion claude.ai, ni collecter ou relayer des identifiants ou jetons. Le propriétaire peut se connecter lui-même au binaire officiel non modifié. Décision : StudioFlow ne lit aucun jeton, lance seulement `claude` déjà connecté, un appel à la fois, sur activation explicite. Le mode par défaut est un **transfert manuel** : dossier et consigne prêts à ouvrir dans Claude Code, puis collecte des fichiers. `claude auth status --json` indique `loggedIn`, `authMethod` et `subscriptionType` sans jeton ; StudioFlow ignore le courriel et l’organisation. L’usage sans surveillance (`claude -p`) reste **non vérifié**.

**Lemo Opuscar** (révision 439b98af08b04400f8fd8a8dd19cd773c0c96532, 2026-11-26). Plugin (`.claude-plugin/marketplace.json` → `plugin/skills/lemo-opuscar/SKILL.md`), environ 60 styles dans `styles/<slug>/` (`STYLE.md`, `style.json`, démo). Le rendu repose sur une page HTML exposant `window.DUR` et `window.render(t)`, capturée par Playwright puis encodée par FFmpeg (`core/render/video.mjs`). Bloquants Windows : `setup.sh` et `mux.sh` demandent Bash ; l’audio, les sous-titres et la voix Kokoro demandent Python ; le clonage demande Git. Licence MIT plus CC-BY-NC-4.0 pour une partie des contenus. **Atout :** StudioFlow reproduit ce contrat de page avec Chromium intégré à Electron, sans Playwright ni Bash. C’est le premier candidat.

**Claude Animated Shorts** (révision e3b817b6afc6cd413466d43f11ba31209e034bbf, 2026-11-01). SKILL.md narratif : Remotion et `@remotion/three`, Python (audio, contrôle qualité), anglais imposé, sans sous-titres, 1440×2560. Les images de référence servent à l’étude seulement. Bloquants : Python absent, projet Remotion à créer (environ 1,3 Go de `public/` copié en temporaire). Une copie est déjà installée dans `~/.claude/skills/cartoon-3d-short`. Second candidat, après installation de Python.

**Rendu.** h264_amf : extrait 1080×1920 de 5 s en 0,76 s ; libx264 : 1,24 s. h264_amf est sélectionné et libx264 sert de repli, testé automatiquement au diagnostic.

## Validation fonctionnelle

- [ ] 01–03 · Accueil, réglages et séparation des chaînes : **partiel**. L’e2e vérifie la persistance après redémarrage et l’isolation de deux chaînes. Mémoire de chaîne non faite.
- [ ] 04–05 · Tester Claude, les deux Skills, le refus d’un ZIP dangereux et le retour de version : **largement fait**.
  - Claude, service réel : un appel `claude -p` sans surveillance via l’adaptateur (`tests/unit/real-claude.test.ts`, optionnel) a écrit 15 phrases pour le scénario principal en lisant `styles/woodcut/STYLE.md`. Options : `--output-format json`, `--json-schema`, `--allowedTools Read`, `--add-dir`, `--no-session-persistence`. Le champ `structured_output` est présent. Le `total_cost_usd` affiché est une équivalence au prix public (`costBasis: list`), imputée au forfait Pro sans facture. Ce mode est **désactivé par défaut** ; le transfert manuel (dossier, CONSIGNE.md, collecte de script.json) est testé en e2e avec une doublure.
  - Skills, service réel : import GitHub des deux dépôts (`tests/unit/real-skills.test.ts`, optionnel). **Lemo Opuscar** 439b98af08b0 : plugin, 100 styles, 3950 fichiers, 143 Mo ; manquent bash, git, playwright, python → « Configuration requise ». **cartoon-3d-short** e3b817b6afc6 : un style ; manquent python, remotion → « Configuration requise ».
  - Tests locaux réels avec tar.exe : ZIP mal formé refusé, ZIP avec traversée refusé ; chemins absolus, liens et taille excessive refusés. Mise à jour sans changement du défaut, retour à la version validée, blocage d’une version : testés.
  - Rendu natif léger d’un style de Skill : **fait**.
    - Claude lit STYLE.md en lecture seule et écrit une page selon le contrat `window.SF`, `DUR`, `render(t)` et `QA()`.
    - Garde-fous statiques, puis rendu sous CSP sans réseau.
    - Correction bornée : 2 au plus. Une page n’est mise en cache qu’après réussite des contrôles.
    - Test e2e avec une doublure. Essai réel sur le style woodcut de Lemo Opuscar réussi (voir le journal).
    - Les chaînes complètes des Skills (bash, npm, Python) ne sont volontairement pas exécutées.
- [x] 06 · Tester clé absente, quota épuisé, cache et voix réelle après accord : **fait**. Doublures : clé absente sans appel réseau, 401, 402 bibliothèque, 429, horodatage, réutilisation par empreinte, refus sans accord. **Service réel** (2026-12-11, avec ton accord) : refus 402 non facturé sur une voix de bibliothèque, puis voix incluse « George » synthétisée, réutilisée et contrôlée. Non vérifié : la mise à jour différée du compteur de quota.
- [ ] 07 · Produire le MP4 du scénario principal et le lire jusqu’à la fin : **partiel, test local**. La version muette du scénario « Histoires du soir » est produite, exportée (MP4, miniature, SRT, titre, description, manifeste) et lue dans le lecteur (durée lue). La reprise après un arrêt en plein montage est testée. Le texte écrit par Claude selon un Skill, le rendu natif du style woodcut et la voix ElevenLabs réelle (v1 puis v2 « Raccourcis la première phrase ») sont testés en réel.
- [ ] 08 · Détecter un rendu corrompu et interrompre les corrections au plafond : **fait pour le texte coupé, test local**. Les tests unitaires détectent un fichier tronqué, un écran noir et un mauvais format. Le test e2e injecte un texte trop long : deux corrections automatiques réduisent la taille du texte (85 % puis 72 %), puis le plafond bloque l’étape. La vidéo passe en « décision requise » sans aucun export. Un défaut technique (décodage, durée, audio) n’est jamais corrigé automatiquement. Écran Agents : chaque étape écrit son livrable, ses corrections et ses décisions dans `journal-agents.jsonl` ; l’e2e vérifie que le Reviewer affiche 2 corrections puis 1 décision. Researcher et Critic restent inactifs (affiché comme tel).
- [ ] 09 · Modifier une phrase, comparer les versions et retrouver les fichiers : **fait en local, sans Claude**. La correction se fait sur le texte : la v2 est créée, les étapes à refaire et le coût sont annoncés, la comparaison côte à côte fonctionne, les deux exports sont présents. Le bouton « Demander à Claude » transmet la consigne libre et le texte actuel, délimité comme donnée. Il utilise le transfert manuel par défaut, testé en e2e avec une doublure, ou l’appel direct si tu l’as autorisé. Service réel testé une fois : la première phrase a été raccourcie et les deux autres sont restées identiques au mot près. Le texte proposé reste modifiable avant la création de la version.
- [x] 10 · Simuler veille, changement d’heure, arrêt brutal et concurrence : **fait, test local**. Horloge simulée (`tests/unit/autopilot-scheduler.test.ts`, `autopilot-schedule.test.ts`) : passages à l’heure d’été et d’hiver à Paris (créneau décalé ou unique, jamais doublé), trois passages simultanés → une seule vidéo, veille de trois jours → 5 créneaux notés « manqués » et seul le plus récent exécuté, délai de grâce dépassé → sauté, arrêt brutal pendant l’écriture → repris sans doublon, panne de Claude → 2 tentatives puis échec, coupure globale → rien ne démarre. E2e en temps réel : créneau dans 2 min, vidéo produite et exportée, rien publié, coupure puis réactivation.
- [x] 11 · Tester hors ligne et réponse réseau incertaine sans publication en double : **fait pour la voix, test local** (`tests/unit/offline.test.ts`). Hors ligne (ENOTFOUND, ECONNREFUSED…) : « la requête n’est pas partie, rien n’a été facturé », reprise libre. Coupure ou délai dépassé après envoi d’une synthèse : « peut-être facturée », « Reprendre » refusé tant que tu n’as pas confirmé avoir vérifié l’historique ElevenLabs. Annulation par toi : simple annulation. Publication : non concernée (désactivée).
- [x] 12 · Vérifier les statistiques absentes et les recommandations traçables : **fait, test local**. Écran Statistiques : 5 mesures d’audience « indisponible » (aucun compte), production réelle par statut, style et voix, caractères ElevenLabs facturés (mois et total) depuis `usage_events`. Recommandations : celles de l’écran Idées affichent leurs raisons ; aucune recommandation d’audience.
- [x] 13 · Mesurer les rendus et le comportement quand le disque est plein : **fait, test local**. Mesures réelles : extrait 2 s en 719 ms (h264_amf) contre 1 030 ms (libx264) ; 504 images en 18,0 s et 692 images en 27,8 s (h264_amf). Disque : moins de 1 Go libre → l’étape ne démarre pas (« disk.low », étapes conservées, Reprendre) ; ENOSPC en cours d’écriture → « disk.full ». Capture : une erreur GPU passagère de Chromium (« UnknownVizError », observée une fois pendant que ta fenêtre StudioFlow rendait en même temps) est retentée deux fois.
- [x] 14 · Installer sur un profil Windows propre, relancer et vérifier la conservation des données : **fait sur ton compte avec ton accord (2026-12-11)**, via `tests/e2e/installation.spec.ts` (`STUDIOFLOW_INSTALL_TEST=1`). Installateur réel `StudioFlow-Setup-0.1.0-x64.exe` (non signé) exécuté en silencieux dans un dossier avec espaces et accents ; entrée de désinstallation créée ; premier lancement sur profil StudioFlow vierge ; vidéo produite et exportée ; redémarrage puis réinstallation par-dessus : données conservées ; désinstallation : programme, entrée de registre et raccourcis retirés, base, MP4 et profil intacts ; données de démonstration supprimées ensuite. Non fait : nouveau compte Windows (droits administrateur), installateur signé.

## Journal à compléter après chaque session

| Date | Phase | Changement | Commande et résultat | Blocage | Prochaine action |
|---|---|---|---|---|---|
| 2026-12-11 | 01–03 | Socle Electron 45, React 19, TS 6 strict, Tailwind 4, SQLite (`node:sqlite`) avec migrations et sauvegarde, IPC validé, écrans Bienvenue, Accueil, Chaînes, Nouvelle vidéo et Réglages, diagnostic, rendu hors écran | `npm run typecheck` OK · `npm run lint` OK · `npm test` 21/21 · `npm run test:e2e` 3/3 (rendu réel 120 images h264_amf) | Git, Python et Bash absents. Une seconde session a écrasé 5 fichiers de configuration vers 1 h 40 ; ils ont été réécrits et revérifiés. | Pipeline de production (tâches durables), adaptateur Claude (transfert manuel), ElevenLabs (coffre Windows) |
| 2026-12-11 | 06, 07, 09, 14 | Migration 2 (vidéos versionnées). Tâches durables avec réservation et reprise. Étapes texte, voix, scènes, montage, vérification et export. Style intégré « Essentiel ». Contrôles : format, durée, décodage, écran noir, texte coupé, images début/milieu/fin. Client ElevenLabs (voix, quota, synthèse horodatée, cache par empreinte, accord de coût). Clé chiffrée par DPAPI (safeStorage). Protocole média en lecture seule. Écrans Production, Versions et Voix. Installateur NSIS. | `npm test` 33/33 · `npm run test:e2e` 5/5 · `paquet.spec.ts` 1/1 · `npm run dist:win` OK | Pas de clé ElevenLabs. Python, Git et Bash absents pour les Skills. | Transfert vers Claude Code, import de Skills |
| 2026-12-11 | 04, 05 | Adaptateur Claude : état sans jeton, transfert manuel, mode sans surveillance optionnel, données séparées des consignes. Registre de Skills : import par dossier, ZIP ou GitHub ; zone d’inspection ; refus des archives dangereuses ; inspection statique ; versions épinglées ; défaut et blocage. Écrans Skills et Réglages › Claude. Bug corrigé : les boutons d’un formulaire le soumettaient. | `npm test` 43/43 (+2 tests réels optionnels réussis) · `npm run test:e2e` 7/7 | Rendu natif des Skills bloqué : Python, Bash et Git absents, Remotion non installé. | Correction automatique bornée (phase 08), mise à jour du README, nouvel installateur |
| 2026-12-11 | 08, 14 | Corrections automatiques bornées : 2 au plus, texte coupé uniquement, sinon décision requise. README complété (fonctionnalités, limites, tests réels optionnels). Installateur reconstruit. | `npm run lint` OK · `npm run typecheck` OK · `npm test` 45/45 (+2 réels ignorés par défaut) · `npm run test:e2e` 8/8 · `npm run dist:win` OK : 122 508 900 octets, SHA-256 45318FE3FC68CF5EDBF07C94A9636901BAC38A8C2A4536A5170CAD86C240D347, non signé · `paquet.spec.ts` 1/1 | Clé ElevenLabs absente. Python et Git absents pour le rendu natif des Skills. | Voir « Prochaine action précise » en tête |
| 2026-12-11 | 09, sécurité | Consigne libre de révision confiée à Claude (« Demander à Claude ») ; encadré de transfert mutualisé. Faille corrigée : une donnée contenant `</donnees>` pouvait refermer le bloc de données de la consigne ; `<` est désormais échappé. Nettoyage e2e plus tolérant. Rendus sérialisés : l’essai et la production ne rendent plus en même temps. Installateur reconstruit : 122 509 715 octets, SHA-256 D40E0BCD60764AB770C2D1811239044A84FE0BD4BAF946AF07DCE608A96A9F61, non signé ; `paquet.spec.ts` 1/1. |
| 2026-12-11 | 05, 07 | Python 3.12.10 et Git 2.56.1.2 installés avec ton accord (winget, sources officielles). Git Bash est trouvé hors du PATH. Rendu natif léger des styles de Skills : page écrite par Claude, garde-fous, CSP sans réseau, correction bornée, cache après contrôles. **Essai réel réussi du premier coup** : style « woodcut » de Lemo Opuscar, 6 phrases du scénario principal, page de 27 Ko écrite par Claude en environ 9 min, 692 images rendues en 27,8 s (h264_amf), tous les contrôles passés, export local. Images examinées : gravure crédible, rouge réservé au ciel, légendes accentuées dans la marge. Copie conservée dans `essais/2026-12-11-woodcut-reel/`. | `npm test` 53/53 · `npm run test:e2e` 9/9 · `tests/e2e/reel-skill.spec.ts` 1/1 (réel, optionnel) · `npm run dist:win` OK : 122 513 520 octets, SHA-256 CFB67D9B439A5A3614FC9FAB5B36661624C2EC101C56B601AFF7A652B3E30D46, non signé · `paquet.spec.ts` 1/1 | Clé ElevenLabs absente. | Voir « Prochaine action précise » en tête | `npm run typecheck` OK · `npm run lint` OK · `npm test` 46/46 · `npm run test:e2e` 8/8 · 1 appel réel de révision Claude réussi | Inchangé | Voir « Prochaine action précise » en tête |
| 2026-12-11 | 03, 09 | **Voix ElevenLabs réelle** avec ton accord : premier essai refusé (402, rien facturé) car un compte gratuit ne peut pas utiliser via l’API les voix ajoutées depuis la bibliothèque. Correctif : catégorie de voix et palier lus, voix de bibliothèque grisées dans le choix sur un compte gratuit, refus 402 expliqué en français. Second essai : voix incluse « George », 6 phrases (227 car.), 16,8 s, tous les contrôles passés ; révision « Raccourcis la première phrase » (213 car. refacturés), 15,5 s, tous les contrôles passés. Niveaux audio contrôlés (moyenne −23,7 dB). Rien publié. | `tests/e2e/reel-voix.spec.ts` 1/1 (réel, payant, désactivé par défaut) · `npm run typecheck` OK · `npm run lint` OK · `npm test` 54/54 | Compteur de quota ElevenLabs inchangé juste après l’essai (mise à jour différée côté fournisseur, non vérifiée). Une révision refacture tout le texte, pas seulement la phrase changée. | Voir « Prochaine action précise » en tête |
| 2026-12-11 | 08, PRD Idées | **Écran Idées** : classement local et déterministe (nouveauté, adéquation, sujets exclus), raisons affichées, sujets traités marqués, archiver / remettre à produire, production pré-remplie sans doublon d’idée. **Écran Agents** : rôles d’AGENTS.md avec l’acteur réel de chacun, état, livrables, corrections et décisions lus depuis un journal par version (ajout seul, lecture tolérante aux lignes tronquées). Analyse par chaîne affichée « indisponible ». | `npm run typecheck` OK · `npm run lint` OK · `npm test` 61/61 (+3 réels ignorés) · `npm run test:e2e` 10/10 (+2 réels ignorés) · `npm run dist:win` OK : 122 520 138 octets, SHA-256 2779465D5026477FD46C7EFF6DFA717BC6D434875238D68490954FD6413B3EED, non signé · `paquet.spec.ts` 1/1 | Aucun | Voir « Prochaine action précise » en tête |
| 2026-12-11 | 09, 10, 11, 12, 13 | **Autopilot** (Calendrier) : créneaux dans le fuseau de la chaîne, changement d’heure, clé unique par créneau, pas de rattrapage en masse, délai de grâce, tentatives bornées, budget ElevenLabs mensuel (au-delà : test muet), coupure globale immédiate, rien publié. Migration 3 (sauvegarde automatique avant). **Bibliothèque** : filtres chaîne, statut, date, recherche ; Dupliquer pré-remplit Nouvelle vidéo ; ouvrir le dossier. **Statistiques** : production réelle, audience « indisponible ». **Hors ligne / incertain** pour la voix. **Disque plein** et relance de capture GPU. | `npm run typecheck` OK · `npm run lint` OK · `npm test` 85/85 (+3 réels ignorés) · `npm run test:e2e` 12/12 (+2 réels ignorés) · `npm run dist:win` OK : 122 531 729 octets, SHA-256 8B1BB67EDAD9CB6B08A3A6216542626B778C1BCAE94BDAD40A8B281F4BDB6BF2, non signé · `paquet.spec.ts` 1/1 | Un essai e2e a échoué une fois sur « UnknownVizError » (GPU partagé) : corrigé par relance, puis 12/12. | Voir « Prochaine action précise » en tête |
| 2026-12-11 | 14 | **Installation réelle** avec ton accord : installation silencieuse, profil vierge, production, redémarrage, réinstallation, désinstallation ; données conservées à chaque étape ; aucune trace laissée (registre et raccourcis vérifiés). Premier essai : mon test attendait l’Accueil alors que StudioFlow rouvre la dernière vidéo (comportement voulu) ; test corrigé. | `tests/e2e/installation.spec.ts` 3/3 (réel, désactivé par défaut) | Aucun | Voir « Prochaine action précise » en tête |
| 2026-12-11 | PRD | **Assistant** : demande comprise avec le contexte de la chaîne active, périmètre et coût affichés, actions limitées (noter une idée, ouvrir un écran), chacune confirmée ; production, dépense, réglage et publication refusés par construction (schéma fermé). **3 suggestions d’idées** dans Nouvelle vidéo. Les deux exigent le lancement automatique de Claude. **Démarrage avec Windows** (application installée, réduit en zone de notification). Publication non commencée, sur décision du propriétaire. | `npm run typecheck` OK · `npm run lint` OK · `npm test` 89/89 (+3 réels ignorés) · `npm run test:e2e` 13/13 (+5 réels ou d’installation ignorés) · `npm run dist:win` OK : 122 535 550 octets, SHA-256 33298878C5F3371F9A27B800FE7AC439FBB29FB34ACD4526D173A0D428B25B34, non signé · `paquet.spec.ts` 1/1 (option de démarrage disponible) | Assistant et suggestions testés avec une doublure seulement (aucun appel réel à Claude). | Voir « Prochaine action précise » en tête |
| 2026-12-11 | Scripteurs | **Scripteurs par niche** (profils Markdown intégrés et personnels, choix par chaîne et par vidéo, copie modifiable) ; découpage par phrase (rôle, voix balisée, plans), hooks, légende, vérification des chiffres, exportés ; **voix eleven_v3 à balises** (coût approuvé balises comprises) ; **format de scène short** et rendu par Claude d’un guide visuel de scripteur sans Skill ; **images de chaîne** injectées en data: URL. Dépôt Git créé (GitHub privé). 13 fichiers abîmés de l’archive .rar récupérés. | `npm run typecheck` OK · `npm run lint` OK · `npm test` 101/102 sous Linux (échec attendu : chemin Windows) · e2e sous Linux (xvfb) : voir la PR | Aucun essai réel (Claude, voix) de ces nouveautés | Essayer « Absurde des machines géantes » sur une vidéo réelle (voix eleven_v3 avec accord) |

Cocher uniquement les vérifications réalisées. Distinguer test simulé, test local et service réel. Conserver les blocages externes visibles même si une solution de secours fonctionne.
