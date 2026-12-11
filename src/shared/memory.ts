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
}
