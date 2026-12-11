import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { toolVersion, verifyVideo } from '../../src/main/adapters/ffmpeg'
import { run } from '../../src/main/process/run'
import { tempDir } from './helpers'

// Outil local gratuit : test réel si FFmpeg est installé, ignoré sinon.
const available = (await toolVersion('ffmpeg')).found
const t = tempDir()
afterAll(() => t.cleanup())

describe.skipIf(!available)('contrôle vidéo FFmpeg (outil local)', () => {
  it('valide une vidéo verticale saine dans un chemin avec espaces et accents', async () => {
    const file = join(t.dir, 'vidéo saine.mp4')
    const r = await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file])
    expect(r.code).toBe(0)
    const { checks } = await verifyVideo(file, { width: 1080, height: 1920, durationS: 2, expectAudio: false })
    expect(checks.every((c) => c.passed)).toBe(true)
  })

  it('détecte un écran noir prolongé et un mauvais format', async () => {
    const file = join(t.dir, 'noir.mp4')
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:size=720x1280:rate=30:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file])
    const { checks } = await verifyVideo(file, { width: 1080, height: 1920, durationS: 3, expectAudio: false })
    expect(checks.find((c) => c.label === 'Format vertical')?.passed).toBe(false)
    expect(checks.find((c) => c.label === 'Écran noir prolongé')?.passed).toBe(false)
  })

  it('détecte un fichier corrompu (tronqué)', async () => {
    const good = join(t.dir, 'source.mp4')
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', good])
    const { readFileSync, writeFileSync } = await import('node:fs')
    const bytes = readFileSync(good)
    const broken = join(t.dir, 'tronqué.mp4')
    writeFileSync(broken, bytes.subarray(0, Math.floor(bytes.length / 2)))
    const { checks } = await verifyVideo(broken, { width: 1080, height: 1920, durationS: 3, expectAudio: false })
    expect(checks.some((c) => !c.passed)).toBe(true)
  })
})
