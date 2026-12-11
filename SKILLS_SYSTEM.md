# Intégration des Claude Skills

## Deux références à prendre en charge

- [Lemo Opuscar](https://github.com/lemomo-ai/lemo-opuscar) est un plugin avec catalogue de styles. Distinguer installation du plugin, ressources partagées, styles personnels et dossier de chaque film. Inspecter les scripts shell et les chemins Windows. Vérifier si Git Bash ou WSL est nécessaire avant de le proposer.
- [Claude Animated Shorts](https://github.com/mromidev/claude-animated-shorts) décrit un parcours de shorts verticaux via SKILL.md, Three.js et Remotion. Vérifier Node, Python, FFmpeg, @remotion/three, ressources, espace temporaire et procédure de rendu. Ne pas utiliser les images de référence comme scènes finales.

Ces descriptions sont des points de départ. Lire les versions réellement importées. Ne présumer ni commande universelle de rendu ni compatibilité automatique avec ElevenLabs.

## Import

1. Accepter une URL GitHub, un ZIP ou un dossier. Placer une copie dans une zone d’inspection. Refuser chemins absolus, traversées de répertoire, liens sortants et archives excessives.
2. Identifier SKILL.md, manifeste de plugin, styles, scripts, licences, prérequis et téléchargements annoncés. Afficher provenance, révision, empreinte et permissions demandées. Aucune exécution à l’import.
3. Après accord, installer les dépendances nécessaires dans un environnement isolé lorsque possible. Ne jamais remplacer silencieusement les versions globales.
4. Exécuter un diagnostic puis un court essai si le Skill le permet. Afficher « Inspecté », « Configuration requise », « Testé » ou « Bloqué » avec cause et solution.
5. Épingler la version pour chaque production. Tester une mise à jour à part avant de changer le défaut. Conserver l’ancienne version et les styles personnalisés.

## Contrat interne proposé

Exemple à compléter après inspection, indépendant des formats des dépôts.

```json
{
  "id": "cartoon-3d-short",
  "revision": null,
  "kind": "skill",
  "entry": "SKILL.md",
  "formats": ["9:16"],
  "durationSeconds": [55, 70],
  "externalVoice": "unknown",
  "partialRender": "unknown",
  "unattended": "unknown",
  "verified": false
}
```

Chaque adaptateur doit savoir inspecter, vérifier, préparer un dossier, suivre les étapes observables et collecter les résultats. Si un Skill ne fournit qu’une consigne narrative, utiliser un parcours guidé. N’afficher une capacité qu’après vérification. Ne jamais promettre une progression chiffrée sans signal réel.

## Priorité de production

Le Skill définit le style et ses propres étapes. Le projet fournit langue, sujet, voix et contraintes compatibles. Si le Skill prévoit déjà une voix, vérifier comment injecter la narration ElevenLabs avant tout appel payant. Éviter une seconde synthèse. Si le montage est monolithique, prévenir qu’une correction implique un rendu complet.

## Test d’acceptation

Importer les deux dépôts séparément. Pour chacun, consigner la révision, le résultat du diagnostic Windows, les étapes manuelles, le rendu obtenu et les limites. Tester aussi un ZIP mal formé, un outil absent, une mise à jour défectueuse et la restauration de la version précédente.
