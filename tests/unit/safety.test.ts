import { describe, expect, it } from 'vitest'
import { redact, registerSecret } from '../../src/main/log/redact'
import { isInside, videoDirs, dataPaths } from '../../src/main/services/paths'
import { safeJson, titleCardHtml } from '../../src/main/render/titleCard'
import { run } from '../../src/main/process/run'

describe('expurgation des journaux', () => {
  it('masque les clés connues et les motifs courants', () => {
    registerSecret('ma-cle-tres-secrete-123')
    const out = redact('xi-api-key: sk_abcdef0123456789abcdef et ma-cle-tres-secrete-123 puis Bearer abc.def.ghi123 token=zzz999')
    expect(out).not.toContain('sk_abcdef0123456789abcdef')
    expect(out).not.toContain('ma-cle-tres-secrete-123')
    expect(out).not.toContain('abc.def.ghi123')
    expect(out).not.toContain('zzz999')
  })
})

describe('chemins', () => {
  const base = 'C:\\Users\\Élodie Martin\\Documents\\StudioFlow données'
  it('accepte un chemin dans le dossier, avec espaces et accents', () => {
    expect(isInside(base, `${base}\\chaines\\vidéo 1\\essai.mp4`)).toBe(true)
    expect(isInside(base, base)).toBe(true)
  })
  it('refuse les traversées et les autres disques', () => {
    expect(isInside(base, `${base}\\..\\..\\secret.txt`)).toBe(false)
    expect(isInside(base, 'D:\\autre')).toBe(false)
    expect(isInside(base, `${base} bis\\x`)).toBe(false)
  })
  it('sépare sources, temporaires, rendus et exports par version', () => {
    const d = videoDirs(dataPaths(base), 'chaine-1234', 'video-5678', 2)
    expect(d.renders).toContain('v2')
    expect(new Set([d.sources, d.temp, d.renders, d.exports]).size).toBe(4)
  })
})

describe('page de scène', () => {
  it('neutralise une tentative d’injection dans le texte', () => {
    const html = titleCardHtml({ title: '</script><script>alert(1)</script>', subtitle: 'x', seconds: 2, width: 1080, height: 1920 })
    expect(html).not.toContain('</script><script>alert(1)')
    expect(safeJson('<b>&')).toBe('"\\u003cb\\u003e\\u0026"')
  })
})

describe('lancement de processus', () => {
  it('signale un outil absent sans planter', async () => {
    const r = await run('outil-introuvable-studioflow', ['--version'])
    expect(r.notFound).toBe(true)
  })
  it('interrompt un processus trop long', async () => {
    const r = await run(process.execPath, ['-e', 'setTimeout(()=>{}, 30000)'], { timeoutMs: 500 })
    expect(r.timedOut).toBe(true)
    expect(r.elapsedMs).toBeLessThan(10_000)
  })
  it('transmet un argument avec espaces, accents et métacaractères sans l’interpréter', async () => {
    const arg = 'Une ville où « chaque » mensonge & | > $(rm) %PATH%'
    const r = await run(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', arg])
    expect(r.stdout).toBe(arg)
  })
})
