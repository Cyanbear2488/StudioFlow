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
  /** Comparaisons mesurées (rétention par niche, Skill, scripteur ; restés à 3 s par famille de hook). Vidéos de 100 vues ou plus, groupes de 3 vidéos ou plus. */
  report: PerformanceGroup[]
  /** Vidéos mesurées mais pas encore jugeables (moins de 100 vues ou vues non relevées). */
  tooEarly: number
}

export interface PerformanceGroup {
  dimension: 'niche' | 'skill' | 'scripteur' | 'hook'
  value: string
  videos: number
  /** Moyenne de la mesure : temps regardé (%) pour niche/Skill/scripteur, restés à 3 s (%) pour les hooks. */
  retention: number
  metric: 'retention' | 'ouverture'
}

/** Famille de hook déduite de la première phrase (règles simples, sans appel payant). */
export function hookFamily(hook: string): string {
  const h = hook.toLowerCase()
  if (/^(dans ce monde|dans un monde|ici, |chez eux)/.test(h)) return 'règle du monde'
  if (/^(ce qui arrive à ton|ce qui t’arrive|ce qui t'arrive|ton corps|si tu )/.test(h)) return 'miroir'
  if (/\?\s*$/.test(h) || /^(pourquoi|comment|et si|savais|tu sais|que se passerait)/.test(h)) return 'question'
  if (/\d/.test(h)) return 'chiffre'
  if (/^(ne |n'|n’|arrête|jamais|stop)/.test(h)) return 'interdit'
  if (/^(imagine|ce jour|il était|en \d{4}|cette nuit)/.test(h)) return 'scène'
  return 'affirmation'
}
