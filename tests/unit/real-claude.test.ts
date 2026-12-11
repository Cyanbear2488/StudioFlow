import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeStatus, writeScriptHeadless } from '../../src/main/adapters/claude'
import { tempDir } from './helpers'

// Service réel (Claude Code connecté, forfait du propriétaire) : désactivé par défaut.
// STUDIOFLOW_REAL_CLAUDE=1 et STUDIOFLOW_SKILL_DIR=<dossier d'un Skill> pour l'activer.
describe.skipIf(process.env.STUDIOFLOW_REAL_CLAUDE !== '1')('Claude Code réel, mode sans surveillance', () => {
  it('écrit le texte du scénario principal en lisant le guide de style du Skill', async () => {
    const status = await claudeStatus()
    expect(status.loggedIn).toBe(true)
    const t = tempDir()
    const skillDir = process.env.STUDIOFLOW_SKILL_DIR ?? null
    const started = Date.now()
    const r = await writeScriptHeadless(join(t.dir, 'demande'), {
      channelName: 'Histoires du soir',
      language: 'fr',
      tone: 'doux, mystérieux',
      audience: 'adultes',
      rules: '',
      excludedTopics: [],
      idea: 'Une ville où chaque mensonge change la couleur du ciel',
      targetSeconds: 40,
      skill: skillDir ? { name: 'lemo-opuscar', dir: skillDir, guide: null, style: join(skillDir, 'styles', 'woodcut', 'STYLE.md') } : null
    })
    console.log(JSON.stringify({ ms: Date.now() - started, ...r }))
    if (process.env.STUDIOFLOW_SAVE_SCRIPT) writeFileSync(process.env.STUDIOFLOW_SAVE_SCRIPT, JSON.stringify(r, null, 2), 'utf8')
    expect(r.sentences.length).toBeGreaterThan(2)
    t.cleanup()
  }, 600_000)

  it('applique « Raccourcis la première phrase » sans toucher aux autres', async () => {
    const t = tempDir()
    const sentences = ['Dans la ville de Lumen, personne ne se méfie des mots, parce que le ciel ne ment jamais.', 'Chaque mensonge le teinte d’une couleur nouvelle.', 'Ce matin, il est devenu violet.']
    const r = await writeScriptHeadless(join(t.dir, 'revision'), {
      channelName: 'Histoires du soir',
      language: 'fr',
      tone: 'doux',
      audience: 'adultes',
      rules: '',
      excludedTopics: [],
      idea: 'Le ciel des menteurs',
      targetSeconds: 45,
      skill: null,
      revision: { instruction: 'Raccourcis la première phrase', title: 'Le ciel des menteurs', sentences }
    })
    console.log(JSON.stringify(r))
    expect(r.sentences).toHaveLength(3)
    expect(r.sentences[0]!.length).toBeLessThan(sentences[0]!.length)
    expect(r.sentences.slice(1)).toEqual(sentences.slice(1))
    t.cleanup()
  }, 600_000)
})
