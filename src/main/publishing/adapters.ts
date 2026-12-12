import { PLATFORMS, type Platform } from '@shared/analytics'
import type { PublishStatus } from '@shared/publication'

/**
 * Contrat d'un adaptateur de publication. Aucun adaptateur n'est branché : chacun demande un compte du propriétaire,
 * une application OAuth validée par la plateforme et un secret rangé dans le coffre Windows. Un Skill ne peut jamais
 * choisir ni modifier une destination de publication.
 */
export interface PublishAdapter {
  platform: Platform
  status(): PublishStatus
}

const NEEDS: Record<Platform, { needs: string[]; docs: string }> = {
  youtube: {
    needs: ['Projet Google Cloud avec l’API YouTube Data v3', 'Écran de consentement OAuth (les envois d’une application non vérifiée restent privés)', 'Ton accord pour chaque envoi public'],
    docs: 'https://developers.google.com/youtube/v3/docs/videos/insert'
  },
  tiktok: {
    needs: ['Application TikTok for Developers avec Content Posting API', 'Audit TikTok (sans audit, les envois restent privés)', 'Ton accord pour chaque envoi public'],
    docs: 'https://developers.tiktok.com/doc/content-posting-api-get-started'
  },
  instagram: {
    needs: ['Compte Instagram professionnel relié à une page Facebook', 'Application Meta avec Instagram Graph API (publication de contenu)', 'Ton accord pour chaque envoi public'],
    docs: 'https://developers.facebook.com/docs/instagram-platform/content-publishing'
  }
}

export const PUBLISH_ADAPTERS: PublishAdapter[] = (Object.keys(PLATFORMS) as Platform[]).map((platform) => ({
  platform,
  status: () => ({ platform, label: PLATFORMS[platform], connected: false, ...NEEDS[platform] })
}))

export function publishStatuses(): PublishStatus[] {
  return PUBLISH_ADAPTERS.map((a) => a.status())
}
