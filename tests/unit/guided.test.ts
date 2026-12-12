import { it, expect, vi } from 'vitest'
import { join } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
import { tempDir } from './helpers'
import { run } from '../../src/main/process/run'
import { runStep, type StepContext } from '../../src/main/production/steps'
vi.mock('../../src/main/render/offscreen', () => ({ renderPage: vi.fn() }))

it('refuse la substitution et reprend sur un vrai MP4 externe sans relancer la voix', async () => {
  const t = tempDir()
  try {
    const ctx = {
      dir: { base: t.dir, sources: t.dir, renders: t.dir, temp: t.dir, exports: join(t.dir, 'export') },
      video: { title: 'Essai', script: ['Essai'], version: 1, settings: { skillId: 'test', fps: 30 } }, snapshot: { channel: { name: 'Test' } },
      signal: new AbortController().signal, videos: { setOutputs: vi.fn() }, progress: vi.fn()
    } as unknown as StepContext
    const timeline = { duration: 2, segments: [{ index: 0, text: 'Essai', start: 0, end: 2 }] }
    writeFileSync(join(t.dir, 'voice.json'), JSON.stringify({ timeline, audioFile: null }))
    await expect(runStep('scenes', ctx)).rejects.toMatchObject({ info: { code: 'skill.unavailable' } })
    ctx.video.settings.guidedRender = true
    await expect(runStep('scenes', ctx)).rejects.toMatchObject({ info: { code: 'skill.external' } })
    expect(existsSync(join(t.dir, 'rendu-skill.json'))).toBe(true)
    const r = await run('ffmpeg', ['-loglevel','error','-f','lavfi','-i','testsrc2=size=1080x1920:rate=30:duration=2','-c:v','libx264',join(t.dir,'scene-skill.mp4')])
    expect(r.code, r.stderr).toBe(0)
    for (const step of ['scenes','render','check','export'] as const) {
      expect((await runStep(step, ctx)).status).toBe('completed')
    }
    expect(existsSync(join(ctx.dir.exports,'manifeste.json'))).toBe(true)
    expect(existsSync(join(ctx.dir.exports, 'publication', 'instagram.md'))).toBe(true)
  } finally { t.cleanup() }
})
