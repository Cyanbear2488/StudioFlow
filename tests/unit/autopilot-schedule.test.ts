import { describe, expect, it } from 'vitest'
import { AutopilotSettingsSchema, nextSlots, slotsBetween, zonedToUtc } from '../../src/shared/autopilot'

const PARIS = 'Europe/Paris'
const iso = (ms: number) => new Date(ms).toISOString()
const settings = (patch: object = {}) => AutopilotSettingsSchema.parse(patch)

describe('créneaux de l’Autopilot dans le fuseau de la chaîne', () => {
  it('convertit l’heure locale en UTC, hiver comme été', () => {
    expect(iso(zonedToUtc(2026, 12, 11, 18, 0, PARIS))).toBe('2026-12-11T17:00:00.000Z')
    expect(iso(zonedToUtc(2026, 7, 1, 18, 0, PARIS))).toBe('2026-07-01T16:00:00.000Z')
  })

  it('passage à l’heure d’été : 02:30 n’existe pas, le créneau est décalé après le saut, une seule fois', () => {
    const s = settings({ times: ['02:30'] })
    const slots = slotsBetween(s, PARIS, Date.parse('2026-03-28T12:00:00Z'), Date.parse('2026-03-30T12:00:00Z'))
    expect(slots.map((x) => x.local)).toEqual(['2026-03-29 02:30', '2026-03-30 02:30'])
    expect(iso(slots[0]!.at)).toBe('2026-03-29T01:30:00.000Z') // 03:30 heure d'été
  })

  it('passage à l’heure d’hiver : 02:30 existe deux fois mais ne produit qu’un créneau', () => {
    const s = settings({ times: ['02:30'] })
    const slots = slotsBetween(s, PARIS, Date.parse('2026-10-24T12:00:00Z'), Date.parse('2026-10-25T12:00:00Z'))
    expect(slots.map((x) => x.local)).toEqual(['2026-10-25 02:30'])
  })

  it('jours ouvrés et hebdomadaire', () => {
    // Du lundi 7 au dimanche 13 décembre 2026.
    const from = Date.parse('2026-12-06T23:00:00Z')
    const to = Date.parse('2026-12-13T22:59:00Z')
    expect(slotsBetween(settings({ cadence: 'weekdays' }), PARIS, from, to).map((x) => x.local.slice(0, 10))).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11'
    ])
    expect(slotsBetween(settings({ cadence: 'weekly', weekday: 5, times: ['09:00', '18:00'] }), PARIS, from, to).map((x) => x.local)).toEqual(['2026-12-11 09:00', '2026-12-11 18:00'])
  })

  it('bornes : ]from, to] et prochains créneaux triés', () => {
    const at18 = Date.parse('2026-12-11T17:00:00Z')
    expect(slotsBetween(settings(), PARIS, at18, at18 + 1)).toEqual([])
    expect(slotsBetween(settings(), PARIS, at18 - 1, at18)).toHaveLength(1)
    expect(nextSlots(settings({ times: ['18:00', '08:00'] }), PARIS, at18, 3).map((x) => x.local)).toEqual(['2026-12-12 08:00', '2026-12-12 18:00', '2026-12-13 08:00'])
  })

  it('refuse une heure mal formée', () => {
    expect(() => settings({ times: ['25:00'] })).toThrow()
    expect(() => settings({ times: [] })).toThrow()
  })
})
