import type { MediaCheck } from '@shared/contracts'
import type { ReviewSummary } from '@shared/writers'
import { FFMPEG } from '../adapters/ffmpeg'
import { run } from '../process/run'
import { RECIPE } from '@shared/recipe'

/**
 * Contrôle qualité intelligent (conseils, non bloquants) : rythme des plans, images figées,
 * niveau sonore et silences, verdict narratif du critique. Mesures FFmpeg réelles ; un filtre absent
 * (FFmpeg allégé) est signalé « non mesuré », jamais deviné.
 */

export interface QaOptions {
  durationS: number
  /** Un plan toutes les N secondes visé par le scripteur (1,5 s par défaut). */
  shotSeconds: number
  hasAudio: boolean
  review: ReviewSummary | null
  runner?: typeof run
}

const count = (text: string, needle: string) => text.split(needle).length - 1

export function parseLoudness(stderr: string): { lufs: number | null; truePeak: number | null } {
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'))
  const lufs = /I:\s*(-?\d+(\.\d+)?)\s*LUFS/.exec(summary)
  const peak = /Peak:\s*(-?\d+(\.\d+)?)\s*dBFS/.exec(summary)
  return { lufs: lufs ? Number(lufs[1]) : null, truePeak: peak ? Number(peak[1]) : null }
}

export async function qualityChecks(file: string, o: QaOptions): Promise<MediaCheck[]> {
  const exec = o.runner ?? run
  const ff = (vf: string[], extra: string[] = []) => exec(FFMPEG, ['-hide_banner', '-nostats', '-i', file, ...vf, ...extra, '-f', 'null', '-'], { timeoutMs: 300_000 })
  const missing = (stderr: string) => /No such filter|Filter not found/i.test(stderr)
  const checks: MediaCheck[] = []

  // Rythme : changements de plan détectés (seuil de scène 0,3).
  const cuts = await ff(['-vf', "select='gt(scene,0.3)',showinfo", '-an'])
  if (missing(cuts.stderr)) checks.push({ label: 'Rythme des plans', passed: true, advisory: true, detail: 'Non mesuré : FFmpeg complet requis.' })
  else {
    const n = count(cuts.stderr, 'pts_time:')
    const avg = o.durationS / (n + 1)
    // Repère : une nouvelle image environ toutes les 2 s ; on tolère 1,5 fois le pas visé.
    const target = Math.min(o.shotSeconds, RECIPE.imageEverySeconds)
    const ok = avg <= target * 1.5
    checks.push({ label: 'Rythme des plans', passed: ok, advisory: true, detail: `${n} changement(s) de plan, un toutes les ${avg.toFixed(1)} s en moyenne (visé : ${target} s environ).${ok ? '' : ' Rythme lent pour un short : risque de décrochage.'}` })
  }

  const still = String(RECIPE.maxStillSeconds)
  const freeze = await ff(['-vf', `freezedetect=n=-60dB:d=${still}`, '-an'])
  const stillLabel = still.replace('.', ',')
  if (missing(freeze.stderr)) checks.push({ label: 'Image figée', passed: true, advisory: true, detail: 'Non mesuré : FFmpeg complet requis.' })
  else {
    const n = count(freeze.stderr, 'freeze_start')
    checks.push({ label: 'Image figée', passed: n === 0, advisory: true, detail: n === 0 ? `Rien d’immobile plus de ${stillLabel} s.` : `${n} passage(s) immobile(s) de plus de ${stillLabel} s : une image figée passe pour un bug.` })
  }

  // Ouverture : la première seconde ne doit pas être noire (52 % de départs mesurés par l'auteur du guide sur un écran noir).
  const open = await exec(FFMPEG, ['-hide_banner', '-nostats', '-t', '1', '-i', file, '-vf', 'blackdetect=d=0.2:pix_th=0.10', '-an', '-f', 'null', '-'], { timeoutMs: 60_000 })
  if (missing(open.stderr)) checks.push({ label: 'Ouverture', passed: true, advisory: true, detail: 'Non mesuré : FFmpeg complet requis.' })
  else {
    const black = /black_start:0(\.[0-4]\d*)?\s/.test(`${open.stderr}\n`)
    checks.push({ label: 'Ouverture', passed: !black, advisory: true, detail: black ? 'La vidéo s’ouvre sur du noir : le personnage doit être là dès la première image.' : 'Image dès la première seconde (vérifie à l’œil que le personnage est là).' })
  }

  if (o.hasAudio) {
    const loud = await ff(['-vn', '-af', 'ebur128=peak=true'])
    if (missing(loud.stderr)) checks.push({ label: 'Niveau sonore', passed: true, advisory: true, detail: 'Non mesuré : FFmpeg complet requis.' })
    else {
      const { lufs, truePeak } = parseLoudness(loud.stderr)
      const ok = lufs !== null && lufs >= -17 && lufs <= -11 && (truePeak === null || truePeak <= -0.5)
      checks.push({ label: 'Niveau sonore', passed: ok, advisory: true, detail: lufs === null ? 'Mesure illisible.' : `${lufs.toFixed(1)} LUFS, crête ${truePeak?.toFixed(1) ?? '?'} dBFS (visé : −14 LUFS ±3, crête ≤ −1).${ok ? '' : ' Écart avec le niveau des plateformes.'}` })
    }
    const silence = await ff(['-vn', '-af', 'silencedetect=n=-45dB:d=1.2'])
    if (!missing(silence.stderr)) {
      const n = count(silence.stderr, 'silence_start')
      checks.push({ label: 'Silences', passed: n === 0, advisory: true, detail: n === 0 ? 'Aucun blanc de plus de 1,2 s.' : `${n} blanc(s) de plus de 1,2 s : le spectateur peut balayer.` })
    }
  }

  if (o.review) checks.push({ label: 'Narration (critique)', passed: o.review.approved, advisory: true, detail: `${o.review.approved ? 'Script validé' : 'Script lancé malgré l’avis du critique'} · ${o.review.mean}/10.` })
  return checks
}
