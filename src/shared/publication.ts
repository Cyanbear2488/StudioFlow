import type { Platform } from './analytics'
import { PLATFORMS } from './analytics'
import { PREPUBLISH_CHECKLIST, RECIPE, type SeriesInfo } from './recipe'

/**
 * Limites de publication par plateforme (vérifiées le 2026-12-11 sur des guides publics, à revérifier :
 * Instagram limite à 5 hashtags depuis décembre 2025 ; TikTok légende 4000 caractères ; YouTube titre 100, description 5000).
 */
export const PLATFORM_LIMITS: Record<Platform, { title: number | null; caption: number; hashtags: number; tip: string }> = {
  youtube: { title: 100, caption: 5000, hashtags: 3, tip: 'Titre court qui pose la question. Les 3 premiers hashtags s’affichent au-dessus du titre.' },
  tiktok: { title: null, caption: 4000, hashtags: 5, tip: 'La première ligne de la légende est lue avant la vidéo : garde-la courte.' },
  instagram: { title: null, caption: 2200, hashtags: 5, tip: 'Instagram limite à 5 hashtags. Essai conseillé : Trial Reel avant de montrer la vidéo à tes abonnés.' }
}

export interface PublicationPackage {
  platform: Platform
  label: string
  title: string | null
  caption: string
  hashtags: string[]
  warnings: string[]
}

function cut(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false }
  const slice = text.slice(0, max - 1)
  const at = slice.lastIndexOf(' ')
  return { text: `${(at > max * 0.6 ? slice.slice(0, at) : slice).trimEnd()}…`, cut: true }
}

/** Prépare titre, légende et hashtags pour chaque plateforme. Aucun envoi : fichiers à copier à la main. */
export function publicationPackages(input: { title: string; caption: string; hashtags: string[]; durationS?: number | null; series?: SeriesInfo | null }): PublicationPackage[] {
  const series = input.series ?? null
  const seriesLine = series ? `Partie ${series.part} · la suite demain${series.part === 1 ? '' : ' · Partie 1 épinglée sur le profil'}` : ''
  const baseCaption = [input.caption.trim(), seriesLine].filter(Boolean).join('\n')
  const baseTitle = series && !/partie\s*\d/i.test(input.title) ? `${input.title} · Partie ${series.part}` : input.title
  const tags = [...new Set(input.hashtags.map((h) => h.replace(/^#/, '').trim()).filter(Boolean))]
  return (Object.keys(PLATFORMS) as Platform[]).map((platform) => {
    const lim = PLATFORM_LIMITS[platform]
    const warnings: string[] = []
    const hashtags = tags.slice(0, lim.hashtags)
    if (tags.length > lim.hashtags) warnings.push(`${tags.length - lim.hashtags} hashtag(s) retiré(s) : ${PLATFORMS[platform]} en accepte ${lim.hashtags}.`)
    const tagLine = hashtags.map((h) => `#${h}`).join(' ')
    const room = lim.caption - (tagLine ? tagLine.length + 2 : 0)
    const caption = cut(baseCaption, room)
    if (caption.cut) warnings.push(`Légende raccourcie à ${lim.caption} caractères.`)
    let title: string | null = null
    if (lim.title) {
      const t = cut(baseTitle.trim(), lim.title)
      title = t.text
      if (t.cut) warnings.push(`Titre raccourci à ${lim.title} caractères.`)
    }
    if (!hashtags.length) warnings.push('Aucun hashtag proposé : à ajouter à la main (3 sur la niche, 2 sur le sujet).')
    const d = input.durationS ?? null
    if (d !== null && platform === 'tiktok' && d < RECIPE.tiktokRewardsMinSeconds)
      warnings.push(`Vidéo de ${Math.round(d)} s : TikTok Creator Rewards ne paie que les vidéos de plus d’une minute.`)
    if (d !== null && platform === 'youtube' && d > 180) warnings.push(`Vidéo de ${Math.round(d)} s : un Short dure 3 minutes au plus.`)
    return { platform, label: PLATFORMS[platform], title, caption: tagLine ? `${caption.text}\n\n${tagLine}` : caption.text, hashtags, warnings }
  })
}

/** Texte du fichier publication/<plateforme>.md. */
export function publicationMarkdown(p: PublicationPackage): string {
  const lim = PLATFORM_LIMITS[p.platform]
  return [
    `# ${p.label}`,
    '',
    ...(p.title ? ['## Titre', '', p.title, ''] : []),
    '## Légende',
    '',
    p.caption,
    '',
    '## À faire avant de publier',
    '',
    ...PREPUBLISH_CHECKLIST.map((c) => `- [ ] ${c}`),
    `- [ ] ${lim.tip}`,
    '- [ ] Répondre aux premiers commentaires dans l’heure qui suit.',
    '- [ ] Après publication : StudioFlow › Statistiques › « Noter une publication » avec le lien, puis les chiffres à 48 h.',
    ...(p.warnings.length ? ['', '## Remarques', '', ...p.warnings.map((w) => `- ${w}`)] : []),
    ''
  ].join('\n')
}

/** État d'une plateforme de publication. `connected` reste faux tant qu'aucun compte n'est branché. */
export interface PublishStatus {
  platform: Platform
  label: string
  connected: boolean
  needs: string[]
  docs: string
}
