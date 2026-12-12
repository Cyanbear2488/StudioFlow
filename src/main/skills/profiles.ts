import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SkillProfileSchema, type SkillProfile } from '@shared/skillProfile'
import generique from './profiles/generique.json'
import cartoon from './profiles/cartoon-3d-short.json'

/** Profils livrés (données, pas de code par Skill). */
export const BUILTIN_PROFILES: SkillProfile[] = [generique, cartoon].map((p) => SkillProfileSchema.parse(p))

export interface ProfileChoice {
  profile: SkillProfile
  origin: 'personnel' | 'livre' | 'generique'
  file: string | null
}

/** Nom du Skill lu dans l'en-tête de SKILL.md (name: …). */
export function skillName(skillDir: string): string | null {
  const md = join(skillDir, 'SKILL.md')
  if (!existsSync(md)) return null
  return /^name:\s*(.+?)\s*$/m.exec(readFileSync(md, 'utf8'))?.[1] ?? null
}

/**
 * Profil d'un Skill : personnel (<données>/skills/profils/*.json) > livré > générique.
 * Un profil personnel invalide est signalé, jamais ignoré en silence.
 */
export function profileFor(skillDir: string, userDir: string | null): ProfileChoice {
  const name = skillName(skillDir)
  if (userDir && existsSync(userDir)) {
    for (const f of readdirSync(userDir).filter((x) => x.endsWith('.json')).sort()) {
      const file = join(userDir, f)
      const raw = JSON.parse(readFileSync(file, 'utf8')) as { skill?: unknown }
      if (raw.skill !== name) continue
      const parsed = SkillProfileSchema.safeParse(raw)
      if (!parsed.success) throw new Error(`Profil personnel invalide (${file}) : ${parsed.error.issues[0]?.message ?? 'format'}`)
      return { profile: parsed.data, origin: 'personnel', file }
    }
  }
  const builtin = BUILTIN_PROFILES.find((p) => p.skill === name)
  if (builtin) return { profile: builtin, origin: 'livre', file: null }
  return { profile: BUILTIN_PROFILES[0]!, origin: 'generique', file: null }
}
