import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AgentJournalEntrySchema, type AgentJournalEntry } from '@shared/agents'

/**
 * Journal des agents d'une version de vidéo : une ligne JSON par résultat d'étape ou décision.
 * Ajout seulement (jamais réécrit). Ne contient ni clé ni prompt : seulement livrables, observations et motifs.
 */
export const JOURNAL_FILE = 'journal-agents.jsonl'

export function journalPath(versionDir: string): string {
  return join(versionDir, JOURNAL_FILE)
}

export function appendJournal(versionDir: string, entry: AgentJournalEntry): void {
  const file = journalPath(versionDir)
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, `${JSON.stringify(AgentJournalEntrySchema.parse(entry))}\n`, 'utf8')
}

/** Lecture tolérante : une ligne illisible (arrêt brutal pendant l'écriture) est ignorée, pas fatale. */
export function readJournal(versionDir: string): AgentJournalEntry[] {
  const file = journalPath(versionDir)
  if (!existsSync(file)) return []
  const out: AgentJournalEntry[] = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try {
      const parsed = AgentJournalEntrySchema.safeParse(JSON.parse(line))
      if (parsed.success) out.push(parsed.data)
    } catch {
      /* ligne tronquée */
    }
  }
  return out
}
