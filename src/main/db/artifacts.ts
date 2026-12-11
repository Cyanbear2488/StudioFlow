import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import type { StepId } from '@shared/production'
import type { Db } from './database'

export function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(path)
      .on('data', (d) => hash.update(d))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

export function hashInputs(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export class ArtifactRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  async add(videoId: string, step: StepId, path: string, inputsHash: string): Promise<string> {
    const sha = await sha256File(path)
    this.db
      .prepare('INSERT INTO artifacts (id, video_id, step, path, sha256, inputs_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), videoId, step, path, sha, inputsHash, this.now().toISOString())
    return sha
  }

  /**
   * Cherche un résultat identique déjà produit dans la même chaîne (mêmes entrées),
   * dont le fichier existe encore et n'a pas été altéré.
   */
  async findReusable(channelId: string, step: StepId, inputsHash: string): Promise<{ path: string; sha256: string } | null> {
    const rows = this.db
      .prepare(
        `SELECT a.path, a.sha256 FROM artifacts a JOIN videos v ON v.id = a.video_id
         WHERE v.channel_id = ? AND a.step = ? AND a.inputs_hash = ? ORDER BY a.created_at DESC`
      )
      .all(channelId, step, inputsHash) as unknown as { path: string; sha256: string }[]
    for (const r of rows) {
      if (existsSync(r.path) && (await sha256File(r.path)) === r.sha256) return r
    }
    return null
  }
}
