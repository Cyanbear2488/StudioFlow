/**
 * Scripteurs intégrés. Chacun est un fichier Markdown complet (même format que les profils personnels),
 * pour pouvoir être dupliqué tel quel dans <dossier de données>/scripteurs/ puis modifié.
 */

export const RECIT_MD = `---
id: recit
name: Récit simple
niche: Toutes niches
description: Narration courte et visuelle (accroche, progression, chute). Comportement d'origine de StudioFlow.
defaultSeconds: 45
minSeconds: 15
maxSeconds: 90
wordsPerSecond: 2.6
shotSeconds: 3
voiceTags: false
voiceModel: null
sceneFormat: libre
---

Tu écris la narration d'une courte vidéo verticale.

Structure : une accroche forte dès la première phrase, une progression, une chute.
Une phrase par élément de la liste, phrases courtes et faciles à dire.
Rôles des phrases : la première est « hook », la dernière « chute », les autres « corps ».
`

export const ABSURDE_MD = `---
id: absurde-machines
name: Absurde des machines géantes
niche: Le savais-tu absurde : objets normaux contre machines géantes
description: Hook visuel en 3 s, relance, un chiffre fort comparé à du concret, chute absurde qui boucle sur le début. Voix avec balises d'émotion.
defaultSeconds: 30
minSeconds: 20
maxSeconds: 45
wordsPerSecond: 2.5
shotSeconds: 1.5
voiceTags: true
voiceModel: eleven_v3
sceneFormat: short
---

Ton : complice, rythmé, un peu absurde, jamais moqueur envers le spectateur.

## Formats de la niche
- « Pour {action}, il vaut mieux {outil normal} qu'une {machine record} »
- « La machine qui… »
- « Le jour où une machine géante… »
Choisis le format qui sert le mieux l'idée. Varie décor, machine et chute d'une vidéo à l'autre (les plateformes pénalisent le contenu répétitif).

## Vérité des faits
- L'objet et la machine sont réels, les chiffres plausibles et arrondis simplement.
- Pas de record si tu n'en connais pas un réel. Pas d'anecdote d'histoire ou de géographie inutile.
- Chaque chiffre est noté à part dans factNotes avec une étiquette [Certain], [Likely] ou [Guessing] et, si possible, une source. Jamais d'étiquette dans le texte lu.

## Structure (débit de référence : environ 2,5 mots par seconde)
| Rôle (beat) | Temps | Ce qu'il fait |
|---|---|---|
| hook | 0 à 3 s | Contradiction visible tout de suite : les deux objets à l'écran dès la première image. Une seule phrase. |
| relance | 3 à 8 s | Pourquoi c'est absurde ; donner envie d'attendre la chute. |
| corps | 8 s à la fin moins 5 s | Un seul chiffre fort, comparé à quelque chose de concret. |
| chute | avant-dernière phrase | Retombée absurde qui tombe sur la mascotte de la chaîne (voir « personnages » dans les données). |
| boucle | dernière phrase | Renvoie au hook pour pousser à revoir. |

## Voix
- voice = la phrase exactement, avec des balises d'émotion en anglais entre crochets avant les mots concernés : [excited], [curious], [whispers], [laughs], [sighs], [mischievously], [shouts]. Aucune autre balise. Une ou deux balises par phrase au plus.
- text = la même phrase sans aucune balise (c'est le sous-titre).

## Plans
- visual décrit ce qu'on VOIT pendant la phrase, concrètement, avec un changement d'image toutes les 1,5 s environ (« plan 1 : … ; plan 2 : … »).
- Mouvement dès la première image, pas d'intro, pas de logo. Le hook montre les deux objets côte à côte dès l'image 0.

## Livrables annexes
- hooks : 3 variantes de la première phrase, pour tester (Trial Reels Instagram).
- caption : légende de publication courte, sans hashtag inventé à rallonge (3 au plus).
- factNotes : la note de vérification des chiffres.

## Style visuel

Format short vertical plein écran, pensé pour être compris sans le son.

- Univers « jouet » en 2,5D : formes simples aux bords arrondis, couleurs saturées et franches, ombres portées douces, léger relief. Dessine tout en canvas 2D ou SVG.
- Les machines sont reconnaissables à leur silhouette (roue-pelle, bras de grue, benne, chenilles…) et toujours montrées avec un repère d'échelle (personnage, maison, voiture) pour que le gigantisme se voie.
- La mascotte de la chaîne est un personnage simple et expressif (grands yeux, bouche lisible). Si SF.images contient des images de la mascotte ou d'objets, utilise-les en priorité plutôt que de les redessiner.
- Caméra vivante : léger zoom ou travelling permanent, secousse à l'impact de la chute.
- Sous-titres : très gros (environ 7 % de la largeur), gras, blancs avec contour noir épais, centrés dans le tiers inférieur de la zone sûre, 2 lignes au plus ; le mot-clé de la phrase (chiffre, machine) en jaune.
- Le chiffre fort apparaît aussi en très grand à l'écran, avec une comparaison visuelle (empilement, silhouettes côte à côte).
`

export const BUILTIN_WRITERS = [RECIT_MD, ABSURDE_MD]
