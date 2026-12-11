/** Mémoire éditoriale d'une chaîne (calculée à partir des données locales réelles). */
export interface EditorialMemory {
  /** Derniers sujets et hooks : à ne pas répéter. */
  recent: { title: string; hook: string }[]
  /** Hooks des vidéos qui ont le mieux retenu (mesures réelles). */
  winners: { title: string; hook: string; retention: number; niche: string | null; skill: string | null }[]
  /** Hooks des vidéos qui ont le moins retenu. */
  losers: { title: string; hook: string; retention: number }[]
  /** Reproches les plus fréquents du critique sur cette chaîne. */
  recurringIssues: { issue: string; count: number }[]
  measured: number
  /** Comparaisons mesurées (rétention moyenne par niche, Skill, scripteur, famille de hook). Groupes de 2 vidéos mesurées ou plus. */
  report: PerformanceGroup[]
}

export interface PerformanceGroup {
  dimension: 'niche' | 'skill' | 'scripteur' | 'hook'
  value: string
  videos: number
  retention: number
}

/** Famille de hook déduite de la première phrase (règles simples, sans appel payant). */
export function hookFamily(hook: string): string {
  const h = hook.toLowerCase()
  if (/\?\s*$/.test(h) || /^(pourquoi|comment|et si|savais|tu sais)/.test(h)) return 'question'
  if (/\d/.test(h)) return 'chiffre'
  if (/^(ne |n'|n’|arrête|jamais|stop)/.test(h)) return 'interdit'
  if (/^(imagine|ce jour|il était|en \d{4}|cette nuit)/.test(h)) return 'scène'
  return 'affirmation'
}
