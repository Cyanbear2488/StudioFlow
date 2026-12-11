# Architecture technique · Windows

## Socle proposé

Electron + React + TypeScript + Vite, Tailwind, shadcn/ui, Lucide et Motion. SQLite local avec migrations. Electron Builder et cible NSIS x64. Vérifier les versions compatibles et les licences avant distribution. Le logiciel doit fonctionner sans serveur distant propre à StudioFlow.

## Frontières

- renderer/ gère les vues. Aucun accès direct à Node, au système de fichiers ou aux secrets.
- preload/ expose des méthodes IPC explicites et typées. Valider entrées, origine et chemins dans le processus principal. Activer contextIsolation et sandbox. Désactiver nodeIntegration.
- main/ gère fenêtres, zone de notification, coffre Windows, SQLite et cycle de vie.
- workers/ lance les outils dans des processus séparés. Arguments structurés, répertoire borné, temporisation, annulation de l’arbre de processus et journaux expurgés. Aucun texte utilisateur interpolé dans une commande shell.
- adapters/ sépare Claude Code, Skills, ElevenLabs, FFmpeg et publication. Chaque adaptateur expose diagnostic, capacités, exécution et erreurs récupérables.

## Données

| Table | Champs essentiels |
|---|---|
| channels | id, name, language, timezone, settings, automation_enabled |
| skills | id, source, revision, digest, manifest, approval_state |
| ideas | id, channel_id, topic, fingerprint, status |
| videos | id, channel_id, idea_id, version, parent_id, settings_snapshot |
| jobs | id, video_id, step, state, attempt, lease_until, next_run, unique_key |
| artifacts | id, video_id, step, path, sha256, inputs_hash |
| approvals | id, video_id, step, artifact_hash, decision, created_at |
| publications | id, video_id, account_ref, scheduled_at, remote_id, state, unique_key |
| metrics | publication_id, measured_at, source, values_json |
| usage_events | job_id, provider, units, cost, currency, recorded_at |

Activer les clés étrangères. Indexer état et prochaine exécution. Conserver les dates en UTC et le fuseau de chaîne pour les horaires locaux. Stocker les médias sur le disque choisi, par identifiants de chaîne, vidéo et version. Séparer sources, temporaires, rendus et exports.

## Exécution durable

États internes proposés : queued, running, waiting_user, waiting_quota, paused, failed, completed, cancelled. Réserver une tâche par transaction avec expiration renouvelable. Écrire les fichiers provisoires, valider puis renommer avant de marquer l’étape terminée. Au redémarrage, contrôler les fichiers et les tâches expirées. Réutiliser tout résultat dont les entrées sont identiques.

En cas de réponse réseau incertaine après une requête facturée ou une publication, vérifier le statut distant. Si impossible, demander une vérification avant réessai. Clé unique par version, compte et créneau. Ne pas rejouer en masse les créneaux manqués après veille. Proposer le prochain créneau par défaut.

Fermer la fenêtre peut réduire en zone de notification après information. Quitter réellement sauvegarde et suspend. Le PC éteint ne produit rien localement.

## Intégrations

Claude Pro : vérifier la documentation officielle avant usage https://code.claude.com/docs/en/legal-and-compliance . Utiliser uniquement les mécanismes autorisés du client officiel installé et authentifié par le propriétaire. Tester séparément l’usage interactif et sans surveillance. Si ce dernier est indisponible, suspendre à l’étape concernée avec un dossier de travail et une consigne prêts à ouvrir. Aucun détournement de session ni API facturée par défaut.

ElevenLabs : tester la connexion, lister les voix accessibles, choisir langue et voix, estimer les caractères, valider le budget avant synthèse, enregistrer le résultat et les horodatages disponibles. Cache par texte, modèle, voix et réglages. Si la clé manque, permettre de fournir une narration locale ou de tester en silence.

Publication : commencer par un adaptateur facultatif Upload-Post ou une API officielle compatible, après vérification des capacités réelles pour TikTok, Reels et Shorts. Afficher les fonctions disponibles par compte. Un envoi manuel reste possible via le dossier d’export. Ne jamais afficher « publié » sans confirmation du fournisseur.

## Machine cible

i5-11400F, Radeon RX 6950 XT, environ 64 Go DDR4. Détecter RAM, espace libre et encodeurs. Commencer avec une tâche Claude et un rendu à la fois. Tester réellement h264_amf sur un extrait avant sélection, sinon essayer libx264 si disponible. Distinguer rendu des scènes et encodage. Aucun prérequis CUDA. Proposer modes économique et performance après mesure. Nettoyer uniquement les temporaires appartenant à StudioFlow et hors tâche active.
