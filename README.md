# StudioFlow 0.3.0 · Reprise

Lire REVUE_CLAUDE.md pour le mode d’emploi, les contrôles et les tâches ouvertes. Les notes ci-dessous concernent les versions antérieures. Installer les dépendances des deux dossiers avec npm ci puis npm ci --prefix cinema. FFmpeg, ffprobe et Chrome ou Edge sont nécessaires pour le parcours 3D. Dans Nouvelle vidéo, choisir le moteur de rendu (Essentiel, Page animée par Claude, Scène 3D intégrée, Fichier guidé). La Scène 3D construit une mise en scène propre à chaque histoire (storyboard.json dans les sources de la vidéo). Dans Direction de voix, sélectionner les émotions par phrase. Les indications reconnues activent Eleven v3 pour la synthèse. Tester en muet avant d’autoriser une dépense.

## Skill complet (0.3.1)

StudioFlow orchestre les Skills : le Skill choisi fait la vidéo selon sa propre méthode. Nouvelle vidéo → choisis un Skill → moteur « Skill complet ». Après la voix, l’étape Scènes prépare `<données>/ateliers/<skill>-<révision>/briefs/<vidéo>/` et affiche la commande à lancer dans l’atelier (`claude "Lis briefs/…/CONSIGNE.md et fais ce qui est demandé."`). Quand le fichier rendu existe, relance Scènes : StudioFlow vérifie le format et assemble la voix. Lancement automatique : Réglages › Claude + case cochée pour la vidéo.

Choisir le modèle (moins de quota avec Sonnet) : champ `"model": "sonnet"` du profil. Adapter un Skill sans toucher au code : copie `src/main/skills/profiles/generique.json` dans `<données>/skills/profils/`, mets le nom du Skill (en-tête `name:` de SKILL.md) dans `skill` et décris son livrable.

## Écriture, contrôle et publication (0.4)

- Chaîne → **Niche** (8 niches), **Pays des tendances**, **Dossier Viral Hunter**. Idées → « Voir les tendances ».
- Écrire avec Claude : le scénariste écrit, le critique note (9 critères) et fait corriger 2 fois au plus. Rapport `rapport-critique.md` dans le dossier de travail. Un script rejeté bloque la voix et le Skill complet sauf « Produire quand même ».
- Vérification : avertissements « À regarder » (rythme, image figée, niveau sonore, silences) ; nécessitent un FFmpeg complet, sinon « Non mesuré ».
- Export : dossier `publication/` avec un fichier par plateforme. Rien n’est publié. Statistiques → « Noter la publication / la mesure » (lien, vues, rétention) : nourrit la mémoire et le rapport de performance.

## Recette de rétention (valeurs par défaut)

Source : guide « La Recette » (Toon Pilot, nov. 2026). Règles communes à toutes les niches, dans `src/shared/recipe.ts` ; un scripteur peut les ajuster ou les couper.
- Scénariste : accroche de 10 mots au plus (question folle, règle du monde, miroir), contre-pied avant 4 s, montée avec un chiffre qui revient, retournement vers 60 %, fin tournée vers le spectateur ; « tu », présent, 6 à 8 mots par phrase.
- Critique : deux critères de plus (squelette, fin) ; contrôles locaux : accroche, contre-pied, longueur moyenne, fin, chiffre qui revient, appâts (bloquant).
- Skill : repères d’image donnés en recommandation (personnage à l’écran dès 0 s, image nouvelle ~2 s, sous-titres 1 à 4 mots, musique sous la voix).
- QA : ouverture noire, rien d’immobile plus de 3,5 s, rythme ~2 s.
- Chaîne : durée visée (TikTok Creator Rewards : plus d’une minute). Série : nom + partie dans « Écrire avec Claude » → fin suspendue, « la suite demain », 3 parties suivantes esquissées.
- Statistiques : restés à 3 s et abonnés gagnés ; rien n’est jugé sous 100 vues, 3 vidéos par groupe, débuts comparés à part.

## Moteur Scène 3D (0.3.1, figé)

- Installer : `npm ci --prefix cinema`. Navigateur : Chrome ou Edge, détectés automatiquement ; sinon variable `STUDIOFLOW_BROWSER` (chemin complet de l’exécutable).
- Essai hors interface : `node cinema/render.cjs brief.json sortie.mp4`, où brief.json contient `timeline` (phrases, et mots minutés si disponibles) et `storyboard` (voir `src/shared/storyboard.ts`). Sans storyboard, le moteur reprend la ville de nuit de la 0.3.
- Le storyboard vient du scripteur (champ `stage` de chaque plan : décor, caméra, action, objet, effet) et, à défaut, d’une déduction locale à partir du texte. Aucun appel payant.
- Accélération : ANGLE sous Windows, rendu logiciel (SwiftShader) ailleurs ; forcer avec `STUDIOFLOW_GL`. Le mode utilisé est noté dans le compte rendu de l’étape Scènes.
- Linux (tests) : `STUDIOFLOW_BROWSER=/chemin/chrome node cinema/render.cjs …` ; e2e : `ELECTRON_DISABLE_SANDBOX=1 xvfb-run -a npx playwright test`.

# StudioFlow 0.2.0 · Version de test

Les sections 0.1 ci-dessous décrivent la version précédente. Cette mise à jour supprime la substitution automatique du style et la bascule en muet hors budget. Dans Calendrier, le renouvellement des idées par Claude est facultatif et nécessite le lancement automatique autorisé.

## Rendu externe guidé

Dans Nouvelle vidéo, sélectionne un Skill approuvé puis coche Rendu externe guidé avant de lancer la production. Après la narration, Scènes signale le chemin attendu. Ce premier arrêt est normal. Ouvre le dossier indiqué et utilise rendu-skill.json, script.json et sous-titres.srt dans ton projet de rendu externe. Exporte scene-skill.mp4 en H.264 sans son, 1080 × 1920, exactement 30 images/s et durée du minutage à 0,15 seconde près. Intègre les sous-titres au rendu si souhaité. Relance la production sur cette même version. StudioFlow contrôle le fichier, assemble la voix et exporte. Vérifie visuellement les textes avant diffusion.

Le moteur externe reste manuel. Aucun script importé n’est lancé automatiquement. FFmpeg et ffprobe doivent être accessibles dans le PATH. Installateur non signé. Tests locaux sur MP4 synthétique, sans compte externe ni installation réelle.

# StudioFlow

Application Windows personnelle, en français, pour fabriquer des vidéos verticales : une chaîne, un style, une idée → un MP4 9:16 vérifié, exporté localement. Rien n’est publié par défaut.

Cahier des charges : `PRD.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `SKILLS_SYSTEM.md`, `AGENTS.md`, `ROADMAP.md`. Suivi : `TASKS.md`.

## Prérequis (testés le 2026-12-11)

| Outil | Version testée | Rôle |
|---|---|---|
| Windows 10 Pro | 10.0.19045 | Système cible |
| Node.js / npm | 26.15.0 / 11.21.3 | Développement |
| Electron | 45.7.0 (Node 24.23, SQLite 3.54.1 intégré) | Application |
| FFmpeg / ffprobe | 9.1 (gyan.dev, winget) | Encodage et contrôle ; `h264_amf` et `libx264` testés |
| Claude Code | 2.1.345 | Skills (facultatif pour le socle) |

Installés le 2026-12-11 avec l’accord du propriétaire (winget, sources officielles, empreintes vérifiées par winget) : Python 3.12.10 (profil utilisateur) et Git for Windows 2.56.1.2, Git Bash 5.3 compris (installation machine). StudioFlow trouve Git Bash à son emplacement habituel, même hors du PATH. Ils servent au diagnostic des prérequis des Skills ; StudioFlow n’exécute aucun script de Skill.

## Commandes

```powershell
npm ci                          # dépendances exactes (package-lock.json) ; télécharge aussi le binaire Electron
npm ci --prefix cinema          # dépendances du moteur Scène 3D (anciennes vidéos seulement)
npm run dev                     # application en mode développement
npm run lint                    # ESLint
npm run typecheck               # TypeScript strict (main/preload et renderer)
npm test                        # tests unitaires (Vitest, doublures isolées, FFmpeg local si présent)
npm run test:e2e                # build + tests Playwright sur Electron (profil temporaire isolé)
npm run dist:win                # installateur NSIS x64 dans dist/
```

Electron 45 ne télécharge plus son binaire tout seul, et les npm récents bloquent les scripts d’installation des dépendances (« install scripts not yet covered by allowScripts »). `scripts/ensure-electron.cjs` s’en charge après `npm ci` et avant `npm run dev` / `start` / `test:e2e` : il ne fait rien si le binaire est déjà là. L’avertissement sur `electron-winstaller` est sans effet : ce paquet sert aux installateurs Squirrel, StudioFlow produit un installateur NSIS.

`STUDIOFLOW_E2E_KEEP=1` conserve le dossier temporaire des tests e2e pour inspection.

Tests contre des services réels, **désactivés par défaut** (aucun appel payant ni envoi public dans `npm test`) :

```powershell
$env:STUDIOFLOW_REAL_SKILLS='1'; npx vitest run tests/unit/real-skills.test.ts   # import GitHub des deux dépôts de référence (gratuit)
$env:STUDIOFLOW_REAL_CLAUDE='1'; $env:STUDIOFLOW_SKILL_DIR='<dossier Skill>'; npx vitest run tests/unit/real-claude.test.ts   # 2 appels Claude Code (forfait du propriétaire)
$env:STUDIOFLOW_REAL_CLAUDE='1'; $env:STUDIOFLOW_SKILL_ZIP='<archive Skill>'; $env:STUDIOFLOW_SKILL_STYLE='woodcut'; npx electron-vite build; npx playwright test tests/e2e/reel-skill.spec.ts   # rendu natif réel
$env:STUDIOFLOW_REAL_VOICE='1'; $env:STUDIOFLOW_REAL_PROFILE="$env:APPDATA\StudioFlow"; npx electron-vite build; npx playwright test tests/e2e/reel-voix.spec.ts   # PAYANT : synthèse ElevenLabs sur ton profil (clé du coffre), plafond 700 caractères
```

`$env:STUDIOFLOW_INSTALL_TEST='1'; npx playwright test tests/e2e/installation.spec.ts` installe réellement l’installateur pour ton compte (dossier de test), produit une vidéo, réinstalle, désinstalle et vérifie que les données restent (testé le 2026-12-11).

`tests/e2e/paquet.spec.ts` vérifie l’application empaquetée après `npm run dist:win` (ignoré si `release/win-unpacked` est absent).

## Fonctionnalités disponibles

- Bienvenue : dossier de données, diagnostic des outils et encodeurs, première chaîne.
- Chaînes isolées : réglages éditoriaux, duplication sans secrets ni automatisation.
- Scripteurs (méthode d’écriture par niche) : profils Markdown intégrés (« Récit simple », « Absurde des machines géantes », « Éducatif à révélation ») ou personnels dans `<dossier de données>/scripteurs/*.md`, choisis par chaîne (Chaînes) ou par vidéo (Nouvelle vidéo). « Créer une copie modifiable » duplique un profil à éditer dans n’importe quel éditeur. Un scripteur produit, en plus du texte, un découpage par phrase (rôle hook / relance / corps / chute / boucle, voix balisée, ce qu’on voit), des hooks à tester, une légende et une note de vérification des chiffres, exportés avec la vidéo (`decoupage.md`, `hooks-a-tester.txt`, `verification-chiffres.md`, `description.txt`). Format : voir « Écrire un scripteur » plus bas.
- Voix avec balises d’émotion : si le découpage contient des balises (« [excited] »), la synthèse utilise `eleven_v3` et le texte balisé ; le coût affiché et approuvé compte les balises. Avec un autre modèle imposé, aucune balise n’est envoyée.
- Format de scène « short » (scripteurs qui le demandent) : plein écran, pas de fondu depuis le noir, un plan toutes les ~1,5 s, très gros sous-titres, rôles et plans du découpage transmis à la page. Un scripteur avec une section « Style visuel » est rendu par Claude même sans Skill installé (lancement automatique requis).
- Images de la chaîne : `chaines/<chaîne>/images/` (bouton dans Chaînes ; PNG, JPEG ou WebP, 12 au plus, 2 Mo chacune). Elles sont injectées en `data:` dans les pages de scène écrites par Claude (`window.SF.images`, décodées dans `window.SF_IMG`), toujours sans réseau.
- Nouvelle vidéo : idée, scripteur, Skill et style, texte écrit par Claude (transfert manuel par défaut, lancement automatique sur autorisation), voix ElevenLabs avec accord de coût, ou test muet.
- Production durable : texte → voix → scènes (style intégré « Essentiel ») → montage → vérification → export. Reprise après fermeture ou arrêt, annulation, reprise après échec.
- Contrôles : format 1080×1920, durée, flux audio, décodage complet, écran noir, texte coupé, images début/milieu/fin. Deux corrections automatiques au plus (réduction du texte), puis décision demandée. Aucun export d’une vidéo défectueuse.
- Versions : « Que veux-tu modifier ? » crée une nouvelle version, annonce les étapes à refaire et le coût, compare côte à côte.
- Export local : MP4, miniature, SRT, titre, description, hashtags (vide), manifeste. Rien n’est publié.
- Idées : classement local sans IA ni coût (65 % nouveauté par rapport aux sujets déjà traités, 35 % adéquation au profil de la chaîne), raisons affichées, sujets exclus mis à zéro, doublons signalés ; archiver, marquer comme traitée, remettre à produire, « Produire cette idée » pré-remplit la nouvelle vidéo.
- Agents : mission, qui assure réellement chaque rôle, état, livrables (coût connu, réutilisation), corrections automatiques et décisions, lus depuis `journal-agents.jsonl` de chaque version. Rôles non assurés affichés « Inactif » ; analyse par chaîne « indisponible » faute de statistiques.
- Bibliothèque : toutes les versions, filtres chaîne, statut, date et recherche ; ouvrir, dupliquer (pré-remplit Nouvelle vidéo, mêmes accords de coût), ouvrir le dossier.
- Calendrier et Autopilot (désactivé par défaut, par chaîne) : cadence quotidienne, jours ouvrés ou hebdomadaire, heures dans le fuseau de la chaîne ; idée la mieux classée, texte par Claude (lancement automatique requis), voix ElevenLabs dans un budget mensuel sinon test muet ; créneaux manqués non rattrapés en masse ; coupure globale immédiate. Ne publie jamais.
- Statistiques : production mesurée localement (statut, style, voix, caractères facturés) ; vues et rétention « indisponible ».
- Réseau : hors ligne signalé sans frais ; synthèse coupée après envoi = « peut-être facturée », reprise seulement après confirmation. Disque : étape non démarrée sous 1 Go libre, message clair si le disque se remplit.
- Assistant : questions sur la chaîne active, actions gratuites proposées (noter une idée, ouvrir un écran) et confirmées une à une ; ne lance ni production ni dépense. Nouvelle vidéo : « Proposer 3 idées ». Les deux utilisent Claude en lancement automatique (forfait).
- Démarrage avec Windows (Réglages, application installée) : StudioFlow s’ouvre réduit pour que l’Autopilot tourne.
- Skills : import dossier, ZIP ou GitHub, inspection sans exécution, prérequis, versions épinglées, retour arrière, blocage.
- Rendu natif d’un style de Skill :
  - La page de scène est écrite par Claude en lecture seule.
  - Les garde-fous statiques refusent le réseau, les modules, le hasard et l’horloge réelle.
  - La page est rendue sous une CSP sans réseau, avec les données injectées par StudioFlow.
  - Une page qui ne se rend pas ou dont le texte est coupé est corrigée 2 fois au plus, puis une décision est demandée.
  - Une page validée est mise en cache.

## Limites connues

- Rendu natif des styles de Skills en **mode léger** :
  - Claude lit le STYLE.md du style choisi et écrit une page de scène autonome. StudioFlow la valide, la rend hors ligne et la contrôle.
  - Les chaînes complètes des Skills ne sont pas exécutées par sécurité : scripts bash, npm et Python, modèles 3D, musique générée. Le rendu reste donc plus simple que les films de démonstration.
  - Ce mode exige le lancement automatique de Claude (Réglages › Claude). Sinon, le style « Essentiel » est utilisé et l’étape le signale.
- Voix ElevenLabs testée en réel le 2026-12-11 (compte gratuit, `eleven_multilingual_v2`). Un compte gratuit ne peut pas utiliser via l’API les voix ajoutées depuis la bibliothèque (refus 402, non facturé) : elles sont grisées. Une révision refacture tout le texte.
- Scripteurs : voix balisée `eleven_v3` et format short testés avec des doublures seulement (2026-12-11) ; pas encore d’essai réel. Le minutage lit l’alignement avec ou sans balises selon ce que renvoie ElevenLabs (non vérifié en réel). Les images ne sont pas générées par StudioFlow : tu les déposes dans le dossier de la chaîne.
- Researcher et Critic inactifs. Pas de publication (aucun adaptateur) ni de mesures d’audience. L’Autopilot ne tourne que si StudioFlow est ouvert (fenêtre ou zone de notification) : PC éteint = rien produit.
- FFmpeg doit être dans le PATH. L’installateur n’est pas signé.

## Scripteur « Éducatif à révélation » (educational-reveal)

Mini-documentaires animés : une question paradoxale, un mécanisme réel démontré en 2 ou 3 étapes, une réponse précise (méthode : `.claude/skills/educational-reveal/SKILL.md`, profil intégré dans `src/main/writers/builtin.ts`).

- Écriture automatique : format commun (phrases, plans, hooks, `factNotes` préfixées [Vérifié]/[À vérifier] avec URL).
- Transfert manuel : la consigne demande le storyboard JSON complet du SKILL et dépose `schema-storyboard.json`. À la reprise, `script.json` est validé (`src/shared/educationalReveal.ts` : schéma strict, plans de 0 à `duration_s` sans trou ni chevauchement, assets référencés, faits vérifiés avec URL, scores ≥ 7) puis converti ; les remarques sont écrites dans `controle-storyboard.json`. Un storyboard `needs_review` ou bloqué arrive « non validé » : ni voix ni Skill sans « Lancer malgré l’avis du critique ».
- Moteur : les plans sont écrits pour le Skill complet `cartoon-3d-short` (objets et décors en code, coupes, vues éclatées, flèches, A/B, un chiffre clé ou un mot-clé court de 4 mots au plus à l’écran, décision du 2026-12-12). Pas d’image-to-video ni d’images générées : `image_prompt_en`/`motion_prompt_en` sont des consignes de mise en scène pour Claude.
- Cinq concepts d’évaluation dans `essais/educational-reveal/` (aussi jeux de test). Aucune voix ni rendu lancés.

## Écrire un scripteur

Un fichier `.md` dans `<dossier de données>/scripteurs/`, relu à chaque utilisation (pas besoin de redémarrer) :

```markdown
---
id: cuisine-express
name: Cuisine express
niche: Recettes en 30 secondes
description: Une recette, trois gestes, une astuce finale.
defaultSeconds: 30
minSeconds: 20
maxSeconds: 45
wordsPerSecond: 2.5
shotSeconds: 1.5
voiceTags: true
voiceModel: eleven_v3
sceneFormat: short
recette: oui        # recette de rétention par défaut (non = la couper)
hookMaxWords: 10    # facultatif : mots permis dans l’accroche
reversalAt: 0.6     # facultatif : place du retournement
---

Méthode d’écriture : structure, ton, règles, livrables (hooks, caption, factNotes)…

## Style visuel

Facultatif : guide visuel donné à Claude pour la page de scène quand aucun Skill n’est choisi.
```

Le plus simple : « Créer une copie modifiable » depuis un profil existant. Un fichier invalide est ignoré et signalé avec sa raison. Un scripteur est une consigne d’écriture : il ne change ni budget, ni autorisation, ni destination.

## Organisation

```
src/shared/      contrats zod, types IPC, erreurs (message, ce qui est conservé, action)
src/preload/     pont IPC minimal : liste blanche de canaux, aucune API Node exposée
src/main/        fenêtre, zone de notification, IPC validé, SQLite, services
  db/            migrations append-only, sauvegarde VACUUM INTO avant migration
  adapters/      FFmpeg (encodeurs, ffprobe, contrôles)
  render/        rendu de pages de scène (contrat window.DUR / window.render(t)) hors écran → FFmpeg
  process/       lancement sans shell, temporisation, arrêt de l’arbre de processus
  log/           journal expurgé des secrets
src/renderer/    interface React + Tailwind (aucun accès Node)
tests/unit, tests/e2e
```

## Données

Le dossier de données est choisi à l’écran Bienvenue. Il contient `studioflow.sqlite`, `sauvegardes/`, `journaux/`, `temporaire/`, `diagnostics/`, `chaines/<chaîne>/videos/<vidéo>/v<n>/{sources,temporaire,rendus,exports}` et `skills/`. La configuration locale (chemin du dossier uniquement, aucun secret) est dans `%APPDATA%\studioflow\studioflow-config.json`.

## Sécurité

- `contextIsolation`, `sandbox`, pas de `nodeIntegration` ; origine vérifiée à chaque appel IPC ; entrées validées par zod.
- Pages de rendu dans une session dédiée sans réseau ni permission.
- Aucun jeton Claude n’est lu ; StudioFlow lancera uniquement le binaire officiel `claude` déjà connecté par le propriétaire.
- Secrets prévus dans le coffre Windows (DPAPI via `safeStorage`), jamais dans SQLite, Git, les journaux ou les exports.
