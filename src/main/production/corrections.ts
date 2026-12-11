import type { StepId } from '@shared/production'

/** Plafond par défaut des corrections automatiques (AGENTS.md). */
export const MAX_AUTO_CORRECTIONS = 2
const SCALES = [1, 0.85, 0.72]

export interface CorrectionState {
  autoCorrections: number
  fontScale: number
  /** Défaut constaté, transmis au rédacteur de la page suivante. */
  lastIssue?: string | null
}

/** Défauts corrigeables sans coût ni décision : refaire la page de scène. */
const CORRECTABLE = new Set(['Texte coupé', 'Page de scène'])

export type CorrectionDecision =
  | { kind: 'retry'; next: CorrectionState; redo: StepId[]; note: string }
  | { kind: 'ask_user'; note: string }
  | { kind: 'none' }

/**
 * Décide d'une correction automatique bornée après un contrôle bloquant.
 * Seul le texte coupé se corrige sans coût (réduction du texte) ; tout autre défaut demande une décision.
 */
export function decideCorrection(state: CorrectionState, failedChecks: string[], issue: string | null = null): CorrectionDecision {
  if (failedChecks.length === 0) return { kind: 'none' }
  if (!failedChecks.every((c) => CORRECTABLE.has(c))) return { kind: 'ask_user', note: 'Défaut technique : aucune correction automatique, décision requise.' }
  if (state.autoCorrections >= MAX_AUTO_CORRECTIONS)
    return {
      kind: 'ask_user',
      note: `Plafond de ${MAX_AUTO_CORRECTIONS} corrections automatiques atteint : raccourcis la phrase trop longue ou choisis un autre style, puis crée une nouvelle version.`
    }
  const n = state.autoCorrections + 1
  const overflow = failedChecks.includes('Texte coupé')
  const fontScale = overflow ? (SCALES[n] ?? SCALES.at(-1)!) : state.fontScale
  return {
    kind: 'retry',
    next: { autoCorrections: n, fontScale, lastIssue: issue },
    redo: ['scenes', 'render', 'check'],
    note: overflow
      ? `Correction automatique ${n}/${MAX_AUTO_CORRECTIONS} : texte réduit à ${Math.round(fontScale * 100)} %.`
      : `Correction automatique ${n}/${MAX_AUTO_CORRECTIONS} : page de scène réécrite.`
  }
}
