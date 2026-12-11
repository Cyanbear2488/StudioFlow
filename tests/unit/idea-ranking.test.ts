import { describe, expect, it } from 'vitest'
import { ChannelSettingsSchema, type Idea } from '../../src/shared/contracts'
import { keywords, rankIdeas, similarity } from '../../src/shared/ideaRanking'

const idea = (id: string, topic: string, extra: Partial<Idea> = {}): Idea => ({
  id,
  channelId: 'chaine-0001',
  topic,
  fingerprint: id,
  status: 'draft',
  alreadyCovered: false,
  createdAt: '2026-12-11T10:00:00.000Z',
  ...extra
})

describe('classement local des idées', () => {
  it('extrait des mots-clés sans accents, mots vides ni pluriels', () => {
    expect(keywords('Une ville où chaque MENSONGE change les couleurs du ciel')).toEqual(['ville', 'mensonge', 'change', 'couleur', 'ciel'])
    expect(similarity(['ciel', 'mensonge'], ['ciel', 'mensonge'])).toBe(1)
    expect(similarity([], ['ciel'])).toBe(0)
  })

  it('favorise la nouveauté et explique la proximité avec un sujet déjà traité', () => {
    const settings = ChannelSettingsSchema.parse({ audience: 'adultes', tone: 'doux, mystérieux' })
    const ranked = rankIdeas(
      [idea('proche', 'Le ciel qui change de couleur à chaque mensonge'), idea('neuve', 'Un phare qui compte les bateaux disparus')],
      settings,
      [{ text: 'Une ville où chaque mensonge change la couleur du ciel', ideaId: 'ancienne' }]
    )
    expect(ranked.map((r) => r.idea.id)).toEqual(['neuve', 'proche'])
    const proche = ranked[1]!
    expect(proche.novelty).toBeLessThan(0.5)
    expect(proche.reasons.join(' ')).toMatch(/proche de « Une ville où chaque mensonge/)
    expect(ranked[0]!.reasons.join(' ')).toMatch(/Aucun sujet proche/)
  })

  it('met à zéro un sujet exclu et le dit', () => {
    const settings = ChannelSettingsSchema.parse({ excludedTopics: ['politique'], tone: 'léger' })
    const [r] = rankIdeas([idea('a', 'La politique des chats de gouttière')], settings, [])
    expect(r!.score).toBe(0)
    expect(r!.excluded).toBe(true)
    expect(r!.reasons.join(' ')).toMatch(/sujet exclu.*politique/)
  })

  it('signale une idée en double et un profil de chaîne vide', () => {
    const [r] = rankIdeas([idea('b', 'Le ciel menteur', { alreadyCovered: true })], ChannelSettingsSchema.parse({}), [])
    expect(r!.novelty).toBe(0)
    expect(r!.reasons.join(' ')).toMatch(/identique.*déjà notée/)
    expect(r!.reasons.join(' ')).toMatch(/Adéquation non évaluée/)
  })

  it('n’utilise pas l’idée elle-même comme sujet déjà traité', () => {
    const [r] = rankIdeas([idea('c', 'Le phare', { status: 'done' })], ChannelSettingsSchema.parse({}), [{ text: 'Le phare', ideaId: 'c' }])
    expect(r!.novelty).toBe(1)
  })
})
