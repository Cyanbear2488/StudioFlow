import { AppError } from '@shared/result'
import { WriterExtrasSchema } from '@shared/writers'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkScript, type ScriptIssue } from '@shared/scriptChecks'
import type { ScriptReview } from '@shared/claude'
import type { ReviewSummary } from '@shared/writers'
import { runClaudeJson, writeScriptHeadless, type ScriptRequest, type ScriptResponse } from '../adapters/claude'
import type { run } from '../process/run'
import { buildCriticPrompt, CRITERIA, CRITERIA_LABELS, criticJsonSchema, CriticSchema, revisionInstruction, verdict, type CriticReport } from './critic'

/**
 * Équipe d'écriture : Scénariste (avec codes de niche, hooks multiples) → contrôles automatiques →
 * Critique indépendant → révision ciblée, au plus MAX_REVISIONS fois. Chaque étape est un appel Claude séparé :
 * le critique ne partage pas le contexte du scénariste.
 */
export const MAX_REVISIONS = 2

export interface ReviewDeps {
  runner?: typeof run
  signal?: AbortSignal
}

export async function writeScriptReviewed(dir: string, r: ScriptRequest, deps: ReviewDeps = {}): Promise<{ script: ScriptResponse; review: ScriptReview }> {
  const wps = r.writer?.wordsPerSecond ?? 2.6
  const rounds: ScriptReview['rounds'] = []
  let script = await writeScriptHeadless(join(dir, 'ecriture-1'), r, deps.signal, deps.runner)
  for (let round = 1; ; round++) {
    const issues = checkScript(script, { targetSeconds: r.targetSeconds, wordsPerSecond: wps, niche: r.niche ?? null, writer: r.writer ?? null })
    const ask = (attempt: number) =>
      runClaudeJson(join(dir, `critique-${round}${attempt > 1 ? `-essai${attempt}` : ''}`), {
        prompt: buildCriticPrompt({ script, language: r.language, targetSeconds: r.targetSeconds, niche: r.niche ?? null, skillConstraints: r.skill?.constraints ?? null, issues }),
        jsonSchema: criticJsonSchema,
        schema: CriticSchema,
        readDirs: [],
        kept: 'Le script écrit est conservé.',
        signal: deps.signal,
        runner: deps.runner
      })
    let report: CriticReport
    try {
      report = await ask(1).catch((e: unknown) => (e instanceof AppError && e.info.code === 'claude.schema' ? ask(2) : Promise.reject(e)))
    } catch (e) {
      // Critique indisponible : le script écrit n'est pas perdu. Il revient non validé ; le propriétaire décide.
      if (!(e instanceof AppError) || e.info.code === 'claude.timeout' && deps.signal?.aborted) throw e
      rounds.push({ round, scores: {}, mean: 0, ok: false, reasons: [`Critique indisponible : ${e.info.message}`], summary: `Relecture impossible (${e.info.message}). Le script est gardé tel quel ; relis-le toi-même ou relance l’écriture.`, bestHook: 0, bestHookWhy: '', corrections: [], factRisks: [], issues })
      break
    }
    const v = verdict(report, issues, Boolean(r.skill?.constraints))
    rounds.push({ round, scores: report.scores, mean: v.mean, ok: v.ok, reasons: v.reasons, summary: report.summary, bestHook: report.bestHook, bestHookWhy: report.bestHookWhy, corrections: report.corrections.map((c) => `${c.sentence >= 0 ? `Phrase ${c.sentence + 1} : ` : ''}${c.problem} → ${c.request}`), factRisks: report.factRisks, issues })
    if (v.ok || round > MAX_REVISIONS) break
    const instruction = revisionInstruction(report, issues, script.extras?.hooks ?? [])
    const revised = await writeScriptHeadless(join(dir, `ecriture-${round + 1}`), {
      ...r,
      revision: { instruction, title: script.title, sentences: script.sentences, shots: script.shots ?? undefined }
    }, deps.signal, deps.runner)
    // La révision garde les livrables annexes non renvoyés (hooks, légende, chiffres).
    script = { ...revised, extras: revised.extras ?? script.extras }
  }
  const last = rounds.at(-1)!
  // Une écriture + une critique par relecture + une révision entre deux relectures.
  const review: ScriptReview = { approved: last.ok, rounds, calls: 2 * rounds.length }
  writeFileSync(join(dir, 'rapport-critique.md'), reviewMarkdown(script, review), 'utf8')
  writeFileSync(join(dir, 'rapport-critique.json'), JSON.stringify(review, null, 2), 'utf8')
  return { script, review }
}

export function reviewMarkdown(script: ScriptResponse, review: ScriptReview): string {
  const out = [`# Critique du script « ${script.title} »`, '', review.approved ? '**Validé par le critique.**' : `**Non validé après ${review.rounds.length} relecture(s)** : décision du propriétaire requise avant toute dépense.`, '']
  for (const r of review.rounds) {
    out.push(`## Relecture ${r.round} · moyenne ${r.mean}/10 · ${r.ok ? 'validé' : 'à corriger'}`, '')
    out.push(CRITERIA.map((c) => `${CRITERIA_LABELS[c]} ${r.scores[c] ?? '–'}`).join(' · '), '')
    if (r.summary) out.push(r.summary, '')
    for (const x of r.reasons) out.push(`- Bloque : ${x}`)
    for (const x of r.corrections) out.push(`- Correction : ${x}`)
    for (const x of r.factRisks) out.push(`- Fait douteux : ${x}`)
    out.push('')
  }
  out.push('## Script final', '', ...script.sentences.map((s, i) => `${i + 1}. ${s}`))
  return out.join('\n') + '\n'
}

export type { ScriptIssue }

/** Résumé gardé avec la vidéo (le rapport complet reste dans le dossier de travail). */
export function reviewSummary(review: ScriptReview, dir: string): ReviewSummary {
  const last = review.rounds.at(-1)!
  return { approved: review.approved, mean: last.mean, rounds: review.rounds.length, reasons: last.reasons.slice(0, 20).map((x) => x.slice(0, 400)), report: join(dir, 'rapport-critique.md').slice(0, 500) }
}

/** Script relu, avec le verdict du critique placé dans ses livrables annexes. */
export async function writeReviewedScript(dir: string, r: ScriptRequest, deps: ReviewDeps = {}): Promise<{ script: ScriptResponse; review: ScriptReview }> {
  const { script, review } = await writeScriptReviewed(dir, r, deps)
  return { script: { ...script, extras: { ...(script.extras ?? WriterExtrasSchema.parse({})), series: r.series ?? null, review: reviewSummary(review, dir) } }, review }
}
