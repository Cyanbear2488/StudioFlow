/**
 * Indications de jeu ElevenLabs (« audio tags » d'eleven_v3), écrites entre crochets dans le script.
 * Le script source les conserve pour la réédition ; sous-titres, description et alignement utilisent le texte nettoyé.
 * Seules les balises de cette liste (exemples de la documentation ElevenLabs consultée le 2026-12-11) sont reconnues ;
 * un autre texte entre crochets reste du texte. Toute balise reconnue impose eleven_v3 : aucune rétrogradation
 * vers un modèle qui la prononcerait. Les scripteurs reçoivent cette liste dans leur consigne.
 */
export const emotions = {
  whispers: 'Chuchotement', excited: 'Enthousiasme', curious: 'Curiosité',
  sighs: 'Soupir', laughs: 'Rire', crying: 'Pleurs', shouts: 'Cri', mischievously: 'Malice'
}

/** Seul modèle ElevenLabs qui interprète les balises. */
export const TAGS_MODEL = 'eleven_v3'

/** Balises reconnues hors menu (documentation ElevenLabs). */
const EXTRA_TAGS = new Set(['clears throat'])
export const KNOWN_TAGS = [...Object.keys(emotions), ...EXTRA_TAGS]
const TAG_SOURCE = String.raw`\[([a-z][a-z ]{1,29})\]`
const isTag = (inner: string) => Object.hasOwn(emotions, inner.toLowerCase()) || EXTRA_TAGS.has(inner.toLowerCase())

export const cleanSpeech = (text: string) => text
  .replace(new RegExp(TAG_SOURCE, 'gi'), (tag, inner: string) => (isTag(inner) ? ' ' : tag))
  .replace(/\s{2,}/g, ' ').trim()

export const hasTags = (line: string) => cleanSpeech(line) !== line.replace(/\s{2,}/g, ' ').trim()
export const expressive = (lines: readonly string[]) => lines.some(hasTags)

/** Modèle réellement utilisé : des balises imposent eleven_v3, sinon le modèle configuré. */
export const voiceModel = (lines: readonly string[], configured: string | null) => (expressive(lines) ? TAGS_MODEL : configured)

export function suggestTone(text: string, index: number) {
  if (hasTags(text)) return text
  const tag = /\?$/.test(text) ? 'curious' : /!$/.test(text) ? 'excited' :
    /secret|silence|murmur|chuchot|nuit/i.test(text) ? 'whispers' :
    /hélas|malheureusement|épuisé/i.test(text) ? 'sighs' : index === 0 ? 'curious' : ''
  return tag ? '[' + tag + '] ' + text : text
}

/** Plages [début, fin[ des balises reconnues dans une phrase (en points de code). */
export function tagRanges(line: string): [number, number][] {
  const chars = Array.from(line)
  const text = chars.join('')
  const out: [number, number][] = []
  for (const m of text.matchAll(new RegExp(TAG_SOURCE, 'gi'))) {
    if (!isTag(m[1]!)) continue
    const start = Array.from(text.slice(0, m.index)).length
    out.push([start, start + Array.from(m[0]).length])
  }
  return out
}
