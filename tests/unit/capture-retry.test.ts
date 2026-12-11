import { describe, expect, it } from 'vitest'
import { captureWithRetry } from '../../src/main/render/retry'

describe('capture d’image : erreurs GPU passagères', () => {
  it('réessaie une erreur de composition puis réussit', async () => {
    let n = 0
    const r = await captureWithRetry(async () => {
      if (++n < 3) throw new Error('UnknownVizError')
      return 'image'
    }, 3, 1)
    expect(r).toBe('image')
    expect(n).toBe(3)
  })
  it('ne masque ni une autre erreur ni un échec persistant', async () => {
    await expect(captureWithRetry(async () => { throw new Error('page détruite') }, 3, 1)).rejects.toThrow('page détruite')
    let n = 0
    await expect(captureWithRetry(async () => { n++; throw new Error('UnknownVizError') }, 3, 1)).rejects.toThrow('UnknownVizError')
    expect(n).toBe(3)
  })
})
