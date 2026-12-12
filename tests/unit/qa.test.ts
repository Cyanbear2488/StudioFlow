import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { parseLoudness, qualityChecks } from '../../src/main/production/qa'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.forEach((c) => c())
  cleanups = []
})

describe('contrôle qualité intelligent', () => {
  it('lit le résumé ebur128', () => {
    expect(parseLoudness('... Summary:\n  Integrated loudness:\n    I:         -14.2 LUFS\n  True peak:\n    Peak:       -1.3 dBFS')).toEqual({ lufs: -14.2, truePeak: -1.3 })
    expect(parseLoudness('rien')).toEqual({ lufs: null, truePeak: null })
  })

  const ok = spawnSync('ffmpeg', ['-hide_banner', '-filters']).stdout?.toString().includes('freezedetect')
  it.skipIf(!ok)('image fixe 6 s, son faible avec blanc : conseils levés, rien de bloquant', async () => {
    const t = tempDir()
    cleanups.push(t.cleanup)
    const f = join(t.dir, 'v.mp4')
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=320x568:r=30:d=6', '-f', 'lavfi', '-i', 'sine=f=440:d=2,volume=0.05,apad=whole_dur=6', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', f])
    const checks = await qualityChecks(f, { durationS: 6, shotSeconds: 1.5, hasAudio: true, review: { approved: false, mean: 6, rounds: 3, reasons: [], report: null } })
    const by = Object.fromEntries(checks.map((c) => [c.label, c]))
    expect(checks.every((c) => c.advisory)).toBe(true)
    expect(by['Rythme des plans']!.passed).toBe(false)
    expect(by['Image figée']!.passed).toBe(false)
    expect(by['Niveau sonore']!.passed).toBe(false)
    expect(by['Silences']!.passed).toBe(false)
    expect(by['Narration (critique)']!.detail).toMatch(/malgré l’avis du critique/)
    expect(by['Ouverture']!.passed).toBe(true)
  }, 60_000)

  it.skipIf(!ok)('ouverture sur du noir : signalée', async () => {
    const t = tempDir()
    cleanups.push(t.cleanup)
    const f = join(t.dir, 'noir.mp4')
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=320x568:r=30:d=1', '-f', 'lavfi', '-i', 'color=c=red:s=320x568:r=30:d=2', '-filter_complex', '[0][1]concat=n=2:v=1', '-c:v', 'libx264', f])
    const checks = await qualityChecks(f, { durationS: 3, shotSeconds: 1.5, hasAudio: false, review: null })
    expect(checks.find((c) => c.label === 'Ouverture')!.passed).toBe(false)
  }, 60_000)
})
