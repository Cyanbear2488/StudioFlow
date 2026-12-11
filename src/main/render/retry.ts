/**
 * Chromium peut renvoyer une erreur de composition passagère (« UnknownVizError ») quand le GPU est sollicité
 * ailleurs. Deux nouvelles tentatives espacées ; au-delà, l'erreur remonte telle quelle.
 */
export async function captureWithRetry<T>(capture: () => Promise<T>, attempts = 3, delayMs = 150): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await capture()
    } catch (error) {
      if (i >= attempts || !/viz|gpu|capture/i.test(String((error as Error)?.message ?? error))) throw error
      await new Promise((r) => setTimeout(r, delayMs * i))
    }
  }
}
