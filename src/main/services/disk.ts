import { statfsSync } from 'node:fs'
import { AppError } from '@shared/result'

/** Espace minimal avant voix, scènes, montage et export : un MP4 de 60 s fait environ 40 Mo, plus temporaires et marge. */
export const MIN_FREE_BYTES = 1024 ** 3

export type StatFs = (path: string) => { bavail: number | bigint; bsize: number | bigint }

export function freeBytes(dir: string, statfs: StatFs = statfsSync): number {
  const s = statfs(dir)
  return Number(s.bavail) * Number(s.bsize)
}

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1).replace('.', ',')} Go`

/** Refuse de démarrer une étape lourde quand le disque est presque plein, plutôt que d'échouer au milieu. */
export function ensureFreeSpace(dir: string, min = MIN_FREE_BYTES, statfs: StatFs = statfsSync): void {
  let free: number
  try {
    free = freeBytes(dir, statfs)
  } catch {
    return // mesure impossible (lecteur réseau) : l'erreur ENOSPC éventuelle sera traduite plus loin
  }
  if (free < min)
    throw new AppError({
      code: 'disk.low',
      message: `Espace disque insuffisant : ${gb(free)} libres, ${gb(min)} nécessaires.`,
      kept: 'Les étapes terminées et leurs fichiers sont conservés ; rien n’a été lancé.',
      action: 'Libère de la place sur ce disque (ou choisis un autre dossier de données dans Réglages), puis clique sur Reprendre.'
    })
}

/** Traduit une écriture refusée faute de place en message utile. */
export function diskFullError(error: unknown): AppError | null {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code !== 'ENOSPC' && code !== 'EDQUOT') return null
  return new AppError({
    code: 'disk.full',
    message: 'Le disque est plein : l’écriture d’un fichier a échoué.',
    kept: 'Les étapes déjà terminées sont conservées ; le fichier incomplet n’a pas été validé.',
    action: 'Libère de la place sur le disque des données, puis clique sur Reprendre.'
  })
}
