import { describe, expect, it } from 'vitest'
import { assertRetryAllowed } from '../../src/main/production/service'
import { ElevenLabsClient } from '../../src/main/production/voice'
import { AppError } from '../../src/shared/result'

const req = (signal = new AbortController().signal) => ({ sentences: ['Bonjour.'], voiceId: 'voix', modelId: null, language: 'fr', outFile: 'inutile.mp3', signal })
const failing = (code: string) =>
  (async () => {
    throw Object.assign(new TypeError('fetch failed'), { cause: { code } })
  }) as unknown as typeof fetch

const codeOf = async (p: Promise<unknown>) => {
  try {
    await p
    return 'aucune erreur'
  } catch (e) {
    return e instanceof AppError ? e.info.code : (e as Error).name
  }
}

describe('hors ligne et réponse incertaine (doublures réseau, aucun appel réel)', () => {
  it('hors ligne : la requête n’est pas partie, rien facturé, reprise libre', async () => {
    const client = new ElevenLabsClient(() => 'cle-de-test-123', failing('ENOTFOUND'))
    expect(await codeOf(client.synthesize(req()))).toBe('voice.offline')
    expect(await codeOf(client.voices())).toBe('voice.offline')
    expect(() => assertRetryAllowed({ error: { message: '', kept: '', action: '', code: 'voice.offline' } })).not.toThrow()
  })

  it('coupure après envoi d’une synthèse : issue incertaine, reprise refusée sans confirmation', async () => {
    const client = new ElevenLabsClient(() => 'cle-de-test-123', failing('ECONNRESET'))
    expect(await codeOf(client.synthesize(req()))).toBe('voice.uncertain')
    // Un appel gratuit coupé n'est pas « incertain » : rien n'est facturé.
    expect(await codeOf(client.quota())).toBe('voice.network')
    const detail = { error: { message: '', kept: '', action: '', code: 'voice.uncertain' } }
    expect(() => assertRetryAllowed(detail)).toThrow(/peut-être été facturée/)
    expect(() => assertRetryAllowed(detail, true)).not.toThrow()
  })

  it('délai dépassé pendant la synthèse : incertain ; annulation par le propriétaire : simple annulation', async () => {
    const hanging = ((_url: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason ?? new Error('abort'))))) as unknown as typeof fetch
    expect(await codeOf(new ElevenLabsClient(() => 'cle-de-test-123', hanging, undefined, 30).synthesize(req()))).toBe('voice.uncertain')
    const owner = new AbortController()
    const p = new ElevenLabsClient(() => 'cle-de-test-123', hanging, undefined, 60_000).synthesize(req(owner.signal))
    owner.abort()
    expect(await codeOf(p)).toBe('AbortError')
  })
})
