import { z } from 'zod'

/**
 * Profil d'exécution d'un Skill : tout ce que StudioFlow doit savoir pour orchestrer un Skill
 * SANS code spécifique. Le Skill reste maître de sa direction artistique et de son pipeline ;
 * le profil décrit seulement l'interface : ce que StudioFlow fournit (script, voix, mots minutés),
 * ce que le Skill rend (fichier, format), l'espace de travail, les outils autorisés et les règles
 * que StudioFlow impose (affichées au propriétaire).
 *
 * Emplacements : profils livrés avec StudioFlow (données) et profils personnels
 * `<données>/skills/profils/*.json`, qui priment. Sans profil, le profil générique s'applique.
 */

export const PROFILE_VERSION = 1

export const SkillProfileSchema = z.object({
  version: z.literal(PROFILE_VERSION),
  /** Nom du Skill (en-tête name: de SKILL.md) auquel le profil s'applique ; « * » pour le profil générique. */
  skill: z.string().min(1).max(80),
  title: z.string().max(120),
  summary: z.string().max(600).default(''),
  workspace: z.object({
    /** Un atelier par révision du Skill, partagé par les vidéos. */
    package: z.record(z.string(), z.unknown()).nullable().default(null),
    /** Fichiers du Skill copiés (jamais exécutés par StudioFlow) dans l'atelier à sa création. */
    copy: z.array(z.object({ from: z.string().max(200), to: z.string().max(200) })).max(20).default([]),
    /** Copies faites par StudioFlow pour chaque vidéo, dans l'atelier ({slug} remplacé) : le Skill n'a pas besoin du shell pour ça. */
    perVideoCopy: z.array(z.object({ from: z.string().max(200), to: z.string().max(200) })).max(10).default([]),
    /** Dossier où le Skill écrit le code propre à une vidéo ({slug} remplacé). Facultatif. */
    videoDir: z.string().max(200).nullable().default(null)
  }),
  inputs: z.object({
    /** Voix fournie au Skill : wav 48 kHz, mp3 d'origine, ou aucune (le Skill fait sa propre voix). */
    voice: z.enum(['wav48k', 'mp3', 'aucune']).default('wav48k'),
    /** Mots minutés : liste [{w,s,e}] en secondes, ou aucun. */
    words: z.enum(['wse', 'aucun']).default('wse')
  }).default({ voice: 'wav48k', words: 'wse' }),
  output: z.object({
    /** Fichier rendu par le Skill, relatif à l'atelier ({slug} remplacé). */
    file: z.string().max(200).default('out/{slug}/video.mp4'),
    width: z.number().int().min(240).max(4096).default(1080),
    height: z.number().int().min(240).max(4096).default(1920),
    fps: z.number().int().min(12).max(120).default(30),
    /** muette : StudioFlow ajoute la voix ; incluse : le Skill livre son propre mixage (gardé tel quel). */
    audio: z.enum(['muette', 'incluse']).default('muette'),
    /** Durée calée sur la voix de StudioFlow (tolérance 0,15 s). */
    matchVoice: z.boolean().default(true)
  }).default({ file: 'out/{slug}/video.mp4', width: 1080, height: 1920, fps: 30, audio: 'muette', matchVoice: true }),
  /** Étapes propres au Skill, en Markdown, avec {slug} {frames} {seconds} {composition} {output} {skillDir} {atelier}. */
  instructions: z.string().max(8000).default(''),
  /** Contraintes narratives du Skill, transmises au scénariste et au critique (rythme, durée, ce qui se dessine bien). */
  narrative: z.string().max(2000).default(''),
  /** Règles que StudioFlow impose par-dessus celles du Skill (affichées et validées par le propriétaire). */
  overrides: z.array(z.string().max(300)).max(20).default([]),
  /** Outils système dont le Skill a besoin (noms affichés si absents). */
  requirements: z.array(z.string().max(40)).max(20).default([]),
  /** Outils Claude Code autorisés en lancement automatique. */
  allowedTools: z.array(z.string().max(80)).max(40).default(['Read', 'Write', 'Edit', 'Glob', 'Grep']),
  /** Modèle Claude du lancement automatique (alias ou nom, ex. sonnet, opus) ; null = celui de Claude Code. Sonnet consomme moins de quota. */
  model: z.string().regex(/^[a-z0-9.[\]-]{2,60}$/).nullable().default(null),
  timeoutMinutes: z.number().int().min(5).max(600).default(180),
  /** Chien de garde : aucun fichier écrit dans l'atelier pendant N minutes → exécution arrêtée et signalée bloquée. */
  stallMinutes: z.number().int().min(5).max(240).default(25)
})
export type SkillProfile = z.infer<typeof SkillProfileSchema>
export type SkillProfileInput = z.input<typeof SkillProfileSchema>
