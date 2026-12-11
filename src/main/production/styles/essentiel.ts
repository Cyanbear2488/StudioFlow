import { safeJson } from '../../render/titleCard'
import type { Timeline } from '../timeline'

export const ESSENTIEL = {
  id: 'essentiel',
  name: 'Essentiel',
  description: 'Style intégré à StudioFlow : phrases révélées mot à mot sur un fond coloré qui évolue à chaque phrase.'
}

/**
 * Page de scène du style intégré « Essentiel ».
 * Contrat : window.DUR, window.render(t) et window.QA() qui signale un texte coupé.
 */
export function essentielHtml(args: { title: string; timeline: Timeline; width: number; height: number; fontScale?: number }): string {
  const { width: W, height: H } = args
  const k = args.fontScale ?? 1
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#09090B}
  #bg{position:absolute;inset:0}
  #glow{position:absolute;width:${Math.round(W * 1.2)}px;height:${Math.round(W * 1.2)}px;border-radius:50%;filter:blur(${Math.round(W * 0.08)}px);opacity:.55}
  #title{position:absolute;left:8%;right:8%;top:6%;font:600 ${Math.round(W * 0.034)}px "Segoe UI",system-ui,sans-serif;color:rgba(250,250,250,.75);letter-spacing:.02em}
  #box{position:absolute;left:8%;right:8%;top:24%;bottom:20%;display:flex;align-items:center;overflow:hidden}
  #line{width:100%;font:700 ${Math.round(W * 0.074 * k)}px/1.18 "Segoe UI",system-ui,sans-serif;color:#FAFAFA;text-wrap:balance;overflow-wrap:anywhere;text-shadow:0 4px 24px rgba(0,0,0,.35)}
  #line span{display:inline-block;margin-right:.26em}
  #bar{position:absolute;left:8%;bottom:7%;height:${Math.max(6, Math.round(H * 0.005))}px;border-radius:99px;background:#FAFAFA;opacity:.8}
</style></head>
<body><div id="bg"></div><div id="glow"></div><div id="title"></div><div id="box"><div id="line"></div></div><div id="bar"></div>
<script>
  const DATA = ${safeJson({ title: args.title, segments: args.timeline.segments, duration: args.timeline.duration })};
  window.DUR = DATA.duration;
  const $ = (id) => document.getElementById(id);
  $('title').textContent = DATA.title;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x) };
  let shown = -1, words = [];
  function setLine(i) {
    if (i === shown) return;
    shown = i;
    const line = $('line');
    line.textContent = '';
    words = [];
    if (i < 0) return;
    for (const w of DATA.segments[i].text.split(/\\s+/).filter(Boolean)) {
      const s = document.createElement('span'); s.textContent = w; line.appendChild(s); words.push(s);
    }
  }
  function segmentAt(t) {
    let idx = -1;
    for (const s of DATA.segments) if (t >= s.start - 0.15) idx = s.index;
    return idx;
  }
  window.render = (t) => {
    const i = segmentAt(t);
    const hue = 262 + (i < 0 ? 0 : i) * 47;
    const p = t / DATA.duration;
    $('bg').style.background = 'linear-gradient(170deg, hsl(' + hue + ' 62% 26%), hsl(' + (hue + 40) + ' 58% 12%) 72%, #09090B)';
    const g = $('glow');
    g.style.background = 'hsl(' + (hue + 160) + ' 80% 55%)';
    g.style.left = (${W} * (0.1 + 0.5 * Math.sin(p * 6.28)) - ${Math.round(W * 0.6)}) + 'px';
    g.style.top = (${H} * (0.55 + 0.2 * Math.cos(p * 6.28)) - ${Math.round(W * 0.6)}) + 'px';
    setLine(i);
    if (i >= 0) {
      const s = DATA.segments[i];
      const span = Math.max(0.3, (s.end - s.start) * 0.7);
      words.forEach((w, k) => {
        const a = ease((t - s.start - (k / Math.max(1, words.length)) * span) / 0.18);
        w.style.opacity = 0.15 + 0.85 * a;
        w.style.transform = 'translateY(' + (18 * (1 - a)) + 'px)';
      });
    }
    $('bar').style.width = (84 * clamp(p)) + '%';
  };
  /** Contrôle qualité : le texte courant dépasse-t-il de sa zone ? */
  window.QA = () => {
    const box = $('box'), line = $('line');
    return { overflow: line.scrollHeight > box.clientHeight + 2 || line.scrollWidth > box.clientWidth + 2 };
  };
  window.render(0);
</script></body></html>`
}
