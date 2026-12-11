import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { SkillProfileSchema, type SkillProfile } from '@shared/skillProfile'
import type { SkillAnalysis } from '@shared/skills'
import { profileFor, skillName } from './profiles'

/**
 * Analyse des capacités d'un Skill importé (lecture seule, aucun code exécuté) :
 * technologies, ce qu'il produit, ses propres étapes (voix, musique, langue, format)
 * et les conflits avec StudioFlow, chacun avec une solution qui ne dénature pas le résultat.
 * Propose un profil d'exécution que le propriétaire peut enregistrer et ajuster.
 */
const TEXT = /\.(md|txt|json|ts|tsx|js|mjs|cjs|py|sh|ya?ml)$/i
const MAX_FILES = 400
const MAX_BYTES = 400_000

function corpus(dir: string): { text: string; files: string[] } {
  const files: string[] = []
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      if (files.length >= MAX_FILES || name === 'node_modules' || name === '.git') continue
      const p = join(d, name)
      const st = statSync(p)
      if (st.isDirectory()) walk(p)
      else files.push(relative(dir, p).replace(/\\/g, '/'))
    }
  }
  walk(dir)
  let text = ''
  for (const f of files.filter((x) => TEXT.test(x))) {
    if (text.length > MAX_BYTES) break
    text += `\n${readFileSync(join(dir, f), 'utf8').slice(0, 40_000)}`
  }
  return { text, files }
}

export function analyzeSkill(dir: string, userProfiles: string | null): SkillAnalysis {
  const name = skillName(dir) ?? 'skill'
  const { text, files } = corpus(dir)
  const has = (re: RegExp) => re.test(text)
  const tech = {
    remotion: has(/remotion/i),
    three: has(/\bthree(\.js)?\b|@react-three/i),
    python: files.some((f) => f.endsWith('.py')),
    bash: files.some((f) => f.endsWith('.sh')),
    ffmpeg: has(/\bffmpeg\b/i),
    html: files.some((f) => /\.html?$/.test(f)) || has(/\bhtml\b.*\bcanvas\b/i)
  }
  const produces = {
    ownVoice: has(/elevenlabs|text[- ]to[- ]speech|\btts\b|voice\.(wav|mp3)/i),
    wantsWords: has(/words\.json|word[- ]timings?|timestamps?/i),
    music: has(/\bmusic\b|musique|\bsfx\b|sound ?effects?/i),
    captions: !has(/no captions|pas de sous-titres|without captions/i),
    englishOnly: has(/english only|in english|en anglais uniquement/i),
    resolution: /\b(2160|1440)\s*[x×]\s*(3840|2560)\b|\b2k\b|\b4k\b/i.exec(text)?.[0] ?? null
  }
  const conflicts: SkillAnalysis['conflicts'] = []
  if (produces.ownVoice) conflicts.push({ problem: 'Le Skill prévoit sa propre voix.', solution: 'StudioFlow fournit la voix ElevenLabs déjà validée (voice.wav + words.json) : une seule synthèse, aucune seconde facture.', override: 'Utilise la voix fournie dans le brief ; ne génère aucune autre voix.' })
  if (produces.englishOnly) conflicts.push({ problem: 'Le Skill impose l’anglais.', solution: 'Langue de la chaîne imposée dans la consigne, le reste de la méthode inchangé.', override: 'Langue de la chaîne au lieu de l’anglais imposé par le Skill.' })
  if (produces.resolution) conflicts.push({ problem: `Le Skill exporte en ${produces.resolution}.`, solution: 'Export 1080 × 1920 demandé : même image, fichier adapté aux plateformes.', override: 'Export 1080 × 1920 au lieu de la définition du Skill.' })
  if (tech.python) conflicts.push({ problem: 'Le Skill contient des scripts Python.', solution: 'Installer Python 3 si ces étapes sont voulues ; sinon les étapes son/musique sont faites par StudioFlow (voix posée au montage).', override: null })
  if (tech.bash) conflicts.push({ problem: 'Le Skill contient des scripts shell (bash).', solution: 'Sous Windows : Git Bash ou WSL requis pour ces étapes ; à vérifier avant la première vidéo.', override: null })
  if (has(/opus|subagents?|sous-agents?/i)) conflicts.push({ problem: 'Le Skill demande des vérifications par sous-agents ou un modèle précis.', solution: 'Gardé si le quota le permet ; sinon une passe de contrôle sur images fixes.', override: null })

  const existing = (() => {
    try {
      return profileFor(dir, userProfiles)
    } catch {
      return null
    }
  })()
  const proposed: SkillProfile = SkillProfileSchema.parse({
    version: 1,
    skill: name,
    title: name,
    summary: `Profil proposé par l’analyse du ${new Date().toISOString().slice(0, 10)} : à relire.`,
    workspace: tech.remotion
      ? { package: null, copy: files.some((f) => f.startsWith('templates/')) ? [{ from: 'templates', to: 'templates' }] : [] }
      : { package: null, copy: [] },
    inputs: { voice: 'wav48k', words: 'wse' },
    output: { file: 'out/{slug}/video.mp4', audio: produces.music ? 'incluse' : 'muette' },
    instructions: '1. Lis {skillDir}/SKILL.md et applique sa méthode à cette vidéo, étape par étape.\n2. Les étapes sujet, script et voix sont déjà faites par StudioFlow (voir le brief).\n3. Livre {output} au format demandé.',
    overrides: conflicts.map((c) => c.override).filter((x): x is string => Boolean(x)),
    requirements: (['python', 'bash', 'ffmpeg'] as const).filter((k) => tech[k]).map((k) => k),
    allowedTools: ['Read', 'Write', 'Edit', 'Glob', 'Grep', ...(tech.remotion || existsSync(join(dir, 'package.json')) ? ['Bash(npm install)', 'Bash(npm ci)', 'Bash(npx:*)', 'Bash(node:*)'] : []), ...(tech.python ? ['Bash(python:*)'] : []), ...(tech.ffmpeg ? ['Bash(ffmpeg:*)', 'Bash(ffprobe:*)'] : []), 'Bash(mkdir:*)']
  })
  return { name, tech, produces, conflicts, profileOrigin: existing?.origin ?? 'generique', proposed }
}
