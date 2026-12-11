/** Sérialise une valeur pour l'insérer sans risque dans un <script>. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

export interface TitleCardOptions {
  title: string
  subtitle: string
  seconds: number
  width: number
  height: number
}

/**
 * Page de scène intégrée « Carte titre » : texte animé sur dégradé.
 * Respecte le contrat window.DUR / window.render(t) ; aucune ressource réseau.
 */
export function titleCardHtml(o: TitleCardOptions): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
  html,body{margin:0;width:${o.width}px;height:${o.height}px;overflow:hidden;background:#09090B}
  #bg{position:absolute;inset:0}
  #wrap{position:absolute;left:8%;right:8%;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:48px;font-family:"Segoe UI",system-ui,sans-serif;color:#FAFAFA}
  #title{font-size:${Math.round(o.width * 0.085)}px;font-weight:700;line-height:1.12;text-wrap:balance;overflow-wrap:anywhere}
  #subtitle{font-size:${Math.round(o.width * 0.045)}px;line-height:1.35;color:#E4E4E7;text-wrap:pretty;overflow-wrap:anywhere}
  #bar{position:absolute;left:8%;bottom:7%;height:10px;border-radius:5px;background:#8B5CF6}
</style></head>
<body><div id="bg"></div><div id="wrap"><div id="title"></div><div id="subtitle"></div></div><div id="bar"></div>
<script>
  const DATA = ${safeJson({ title: o.title, subtitle: o.subtitle, seconds: o.seconds })};
  window.DUR = DATA.seconds;
  const bg = document.getElementById('bg'), title = document.getElementById('title'),
        sub = document.getElementById('subtitle'), bar = document.getElementById('bar');
  title.textContent = DATA.title; sub.textContent = DATA.subtitle;
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) };
  window.render = (t) => {
    const p = t / DATA.seconds;
    const hue = 262 + 80 * Math.sin(p * Math.PI * 2);
    bg.style.background = 'linear-gradient(' + (160 + 40 * p) + 'deg, hsl(' + hue + ' 70% 22%), hsl(' + (hue + 60) + ' 65% 12%) 70%, #09090B)';
    const a = ease(t / 0.8), b = ease((t - 0.5) / 0.8);
    title.style.opacity = a; title.style.transform = 'translateY(' + (40 * (1 - a)) + 'px)';
    sub.style.opacity = b; sub.style.transform = 'translateY(' + (40 * (1 - b)) + 'px)';
    bar.style.width = (84 * p) + '%';
  };
  window.render(0);
</script></body></html>`
}
