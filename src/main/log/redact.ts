const PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g, // clés de type sk-…
  /\bsk_[A-Za-z0-9]{16,}\b/g, // clés ElevenLabs sk_…
  /(authorization|x-api-key|xi-api-key|api[_-]?key|token|secret|password)(["']?\s*[:=]\s*["']?)([^\s"',}]+)/gi,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/g
]

const knownSecrets = new Set<string>()

/** Enregistre une valeur sensible pour qu'elle soit masquée partout dans les journaux. */
export function registerSecret(value: string): void {
  if (value.length >= 6) knownSecrets.add(value)
}

export function redact(input: string): string {
  let out = input
  for (const secret of knownSecrets) out = out.split(secret).join('[secret masqué]')
  out = out.replace(PATTERNS[0]!, '[secret masqué]')
  out = out.replace(PATTERNS[1]!, '[secret masqué]')
  out = out.replace(PATTERNS[2]!, (_m, key: string, sep: string) => `${key}${sep}[secret masqué]`)
  out = out.replace(PATTERNS[3]!, 'Bearer [secret masqué]')
  return out
}
