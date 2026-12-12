/**
 * Règles de rétention par défaut, communes à toutes les niches.
 * Source : guide « La Recette » (Toon Pilot, novembre 2026), fourni par le propriétaire le 2026-12-11.
 * Ce sont des valeurs de départ, pas des lois : un scripteur peut les ajuster dans son en-tête
 * (`recette: non`, `hookMaxWords`, `reversalAt`), et les mesures réelles de la chaîne priment.
 */
export const RECIPE = {
  /** Première phrase : 10 mots au plus. */
  hookMaxWords: 10,
  /** Le contre-pied (réponse inattendue qui relance) tombe avant 4 s. */
  counterBeforeSeconds: 4,
  /** Phrases de 6 à 8 mots en moyenne ; au-delà de 9, la voix s'essouffle. */
  sentenceAvgWordsMax: 9,
  /** Une explication tient en moins de 12 mots. */
  explainMaxWords: 12,
  /** Le retournement arrive vers 60 % de la vidéo. */
  reversalAt: 0.6,
  /** Une nouvelle image environ toutes les 2 s, rien d'immobile plus de 3,5 s, un événement toutes les 3 s. */
  imageEverySeconds: 2,
  maxStillSeconds: 3.5,
  eventEverySeconds: 3,
  /** Sous-titres : 1 à 4 mots à la fois, un mot en couleur. */
  captionWordsMax: 4,
  hashtagsMax: 5,
  /** TikTok Creator Rewards ne paie que les vidéos de plus d'une minute (règle annoncée, à vérifier dans l'appli). */
  tiktokRewardsMinSeconds: 61,
  /** Analyse : ne rien juger sous 100 vues ; attendre la même chose sur 3 vidéos ; une seule chose changée à la fois. */
  minViewsToJudge: 100,
  minVideosToConclude: 3
} as const

export const HOOK_FAMILIES = [
  { id: 'question', label: 'Question folle', example: 'Que se passerait-il si le Soleil explosait, là, maintenant ?', effect: 'la curiosité' },
  { id: 'regle', label: 'Règle du monde', example: 'Dans ce monde, chacun a un super-pouvoir, mais une seule fois.', effect: 'l’envie de voir ce qui va mal tourner' },
  { id: 'miroir', label: 'Miroir', example: 'Ce qui arrive à ton corps si tu ne dors plus.', effect: 'le « c’est moi », donc le partage' }
] as const

export interface RecipeOverrides {
  recette?: boolean
  hookMaxWords?: number | null
  reversalAt?: number | null
}

export interface Recipe {
  enabled: boolean
  hookMaxWords: number
  reversalAt: number
}

export function recipeFor(w: RecipeOverrides | null | undefined): Recipe {
  return { enabled: w?.recette !== false, hookMaxWords: w?.hookMaxWords ?? RECIPE.hookMaxWords, reversalAt: w?.reversalAt ?? RECIPE.reversalAt }
}

/** Consignes données au scénariste (le scripteur peut les désactiver ou les ajuster). */
export function recipePrompt(r: Recipe, series: SeriesInfo | null): string[] {
  if (!r.enabled) return []
  const pct = Math.round(r.reversalAt * 100)
  return [
    'Recette de rétention (valeurs par défaut, la méthode du scripteur prime en cas de conflit) :',
    `- Accroche : ${r.hookMaxWords} mots au plus, dans une de ces familles : ${HOOK_FAMILIES.map((f) => `${f.label} (« ${f.example} »)`).join(' ; ')}. Le personnage est déjà à l’écran et regarde la caméra dès la première image ; jamais de titre, d’écran noir ni d’« aujourd’hui on va voir ».`,
    `- Squelette : accroche → contre-pied (réponse inattendue) avant ${RECIPE.counterBeforeSeconds} s → montée en 3 à 5 étapes de plus en plus fortes, avec UN chiffre ou objet posé tôt et repris à la fin → retournement vers ${pct} % (« Bon… la bonne nouvelle, c’est que… ») → fin qui parle au spectateur (question sur lui ou raison d’envoyer la vidéo à quelqu’un).`,
    `- Phrases : « tu », au présent, 6 à 8 mots en moyenne, une idée par phrase. Chaque phrase montre quelque chose de concret (chiffre, objet, lieu) : l’enjeu doit se voir. Une explication tient en moins de ${RECIPE.explainMaxWords} mots, suivie d’une image qui bouge. Ne révèle pas la fin avant le retournement.`,
    `- Outils : le contre-pied (« D’abord, rien. »), la correction (« Pas lumineux. Blanc. »), la question retournée vers le spectateur.`,
    `- visual : une nouvelle image environ toutes les ${RECIPE.imageEverySeconds} s, rien d’immobile plus de ${RECIPE.maxStillSeconds} s, un événement toutes les ${RECIPE.eventEverySeconds} s (geste, objet, chiffre, décor).`,
    '- Interdit : les appâts (« commente 1 pour la suite », « partage sinon… »), les personnages, musiques ou logos des autres.',
    '- caption : commence par ce que les gens taperaient dans la recherche, puis la question de la vidéo en mots simples.',
    ...(series
      ? [
          `- Série « ${series.name} », partie ${series.part} : coupe au pire moment, juste avant la réponse ; dernière phrase = la question en 8 mots au plus, puis « La suite demain. ». Un vote est possible (« [verbe A] ou [verbe B] ? Dis-le en commentaire. »), jamais « ne rien faire ». nextParts : les grandes lignes des 3 parties suivantes.`
        ]
      : [])
  ]
}

export interface SeriesInfo {
  name: string
  part: number
}

/** Liste « Avant de publier » (chapitre 12 du guide), reprise dans chaque paquet de publication. */
export const PREPUBLISH_CHECKLIST: readonly string[] = [
  'Le personnage est à l’écran dès la première image.',
  `La première phrase fait ${RECIPE.hookMaxWords} mots au maximum.`,
  `Le contre-pied tombe avant ${RECIPE.counterBeforeSeconds} secondes.`,
  `Quelque chose arrive toutes les ${RECIPE.eventEverySeconds} secondes.`,
  'Un chiffre ou un objet revient à la fin.',
  'Un retournement vers 60 % de la vidéo.',
  'La fin parle au spectateur ou donne une raison de partager.',
  `${RECIPE.captionWordsMax} mots au plus à l’écran à la fois, loin des bords (haut : appli, bas : légende, droite : boutons).`,
  'La musique est bien en dessous de la voix.',
  'Chaque chiffre est vérifié.',
  'Tu as regardé la vidéo en entier, comme un inconnu.',
  'La légende commence par ce qu’on taperait dans la recherche.'
]

/** Règles d'or de lecture des chiffres, affichées avec le rapport de performance. */
export const ANALYTICS_RULES: readonly string[] = [
  `Ne juge rien en dessous de ${RECIPE.minViewsToJudge} vues : c’est du hasard.`,
  `Attends de voir la même chose sur ${RECIPE.minVideosToConclude} vidéos avant de changer ta façon de faire.`,
  'Ne change qu’une chose à la fois.',
  'Compare les débuts entre eux (restés à 3 s), et le reste de la vidéo à part.'
]
