import { describe, expect, it } from 'vitest'
import { publicationMarkdown, publicationPackages, PLATFORM_LIMITS } from '@shared/publication'
import { hookFamily } from '@shared/memory'
import { performanceReport } from '../../src/main/editorial/memory'
import { publishStatuses } from '../../src/main/publishing/adapters'
import type { VideoPerformance } from '@shared/analytics'

describe('paquet de publication', () => {
  it('respecte les limites de chaque plateforme', () => {
    const pkgs = publicationPackages({ title: 'T'.repeat(150), caption: 'mot '.repeat(1500), hashtags: ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', '#a1'] })
    for (const p of pkgs) {
      const lim = PLATFORM_LIMITS[p.platform]
      expect(p.caption.length).toBeLessThanOrEqual(lim.caption)
      expect(p.hashtags.length).toBeLessThanOrEqual(lim.hashtags)
      if (lim.title) expect(p.title!.length).toBeLessThanOrEqual(lim.title)
    }
    const yt = pkgs.find((p) => p.platform === 'youtube')!
    expect(yt.warnings.join(' ')).toMatch(/Titre raccourci/)
    expect(pkgs.find((p) => p.platform === 'instagram')!.hashtags).toEqual(['a1', 'b2', 'c3', 'd4', 'e5'])
    expect(publicationMarkdown(yt)).toMatch(/Noter une publication/)
    expect(publicationMarkdown(yt)).toMatch(/contre-pied tombe avant 4 secondes/)
  })

  it('série et durée : partie annoncée, alerte TikTok sous une minute', () => {
    const pkgs = publicationPackages({ title: 'Le phare', caption: 'Que cache le phare ?', hashtags: ['phare'], durationS: 45, series: { name: 'Le phare', part: 2 } })
    const tt = pkgs.find((p) => p.platform === 'tiktok')!
    expect(tt.caption).toMatch(/Partie 2 · la suite demain/)
    expect(tt.warnings.join(' ')).toMatch(/Creator Rewards/)
    expect(pkgs.find((p) => p.platform === 'youtube')!.title).toBe('Le phare · Partie 2')
  })

  it('aucune plateforme n’est connectée par défaut', () => {
    expect(publishStatuses().every((s) => !s.connected && s.needs.length > 0)).toBe(true)
  })
})

describe('rapport de performance', () => {
  const v = (hook: string, retention: number | null, niche: string, views: number | null = 500, opening: number | null = null): VideoPerformance => ({ videoId: hook, title: hook, hook, niche, writer: null, skill: 'cartoon', criticMean: null, latest: [], retention, opening, views })
  it('ne juge rien sous 100 vues et attend 3 vidéos par groupe', () => {
    const r = performanceReport([v('Pourquoi la mer est salée ?', 60, 'science'), v('Que se passerait-il si la Lune tombait ?', 40, 'science'), v('Et si tu ne dormais plus ?', 50, 'science'), v('3 tonnes de sel', 80, 'histoire'), v('Pourquoi le ciel est bleu ?', 10, 'science', 40)])
    expect(r.find((g) => g.dimension === 'niche' && g.value === 'science')).toMatchObject({ videos: 3, retention: 50, metric: 'retention' })
    expect(r.find((g) => g.value === 'histoire')).toBeUndefined()
  })
  it('compare les débuts à part (restés à 3 s par famille de hook)', () => {
    const r = performanceReport([v('Pourquoi A ?', 50, 'x', 200, 70), v('Pourquoi B ?', 50, 'x', 200, 60), v('Pourquoi C ?', 50, 'x', 200, 80)])
    expect(r.find((g) => g.dimension === 'hook')).toMatchObject({ value: 'question', metric: 'ouverture', retention: 70 })
  })
  it('classe les hooks par famille', () => {
    expect(hookFamily('Ne mange jamais ça')).toBe('interdit')
    expect(hookFamily('Ce chariot soulève 72 tonnes')).toBe('chiffre')
    expect(hookFamily('Dans ce monde, chacun a un pouvoir.')).toBe('règle du monde')
    expect(hookFamily('Ce qui arrive à ton corps sans sommeil')).toBe('miroir')
  })
})
