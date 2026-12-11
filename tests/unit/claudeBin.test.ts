import { describe, expect, it } from 'vitest'
import { claudeBin } from '../../src/main/adapters/claudeBin'

describe('chemin de Claude Code', () => {
  const has = (...files: string[]) => (p: string) => files.includes(p)
  it('Linux et macOS : « claude » du PATH', () => {
    expect(claudeBin({}, 'linux', () => false)).toBe('claude')
  })
  it('Windows : le claude.exe du paquet npm global, jamais le raccourci .cmd', () => {
    const env = { Path: 'C:\\Windows;C:\\Users\\s\\AppData\\Roaming\\npm', APPDATA: 'C:\\Users\\s\\AppData\\Roaming', USERPROFILE: 'C:\\Users\\s' }
    const exe = 'C:\\Users\\s\\AppData\\Roaming\\npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'
    const r = claudeBin(env, 'win32', (p) => p.replace(/\\/g, '/') === exe.replace(/\\/g, '/'))
    expect(r.replace(/\\/g, '/')).toBe(exe.replace(/\\/g, '/'))
  })
  it('Windows : installation officielle dans .local\\bin, puis variable forcée en priorité', () => {
    const env = { Path: 'C:\\Windows', USERPROFILE: 'C:\\Users\\s' }
    const native = (p: string) => p.replace(/\\/g, '/').endsWith('/Users/s/.local/bin/claude.exe')
    expect(claudeBin(env, 'win32', native).replace(/\\/g, '/')).toMatch(/\.local\/bin\/claude\.exe$/)
    expect(claudeBin({ ...env, STUDIOFLOW_CLAUDE: 'D:\\outils\\claude.exe' }, 'win32', has('D:\\outils\\claude.exe'))).toBe('D:\\outils\\claude.exe')
  })
})

describe('lecture tolérante des réponses de Claude', () => {
  it('coupe les textes et listes trop longs, enveloppe un élément seul, ne fabrique rien', async () => {
    const { z } = await import('zod')
    const { parseLenient } = await import('../../src/main/adapters/claude')
    const schema = z.object({ ideas: z.array(z.object({ topic: z.string().max(20), why: z.string().max(10) })).max(3), tags: z.array(z.string()) })
    const r = parseLenient(schema, { ideas: [1, 2, 3, 4].map((i) => ({ topic: `Sujet ${i}`, why: 'parce que '.repeat(5) })), tags: 'seul' })
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.ideas).toHaveLength(3)
      expect(r.data.ideas[0]!.why.length).toBeLessThanOrEqual(10)
      expect(r.data.tags).toEqual(['seul'])
    }
    expect(parseLenient(schema, { ideas: [{ topic: 'x' }], tags: [] }).success).toBe(false)
  })
})
