import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AppError } from '@shared/result'
import type { ClaudeStatus } from '../adapters/claude'
import type { ResolvedSkillStyle, SceneWriter, SkillSceneAccess } from './skillScene'

export interface SkillAccessDeps {
  resolve: (skillId: string, styleId: string) => { name: string; dir: string; style: string | null } | null
  unattended: () => boolean
  status: () => Promise<ClaudeStatus>
  writer: SceneWriter
}

/**
 * Décide si le style d'un Skill peut être rendu nativement : Skill non bloqué, style documenté,
 * Claude autorisé par le propriétaire et connecté. Sinon, la raison est affichée et le style Essentiel est utilisé.
 */
export function makeSkillSceneAccess(deps: SkillAccessDeps) {
  return async (skillId: string, styleId: string): Promise<SkillSceneAccess> => {
    let resolved: ReturnType<SkillAccessDeps['resolve']>
    try {
      resolved = deps.resolve(skillId, styleId)
    } catch (error) {
      return { ok: false, reason: error instanceof AppError ? error.info.message : 'Skill introuvable.' }
    }
    if (!resolved) return { ok: false, reason: 'Skill introuvable.' }
    if (!resolved.style) return { ok: false, reason: `Le style « ${styleId} » n’a pas de guide STYLE.md.` }
    const demo = join(dirname(resolved.style), 'demo')
    return makeStyleAccess(deps)({ skillId, skillName: resolved.name, styleId, dir: resolved.dir, styleGuide: resolved.style, demoDir: existsSync(demo) ? demo : null })
  }
}

/**
 * Même décision pour un guide visuel qui ne vient pas d'un Skill (section « Style visuel » d'un scripteur) :
 * Claude autorisé par le propriétaire et connecté, sinon style Essentiel.
 */
export function makeStyleAccess(deps: Omit<SkillAccessDeps, 'resolve'>) {
  return async (style: ResolvedSkillStyle): Promise<SkillSceneAccess> => {
    if (!deps.unattended()) return { ok: false, reason: 'Le lancement automatique de Claude est désactivé (Réglages › Claude).' }
    const status = await deps.status()
    if (!status.installed || !status.loggedIn) return { ok: false, reason: 'Claude Code est absent ou non connecté.' }
    return { ok: true, style, write: deps.writer }
  }
}
