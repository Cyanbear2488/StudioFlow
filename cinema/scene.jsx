// Moteur de scène intégré StudioFlow : Remotion (minutage) + Three.js (3D).
// Tout est dessiné par le code à partir du storyboard de l'histoire (décors, personnages, objets, actions).
// Chaque image est une fonction pure du temps : rendu reproductible, quel que soit l'ordre des images.
import React, { useLayoutEffect, useRef } from 'react'
import { Composition, registerRoot, useCurrentFrame, AbsoluteFill } from 'remotion'
import * as T from 'three'

const W = 1080, H = 1920, FPS = 30

// ——— Outils ———
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x) }
const easeOutBack = (x) => { x = clamp(x); const c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2 }
const easeIn = (x) => clamp(x) ** 2
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
function rng(seed) { let s = (seed % 2147483647) || 1; return () => (s = s * 16807 % 2147483647) / 2147483647 }

/** Storyboard minimal si aucun n'est fourni (compatibilité 0.3 : ville de nuit et robot). */
function defaultBoard(timeline) {
  return {
    version: 1, seed: 79, cutSeconds: 1.5,
    palette: { sky: '#151435', ground: '#252646', accent: '#75eee5' },
    cast: [{ id: 'heros', kind: 'robot', color: '#ff6238', accent: '#ffe6af' }], props: [],
    shots: timeline.segments.map((s, i) => ({ segment: i, set: 'ville-nuit', camera: ['moyen', 'serre', 'large', 'orbite'][i % 4], subject: 'heros', action: i === 0 ? 'apparait' : 'vole', prop: null, effect: 'aucun', source: 'deduite' }))
  }
}

// ——— Construction du monde ———
function makeWorld(canvas, board) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(W, H, false)
  renderer.setPixelRatio(1)
  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(50, W / H, 0.1, 400)
  const cube = new T.BoxGeometry(), ball = new T.SphereGeometry(1, 28, 18), cyl = new T.CylinderGeometry(1, 1, 1, 24), cone = new T.ConeGeometry(1, 1, 24)
  const torus = new T.TorusGeometry(1, 0.28, 12, 24), rock = new T.DodecahedronGeometry(1, 0)
  const mats = new Map()
  const mat = (color, lit = false) => {
    const key = color + lit
    if (!mats.has(key)) mats.set(key, lit ? new T.MeshBasicMaterial({ color }) : new T.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05 }))
    return mats.get(key)
  }
  const add = (parent, geo, color, x, y, z, sx, sy, sz, lit = false) => {
    const m = new T.Mesh(geo, mat(color, lit)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m
  }
  const hemi = new T.HemisphereLight(0xffffff, 0x444466, 1.6); world.add(hemi)
  const sun = new T.DirectionalLight(0xffffff, 2.4); sun.position.set(-6, 12, 8); world.add(sun)

  // Décors : un groupe par décor utilisé, construit une fois.
  const sets = {}
  const skyColors = {}
  function buildSet(kind) {
    const g = new T.Group(); const r = rng(board.seed + kind.length * 997)
    const ground = (c) => add(g, cube, c, 0, -0.25, -20, 140, 0.5, 120)
    let sky = board.palette.sky, fog = 0.012, light = [0xffffff, 0x445566, 1.6]
    if (kind === 'ville-nuit') {
      sky = '#151435'; fog = 0.03; light = [0xffc7fa, 0x414385, 1.9]
      ground('#252646')
      const win = []
      for (let i = 0; i < 16; i++) for (const side of [-1, 1]) {
        const h = 3 + r() * 9, x = side * (7 + r() * 3), z = 4 - i * 5
        add(g, cube, ['#303051', '#344c73', '#4c376a', '#263552'][i % 4], x, h / 2, z, 4.2, h, 4)
        for (let y = 0.8; y < h - 0.4; y += 1.1) for (let k = -1; k <= 1; k++) if (r() > 0.4) win.push([x - side * 2.12, y, z + k * 1.1])
      }
      win.forEach(([x, y, z], i) => add(g, cube, i % 4 ? '#ffbe71' : '#79e8ee', x, y, z, 0.05, 0.5, 0.6, true))
      add(g, ball, '#ffd998', 0, 16, -60, 5, 5, 5, true)
      for (let i = 0; i < 10; i++) for (const side of [-1, 1]) { add(g, cube, '#192039', side * 4, 1.4, 4 - i * 6, 0.08, 2.8, 0.08); add(g, ball, '#ffde86', side * 4, 2.9, 4 - i * 6, 0.18, 0.24, 0.18, true) }
    } else if (kind === 'foret') {
      sky = '#9fd8c8'; light = [0xfff4d6, 0x335533, 1.7]; ground('#3f7a3a')
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * 60, z = -4 - r() * 60; if (Math.abs(x) < 4 && z > -12) continue
        const s = 1 + r() * 2.2
        add(g, cyl, '#6b4226', x, s * 0.6, z, 0.25 * s, s * 1.2, 0.25 * s)
        add(g, cone, ['#2d6a4f', '#40916c', '#1b4332'][i % 3], x, s * 2, z, s * 1.1, s * 2.4, s * 1.1)
      }
      for (let i = 0; i < 25; i++) add(g, ball, ['#f4acb7', '#ffd166', '#ffffff'][i % 3], (r() - 0.5) * 16, 0.08, -r() * 14, 0.1, 0.1, 0.1)
    } else if (kind === 'desert') {
      sky = '#f6c48b'; light = [0xffe0b0, 0x8a5a30, 1.8]; ground('#d9a066')
      for (let i = 0; i < 18; i++) add(g, ball, '#e0b07a', (r() - 0.5) * 90, -1, -15 - r() * 60, 8 + r() * 10, 3 + r() * 3, 8 + r() * 8)
      for (let i = 0; i < 12; i++) { const x = (r() - 0.5) * 40, z = -6 - r() * 40; if (Math.abs(x) < 3) continue; add(g, cyl, '#4f772d', x, 1.2, z, 0.35, 2.4, 0.35); add(g, cyl, '#4f772d', x + 0.5, 1.5, z, 0.2, 1, 0.2) }
      add(g, ball, '#fff3b0', 12, 22, -80, 6, 6, 6, true)
    } else if (kind === 'piece') {
      sky = '#f3e3cf'; fog = 0.004; light = [0xfff1e0, 0x886655, 1.8]
      add(g, cube, '#b98b62', 0, -0.25, -4, 80, 0.5, 80)
      add(g, cube, '#f3e3cf', 0, 6, -10, 30, 13, 0.4)
      add(g, cube, '#e9d5bd', -12, 6, -4, 0.4, 13, 30)
      add(g, cube, '#8ecae6', 4, 6, -9.7, 4, 3, 0.1, true)
      add(g, cube, '#7f5539', 5.5, 1.6, -5, 4, 0.2, 2.2); for (const [x, z] of [[-1.8, -0.9], [1.8, -0.9], [-1.8, 0.9], [1.8, 0.9]]) add(g, cube, '#7f5539', 5.5 + x, 0.75, -5 + z, 0.15, 1.5, 0.15)
      add(g, cube, '#e76f51', -6, 0.02, -2, 6, 0.04, 4)
      add(g, cyl, '#333333', -8, 2.5, -8, 0.08, 5, 0.08); add(g, cone, '#ffd166', -8, 5.2, -8, 0.9, 0.9, 0.9)
    } else if (kind === 'plage') {
      sky = '#8fd3fe'; light = [0xfffbe6, 0x5588aa, 1.9]; ground('#f2d49b')
      add(g, cube, '#219ebc', 0, -0.15, -60, 200, 0.3, 80)
      for (let i = 0; i < 8; i++) { const x = (r() < 0.5 ? -1 : 1) * (6 + r() * 14), z = -4 - r() * 20; add(g, cyl, '#9c6644', x, 2.5, z, 0.25, 5, 0.25); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; const leaf = add(g, ball, '#2a9d8f', x + Math.cos(a) * 1.2, 5, z + Math.sin(a) * 1.2, 1.6, 0.15, 0.5); leaf.rotation.y = -a } }
      add(g, ball, '#fff3b0', -10, 20, -90, 7, 7, 7, true)
    } else if (kind === 'espace') {
      sky = '#07071a'; fog = 0.002; light = [0xccccff, 0x222244, 1.4]; ground('#5c5c7a')
      for (let i = 0; i < 20; i++) add(g, cyl, '#4a4a66', (r() - 0.5) * 50, 0.02, -r() * 40, 1 + r() * 2, 0.06, 1 + r() * 2)
      const pts = []; for (let i = 0; i < 900; i++) pts.push((r() - 0.5) * 300, r() * 140 - 10, -60 - r() * 120)
      const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), new T.PointsMaterial({ color: 0xffffff, size: 0.5, fog: false })); g.add(stars)
      add(g, ball, '#c77dff', -25, 35, -120, 18, 18, 18); add(g, torus, '#ffd6ff', -25, 35, -120, 28, 28, 4).rotation.x = 1.2
    } else if (kind === 'chantier') {
      sky = '#bcd6ea'; light = [0xfff1d6, 0x665544, 1.8]; ground('#8a6d4b')
      for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 30, z = -3 - r() * 25; if (Math.abs(x) < 3 && z > -8) continue; add(g, cone, '#ff7b00', x, 0.4, z, 0.3, 0.8, 0.3); add(g, cyl, '#ffffff', x, 0.45, z, 0.22, 0.12, 0.22) }
      for (let i = 0; i < 8; i++) add(g, rock, '#7a6248', (r() - 0.5) * 50, 0.5, -15 - r() * 40, 2 + r() * 4, 1.5 + r() * 3, 2 + r() * 4)
      for (let i = 0; i < 6; i++) add(g, cube, i % 2 ? '#ffb703' : '#222222', -9 + i * 1.2, 0.6, -10, 1.2, 0.35, 0.1)
    } else if (kind === 'neige') {
      sky = '#d8ecff'; light = [0xffffff, 0x8899bb, 1.8]; ground('#f4f8ff')
      for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 60, z = -6 - r() * 50; if (Math.abs(x) < 4 && z > -12) continue; const s = 1 + r() * 2; add(g, cone, '#1b4332', x, s * 1.4, z, s, s * 2.8, s); add(g, cone, '#ffffff', x, s * 2.4, z, s * 0.5, s * 0.9, s * 0.5) }
      for (let i = 0; i < 6; i++) add(g, cone, '#e8f1ff', (r() - 0.5) * 160, 12, -90 - r() * 30, 25, 30, 25)
    } else {
      sky = '#2b1036'; fog = 0.006; light = [0xffd6a5, 0x331144, 1.5]
      add(g, cube, '#3d2a1c', 0, -0.25, -4, 40, 0.5, 30)
      add(g, cube, '#6a040f', -9, 7, -8, 6, 15, 0.6); add(g, cube, '#6a040f', 9, 7, -8, 6, 15, 0.6); add(g, cube, '#9d0208', 0, 13.5, -8, 26, 3, 0.6)
      for (let i = 0; i < 5; i++) add(g, cone, '#fff3b0', -6 + i * 3, 11, -2, 0.6, 1, 0.6, true)
    }
    g.visible = false; world.add(g); sets[kind] = g; skyColors[kind] = { sky, fog, light }
  }
  for (const s of new Set(board.shots.map((x) => x.set))) buildSet(s)

  // Personnages
  const actors = {}
  for (const c of board.cast) {
    const g = new T.Group(); const parts = {}
    const body = new T.Group(); g.add(body); parts.body = body
    if (c.kind === 'robot') {
      add(body, ball, c.color, 0, 0.55, 0, 0.55, 0.5, 0.5)
      parts.head = new T.Group(); parts.head.position.set(0, 1.15, 0); body.add(parts.head)
      add(parts.head, ball, c.accent, 0, 0, 0, 0.62, 0.5, 0.5); add(parts.head, ball, '#151733', 0, 0, 0.26, 0.52, 0.36, 0.3)
      for (const s of [-1, 1]) add(parts.head, ball, '#61ffed', 0.2 * s, 0.03, 0.55, 0.06, 0.1, 0.04, true)
      add(parts.head, cyl, '#ffbf55', 0, 0.6, 0, 0.03, 0.4, 0.03); add(parts.head, ball, c.color, 0, 0.82, 0, 0.09, 0.09, 0.09, true)
    } else if (c.kind === 'blob') {
      add(body, ball, c.color, 0, 0.75, 0, 0.8, 0.75, 0.75)
      parts.head = new T.Group(); parts.head.position.set(0, 0.95, 0.55); body.add(parts.head)
      for (const s of [-1, 1]) { add(parts.head, ball, '#ffffff', 0.25 * s, 0.1, 0.1, 0.17, 0.2, 0.1); add(parts.head, ball, '#111111', 0.25 * s, 0.1, 0.19, 0.08, 0.1, 0.05) }
      add(parts.head, ball, c.accent, 0, -0.25, 0.12, 0.18, 0.06, 0.05)
    } else if (c.kind === 'bestiole') {
      add(body, ball, c.color, 0, 0.6, 0, 0.6, 0.48, 0.75)
      parts.head = new T.Group(); parts.head.position.set(0, 1.05, 0.55); body.add(parts.head)
      add(parts.head, ball, c.color, 0, 0, 0, 0.42, 0.4, 0.4)
      for (const s of [-1, 1]) { add(parts.head, cone, c.accent, 0.25 * s, 0.45, 0, 0.13, 0.35, 0.13); add(parts.head, ball, '#111111', 0.15 * s, 0.08, 0.36, 0.06, 0.07, 0.04) }
      add(parts.head, ball, c.accent, 0, -0.05, 0.4, 0.08, 0.06, 0.06)
      add(body, cyl, c.accent, 0, 0.75, -0.75, 0.08, 0.6, 0.08).rotation.x = -0.8
      for (const [x, z] of [[-0.3, 0.35], [0.3, 0.35], [-0.3, -0.35], [0.3, -0.35]]) add(body, cyl, c.color, x, 0.15, z, 0.1, 0.3, 0.1)
    } else {
      add(body, cyl, c.color, 0, 0.95, 0, 0.32, 0.8, 0.26)
      parts.head = new T.Group(); parts.head.position.set(0, 1.65, 0); body.add(parts.head)
      add(parts.head, ball, c.accent, 0, 0, 0, 0.34, 0.36, 0.34)
      for (const s of [-1, 1]) add(parts.head, ball, '#111111', 0.12 * s, 0.05, 0.3, 0.05, 0.06, 0.03)
      for (const s of [-1, 1]) { const leg = new T.Group(); leg.position.set(0.14 * s, 0.55, 0); body.add(leg); add(leg, cyl, '#264653', 0, -0.28, 0, 0.1, 0.56, 0.1); parts[s < 0 ? 'legL' : 'legR'] = leg }
    }
    for (const s of [-1, 1]) {
      const arm = new T.Group(); arm.position.set((c.kind === 'blob' ? 0.78 : c.kind === 'bonhomme' ? 0.38 : 0.6) * s, c.kind === 'bonhomme' ? 1.25 : 0.7, 0); body.add(arm)
      add(arm, cyl, c.kind === 'robot' ? '#ffab44' : c.color, 0, -0.25, 0, 0.08, 0.5, 0.08); add(arm, ball, c.accent, 0, -0.52, 0, 0.1, 0.1, 0.1)
      parts[s < 0 ? 'armL' : 'armR'] = arm
    }
    world.add(g); actors[c.id] = { g, parts, kind: c.kind, size: 1.8, isProp: false }
  }

  // Objets
  for (const p of board.props) {
    const g = new T.Group(); const inner = new T.Group(); g.add(inner); const c = p.color
    const k = p.kind
    if (k === 'caisse') add(inner, cube, c, 0, 0.5, 0, 1, 1, 1)
    else if (k === 'arbre') { add(inner, cyl, '#6b4226', 0, 0.6, 0, 0.18, 1.2, 0.18); add(inner, cone, c, 0, 1.7, 0, 0.8, 1.8, 0.8) }
    else if (k === 'rocher') add(inner, rock, c, 0, 0.5, 0, 0.7, 0.55, 0.6)
    else if (k === 'maison') { add(inner, cube, '#f4f1de', 0, 0.6, 0, 1.4, 1.2, 1.2); add(inner, cone, c, 0, 1.6, 0, 1.15, 0.8, 1.15).rotation.y = Math.PI / 4; add(inner, cube, '#7f5539', 0, 0.35, 0.61, 0.35, 0.7, 0.02) }
    else if (k === 'tour') { add(inner, cyl, c, 0, 1.5, 0, 0.4, 3, 0.4); add(inner, cone, '#e63946', 0, 3.3, 0, 0.5, 0.6, 0.5) }
    else if (k === 'voiture') { add(inner, cube, c, 0, 0.4, 0, 1.6, 0.45, 0.8); add(inner, cube, '#a8dadc', -0.1, 0.8, 0, 0.9, 0.4, 0.7); for (const [x, z] of [[-0.55, 0.42], [0.55, 0.42], [-0.55, -0.42], [0.55, -0.42]]) add(inner, cyl, '#222222', x, 0.2, z, 0.2, 0.12, 0.2).rotation.x = Math.PI / 2 }
    else if (k === 'balle') add(inner, ball, c, 0, 0.35, 0, 0.35, 0.35, 0.35)
    else if (k === 'tasse') { add(inner, cyl, c, 0, 0.25, 0, 0.22, 0.5, 0.22); add(inner, torus, c, 0.25, 0.27, 0, 0.12, 0.12, 0.12).rotation.y = Math.PI / 2; add(inner, cyl, '#6f4518', 0, 0.48, 0, 0.19, 0.02, 0.19) }
    else if (k === 'porte') { add(inner, cube, '#5e3a1f', 0, 1.1, 0, 1.1, 2.2, 0.12); add(inner, cube, c, 0, 1.05, 0.04, 0.9, 2, 0.08); add(inner, ball, '#ffd166', 0.3, 1, 0.1, 0.06, 0.06, 0.06) }
    else if (k === 'lampe') { add(inner, cyl, '#333333', 0, 0.6, 0, 0.04, 1.2, 0.04); add(inner, ball, c, 0, 1.3, 0, 0.22, 0.22, 0.22, true) }
    else if (k === 'machine') {
      for (const s of [-1, 1]) add(inner, cube, '#333333', 0, 0.25, 0.45 * s, 1.8, 0.5, 0.35)
      add(inner, cube, c, -0.1, 0.8, 0, 1.4, 0.6, 1.1); add(inner, cube, '#a8dadc', -0.45, 1.3, 0.2, 0.5, 0.5, 0.5)
      const arm = new T.Group(); arm.position.set(0.5, 1, 0); inner.add(arm); arm.rotation.z = 0.6
      add(arm, cube, c, 0.9, 0, 0, 1.8, 0.18, 0.18); const bucket = add(arm, cube, '#555555', 1.85, -0.2, 0, 0.35, 0.4, 0.45); bucket.rotation.z = -0.5
      g.userData.arm = arm
    }
    else if (k === 'couteau') { add(inner, cube, '#3d2a1c', -0.35, 0.05, 0, 0.4, 0.09, 0.1); add(inner, cube, c, 0.2, 0.05, 0, 0.7, 0.03, 0.16) }
    else if (k === 'fruit') { add(inner, ball, c, 0, 0.32, 0, 0.33, 0.3, 0.33); add(inner, cone, '#2d6a4f', 0, 0.65, 0, 0.08, 0.12, 0.08) }
    else if (k === 'gateau') { add(inner, cyl, c, 0, 0.25, 0, 0.6, 0.5, 0.6); add(inner, cyl, '#fff0f3', 0, 0.62, 0, 0.42, 0.3, 0.42); add(inner, cyl, '#ffd166', 0, 0.9, 0, 0.03, 0.25, 0.03); add(inner, ball, '#ff7b00', 0, 1.06, 0, 0.04, 0.07, 0.04, true) }
    else if (k === 'panneau') { add(inner, cyl, '#7f5539', 0, 0.6, 0, 0.05, 1.2, 0.05); add(inner, cube, c, 0, 1.3, 0, 1, 0.6, 0.05) }
    else { add(inner, cyl, c, 0, 1.2, 0, 0.35, 2, 0.35); add(inner, cone, '#e63946', 0, 2.5, 0, 0.36, 0.6, 0.36); for (let i = 0; i < 3; i++) { const f = add(inner, cube, '#e63946', Math.cos(i * 2.1) * 0.4, 0.35, Math.sin(i * 2.1) * 0.4, 0.06, 0.5, 0.3); f.rotation.y = -i * 2.1 } }
    g.scale.setScalar(p.scale); world.add(g)
    const heights = { caisse: 1, arbre: 2.6, rocher: 1, maison: 2, tour: 3.6, voiture: 1, balle: 0.7, tasse: 0.5, porte: 2.2, lampe: 1.5, machine: 1.8, couteau: 0.2, fruit: 0.7, gateau: 1.1, panneau: 1.6, fusee: 2.8 }
    actors[p.id] = { g, parts: { body: inner }, kind: k, size: heights[k] * p.scale, isProp: true }
  }

  // Particules (confettis, poussière, étincelles, débris) : positions calculées à chaque image.
  const N = 160
  const bits = new T.InstancedMesh(cube, new T.MeshBasicMaterial({ color: 0xffffff }), N)
  bits.instanceMatrix.setUsage(T.DynamicDrawUsage); world.add(bits)
  const tmp = new T.Matrix4(), q = new T.Quaternion(), e3 = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(), col = new T.Color()
  function particles(kind, age, at) {
    let shown = 0
    if (kind && age >= 0 && age < 1.6) {
      for (let i = 0; i < N; i++) {
        const h1 = hash(i), h2 = hash(i + 50), h3 = hash(i + 99)
        let x, y, z, s
        if (kind === 'confettis') { x = (h1 - 0.5) * 8; z = (h2 - 0.5) * 4; y = 6 - age * (2 + h3 * 3); s = 0.09; col.set(['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#06d6a0'][i % 5]) }
        else if (kind === 'poussiere') { const a = h1 * Math.PI * 2, r = age * (1.5 + h2 * 2.5); x = Math.cos(a) * r; z = Math.sin(a) * r; y = 0.2 + age * h3 * 1.2; s = 0.25 * (1 - age / 1.6) + 0.05; col.set('#c9b79c') }
        else if (kind === 'etincelles') { const a = h1 * Math.PI * 2, b = h2 * Math.PI, r = age * 5; x = Math.cos(a) * Math.sin(b) * r; y = 1 + Math.cos(b) * r - age * age * 3; z = Math.sin(a) * Math.sin(b) * r; s = 0.06; col.set(i % 2 ? '#ffd60a' : '#ff7b00') }
        else { const a = h1 * Math.PI * 2, r = age * (3 + h2 * 5); x = Math.cos(a) * r; z = Math.sin(a) * r; y = 0.8 + age * (6 * h3) - age * age * 6; s = 0.18; col.set(i % 3 ? '#555555' : '#ff7b00') }
        if (y < 0) y = 0.02
        e3.set(age * 9 * h1, age * 7 * h2, 0); q.setFromEuler(e3)
        tmp.compose(v.set(at.x + x, y, at.z + z), q, sc.set(s, s, s))
        bits.setMatrixAt(shown, tmp); bits.setColorAt(shown, col); shown++
      }
    }
    bits.count = shown; bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true
  }

  return { renderer, world, camera, sets, skyColors, actors, hemi, particles }
}

// ——— Mise en scène d'une image ———
/** Plan courant : le plan de la dernière phrase commencée (le premier dès l'image 0). */
function shotAt(board, timeline, t) {
  const segs = timeline.segments
  let idx = 0
  for (let i = 0; i < board.shots.length; i++) {
    const seg = segs[board.shots[i].segment]
    if (seg && seg.start - 0.15 <= t) idx = i
  }
  const shot = board.shots[idx]
  const seg = segs[shot.segment] || { start: 0, end: timeline.duration }
  const next = board.shots[idx + 1] && segs[board.shots[idx + 1].segment]
  const start = idx === 0 ? 0 : seg.start - 0.15
  const end = next ? next.start - 0.15 : timeline.duration
  return { shot, idx, start, end, p: clamp((t - start) / Math.max(0.3, end - start)), local: t - start }
}

function pose(actor, action, p, local, t, hero) {
  const { g, parts } = actor
  g.rotation.set(0, 0, 0); g.scale.setScalar(1); parts.body.position.set(0, 0, 0); parts.body.rotation.set(0, 0, 0); parts.body.scale.set(1, 1, 1)
  const bob = Math.sin(t * 6) * 0.04
  const swing = (amp, speed) => { for (const [n, s] of [['legL', 1], ['legR', -1], ['armL', -1], ['armR', 1]]) if (parts[n]) parts[n].rotation.x = Math.sin(t * speed) * amp * s }
  if (parts.armL) { parts.armL.rotation.set(0, 0, -0.15); parts.armR.rotation.set(0, 0, 0.15) }
  if (parts.head) parts.head.rotation.set(0, 0, 0)
  let dx = 0, dy = 0
  switch (action) {
    case 'marche': dx = -1.2 + 2.4 * p; dy = Math.abs(Math.sin(t * 8)) * 0.08; swing(0.6, 8); g.rotation.y = Math.PI / 2 * 0.6; break
    case 'court': dx = -2 + 4 * p; dy = Math.abs(Math.sin(t * 14)) * 0.15; swing(1.1, 14); parts.body.rotation.x = 0.2; g.rotation.y = Math.PI / 2 * 0.7; break
    case 'saute': dy = Math.abs(Math.sin(local * 5)) * 1.4; parts.body.scale.set(1, 1 + Math.sin(local * 10) * 0.08, 1); if (parts.armL) { parts.armL.rotation.z = -2.4; parts.armR.rotation.z = 2.4 } break
    case 'tombe': { const f = easeIn(clamp(p / 0.4)); dy = 9 * (1 - f); if (p > 0.4) { const k = clamp((p - 0.4) / 0.25); parts.body.scale.set(1 + 0.3 * (1 - k), 1 - 0.35 * (1 - k), 1 + 0.3 * (1 - k)); dy = Math.abs(Math.sin(k * Math.PI)) * 0.4 * (1 - k) } g.rotation.z = (1 - f) * 0.6; break }
    case 'tremble': dx = Math.sin(t * 60) * 0.08; parts.body.rotation.z = Math.sin(t * 47) * 0.06; break
    case 'grandit': g.scale.setScalar(0.55 + 1.05 * easeOutBack(p * 1.4)); break
    case 'retrecit': g.scale.setScalar(1 - 0.65 * ease(p * 1.3)); break
    case 'tourne': g.rotation.y = ease(p) * Math.PI * 2; break
    case 'apparait': g.scale.setScalar(Math.max(0.001, easeOutBack(clamp(local / 0.55)))); dy = bob; break
    case 'disparait': g.scale.setScalar(Math.max(0.001, 1 - ease((p - 0.55) / 0.35))); g.rotation.y = ease(p) * 3; break
    case 'explose': { const k = clamp((p - 0.35) / 0.15); g.scale.setScalar(Math.max(0.001, p < 0.35 ? 1 + Math.sin(t * 40) * 0.05 * p * 3 : 1.4 * (1 - k))); parts.body.rotation.z = Math.sin(t * 50) * 0.1 * clamp(p * 3); break }
    case 'montre': if (parts.armR) { parts.armR.rotation.z = 1.6 * ease(p * 3); parts.armR.rotation.x = -0.3 } g.rotation.y = 0.5 * ease(p * 3); dy = bob; break
    case 'celebre': dy = Math.abs(Math.sin(local * 7)) * 0.6; if (parts.armL) { parts.armL.rotation.z = -2.6 + Math.sin(t * 12) * 0.3; parts.armR.rotation.z = 2.6 - Math.sin(t * 12) * 0.3 } break
    case 'panique': dx = Math.sin(local * 9) * 1.2; g.rotation.y = Math.sin(local * 9) > 0 ? 1.2 : -1.2; swing(1.2, 18); parts.body.position.y = Math.abs(Math.sin(t * 18)) * 0.12; if (parts.armL) { parts.armL.rotation.z = -2.8; parts.armR.rotation.z = 2.8 } break
    case 'regarde': if (parts.head) parts.head.rotation.y = Math.sin(local * 2.2) * 0.7; dy = bob; break
    case 'pousse': dx = -0.6 + 0.9 * ease(p); parts.body.rotation.x = 0.35; if (parts.armL) { parts.armL.rotation.x = -1.5; parts.armR.rotation.x = -1.5 } swing(0.3, 6); g.rotation.y = Math.PI / 2 * 0.8; break
    case 'vole': dy = 0.5 + 3.5 * ease(p); dx = -1 + 2 * p; parts.body.rotation.z = Math.sin(t * 3) * 0.15; if (parts.armL) { parts.armL.rotation.z = -1.4; parts.armR.rotation.z = 1.4 } break
    default: dy = bob; if (parts.head) parts.head.rotation.y = Math.sin(t * 1.3) * 0.25
  }
  return { dx, dy, hero }
}

function frameAt(w, board, timeline, t) {
  const { shot, idx, p, local, start } = shotAt(board, timeline, t)
  for (const [k, g] of Object.entries(w.sets)) g.visible = k === shot.set
  const env = w.skyColors[shot.set]
  w.world.background = new T.Color(env.sky); w.world.fog = new T.FogExp2(env.sky, env.fog)
  w.hemi.color.set(env.light[0]); w.hemi.groundColor.set(env.light[1]); w.hemi.intensity = env.light[2]

  // Placement : le héros à gauche, l'objet du plan à droite ; un objet géant recule pour rester entier dans le cadre.
  const hero = w.actors[board.cast[0].id]
  for (const a of Object.values(w.actors)) a.g.visible = false
  hero.g.visible = true
  const prop = shot.prop ? w.actors[shot.prop] : null
  let gag = 1
  const big = prop && prop.size > 2.5
  // Les objets géants se placent derrière et à droite du héros : ils débordent du cadre au lieu de rapetisser le héros.
  const capped = prop ? Math.min(prop.size, (hero.size || 1.8) * 3) : 0
  const propX = prop ? (big ? 1.2 + capped * 0.35 : 1.2) : 0
  // Pour pousser, le héros se colle à l'objet ; sinon il se tient à gauche.
  const heroX = !prop ? 0 : shot.action === 'pousse' && shot.subject !== shot.prop ? propX - Math.max(0.5, capped * 0.55) - 0.9 : -0.9 - (big ? 0.6 : 0)
  const propZ = prop ? (big ? -prop.size * 0.45 : 0) : 0 // recul d'après la taille réelle : l'objet reste derrière le héros
  const subject = w.actors[shot.subject] || hero
  const heroAction = subject === hero ? shot.action : (shot.action === 'tombe' ? 'regarde' : shot.action === 'explose' ? 'panique' : 'regarde')
  const hp = pose(hero, heroAction, p, local, t)
  hero.g.position.set(heroX + hp.dx, hp.dy, 0)
  if (prop) {
    prop.g.visible = true
    prop.g.rotation.set(0, -0.5, 0); prop.g.scale.setScalar(board.props.find((x) => x.id === shot.prop).scale)
    const base = prop.g.scale.x
    let px = propX, py = 0
    if (subject === prop) {
      const pp = pose({ g: new T.Group(), parts: { body: prop.parts.body } }, shot.action, p, local, t)
      px += pp.dx; py = pp.dy
      if (shot.action === 'grandit') prop.g.scale.setScalar(base * (0.35 + 0.65 * easeOutBack(p * 1.4)))
      if (shot.action === 'retrecit') prop.g.scale.setScalar(base * (1 - 0.65 * ease(p * 1.3)))
      if (shot.action === 'explose') prop.g.scale.setScalar(Math.max(0.001, base * (p < 0.35 ? 1 : 1.3 * (1 - clamp((p - 0.35) / 0.15)))))
      if (shot.action === 'tombe') {
        // Gag : un petit objet qui tombe devient géant pour que la chute se lise.
        if (prop.size < 2) { prop.g.scale.setScalar(base * 2.6); gag = 2.6 }
        px = heroX + 0.2; const f = easeIn(clamp(p / 0.4)); py = (8 + prop.size) * (1 - f)
      }
      if (shot.action === 'apparait') prop.g.scale.setScalar(Math.max(0.001, base * easeOutBack(clamp(local / 0.55))))
    } else {
      prop.parts.body.position.set(0, 0, 0); prop.parts.body.rotation.set(0, 0, 0); prop.parts.body.scale.set(1, 1, 1)
      if (shot.action === 'pousse') px += 0.8 * ease(p)
    }
    if (prop.g.userData.arm) prop.g.userData.arm.rotation.z = 0.6 + Math.sin(t * 1.5) * 0.25
    prop.g.position.set(px, py, propZ)
    // Objet qui tombe sur le héros : impact visible, le héros s'aplatit (la chute atterrit vraiment).
    if (subject === prop && shot.action === 'tombe' && p > 0.4) {
      const k = clamp((p - 0.4) / 0.6)
      hero.parts.body.scale.set(1 + 0.4 * (1 - k * 0.5), Math.max(0.25, 0.3 + 0.2 * k), 1 + 0.4 * (1 - k * 0.5))
      prop.g.position.y = 0.55 * (1 - k * 0.5); hero.g.position.x = heroX
    }
  }

  // Effets : déclenchés au moment de l'impact ou au début du plan.
  const impactAt = shot.action === 'tombe' ? 0.4 : shot.action === 'explose' ? 0.45 : 0.05
  const dur = Math.max(0.3, (shotAt(board, timeline, t).end - start))
  const age = (p - impactAt) * dur
  const fx = { tombe: 'poussiere', explose: 'debris' }[shot.action]
  const particleKind = shot.effect === 'confettis' ? 'confettis' : shot.effect === 'poussiere' ? 'poussiere' : shot.effect === 'etincelles' ? 'etincelles' : fx || null
  const focusObj = subject === hero ? hero.g.position : (prop ? prop.g.position : hero.g.position)
  w.particles(particleKind, age, { x: focusObj.x, z: focusObj.z })

  // Caméra : angle du plan, varié à chaque coupe (toutes les cutSeconds) sans jamais répéter la même position.
  const cut = Math.floor(local / board.cutSeconds)
  const side = (idx + cut) % 2 ? 1 : -1
  const pair = prop && shot.camera !== 'serre'
  const fx0 = pair ? (heroX + propX) / 2 : subject === hero ? hero.g.position.x : (prop ? propX : 0)
  // Un objet géant peut dépasser du cadre (il paraît d'autant plus grand) ; le héros garde au moins un tiers de la hauteur.
  const pSize = prop ? Math.min(prop.size * gag, (hero.size || 1.8) * 3) : 0
  const height = pair ? Math.max(1.8, (pSize + 1.8) / 2) : (subject === prop ? pSize : subject.size) || 1.8
  const radius = pair ? Math.abs(propX - heroX) / 2 + Math.max(0.7, pSize * 0.45) : Math.max(1.0, ((subject === prop ? pSize : subject.size) || 1.8) * 0.5)
  const fov = 50
  // Distance pour que le sujet tienne en largeur ET en hauteur dans le cadre 9:16 (le champ horizontal est étroit).
  const vHalf = (fov / 2) * Math.PI / 180, hHalf = Math.atan(Math.tan(vHalf) * W / H)
  const halfH = pair ? Math.max(pSize, 1.8) / 2 + 0.4 : height / 2 + 0.3
  const fit = Math.max(radius / Math.tan(hHalf), halfH / Math.tan(vHalf)) * 1.15
  const focus = new T.Vector3(fx0, (pair ? Math.max(pSize, 1.8) : height) * 0.5 + (shot.action === 'vole' ? hp.dy * 0.8 : 0) + (subject === prop && shot.action === 'tombe' ? Math.max(0, prop.g.position.y * 0.5) : 0), propZ / 2)
  let d = fit, y = height * 0.6, ang = side * (0.25 + 0.08 * (cut % 3)), zoomFov = fov
  switch (shot.camera) {
    case 'large': d = fit * 1.6; y = height * 0.9 + 1; break
    case 'moyen': d = fit * 1.1; break
    case 'serre': d = Math.max(2.2, fit * 0.6); y = height * 0.75; ang = side * 0.15; break
    case 'contre-plongee': d = fit * 0.95; y = 0.25; focus.y += height * 0.2; break
    case 'plongee': d = fit * 0.9; y = height + 5; break
    case 'orbite': ang = side * 0.2 + (local * 0.5); d = fit * 1.15; break
    case 'avance': d = fit * (1.9 - 0.9 * ease(local / 2.5)); break
    case 'travelling': ang = side * (-0.5 + 0.9 * ease(p)); d = fit * 1.05; break
  }
  if (shot.effect === 'zoom') zoomFov = fov - 14 * ease(p * 2)
  w.camera.fov = zoomFov
  // Le sujet est placé dans la moitié haute : les sous-titres occupent le tiers inférieur sans le couvrir.
  w.camera.setViewOffset(W, H, 0, H * 0.14, W, H)
  w.camera.updateProjectionMatrix()
  w.camera.position.set(focus.x + d * Math.sin(ang), y, focus.z + d * Math.cos(ang))
  // Secousse à l'impact.
  const shake = (shot.effect === 'secousse' || shot.action === 'tombe' || shot.action === 'explose') && age > 0 && age < 0.6 ? (0.6 - age) * 0.35 : 0
  if (shake) w.camera.position.add(new T.Vector3(Math.sin(t * 71) * shake, Math.sin(t * 53) * shake, 0))
  w.camera.lookAt(focus)
  w.renderer.render(w.world, w.camera)
}

/** Flash blanc à l'impact (fonction pure du temps, calculée pendant le rendu React). */
function flashAt(board, timeline, t) {
  const { shot, p, start, end } = shotAt(board, timeline, t)
  if (shot.effect !== 'flash' && shot.action !== 'explose') return 0
  const impactAt = shot.action === 'tombe' ? 0.4 : shot.action === 'explose' ? 0.45 : 0.05
  const age = (p - impactAt) * Math.max(0.3, end - start)
  return age > 0 && age < 0.35 ? 1 - age / 0.35 : 0
}

// ——— Sous-titres ———
const LINE_CHARS = 16, MAX_LINES = 2
/** Pages de mots qui tiennent en largeur (2 lignes au plus), minutées mot à mot. */
function captionPages(seg) {
  const words = seg.words && seg.words.length ? seg.words : (() => {
    const list = seg.text.split(/\s+/).filter(Boolean)
    const total = list.reduce((a, w) => a + w.length + 1, 0) || 1
    let acc = 0
    return list.map((w) => { const s = seg.start + (seg.end - seg.start) * acc / total; acc += w.length + 1; return { text: w, start: s, end: seg.start + (seg.end - seg.start) * acc / total } })
  })()
  const pages = []
  let cur = [], lines = 1, len = 0
  for (const w of words) {
    const wl = Array.from(w.text).length
    if (cur.length && len + 1 + wl > LINE_CHARS) {
      if (lines >= MAX_LINES || cur.length >= 5) { pages.push(cur); cur = []; lines = 1; len = 0 }
      else { lines++; len = 0 }
    }
    len += (len ? 1 : 0) + wl
    cur.push(w)
  }
  if (cur.length) pages.push(cur)
  return pages
}

function Captions({ timeline, t, accent }) {
  const segs = timeline.segments
  let seg = segs.find((s) => t >= s.start && t < s.end + 0.12)
  if (!seg && segs[0] && t < segs[0].start) seg = segs[0] // le hook s'affiche dès la première image
  if (!seg) return null
  const pages = captionPages(seg)
  let page = pages[0]
  for (const pg of pages) if (pg[0].start <= t) page = pg
  const longest = Math.max(...page.map((w) => Array.from(w.text).length))
  const size = longest > 13 ? 70 : 88
  return <div style={{ position: 'absolute', left: 60, right: 60, top: 1260, textAlign: 'center', fontFamily: '"Arial Black", Arial, "Segoe UI Emoji", "Noto Color Emoji", sans-serif', fontWeight: 900, fontSize: size, lineHeight: 1.08, color: '#ffffff', textShadow: '0 6px 14px rgba(0,0,0,.55)', WebkitTextStroke: '4px #111', paintOrder: 'stroke fill', overflowWrap: 'anywhere' }}>
    {page.map((w, i) => {
      const on = t >= w.start && t < w.end + 0.05
      const pop = on ? 1 + 0.12 * Math.max(0, 1 - (t - w.start) / 0.15) : 1
      return <span key={i} style={{ display: 'inline-block', margin: '0 12px', color: on ? accent : '#ffffff', transform: `scale(${pop})` }}>{w.text}</span>
    })}
  </div>
}

function Story({ timeline, storyboard }) {
  const frame = useCurrentFrame(), t = frame / FPS, canvas = useRef(null), world = useRef(null)
  const board = storyboard || defaultBoard(timeline)
  const flash = flashAt(board, timeline, t)
  useLayoutEffect(() => {
    if (!world.current) world.current = makeWorld(canvas.current, board)
    frameAt(world.current, board, timeline, t)
  }, [frame])
  return <AbsoluteFill style={{ background: board.palette.sky }}>
    <canvas ref={canvas} width={W} height={H} style={{ width: W, height: H }} />
    <AbsoluteFill style={{ background: 'linear-gradient(transparent 50%, rgba(0,0,0,.35) 75%, transparent 92%)' }} />
    {flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: flash * 0.85 }} />}
    <Captions timeline={timeline} t={t} accent={board.palette.accent} />
  </AbsoluteFill>
}

registerRoot(() => <Composition id="Night" component={Story} width={W} height={H} fps={FPS} durationInFrames={90}
  defaultProps={{ timeline: { duration: 3, segments: [] }, storyboard: null }}
  calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.timeline.duration * FPS)) })} />)
