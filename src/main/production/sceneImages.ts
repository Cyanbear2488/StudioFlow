import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { SceneImage } from './skillScene'

export const MAX_IMAGES = 12
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
export const MAX_TOTAL_BYTES = 8 * 1024 * 1024

const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

/** Dimensions lues dans l'en-tête (PNG, JPEG, WebP) ; null si le fichier n'est pas reconnu. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null
      const marker = buf[i + 1]!
      const len = buf.readUInt16BE(i + 2)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
      i += 2 + len
    }
    return null
  }
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16)
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) }
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }
    }
  }
  return null
}

/**
 * Images de la chaîne pour la page de scène : PNG, JPEG ou WebP, 12 au plus, 2 Mo chacune, 8 Mo en tout.
 * Le nom du fichier (sans extension) sert de description. Les fichiers refusés sont signalés, jamais bloquants.
 */
export function loadSceneImages(dir: string): { images: SceneImage[]; skipped: string[] } {
  const images: SceneImage[] = []
  const skipped: string[] = []
  if (!existsSync(dir)) return { images, skipped }
  let total = 0
  for (const file of readdirSync(dir).sort((a, b) => a.localeCompare(b, 'fr'))) {
    const mime = MIME[extname(file).toLowerCase()]
    if (!mime) continue
    const path = join(dir, file)
    const st = statSync(path)
    if (!st.isFile()) continue
    if (images.length >= MAX_IMAGES) {
      skipped.push(`${file} (plus de ${MAX_IMAGES} images)`)
      continue
    }
    if (st.size > MAX_IMAGE_BYTES || total + st.size > MAX_TOTAL_BYTES) {
      skipped.push(`${file} (trop lourde : 2 Mo par image, 8 Mo en tout)`)
      continue
    }
    const buf = readFileSync(path)
    const size = imageSize(buf)
    if (!size || size.width < 1 || size.height < 1) {
      skipped.push(`${file} (format non reconnu)`)
      continue
    }
    total += st.size
    const name = file.slice(0, -extname(file).length).normalize('NFC').slice(0, 80)
    images.push({ name, ...size, dataUrl: `data:${mime};base64,${buf.toString('base64')}` })
  }
  return { images, skipped }
}
