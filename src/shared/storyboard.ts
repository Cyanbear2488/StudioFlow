import { z } from 'zod'

/**
 * Storyboard du moteur intégré (Remotion + Three.js) : décors, personnages, objets et actions
 * choisis pour CHAQUE histoire. Tout est dessiné par le code à partir de formes simples ; aucun modèle
 * ni image externe. Claude (scripteur) peut proposer une mise en scène par phrase ; sinon, ou pour
 * compléter, StudioFlow la déduit du texte et des plans décrits, de façon reproductible (graine).
 */

export const STORYBOARD_VERSION = 1

export const SETS = ['ville-nuit', 'foret', 'desert', 'piece', 'plage', 'espace', 'chantier', 'neige', 'scene'] as const
export const CAMERAS = ['large', 'moyen', 'serre', 'contre-plongee', 'plongee', 'orbite', 'avance', 'travelling'] as const
export const ACTIONS = ['attend', 'marche', 'court', 'saute', 'tombe', 'tremble', 'grandit', 'retrecit', 'tourne', 'apparait', 'disparait', 'explose', 'montre', 'celebre', 'panique', 'regarde', 'pousse', 'vole'] as const
export const EFFECTS = ['aucun', 'secousse', 'flash', 'confettis', 'poussiere', 'etincelles', 'zoom'] as const
export const CAST_KINDS = ['robot', 'blob', 'bestiole', 'bonhomme'] as const
export const PROP_KINDS = ['caisse', 'arbre', 'rocher', 'maison', 'tour', 'voiture', 'balle', 'tasse', 'porte', 'lampe', 'machine', 'couteau', 'fruit', 'gateau', 'panneau', 'fusee'] as const

export type SetKind = (typeof SETS)[number]
export type CameraKind = (typeof CAMERAS)[number]
export type ActionKind = (typeof ACTIONS)[number]
export type EffectKind = (typeof EFFECTS)[number]
export type PropKind = (typeof PROP_KINDS)[number]

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const ref = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/)

/** Mise en scène proposée pour une phrase (chaque champ facultatif ; une valeur inconnue est ignorée). */
export const StageSchema = z.object({
  set: z.enum(SETS).optional().catch(undefined),
  camera: z.enum(CAMERAS).optional().catch(undefined),
  action: z.enum(ACTIONS).optional().catch(undefined),
  /** Objet principal de la phrase (montré, poussé, qui tombe…). */
  prop: z.enum(PROP_KINDS).optional().catch(undefined),
  effect: z.enum(EFFECTS).optional().catch(undefined)
})
export type Stage = z.infer<typeof StageSchema>

export const CastSchema = z.object({ id: ref, kind: z.enum(CAST_KINDS), color, accent: color })
export const PropSchema = z.object({ id: ref, kind: z.enum(PROP_KINDS), color, scale: z.number().min(0.3).max(12) })

export const BoardShotSchema = z.object({
  /** Index de la phrase dans la chronologie. */
  segment: z.number().int().min(0),
  set: z.enum(SETS),
  camera: z.enum(CAMERAS),
  /** Personnage ou objet qui agit. */
  subject: ref,
  action: z.enum(ACTIONS),
  /** Objet montré dans le plan (null : aucun). */
  prop: ref.nullable(),
  effect: z.enum(EFFECTS),
  /** Provenance : proposée par le scripteur ou déduite par StudioFlow. */
  source: z.enum(['scripteur', 'deduite'])
})
export type BoardShot = z.infer<typeof BoardShotSchema>

export const StoryboardSchema = z
  .object({
    version: z.literal(STORYBOARD_VERSION),
    seed: z.number().int().min(0),
    palette: z.object({ sky: color, ground: color, accent: color }),
    /** Durée d'un plan avant changement d'angle (secondes). */
    cutSeconds: z.number().min(0.8).max(6),
    cast: z.array(CastSchema).min(1).max(3),
    props: z.array(PropSchema).max(8),
    shots: z.array(BoardShotSchema).min(1).max(40)
  })
  .superRefine((b, ctx) => {
    const ids = new Set([...b.cast.map((c) => c.id), ...b.props.map((p) => p.id)])
    if (ids.size !== b.cast.length + b.props.length) ctx.addIssue({ code: 'custom', message: 'Identifiants en double dans le storyboard.' })
    b.shots.forEach((s, i) => {
      if (!ids.has(s.subject)) ctx.addIssue({ code: 'custom', message: `Plan ${i + 1} : sujet inconnu « ${s.subject} ».` })
      if (s.prop && !b.props.some((p) => p.id === s.prop)) ctx.addIssue({ code: 'custom', message: `Plan ${i + 1} : objet inconnu « ${s.prop} ».` })
      if (i > 0 && s.segment <= b.shots[i - 1]!.segment) ctx.addIssue({ code: 'custom', message: 'Plans hors d’ordre.' })
    })
  })
export type Storyboard = z.infer<typeof StoryboardSchema>

/** Entrée minimale d'une phrase pour construire le storyboard. */
export interface BoardInput {
  text: string
  beat?: string | null
  visual?: string | null
  stage?: Stage | null
}

// ——— Déduction locale à partir du texte (sans appel payant) ———

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Mots (français, sans accents) → objet. L'ordre compte : premier trouvé, premier servi. */
const PROP_WORDS: [RegExp, PropKind][] = [
  [/\b(pelleteuse|excavatrice|grue|bulldozer|tractopelle|bagger|engin|machine|roue-pelle|tunnelier|camion|chariot)/, 'machine'],
  [/\b(fusee|rocket|navette)/, 'fusee'],
  [/\b(couteau|lame|hache|scie|epee|ciseaux)/, 'couteau'],
  [/\b(tomate|pomme|orange|fruit|banane|citron|cerise|legume|carotte)/, 'fruit'],
  [/\b(gateau|tarte|pizza|biscuit|dessert)/, 'gateau'],
  [/\b(tasse|cafe|the|verre|bol)/, 'tasse'],
  [/\b(voiture|auto|taxi|bus|velo|moto)/, 'voiture'],
  [/\b(maison|immeuble|batiment|cabane|chateau)/, 'maison'],
  [/\b(tour|gratte-ciel|eiffel|phare)/, 'tour'],
  [/\b(arbre|sapin|chene|buche|bois|foret)/, 'arbre'],
  [/\b(rocher|pierre|caillou|montagne)/, 'rocher'],
  [/\b(porte|portail)/, 'porte'],
  [/\b(lampe|lumiere|ampoule|bougie)/, 'lampe'],
  [/\b(ballon|balle)/, 'balle'],
  [/\b(caisse|carton|colis|boite|coffre)/, 'caisse'],
  [/\b(panneau|pancarte|affiche)/, 'panneau']
]

const SET_WORDS: [RegExp, SetKind][] = [
  [/\b(espace|lune|planete|etoile|orbite|astronaute|mars)/, 'espace'],
  [/\b(foret|arbre|bois|jungle|sapin)/, 'foret'],
  [/\b(desert|sable|dune|sahara|chameau)/, 'desert'],
  [/\b(plage|mer|ocean|vague|ile)/, 'plage'],
  [/\b(neige|glace|hiver|pole|montagne)/, 'neige'],
  [/\b(chantier|mine|carriere|usine|machine|pelleteuse|grue|bagger|engin)/, 'chantier'],
  [/\b(cuisine|salon|chambre|maison|table|bureau|piece)/, 'piece'],
  [/\b(ville|rue|nuit|immeuble|metro)/, 'ville-nuit'],
  [/\b(scene|concert|theatre)/, 'scene']
]

const ACTION_WORDS: [RegExp, ActionKind][] = [
  [/\b(tomb|chut|s'effondr|s'ecras|ecrase)/, 'tombe'],
  [/\b(explos|boum|detrui|casse|pulveris)/, 'explose'],
  [/\b(saut|bondi|rebond)/, 'saute'],
  [/\b(cour|fonc|fuit|fuy|sprint)/, 'court'],
  [/\b(march|avanc|arriv|entre)/, 'marche'],
  [/\b(vole|vola|decoll|envol|flott|file vers)/, 'vole'],
  [/\b(pouss|tir|souleve)/, 'pousse'],
  [/\b(grandi|enorme|geant|gigantesque|immense|record)/, 'grandit'],
  [/\b(petit|minuscule|retreci)/, 'retrecit'],
  [/\b(tremble|vibre|secou)/, 'tremble'],
  [/\b(tourn|pivot)/, 'tourne'],
  [/\b(panique|peur|crie|au secours|catastrophe)/, 'panique'],
  [/\b(bravo|gagn|victoire|enfin|genial|parfait)/, 'celebre'],
  [/\b(regard|voi|observ)/, 'regarde'],
  [/\b(voici|montre|imagine|il vaut mieux|plutot)/, 'montre'],
  [/\b(disparai|vanish|plus rien)/, 'disparait']
]

const PALETTES: Record<SetKind, { sky: string; ground: string; accent: string }> = {
  'ville-nuit': { sky: '#151435', ground: '#252646', accent: '#75eee5' },
  foret: { sky: '#9fd8c8', ground: '#3f7a3a', accent: '#ffd166' },
  desert: { sky: '#f6c48b', ground: '#d9a066', accent: '#ff6b35' },
  piece: { sky: '#f3e3cf', ground: '#b98b62', accent: '#ef476f' },
  plage: { sky: '#8fd3fe', ground: '#f2d49b', accent: '#ff8fab' },
  espace: { sky: '#07071a', ground: '#5c5c7a', accent: '#c77dff' },
  chantier: { sky: '#bcd6ea', ground: '#8a6d4b', accent: '#ffb703' },
  neige: { sky: '#d8ecff', ground: '#f4f8ff', accent: '#3a86ff' },
  scene: { sky: '#2b1036', ground: '#3d2a1c', accent: '#ffd60a' }
}

const PROP_COLORS: Record<PropKind, string> = {
  caisse: '#c68b59', arbre: '#2d6a4f', rocher: '#8d8d99', maison: '#e76f51', tour: '#9aa5b1', voiture: '#e63946',
  balle: '#f72585', tasse: '#f1faee', porte: '#7f5539', lampe: '#ffd166', machine: '#ffb703', couteau: '#ced4da',
  fruit: '#e63946', gateau: '#ffafcc', panneau: '#fefae0', fusee: '#f8f9fa'
}

const CAST_COLORS = [['#ff6238', '#ffe6af'], ['#4cc9f0', '#f1faee'], ['#80ed99', '#22577a'], ['#ffd166', '#ef476f'], ['#c77dff', '#ffffff']] as const

/** Graine stable à partir d'un texte (FNV-1a). */
export function seedOf(text: string): number {
  let h = 0x811c9dc5
  for (const ch of text) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

function rng(seed: number) {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const first = <T>(table: [RegExp, T][], text: string): T | null => {
  for (const [re, v] of table) if (re.test(text)) return v
  return null
}

/** Objet cité le plus tôt dans la phrase (le sujet de la phrase plutôt que l'outil cité ensuite). */
const earliest = <T>(table: [RegExp, T][], text: string): T | null => {
  let best: { at: number; v: T } | null = null
  for (const [re, v] of table) {
    const m = re.exec(text)
    if (m && (!best || m.index < best.at)) best = { at: m.index, v }
  }
  return best?.v ?? null
}

/** Actions par défaut d'une phrase sans verbe reconnu : jamais de chute ou d'explosion gratuite. */
const CALM: ActionKind[] = ['attend', 'marche', 'regarde', 'montre']

/** Caméras qui alternent : jamais deux plans consécutifs avec le même angle. */
const CAMERA_CYCLE: CameraKind[] = ['moyen', 'serre', 'large', 'contre-plongee', 'orbite', 'plongee', 'avance', 'travelling']

/**
 * Construit un storyboard valide pour une histoire. Les propositions du scripteur priment ;
 * le reste est déduit des mots de la phrase et de sa description visuelle.
 */
export function buildStoryboard(title: string, lines: BoardInput[], opts: { cutSeconds?: number; seed?: number } = {}): Storyboard {
  const seed = opts.seed ?? seedOf(title + '\n' + lines.map((l) => l.text).join('\n'))
  const rand = rng(seed)
  // Décor de départ : celui de la première phrase qui cite un lieu (ou le titre), sinon tiré de la graine.
  const placed = lines.map((l) => l.stage?.set ?? first(SET_WORDS, norm(`${l.text} ${l.visual ?? ''}`))).find(Boolean)
  const baseSet: SetKind = placed ?? first(SET_WORDS, norm(title)) ?? SETS[Math.floor(rand() * SETS.length)]!
  const [c1, c2] = CAST_COLORS[Math.floor(rand() * CAST_COLORS.length)]!
  const hero = { id: 'heros', kind: CAST_KINDS[Math.floor(rand() * CAST_KINDS.length)]!, color: c1, accent: c2 }

  const props: Storyboard['props'] = []
  const propFor = (kind: PropKind | null): string | null => {
    if (!kind) return null
    const found = props.find((p) => p.kind === kind)
    if (found) return found.id
    if (props.length >= 8) return null
    const big = kind === 'machine' || kind === 'tour' || kind === 'fusee'
    const p = { id: `${kind}-${props.length + 1}`, kind, color: PROP_COLORS[kind], scale: big ? 5 + Math.round(rand() * 3) : 1 }
    props.push(p)
    return p.id
  }

  let set = baseSet
  let camIndex = Math.floor(rand() * CAMERA_CYCLE.length)
  let lastCamera: CameraKind | null = null
  let lastProp: PropKind | null = null
  const shotsSoFar: BoardShot[] = []
  const shots: BoardShot[] = lines.map((line, segment) => {
    const text = norm(`${line.text} ${line.visual ?? ''}`)
    const st = line.stage ?? {}
    const fromWriter = Boolean(st.set || st.camera || st.action || st.prop || st.effect)
    // Un changement de décor n'a lieu que si la phrase l'appelle (proposition ou mot explicite).
    const beat = line.beat ?? null
    // La boucle revient au décor du début pour enchaîner sur la relecture.
    set = st.set ?? (beat === 'boucle' ? shotsSoFar[0]?.set : null) ?? first(SET_WORDS, text) ?? set
    // Sans objet cité, le plan garde l'objet du plan précédent s'il reste dans le même décor (continuité).
    const sameSet = shotsSoFar.length > 0 && shotsSoFar[shotsSoFar.length - 1]!.set === set
    const propKind = st.prop ?? earliest(PROP_WORDS, norm(line.text)) ?? earliest(PROP_WORDS, norm(line.visual ?? '')) ?? (sameSet ? lastProp : null)
    const prop = propFor(propKind)
    lastProp = propKind
    let action: ActionKind = st.action ?? first(ACTION_WORDS, text) ?? (beat === 'hook' ? 'apparait' : beat === 'chute' ? 'tombe' : beat === 'boucle' ? 'regarde' : CALM[Math.floor(rand() * CALM.length)]!)
    if (segment === 0 && !st.action && action === 'attend') action = 'apparait'
    let camera: CameraKind = st.camera ?? (beat === 'hook' ? 'avance' : beat === 'chute' ? 'large' : CAMERA_CYCLE[camIndex++ % CAMERA_CYCLE.length]!)
    if (camera === lastCamera) camera = CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(camera) + 1) % CAMERA_CYCLE.length]!
    lastCamera = camera
    const effect: EffectKind = st.effect ?? (action === 'explose' ? 'flash' : action === 'tombe' ? 'poussiere' : action === 'celebre' ? 'confettis' : beat === 'chute' ? 'secousse' : 'aucun')
    // Le héros agit ; un objet géant qui tombe ou explose devient lui-même sujet.
    const subject = prop && (action === 'tombe' || action === 'explose' || action === 'grandit') && propKind !== 'couteau' ? prop : hero.id
    const shot: BoardShot = { segment, set, camera, subject, action, prop, effect, source: fromWriter ? 'scripteur' : 'deduite' }
    shotsSoFar.push(shot)
    return shot
  })

  return StoryboardSchema.parse({
    version: STORYBOARD_VERSION,
    seed,
    palette: PALETTES[baseSet],
    cutSeconds: opts.cutSeconds ?? 1.5,
    cast: [hero],
    props,
    shots
  })
}

/** Variété : nombre de décors, d'angles et d'actions différents (contrôle qualité et tests). */
export function storyboardVariety(b: Storyboard) {
  return {
    sets: new Set(b.shots.map((s) => s.set)).size,
    cameras: new Set(b.shots.map((s) => s.camera)).size,
    actions: new Set(b.shots.map((s) => s.action)).size,
    repeatedCameras: b.shots.filter((s, i) => i > 0 && s.camera === b.shots[i - 1]!.camera).length
  }
}
