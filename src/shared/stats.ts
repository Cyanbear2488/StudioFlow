/** Statistiques de production locales. Aucune mesure d'audience n'est disponible sans plateforme connectée. */
export interface ChannelStats {
  channelId: string
  computedAt: string
  videos: number
  byStatus: Record<string, number>
  byStyle: { style: string; total: number; ready: number }[]
  byVoice: { silent: number; elevenlabs: number }
  elevenlabsCharacters: { total: number; thisMonth: number }
  firstVideoAt: string | null
  lastVideoAt: string | null
}

/** Mesures d'audience prévues par le PRD : toutes indisponibles tant qu'aucun compte n'est connecté. */
export const AUDIENCE_METRICS = ['Vues', 'Rétention', 'Résultats par style (audience)', 'Meilleurs horaires', 'Recommandations de stratégie'] as const
