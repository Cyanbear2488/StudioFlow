import { z } from 'zod'

/**
 * Codes narratifs par niche : ce que le public de la niche attend, comment on l'accroche,
 * comment on relance la curiosité, les pièges propres à la niche, la rigueur sur les chiffres
 * et la palette d'émotions vocales. Indépendants du scripteur (style narratif), de la voix et du Skill visuel.
 */
export const NicheSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/),
  label: z.string().min(1).max(60),
  /** Ce que la vidéo promet au spectateur dans cette niche. */
  promesse: z.string().max(400),
  /** Familles de hooks efficaces dans la niche (le scénariste en propose plusieurs, de familles différentes). */
  hooks: z.array(z.string().max(200)).min(2).max(10),
  /** Techniques pour garder la curiosité jusqu'à la fin. */
  relances: z.array(z.string().max(200)).min(1).max(10),
  /** Structure type (ordre des temps forts). */
  structure: z.string().max(400),
  /** Ce qui fait décrocher ou perdre la confiance dans cette niche. */
  pieges: z.array(z.string().max(200)).max(12),
  /** strict : chaque chiffre ou fait doit être vérifiable ; souple : l'exagération assumée est permise si elle est évidente. */
  chiffres: z.enum(['strict', 'souple']),
  /** Balises ElevenLabs qui servent la niche (parmi les balises reconnues). */
  emotions: z.array(z.string().max(30)).max(8)
})
export type Niche = z.infer<typeof NicheSchema>

export const NICHES: readonly Niche[] = [
  {
    id: 'horreur',
    label: 'Horreur',
    promesse: 'Un frisson réel, une histoire qu’on a envie de raconter à quelqu’un d’autre.',
    hooks: ['détail anodin qui cloche', 'règle à ne jamais enfreindre', 'témoignage à la première personne', 'lieu réel et précis'],
    relances: ['un indice de plus à chaque phrase', 'retarder la révélation du « quoi »', 'phrase très courte avant chaque bascule'],
    structure: 'situation banale, premier signe, escalade, révélation, dernière image qui reste en tête (souvent ouverte).',
    pieges: ['expliquer la peur au lieu de la montrer', 'adjectifs « terrifiant », « horrible »', 'gore gratuit', 'fin qui rassure'],
    chiffres: 'souple',
    emotions: ['whispers', 'sighs', 'shouts']
  },
  {
    id: 'histoire',
    label: 'Histoire',
    promesse: 'Un fait historique méconnu, raconté comme une scène qu’on voit.',
    hooks: ['date et lieu précis en ouverture', 'conséquence inattendue d’abord', 'personnage en situation', 'contraste avec aujourd’hui'],
    relances: ['« mais ce n’est pas le plus étrange »', 'enjeu humain concret', 'compte à rebours vers l’événement'],
    structure: 'scène d’ouverture, contexte minimal, tournant, conséquence, lien avec aujourd’hui.',
    pieges: ['cours magistral', 'trop de dates et de noms', 'anachronismes', 'légende présentée comme fait'],
    chiffres: 'strict',
    emotions: ['curious', 'sighs']
  },
  {
    id: 'storytelling',
    label: 'Storytelling',
    promesse: 'Une histoire humaine avec une émotion forte et une chute.',
    hooks: ['in medias res au moment critique', 'phrase de dialogue', 'enjeu personnel immédiat', 'décision impossible'],
    relances: ['obstacle supplémentaire', 'question laissée en suspens', 'changement de point de vue'],
    structure: 'moment critique, retour bref sur le contexte, obstacle, choix, conséquence, chute qui recadre le début.',
    pieges: ['morale énoncée', 'personnages vagues', 'émotion décrite au lieu d’être jouée'],
    chiffres: 'souple',
    emotions: ['excited', 'sighs', 'laughs', 'whispers']
  },
  {
    id: 'science',
    label: 'Science',
    promesse: 'Comprendre un phénomène surprenant en une minute, avec une image mentale claire.',
    hooks: ['question que tout le monde s’est posée', 'chiffre vertigineux rendu concret', 'idée reçue démontée', 'expérience de pensée'],
    relances: ['comparaison avec un objet du quotidien', '« et c’est là que ça devient bizarre »', 'conséquence pour le spectateur'],
    structure: 'question ou paradoxe, image concrète, mécanisme expliqué en une étape, conséquence surprenante, ouverture.',
    pieges: ['jargon', 'approximation fausse', 'chiffres sans échelle humaine', 'conditionnel partout'],
    chiffres: 'strict',
    emotions: ['curious', 'excited']
  },
  {
    id: 'divertissement',
    label: 'Divertissement',
    promesse: 'Un moment drôle ou absurde qu’on partage.',
    hooks: ['situation absurde posée en une phrase', 'comparaison démesurée', 'promesse de chute', 'défi'],
    relances: ['escalade de l’absurde', 'rythme rapide, une idée par plan', 'contraste sérieux et ridicule'],
    structure: 'prémisse absurde, escalade, chute visuelle, réplique finale ou boucle.',
    pieges: ['expliquer la blague', 'chute prévisible', 'trop long avant le premier rire'],
    chiffres: 'souple',
    emotions: ['excited', 'laughs', 'mischievously']
  },
  {
    id: 'motivation',
    label: 'Motivation',
    promesse: 'Une idée qui donne envie d’agir aujourd’hui, sans sermon.',
    hooks: ['vérité dérangeante', 'erreur que fait le spectateur', 'mini-histoire d’échec', 'question directe'],
    relances: ['exemple concret', 'contraste avant / après', 'action précise à faire'],
    structure: 'constat qui pique, exemple, bascule, action concrète, phrase finale mémorisable.',
    pieges: ['phrases de développement personnel creuses', 'promesses irréalistes', 'ton donneur de leçons'],
    chiffres: 'strict',
    emotions: ['excited', 'whispers']
  },
  {
    id: 'mysteres',
    label: 'Mystères',
    promesse: 'Une énigme réelle et ce qu’on en sait vraiment.',
    hooks: ['fait inexpliqué daté', 'objet ou lieu introuvable', 'disparition', 'contradiction entre deux témoins'],
    relances: ['hypothèse puis contre-indice', 'détail que personne n’a remarqué', 'retenir la piste la plus solide pour la fin'],
    structure: 'énigme, faits établis, hypothèses écartées, piste la plus solide, question ouverte.',
    pieges: ['présenter une théorie comme prouvée', 'complotisme', 'fin sans aucune réponse'],
    chiffres: 'strict',
    emotions: ['whispers', 'curious']
  },
  {
    id: 'business',
    label: 'Business',
    promesse: 'Une stratégie ou une histoire d’entreprise qui apprend quelque chose d’utilisable.',
    hooks: ['chiffre de résultat surprenant', 'décision contre-intuitive', 'échec coûteux', 'secret de fabrication'],
    relances: ['le « comment » en étapes', 'chiffre de comparaison', 'leçon applicable'],
    structure: 'résultat surprenant, situation de départ, décision clé, mécanisme, leçon applicable.',
    pieges: ['chiffres invérifiables', 'jargon de consultant', 'promesse d’argent facile'],
    chiffres: 'strict',
    emotions: ['curious', 'excited']
  }
]

export const nicheById = (id: string | null | undefined): Niche | null => NICHES.find((n) => n.id === id) ?? null

/** Bloc de consigne de la niche (envoyé au scénariste et au critique). */
export function nicheBrief(n: Niche): string {
  return [
    `Niche « ${n.label} » : ${n.promesse}`,
    `- Familles de hooks : ${n.hooks.join(' ; ')}.`,
    `- Relances de curiosité : ${n.relances.join(' ; ')}.`,
    `- Structure : ${n.structure}`,
    `- Pièges à éviter : ${n.pieges.join(' ; ')}.`,
    n.chiffres === 'strict'
      ? '- Chiffres et faits : chacun doit être vérifiable ; écris-le dans factNotes avec [Certain], [Likely] ou [Guessing] et une source.'
      : '- Chiffres : l’exagération est permise si elle est évidente pour le spectateur ; un chiffre présenté comme réel doit rester vrai.',
    n.emotions.length ? `- Émotions de voix qui servent la niche : ${n.emotions.map((e) => `[${e}]`).join(', ')}.` : ''
  ]
    .filter(Boolean)
    .join('\n')
}
