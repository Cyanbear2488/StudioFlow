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
  })

  it('aucune plateforme n’est connectée par défaut', () => {
    expect(publishStatuses().every((s) => !s.connected && s.needs.length > 0)).toBe(true)
  })
})

describe('rapport de performance', () => {
  const v = (hook: string, retention: number | null, niche: string): VideoPerformance => ({ videoId: hook, title: hook, hook, niche, writer: null, skill: 'cartoon', criticMean: null, latest: [], retention })
  it('compare seulement les groupes de 2 vidéos mesurées ou plus', () => {
    const r = performanceReport([v('Pourquoi la mer est salée ?', 60, 'science'), v('Savais-tu que les ours dorment ?', 40, 'science'), v('3 tonnes de sel', 80, 'histoire')])
    expect(r.find((g) => g.dimension === 'niche' && g.value === 'science')).toMatchObject({ videos: 2, retention: 50 })
    expect(r.find((g) => g.value === 'histoire')).toBeUndefined()
    expect(r.find((g) => g.dimension === 'hook' && g.value === 'question')).toMatchObject({ videos: 2 })
  })
  it('classe les hooks par famille', () => {
    expect(hookFamily('Ne mange jamais ça')).toBe('interdit')
    expect(hookFamily('Ce chariot soulève 72 tonnes')).toBe('chiffre')
  })
})
