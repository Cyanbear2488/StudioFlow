import { describe, expect, it } from 'vitest'
import { MAX_AUTO_CORRECTIONS, decideCorrection } from '../../src/main/production/corrections'

describe('corrections automatiques bornées', () => {
  it('réduit le texte deux fois puis demande une décision', () => {
    let state = { autoCorrections: 0, fontScale: 1 }
    const seen: number[] = []
    for (let i = 0; i < MAX_AUTO_CORRECTIONS; i++) {
      const d = decideCorrection(state, ['Texte coupé'])
      if (d.kind !== 'retry') throw new Error('retry attendu')
      expect(d.redo).toEqual(['scenes', 'render', 'check'])
      state = d.next
      seen.push(state.fontScale)
    }
    expect(seen).toEqual([0.85, 0.72])
    expect(decideCorrection(state, ['Texte coupé'])).toMatchObject({ kind: 'ask_user' })
  })
  it('ne corrige jamais seul un défaut technique', () => {
    expect(decideCorrection({ autoCorrections: 0, fontScale: 1 }, ['Décodage complet', 'Texte coupé']).kind).toBe('ask_user')
    expect(decideCorrection({ autoCorrections: 0, fontScale: 1 }, []).kind).toBe('none')
  })
})
