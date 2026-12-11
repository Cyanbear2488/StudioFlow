import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appendJournal, journalPath, readJournal } from '../../src/main/production/journal'
import { tempDir } from './helpers'

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
})

describe('journal des agents', () => {
  it('ajoute des lignes, ignore une ligne tronquée et refuse une entrée invalide', () => {
    const t = tempDir()
    cleanup = t.cleanup
    const dir = join(t.dir, 'vidéo v1')
    expect(readJournal(dir)).toEqual([])
    appendJournal(dir, { at: '2026-12-11T10:00:00.000Z', role: 'producer', step: 'voice', kind: 'deliverable', summary: 'Narration synthétisée (16.8 s).', files: ['voix.mp3'], knownCost: { provider: 'elevenlabs', units: 227, unit: 'caractères' }, reused: false })
    appendFileSync(journalPath(dir), '{"at":"2026-12-11T10:01', 'utf8') // arrêt brutal en pleine écriture
    appendFileSync(journalPath(dir), '\n', 'utf8')
    appendJournal(dir, { at: '2026-12-11T10:02:00.000Z', role: 'reviewer', step: 'check', kind: 'correction', summary: 'Texte coupé → correction 1/2', files: [], knownCost: null, reused: false })
    const entries = readJournal(dir)
    expect(entries.map((e) => [e.role, e.kind])).toEqual([
      ['producer', 'deliverable'],
      ['reviewer', 'correction']
    ])
    expect(entries[0]!.knownCost?.units).toBe(227)
    expect(() => appendJournal(dir, { role: 'inconnu' } as never)).toThrow()
    expect(readFileSync(journalPath(dir), 'utf8')).not.toMatch(/xi-api-key|sk_/)
  })
})
