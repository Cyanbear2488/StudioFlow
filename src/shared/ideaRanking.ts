import type { ChannelSettings, Idea } from './contracts'

/**
 * Classement local et déterministe des idées d'une chaîne. Aucun appel réseau, aucune IA, aucun coût.
 * Ne prédit pas la viralité : il mesure seulement la nouveauté par rapport à ce que la chaîne a déjà
 * traité et l'adéquation avec ses réglages. Chaque note est accompagnée de ses raisons.
 */

const STOPWORDS = new Set(
  (
    'a au aux avec ce ces cet cette chaque comme dans de des du elle elles en est et etre eux il ils je la le les leur leurs lui ma mais me meme mes moi mon ne nos notre nous on ou par pas plus pour qu que qui sa sans se ses son sont sur ta te tes toi ton tous tout toute toutes tu un une vos votre vous y ' +
    'the of and to in on for with is are was an it its this that from by at as be or how why what when who'
  ).split(' ')
)

/** Mots significatifs : minuscules, sans accents, sans mots vides, racine grossière (pluriels). */
export function keywords(text: string): string[] {
  const words = text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(s|x)$/, '') : w))
  return [...new Set(words)]
}

function overlap(a: string[], b: Set<string>): string[] {
  return a.filter((w) => b.has(w))
}

/** Similarité de Jaccard entre deux ensembles de mots-clés. */
export function similarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const sb = new Set(b)
  const inter = a.filter((w) => sb.has(w)).length
  return inter / (a.length + b.length - inter)
}

export interface PastTopic {
  /** Titre d'une vidéo produite ou sujet d'une idée déjà traitée. */
  text: string
  /** Idée d'origine : ignorée quand on classe cette même idée. */
  ideaId: string | null
}

export interface RankedIdea {
  idea: Idea
  /** Sujet dominant : premier mot-clé, pour regrouper les idées proches. */
  subject: string
  novelty: number
  fit: number
  score: number
  excluded: boolean
  closest: { label: string; similarity: number } | null
  reasons: string[]
}

const pct = (x: number) => `${Math.round(x * 100)} %`

export function rankIdeas(ideas: Idea[], settings: ChannelSettings, past: PastTopic[]): RankedIdea[] {
  const pastKw = past.map((p) => ({ ...p, kw: keywords(p.text) }))
  const profile = new Set(keywords([settings.audience, settings.tone, settings.characters, settings.rules].join(' ')))
  const excludedKw = settings.excludedTopics.map((t) => ({ topic: t, kw: keywords(t) })).filter((e) => e.kw.length > 0)

  return ideas
    .map((idea): RankedIdea => {
      const kw = keywords(idea.topic)
      const reasons: string[] = []

      // Nouveauté : distance au sujet déjà traité le plus proche (hors l'idée elle-même).
      let closest: RankedIdea['closest'] = null
      for (const p of pastKw) {
        if (p.ideaId === idea.id) continue
        const s = similarity(kw, p.kw)
        if (!closest || s > closest.similarity) closest = { label: p.text, similarity: s }
      }
      let novelty = 1 - (closest?.similarity ?? 0)
      if (idea.alreadyCovered) {
        novelty = 0
        reasons.push('Sujet identique à une idée déjà notée dans cette chaîne.')
      } else if (closest && closest.similarity >= 0.5) reasons.push(`Très proche de « ${closest.label} » (${pct(closest.similarity)} de mots communs).`)
      else if (closest && closest.similarity >= 0.2) reasons.push(`Rappelle « ${closest.label} » (${pct(closest.similarity)} de mots communs).`)
      else if (pastKw.length > 0) reasons.push('Aucun sujet proche déjà traité dans cette chaîne.')
      else reasons.push('Première idée : rien à comparer encore.')

      // Adéquation : sujets exclus bloquants, recouvrement avec le profil de la chaîne.
      const hit = excludedKw.find((e) => e.kw.every((w) => kw.includes(w)))
      const shared = overlap(kw, profile)
      let fit: number
      if (hit) {
        fit = 0
        reasons.push(`Touche un sujet exclu de la chaîne : « ${hit.topic} ».`)
      } else if (profile.size === 0) {
        fit = 0.5
        reasons.push('Adéquation non évaluée : public, ton, personnages et règles de la chaîne sont vides.')
      } else {
        fit = Math.min(1, 0.4 + 0.2 * shared.length)
        reasons.push(shared.length ? `Rejoint le profil de la chaîne : ${shared.slice(0, 4).join(', ')}.` : 'Aucun mot en commun avec le profil de la chaîne (neutre).')
      }

      const score = hit ? 0 : Math.round(100 * (0.65 * novelty + 0.35 * fit))
      return { idea, subject: kw[0] ?? '—', novelty, fit, score, excluded: Boolean(hit), closest, reasons }
    })
    .sort((a, b) => b.score - a.score || b.idea.createdAt.localeCompare(a.idea.createdAt))
}
