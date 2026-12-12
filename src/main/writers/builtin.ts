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
description: « Pour X, il vaut mieux Y plutôt que Z » : une comparaison logique de bout en bout, un chiffre réel qui revient, une question finale au spectateur. Voix avec balises d'émotion.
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

## Le format (une seule logique, du début à la fin)
« Pour {action du quotidien}, il vaut mieux {outil normal} plutôt que {machine record géante}. »
Le script est UNE comparaison qui se tient : on prend au sérieux l'idée absurde d'utiliser la machine géante pour une petite tâche, et on montre, étape par étape, pourquoi l'outil normal gagne. Chaque phrase est la conséquence directe de la précédente (« donc », « alors », « résultat » doivent pouvoir se glisser entre deux phrases). Interdits : un troisième outil sorti de nulle part, une conséquence qui contredit la précédente (la noix « ne bouge pas » puis « ressort en crêpe »), une phrase qui ne fait pas avancer la comparaison.

## Squelette
| Rôle (beat) | Temps | Ce qu'il fait |
|---|---|---|
| hook | 0 à 3 s | La comparaison posée en 10 mots au plus, les deux objets à l'écran dès l'image 0 (ex. « Pour casser une noix, oublie la presse de 80 000 tonnes. »). |
| relance | avant 4 s | Le contre-pied : pourquoi quelqu'un essaierait quand même la machine (« Sur le papier, c'est imbattable. »). |
| corps | 3 à 4 étapes | Ce qui se passe VRAIMENT si on utilise la machine, de plus en plus absurde, avec UN chiffre réel posé tôt (poids, taille, puissance), traduit en image concrète une fois (« le poids de huit tours Eiffel »). Chaque étape découle de la précédente. |
| chute | vers 60 à 80 % | Le retournement : l'outil normal fait le travail en une seconde, et la machine laisse une retombée absurde visible (sur la mascotte s'il y en a une, voir « personnages » dans les données). |
| boucle | dernière phrase | Le chiffre du début revient, puis une question COMPLÈTE au spectateur ou une raison d'envoyer la vidéo (« 80 000 tonnes pour une noix : tu l'envoies à qui ? »). Jamais de phrase coupée, jamais de « … » final. |

## Vérité des faits
- L'objet et la machine sont réels, les chiffres plausibles et arrondis simplement. Un seul chiffre principal, qui revient à la fin ; pas d'avalanche de chiffres.
- Pas de record si tu n'en connais pas un réel. Pas d'anecdote d'histoire ou de géographie inutile.
- Chaque chiffre est noté à part dans factNotes avec une étiquette [Certain], [Likely] ou [Guessing] et, si possible, une source. Jamais d'étiquette dans le texte lu.

## Avant de rendre, relis-toi
1. Peut-on mettre « donc » entre chaque phrase sans contradiction ?
2. Le chiffre posé au début est-il exactement repris dans la dernière phrase ?
3. La dernière phrase est-elle une question ou une invitation complète, adressée à « tu » ?
4. Un seul outil normal, une seule machine ?

## Voix
- voice = la phrase exactement, avec des balises d'émotion en anglais entre crochets avant les mots concernés : [excited], [curious], [whispers], [laughs], [sighs], [mischievously], [shouts]. Aucune autre balise. Une ou deux balises par phrase au plus.
- text = la même phrase sans aucune balise (c'est le sous-titre).

## Plans
- visual décrit ce qu'on VOIT pendant la phrase, concrètement, avec un changement d'image toutes les 1,5 s environ (« plan 1 : … ; plan 2 : … »).
- Mouvement dès la première image, pas d'intro, pas de logo. Le hook montre les deux objets côte à côte dès l'image 0.

## Livrables annexes
- hooks : 5 variantes de la première phrase, de familles différentes, pour tester (Trial Reels Instagram).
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

/**
 * Scripteur « Éducatif à révélation » : méthode tirée du SKILL.md fourni par le propriétaire (2026-12-12,
 * copie de référence dans .claude/skills/educational-reveal/SKILL.md), adaptée au format commun des scripteurs
 * et à ce que le Skill complet cartoon-3d-short sait rendre. Le storyboard JSON complet du SKILL est accepté
 * par la reprise manuelle (src/shared/educationalReveal.ts).
 */
export const EDUCATIF_MD = `---
id: educational-reveal
name: Éducatif à révélation
niche: Mini-documentaires animés : ingénierie, histoire des techniques, physique du quotidien, infrastructures, nature
description: Une question paradoxale, un mécanisme réel démontré en 2 ou 3 étapes, une réponse précise. Sources vérifiées, aucune affirmation centrale sans source.
defaultSeconds: 60
minSeconds: 45
maxSeconds: 75
wordsPerSecond: 2.3
shotSeconds: 2.5
voiceTags: false
voiceModel: eleven_v3
sceneFormat: short
recette: oui
hookMaxWords: 12
reversalAt: 0.8
---

Ton : conversationnel, précis, curieux. Phrases courtes, mots concrets, liens de cause à effet explicites (« parce que », « donc », « résultat »). Une seule idée majeure par phrase. Pas de jargon sans traduction immédiate.

## Le format
Une vidéo = une question centrale = une explication causale mémorable. Le spectateur voit un objet, un problème ou un résultat inattendu ; la vidéo démontre le mécanisme réel qui l'explique.
Territoires : ingénierie contre-intuitive, histoire des techniques, physique du quotidien, infrastructures et transports, science et nature.
Refuse : listes de faits, compilations, mystères sans réponse, mythes présentés comme vrais, sujet qui ne tient que grâce à une vidéo empruntée.

## Squelette (60 s ; à ajuster au sujet)
| Rôle (beat) | Temps | Ce qu'il fait |
|---|---|---|
| hook | 0 à 3 s | Accroche paradoxale : l'objet, le problème ou le résultat inattendu est visible dès l'image 0 ; une question précise est ouverte. |
| relance | 3 à 10 s | Situation concrète : juste le contexte indispensable, ce qu'on s'attendrait à voir. |
| corps | 10 à 20 s | Contre-intuition : pourquoi la solution intuitive ne suffit pas. |
| corps | 20 à 36 s | Mécanisme caché, démontré en 2 ou 3 étapes causales (coupe, comparaison A/B, flèches). Le début de l'explication arrive AVANT le milieu de la vidéo. |
| corps | 36 à 49 s | Conséquence : ce que le mécanisme change concrètement. |
| chute | 49 à 60 s | Révélation : réponse précise à la question du début, puis une phrase mémorable. Pas d'appel à l'action forcé : la question au spectateur est permise seulement si elle découle du sujet. |
Chaque étape apporte une vraie information : ne retarde jamais la réponse artificiellement. Pour 60 s, vise 125 à 145 mots, sans remplir.

## Accroches
hooks : propose des accroches réellement différentes, dont au moins un constat paradoxal, une question visuelle et une comparaison inattendue ; garde la meilleure en première phrase. Interdits : « vous ne devinerez jamais », superlatifs gratuits, suspense mensonger.

## Vérité des faits (strict)
- Avant d'écrire : question, explication exacte, limites, sources. Sources primaires, institutions, musées, articles scientifiques, documentation officielle ; deux sources indépendantes si le sujet est contesté.
- Distingue cause établie, hypothèse et légende. Une analogie n'est pas une preuve : signale la simplification.
- Jamais de référence ni de citation inventée. Pas de tutoriel dangereux, pas de violence graphique, pas de reconstitution trompeuse.
- factNotes : une ligne par affirmation, préfixée [Vérifié], [À vérifier], [Hypothèse] ou [Fiction], suivie de l'URL réellement consultée. Une affirmation centrale [À vérifier] = le script n'est pas prêt : dis-le dans la première factNote.

## Plans (ce que le moteur sait faire)
Le rendu est fait par le Skill complet (cartoon-3d-short : personnages 2D originaux sur cartes dans un monde 3D peint, objets dessinés en code, caméra glissée ou coupée). Dans visual, écris pour lui :
- Une action principale par plan, 2 à 5 s, chaque plan montre une information, une action ou une relation causale (jamais une illustration décorative de la voix).
- Outils disponibles : vue en coupe, vue éclatée, flèches et trajectoires, comparaison A/B (deux plans ou écran partagé), avant/après, changement d'échelle, zoom sur une pièce, secousse d'impact, flash.
- Indisponible : image-to-video, images générées, photos ou archives réelles, visage d'une personne réelle, logos, texte long dans l'image. À l'écran, par plan : un chiffre clé ou un mot-clé court (4 mots au plus, ex. « bouchon », « A / B ») quand il aide à comprendre (« texte à l'écran : … »), ajouté au montage ; jamais de phrase.
- Objets et personnages gardent la même forme, la même couleur et la même échelle d'un plan à l'autre.

## Livrables annexes
- hooks, caption (commence par ce que les gens chercheraient, puis la question de la vidéo), factNotes, hashtags.

## Style visuel

Format vertical plein écran 9:16, univers illustré original : personnages simples en silhouette, décors 3D épurés, couleurs d'accent fonctionnelles (une couleur = une force, un fluide ou une pièce), contraste lisible sur mobile. Aucun emprunt au style d'une chaîne existante. Sons discrets synchronisés aux mouvements, silence voulu avant la révélation.
`

export const BUILTIN_WRITERS = [RECIT_MD, ABSURDE_MD, EDUCATIF_MD]
