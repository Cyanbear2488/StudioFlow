import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { analyzeSkill } from '../../src/main/skills/analyze'
import { SkillProfileSchema } from '../../src/shared/skillProfile'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.forEach((c) => c())
  cleanups = []
})

function skill(files: Record<string, string>): string {
  const t = tempDir()
  cleanups.push(t.cleanup)
  for (const [f, c] of Object.entries(files)) {
    mkdirSync(join(t.dir, f, '..'), { recursive: true })
    writeFileSync(join(t.dir, f), c, 'utf8')
  }
  return t.dir
}

describe('analyse des capacités d’un Skill (lecture seule)', () => {
  it('Skill Remotion à voix propre, anglais, 2K, Python : conflits nommés avec solution, profil proposé valide', () => {
    const dir = skill({
      'SKILL.md': '---\nname: dessin-anime\n---\nWrite the story in English only. Generate the voice with ElevenLabs to voice.wav and words.json. Render 1440x2560 with Remotion and three.js, then mix music with python.',
      'templates/bridge/story.ts': 'export {}',
      'templates/audio/mix.py': 'print(1)'
    })
    const a = analyzeSkill(dir, null)
    expect(a.name).toBe('dessin-anime')
    expect(a.tech).toMatchObject({ remotion: true, three: true, python: true, bash: false })
    expect(a.produces).toMatchObject({ ownVoice: true, englishOnly: true, music: true, resolution: '1440x2560' })
    expect(a.conflicts.map((c) => c.problem).join(' | ')).toMatch(/propre voix.*anglais.*1440x2560.*Python/)
    expect(a.profileOrigin).toBe('generique')
    expect(SkillProfileSchema.parse(a.proposed).skill).toBe('dessin-anime')
    expect(a.proposed.overrides).toContain('Langue de la chaîne au lieu de l’anglais imposé par le Skill.')
    expect(a.proposed.output.audio).toBe('incluse')
    expect(a.proposed.allowedTools).toContain('Bash(python:*)')
  })

  it('Skill simple : aucun conflit, profil générique', () => {
    const a = analyzeSkill(skill({ 'SKILL.md': '---\nname: simple\n---\nDraw a vertical page.' }), null)
    expect(a.conflicts).toEqual([])
    expect(a.proposed.overrides).toEqual([])
  })
})
