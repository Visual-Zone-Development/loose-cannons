// Everything on the track is drawn here: ground, tyre marks, sparks, targets, the car, trees and
// the camera. The drawing is the design page's, unchanged; it only learned to draw into any
// rectangle, so the game, the title screen and the cover art all show the same track.
import { TAU, clamp, wrap, lerp, TUNING, W, H, S, at, dirAt, START, near, LIMIT, ponds, rnd, targets, trackId } from './sim.js'
import { FIGHT } from './combat.js'

const GRASS = '#86c95c'
const SPARK = ['#fff', '#4db8ff', '#ffb01f', '#e05cff']
/** Each car's paint: sides, top, cabin roof, tail lights. The player is the red one. */
export const PAINT = [
  ['#a81f13', '#ef4330', '#ff6652', '#8a130b'],
  ['#1c4f96', '#2f7de1', '#69a8f2', '#123765'],
  ['#a87a08', '#f2b51d', '#ffd766', '#6e4f04'],
  ['#5a2a86', '#8b45c9', '#b581e6', '#3c1a5c']
]
const SHIELD = '#7fe3ff'
const SHIELD_EDGE = '#0b3a5c'

const outline = () => {
  const p = new Path2D()
  S.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)))
  p.closePath()
  return p
}

let sceneryOf = null
let trees = []
/** The current track's trees, clear of the road, the ponds and the signs. The same every time. */
function plant() {
  if (sceneryOf === trackId) return
  sceneryOf = trackId
  trees = []
  const most = Math.round((130 * W * H) / (2860 * 1800)), inPond = (x, y) => ponds.some(([px, py, a, b]) => ((x - px) / (a + 30)) ** 2 + ((y - py) / (b + 30)) ** 2 <= 1.15)
  for (let i = 0; i < most * 7 && trees.length < most; i++) {
    const x = rnd() * W, y = rnd() * H, r = 24 + rnd() * 20
    if (near(x, y)[1] > LIMIT + r + 16 && !inPond(x, y) && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < (t.r + r) * 0.8) && !targets.some((t) => Math.hypot(t.x - x, t.y - y) < r + 48) && !(trackId === 'short' && x > 850 && x < 1420 && y > 1690)) trees.push({ x, y, r, k: rnd() })
  }
  trees.sort((a, b) => a.y - b.y)
}

/** The ground, in world units, on any context: pond, barrier, grass verge, kerbs, road, start line. */
export function paintGround(x) {
  x.save()
  x.lineJoin = 'round'
  const p = outline()
  x.fillStyle = GRASS
  x.fillRect(0, 0, W, H)
  for (const [px, py, a, b, tilt] of ponds) {
    x.fillStyle = '#5fb7de'
    x.beginPath()
    x.ellipse(px, py, a, b, tilt, 0, TAU)
    x.fill()
    x.strokeStyle = '#f0dfa6'
    x.lineWidth = 16
    x.stroke()
    x.strokeStyle = '#ffffff55'
    x.lineWidth = 5
    for (const [dx, dy, l] of [[-0.42, -0.29, 0.27], [0.12, 0.18, 0.39], [0.45, -0.41, 0.21]]) {
      x.beginPath()
      x.moveTo(px + a * dx, py + b * dy)
      x.lineTo(px + a * (dx + l), py + b * dy)
      x.stroke()
    }
  }
  const st = (w, col, dash) => {
    x.setLineDash(dash || [])
    x.lineWidth = w
    x.strokeStyle = col
    x.stroke(p)
  }
  st(LIMIT * 2 + 34, '#0000001f')
  st(LIMIT * 2 + 22, '#d9301f')
  st(LIMIT * 2 + 22, '#fff', [46, 46])
  st(LIMIT * 2, GRASS)
  x.save()
  x.globalAlpha = 0.09
  st(LIMIT * 2, '#000', [60, 60])
  x.restore()
  st(TUNING.half * 2 + 22, '#fff')
  st(TUNING.half * 2 + 22, '#d9301f', [26, 26])
  st(TUNING.half * 2, '#50545d')
  st(TUNING.half * 2 - 14, '#5a5e68')
  st(3, '#ffffff66', [34, 40])
  x.setLineDash([])
  x.translate(...at(START))
  x.rotate(dirAt(START))
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 12; j++) {
      x.fillStyle = (i + j) % 2 ? '#fff' : '#16181c'
      x.fillRect(34 + i * 15, -90 + j * 15, 15, 15)
    }
  x.strokeStyle = '#fff'
  x.lineWidth = 4
  for (const [a, b] of [[-60, -45], [-60, 45], [-160, -45], [-160, 45]]) {
    x.beginPath()
    x.moveTo(a, b - 20)
    x.lineTo(a + 66, b - 20)
    x.lineTo(a + 66, b + 20)
    x.lineTo(a, b + 20)
    x.stroke()
  }
  x.restore()
}

const layerCanvas = (scale) => {
  const c = document.createElement('canvas')
  c.width = W * scale
  c.height = H * scale
  c.getContext('2d').scale(scale, scale)
  return c
}

// The ground is painted once in square tiles, as the camera nears them: a long track is too big for
// one picture. All views share the tiles, and the ones not seen for longest are painted over.
const TILE = 1024
const TILES = 24
let tiles = new Map()
let tilesFor = ''
function drawGround(g, scale, x0, y0, x1, y1) {
  if (tilesFor !== trackId + scale) {
    tilesFor = trackId + scale
    tiles = new Map()
  }
  const side = TILE / scale
  for (let j = Math.max(0, Math.floor(y0 / side)); j * side < Math.min(H, y1); j++)
    for (let i = Math.max(0, Math.floor(x0 / side)); i * side < Math.min(W, x1); i++) {
      const key = i + ',' + j
      let c = tiles.get(key)
      if (!c) {
        const old = tiles.size >= TILES ? tiles.keys().next().value : null
        c = old ? tiles.get(old) : document.createElement('canvas')
        if (old) tiles.delete(old)
        c.width = c.height = TILE
        const x = c.getContext('2d')
        x.setTransform(scale, 0, 0, scale, -i * TILE, -j * TILE)
        paintGround(x)
      }
      tiles.delete(key)
      tiles.set(key, c)
      // A hair larger than its place, so no seam shows between tiles.
      g.drawImage(c, i * side, j * side, side + 0.6, side + 0.6)
    }
}

/** Each sign's colour, the dark edge under it, and the symbol's own colour. */
const SIGN_PAINT = { speed: ['#ff7a1f', '#b34700', '#fff'], shield: ['#35b6ff', '#0d5f94', '#fff'], ammo: ['#ffcf33', '#9c7400', '#3a2b00'] }
/** A perk's symbol, about 28 across, centred on 0,0. */
export function drawPerk(g, perk, ink) {
  g.fillStyle = g.strokeStyle = ink
  g.lineJoin = g.lineCap = 'round'
  if (perk === 'speed') {
    g.lineWidth = 6
    for (const o of [-7, 5]) {
      g.beginPath()
      g.moveTo(o - 4, -10)
      g.lineTo(o + 6, 0)
      g.lineTo(o - 4, 10)
      g.stroke()
    }
  } else if (perk === 'shield') {
    g.beginPath()
    g.moveTo(0, -14)
    g.lineTo(12, -9)
    g.quadraticCurveTo(12, 8, 0, 15)
    g.quadraticCurveTo(-12, 8, -12, -9)
    g.closePath()
    g.fill()
  } else
    for (const o of [-9, 0, 9]) {
      g.beginPath()
      g.moveTo(o - 3, 11)
      g.lineTo(o - 3, -4)
      g.quadraticCurveTo(o - 3, -11, o, -13)
      g.quadraticCurveTo(o + 3, -11, o + 3, -4)
      g.lineTo(o + 3, 11)
      g.closePath()
      g.fill()
    }
}

/** A rocket pointing right, centred on 0,0: in flight and in the corner of the screen. */
export function drawRocket(g) {
  g.fillStyle = '#e8eaee'
  g.beginPath()
  g.roundRect(-18, -6.5, 32, 13, 6)
  g.fill()
  g.fillStyle = '#ff5a47'
  g.beginPath()
  g.moveTo(8, -6.5)
  g.quadraticCurveTo(24, 0, 8, 6.5)
  g.fill()
  g.fillRect(-20, -11, 8, 22)
}

/**
 * One camera on the track, with its own tyre marks and particles.
 * vector: paint the ground as shapes every time (for big still pictures); skidScale: sharpness of the marks.
 */
export function createView({ vector = false, skidScale = 0.7 } = {}) {
  const cam = { x: 0, y: 0, z: 1 }
  let parts = []
  /** Starbursts where a bumper met a shot. */
  let sparks = []
  let trauma = 0
  /** Where each car's tyre marks last ended, by car. */
  let lastSk = []
  let vw = 1, vh = 1, base = 1, ox0 = 0, oy0 = 0
  /** Tyre marks, as sharp as the track's size allows. */
  let skid = null
  let skidOf = null
  const freshSkid = () => {
    plant()
    if (skidOf === trackId) return skid.getContext('2d').clearRect(0, 0, W, H)
    skidOf = trackId
    skid = layerCanvas(Math.min(skidScale, vector ? skidScale : 3000 / W))
  }
  freshSkid()
  let g = null

  const puff = (x, y, vx, vy, t, r, c) => {
    if (parts.length < 260) parts.push({ x, y, vx, vy, t, m: t, r, c })
  }
  /* tall things lean away from the middle of the view and up a little: a cheap tilted camera */
  const lift = (x, y, z) => [x + (x - cam.x) * z * 0.0011, y + (y - cam.y) * z * 0.0011 - z * 0.45]
  const rr = (x, y, w, h, r) => {
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  function layer(x, y, h, z, f) {
    const [a, b] = lift(x, y, z)
    g.save()
    g.translate(a, b)
    g.rotate(h)
    f()
    g.restore()
  }
  /** The car is a stack of slices, for height. Rivals use every other slice: nobody sees the difference, and four cars stay cheap. */
  function drawCar(x, y, h, steer, aim, paint = PAINT[0]) {
    const [body, top, roof, tail] = paint, slices = paint === PAINT[0] ? 1 : 2
    g.fillStyle = '#00000038'
    g.save()
    g.translate(x + 7, y + 9)
    g.rotate(h)
    rr(-29, -18, 58, 36, 10)
    g.restore()
    layer(x, y, h, 0, () => {
      g.fillStyle = '#17181b'
      for (const [a, b, s] of [[-18, -16, 0], [-18, 16, 0], [18, -16, 1], [18, 16, 1]]) {
        g.save()
        g.translate(a, b)
        if (s) g.rotate(steer)
        rr(-8, -5, 16, 10, 3)
        g.restore()
      }
    })
    for (let z = 3 + slices; z <= 11; z += slices)
      layer(x, y, h, z, () => {
        g.fillStyle = z < 11 ? body : top
        rr(-27, -14, 54, 28, 9)
      })
    layer(x, y, h, 11, () => {
      g.fillStyle = '#fff'
      g.fillRect(-26, -4, 52, 8)
      g.fillStyle = '#ffe9a8'
      rr(21, -12, 5, 7, 2)
      rr(21, 5, 5, 7, 2)
      g.fillStyle = tail
      rr(-27, -11, 4, 6, 1)
      rr(-27, 5, 4, 6, 1)
    })
    for (let z = 12; z <= 18; z += slices)
      layer(x, y, h, z, () => {
        g.fillStyle = z < 18 ? '#22303d' : roof
        rr(-15, -11, z < 18 ? 27 : 22, 22, 6)
      })
    layer(x, y, h, 18, () => {
      g.fillStyle = '#fff'
      g.fillRect(-15, -3.5, 22, 7)
    })
    layer(x, y, aim, 23, () => {
      g.fillStyle = '#1d1f24'
      rr(-7, -7, 14, 14, 7)
      rr(4, -3.5, 20, 7, 3)
      g.fillStyle = '#ffcf33'
      g.beginPath()
      g.arc(0, 0, 4, 0, TAU)
      g.fill()
    })
  }

  /** One car's tyre marks, dust, drift sparks and boost flame. */
  function trail(s, { x, y, h }, id, dt, low) {
    if (!(dt > 0)) return
    const sp = Math.hypot(s.vx, s.vy), last = lastSk[id]
    const rx = x - Math.cos(h) * 18, ry = y - Math.sin(h) * 18, pn = [-Math.sin(h) * 15, Math.cos(h) * 15], marks = !s.grass && sp > 90 && (s.drift || s.slip > 0.22)
    if (marks && last) {
      const q = skid.getContext('2d')
      q.strokeStyle = '#15161a50'
      q.lineWidth = 8
      for (const o of [-1, 1]) {
        q.beginPath()
        q.moveTo(last[0] + last[2] * o, last[1] + last[3] * o)
        q.lineTo(rx + pn[0] * o, ry + pn[1] * o)
        q.stroke()
      }
    }
    lastSk[id] = marks ? [rx, ry, ...pn] : null
    if (low && Math.random() < 0.5) return
    const o = Math.random() < 0.5 ? -1 : 1, a = rx + pn[0] * o, b = ry + pn[1] * o
    if (s.grass && sp > 80) puff(a, b, -s.vx * 0.15, -s.vy * 0.15, 0.45, 7, '#a98b52')
    else if (marks) puff(a, b, -s.vx * 0.1, -s.vy * 0.1, 0.5, 8, '#ffffff')
    if (s.drift && s.charge > 0) {
      const n = TUNING.stages.filter((q) => s.charge >= q).length
      if (n) puff(a, b, -s.vx * 0.3 + (Math.random() - 0.5) * 160, -s.vy * 0.3 + (Math.random() - 0.5) * 160, 0.25, 4.5, SPARK[n])
    }
    if (s.boost > 0) puff(rx - Math.cos(h) * 12, ry - Math.sin(h) * 12, -s.vx * 0.3, -s.vy * 0.3, 0.3, 10, SPARK[s.boostN])
  }

  function drawTarget(q) {
    const up = q.down > 0 ? 0.25 : 1
    g.fillStyle = '#00000033'
    g.beginPath()
    g.ellipse(q.x + 6, q.y + 8, 26 * up + 4, 20 * up + 3, 0, 0, TAU)
    g.fill()
    const [a, b] = lift(q.x, q.y, 18 * up)
    g.globalAlpha = q.down > 0 ? 0.45 : 1
    for (const [r, c] of [[27, '#fff'], [21, '#d9301f'], [14, '#fff'], [7, '#d9301f']]) {
      g.fillStyle = c
      g.beginPath()
      g.arc(a, b, r * (q.down > 0 ? 0.6 : 1), 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  }
  /** A sign standing by the track: its shape, colour and symbol all say what shooting it gives. */
  function drawSign({ x, y, perk, down }) {
    const [col, dark, ink] = SIGN_PAINT[perk], gone = down > 0
    const [a, b] = lift(x, y, gone ? 2 : 12)
    const shape = (o) => {
      g.beginPath()
      if (perk === 'speed') {
        g.moveTo(-34 - o, -22 - o)
        g.lineTo(10, -22 - o)
        g.lineTo(36 + o * 1.4, 0)
        g.lineTo(10, 22 + o)
        g.lineTo(-34 - o, 22 + o)
        g.lineTo(-18 - o, 0)
        g.closePath()
      } else if (perk === 'shield') {
        g.moveTo(0, -34 - o)
        g.lineTo(30 + o, -24 - o * 0.6)
        g.quadraticCurveTo(30 + o, 18, 0, 36 + o * 1.2)
        g.quadraticCurveTo(-30 - o, 18, -30 - o, -24 - o * 0.6)
        g.closePath()
      } else g.roundRect(-29 - o, -29 - o, 58 + o * 2, 58 + o * 2, 12)
    }
    g.save()
    g.globalAlpha = gone ? 0.45 : 1
    g.fillStyle = '#00000033'
    g.beginPath()
    g.ellipse(x + 8, y + 12, gone ? 22 : 34, gone ? 16 : 27, 0, 0, TAU)
    g.fill()
    g.translate(a, b)
    if (gone) g.scale(0.6, 0.6)
    g.translate(0, 6)
    shape(3)
    g.fillStyle = dark
    g.fill()
    g.translate(0, -6)
    shape(3)
    g.fillStyle = '#fff'
    g.fill()
    shape(-1.5)
    g.fillStyle = col
    g.fill()
    if (perk === 'speed') g.translate(1, 0)
    const k = perk === 'shield' ? 1.15 : 1.35
    g.scale(k, k)
    drawPerk(g, perk, ink)
    g.restore()
  }
  /** The striped bumper on its arm, springing out towards where the car aims. */
  function drawBumper(x, y, car) {
    if (!(car.block > 0)) return
    const age = FIGHT.block.time - car.block, out = Math.min(1, age / 0.06, car.block / 0.05 + 0.2)
    const plate = (o) => {
      g.beginPath()
      g.moveTo(50 - o, -40 - o)
      g.quadraticCurveTo(76 + o, 0, 50 - o, 40 + o)
      g.lineTo(42 - o, 37 + o)
      g.quadraticCurveTo(62 - o * 2, 0, 42 - o, -37 - o)
      g.closePath()
    }
    g.save()
    g.translate(x, y)
    g.rotate(car.s.aim)
    g.scale(0.5 + 0.5 * out, 0.5 + 0.5 * out)
    g.fillStyle = '#1d1f24'
    g.fillRect(10, -3, 44, 6)
    plate(4)
    g.fill()
    plate(0)
    // Bright while it can send a shot back.
    g.fillStyle = age < FIGHT.block.perfect ? '#fff' : '#d5d8de'
    g.fill()
    g.clip()
    g.fillStyle = age < FIGHT.block.perfect ? '#ff3b28' : '#b32a1c'
    for (const i of [-32, 0, 32]) g.fillRect(30, i - 8, 50, 16)
    g.restore()
  }
  function drawSpark(p, dt) {
    p.t -= dt
    if (p.t <= 0) return
    const f = 1 - p.t / 0.22
    g.lineCap = 'round'
    g.lineWidth = 4
    for (let i = 0; i < 9; i++) {
      const q = p.a - 1.1 + i * 0.27, far = (i % 2 ? 20 : 32) * (p.big ? 1.5 : 1)
      g.strokeStyle = i % 2 ? '#fff' : '#ffcf33'
      g.beginPath()
      g.moveTo(p.x + Math.cos(q) * lerp(9, far, f), p.y + Math.sin(q) * lerp(9, far, f))
      g.lineTo(p.x + Math.cos(q) * far, p.y + Math.sin(q) * far)
      g.stroke()
    }
    g.lineCap = 'butt'
  }
  function drawCrate({ x, y, down }) {
    if (down > 0) return
    g.save()
    g.translate(x, y)
    g.fillStyle = '#00000033'
    rr(-15, -11, 38, 38, 7)
    g.rotate(0.12)
    g.fillStyle = '#8b5a24'
    rr(-19, -19, 38, 38, 7)
    g.fillStyle = '#d79a4a'
    rr(-16, -18, 32, 32, 5)
    g.fillStyle = '#fff'
    rr(-2.5, -13, 5, 16, 2.5)
    rr(-2.5, 6, 5, 5, 2.5)
    g.restore()
  }
  function drawMine(m) {
    const f = Math.min(1, m.age / FIGHT.mine.flight), x = lerp(m.fx, m.x, f), y = lerp(m.fy, m.y, f), z = Math.sin(f * Math.PI) * 45
    g.fillStyle = '#00000040'
    g.beginPath()
    g.arc(x + 4, y + 5, 15, 0, TAU)
    g.fill()
    g.fillStyle = '#1d1f24'
    for (let i = 0; i < 8; i++) {
      g.beginPath()
      g.arc(x + Math.cos((i * TAU) / 8) * 14, y - z + Math.sin((i * TAU) / 8) * 14, 4, 0, TAU)
      g.fill()
    }
    g.beginPath()
    g.arc(x, y - z, 14, 0, TAU)
    g.fill()
    g.fillStyle = m.age < FIGHT.mine.arm || m.age % 0.6 < 0.35 ? '#ff4b3a' : '#7a1d15'
    g.beginPath()
    g.arc(x, y - z, 5.5, 0, TAU)
    g.fill()
  }
  /** Three pieces of ring, one per shield; a white ring while nothing can hit the car. */
  function drawShields(x, y, car) {
    if (car.spin > 0) return
    const R = 45
    if (car.safe > 0) {
      g.strokeStyle = car.safe % 0.3 < 0.2 ? '#ffffffd0' : '#ffffff50'
      g.lineWidth = 6
      g.beginPath()
      g.arc(x, y, R, 0, TAU)
      g.stroke()
      return
    }
    g.lineCap = 'round'
    for (let i = 0; i < FIGHT.shields; i++) {
      const on = i < car.shield, a = -Math.PI / 2 + (i * TAU) / FIGHT.shields + 0.14, b = a + TAU / FIGHT.shields - 0.28
      g.beginPath()
      g.arc(x, y, R, a, b)
      g.strokeStyle = on ? SHIELD_EDGE : '#0b3a5c55'
      g.lineWidth = 10
      g.stroke()
      if (!on) continue
      g.strokeStyle = car.grace > 0 ? '#fff' : SHIELD
      g.lineWidth = 6
      g.stroke()
    }
    g.lineCap = 'butt'
  }
  function drawShot(b) {
    if (b.kind === 'rocket') {
      g.save()
      g.translate(b.x, b.y)
      g.rotate(b.a)
      g.fillStyle = '#ffb01f'
      g.beginPath()
      g.arc(-24, 0, 6 + Math.random() * 3, 0, TAU)
      g.fill()
      drawRocket(g)
      g.restore()
      return
    }
    if (b.kind === 'bouncer') {
      g.fillStyle = '#1f5c12'
      g.beginPath()
      g.arc(b.x, b.y, 10, 0, TAU)
      g.fill()
      g.fillStyle = '#9dff5a'
      g.beginPath()
      g.arc(b.x, b.y, 7.5, 0, TAU)
      g.fill()
      return
    }
    const small = b.kind === 'scatter'
    g.lineCap = 'round'
    g.strokeStyle = b.by?.id ? PAINT[b.by.id][1] : small ? '#ff8a3a' : '#ffcf33'
    g.lineWidth = small ? 7 : 9
    g.beginPath()
    g.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02)
    g.lineTo(b.x, b.y)
    g.stroke()
    g.strokeStyle = '#fff'
    g.lineWidth = small ? 3 : 4
    g.stroke()
    g.lineCap = 'butt'
  }

  /** What one simulation event looks like. Sound, rumble, laps and words are the game's. */
  function event([e, a, b, c, d]) {
    if (e === 'block') sparks.push({ x: b, y: c, a: a.s.aim, t: 0.22, big: d })
    if (e === 'wall') {
      trauma = Math.min(1, trauma + a / 900)
      for (let i = 0; i < 8; i++) puff(b, c, (Math.random() - 0.5) * 260, (Math.random() - 0.5) * 260, 0.35, 4, '#fff')
    }
    if (e === 'hit')
      for (let i = 0; i < 14; i++) {
        const q = (i / 14) * TAU
        puff(a, b, Math.cos(q) * 240, Math.sin(q) * 240, 0.4, 6, i % 2 ? '#ffcf33' : '#d9301f')
      }
    if (e === 'boost') trauma = Math.min(1, trauma + 0.12 * a)
    if (e === 'ping') for (let i = 0; i < 4; i++) puff(a, b, (Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, 0.25, 3, '#9dff5a')
    if (e === 'crate') for (let i = 0; i < 10; i++) puff(b, c, (Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.4, 6, i % 2 ? '#d79a4a' : '#fff')
    if (e === 'boom')
      for (let i = 0; i < 18; i++) {
        const q = (i / 18) * TAU, v = 120 + Math.random() * 220
        puff(a, b, Math.cos(q) * v, Math.sin(q) * v, 0.55, 11, ['#ffb01f', '#ff5a2a', '#fff', '#5a5e68'][i % 4])
      }
    if (e === 'hurt' || e === 'out')
      for (let i = 0; i < (e === 'out' ? 16 : 8); i++) {
        const q = Math.random() * TAU
        puff(a.s.x, a.s.y, a.s.vx * 0.5 + Math.cos(q) * 260, a.s.vy * 0.5 + Math.sin(q) * 260, 0.35, 5, e === 'out' ? '#fff' : SHIELD)
      }
  }

  /** Clean track, camera on the car. */
  const shake = (much) => (trauma = Math.min(1, trauma + much))

  function reset(s) {
    freshSkid()
    lastSk = []
    parts = []
    sparks = []
    trauma = 0
    cam.x = s.x
    cam.y = s.y
  }

  /**
   * Draw the car s into rect. dt 0 holds everything still (paused); al is how far between the last
   * two physics steps this frame falls. calm: no shake, less zoom. low: fewer extras for a slow device.
   * hold: { x, y, z } fixes the camera, for still pictures. world: the fight from combat.js that s is part of.
   */
  function draw(ctx, rect, s, dt, al, { calm = false, low = false, hold = null, world = null } = {}) {
    g = ctx
    vw = rect.w
    vh = rect.h
    ox0 = rect.x
    oy0 = rect.y
    base = Math.sqrt((vw * vh) / (1250 * 700))
    const x = lerp(s.px, s.x, al), y = lerp(s.py, s.y, al), sp = Math.hypot(s.vx, s.vy), C = TUNING.camera, K = 1 - Math.exp(-C.smooth * dt)
    const hw = vw / 2 / base, hh = vh / 2 / base
    const tx = clamp(x + s.vx * C.ahead, Math.min(hw, W / 2), Math.max(W - hw, W / 2)), ty = clamp(y + s.vy * C.ahead, Math.min(hh, H / 2), Math.max(H - hh, H / 2))
    cam.x += (tx - cam.x) * K
    cam.y += (ty - cam.y) * K
    cam.z += (1 - C.zoomOut * clamp(sp / 700, 0, 1) * (calm ? 0.5 : 1) - cam.z) * K * 0.6
    if (hold) Object.assign(cam, hold)
    const k = base * cam.z
    g.save()
    g.beginPath()
    g.rect(rect.x, rect.y, vw, vh)
    g.clip()
    g.fillStyle = GRASS
    g.fillRect(rect.x, rect.y, vw, vh)
    let ox = 0, oy = 0
    trauma = Math.max(0, trauma - dt * 2.2)
    if (!calm && dt > 0) {
      const m = trauma * trauma * 12
      ox = (Math.random() - 0.5) * m
      oy = (Math.random() - 0.5) * m
    }
    g.translate(rect.x + vw / 2, rect.y + vh / 2)
    g.scale(k, k)
    g.translate(-cam.x - ox, -cam.y - oy)
    if (vector) paintGround(g)
    else drawGround(g, low ? 1 : 1.4, cam.x + ox - hw / cam.z, cam.y + oy - hh / cam.z, cam.x + ox + hw / cam.z, cam.y + oy + hh / cam.z)
    const cars = world ? world.cars : [{ s, id: 0 }]
    const pose = (q) => ({ x: lerp(q.px, q.x, al), y: lerp(q.py, q.y, al), h: q.ph + wrap(q.h - q.ph) * al })
    /* tyre marks */
    for (const car of cars) trail(car.s, pose(car.s), car.id, dt, low)
    g.drawImage(skid, 0, 0, W, H)
    if (world) {
      world.crates.forEach(drawCrate)
      world.mines.forEach(drawMine)
      for (const b of world.blasts) {
        const f = 1 - b.t / b.m
        g.globalAlpha = 0.55 * (1 - f)
        g.fillStyle = '#ffcf33'
        g.beginPath()
        g.arc(b.x, b.y, b.r * (0.4 + 0.6 * Math.sqrt(f)), 0, TAU)
        g.fill()
        g.globalAlpha = 1
      }
    }
    for (const p of parts) {
      p.t -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.t > 0) {
        g.globalAlpha = clamp(p.t / p.m, 0, 1) * 0.75
        g.fillStyle = p.c
        g.beginPath()
        g.arc(p.x, p.y, p.r * (1.5 - (p.t / p.m) * 0.5), 0, TAU)
        g.fill()
      }
    }
    g.globalAlpha = 1
    parts = parts.filter((p) => p.t > 0)
    // The signs show their perks only in a world that gives them; the bare track has plain targets.
    if (!world) targets.forEach(drawTarget)
    if (s.aiming) {
      g.strokeStyle = '#ffffffb0'
      g.lineWidth = 4
      g.setLineDash([12, 14])
      g.beginPath()
      g.moveTo(x + Math.cos(s.aim) * 44, y + Math.sin(s.aim) * 44)
      g.lineTo(x + Math.cos(s.aim) * 260, y + Math.sin(s.aim) * 260)
      g.stroke()
      g.setLineDash([])
    }
    for (const car of cars) {
      const q = car.s, p = pose(q)
      drawCar(p.x, p.y, p.h + (car.turn ?? 0), clamp(q.yaw * 0.16, -0.5, 0.5), q.aim + (car.turn ?? 0), PAINT[car.id])
      if (world) {
        drawShields(p.x, p.y, car)
        drawBumper(p.x, p.y, car)
      }
      if (world && dt > 0) for (const b of world.shots) if (b.kind === 'rocket' && b.by === car && Math.random() < 0.6) puff(b.x - Math.cos(b.a) * 26, b.y - Math.sin(b.a) * 26, 0, 0, 0.4, 7, '#ffffff')
    }
    ;(world ? world.shots : s.shots).forEach(drawShot)
    for (const p of sparks) drawSpark(p, dt)
    sparks = sparks.filter((p) => p.t > 0)
    for (const t of trees) {
      const cols = t.k < 0.5 ? ['#3f8a3a', '#54a548', '#6fbd58'] : ['#2f7a45', '#439455', '#5cab66']
      if (Math.abs(t.x - cam.x) > (vw / base) * 0.7 + 80 || Math.abs(t.y - cam.y) > (vh / base) * 0.7 + 80) continue
      g.fillStyle = '#0000002e'
      g.beginPath()
      g.arc(t.x + 12, t.y + 14, t.r, 0, TAU)
      g.fill()
      ;[[10, 1], [34, 0.8], [54, 0.5]].forEach(([z, r], i) => {
        const [a, b] = lift(t.x, t.y, z)
        g.fillStyle = cols[i]
        g.beginPath()
        g.arc(a, b, t.r * r, 0, TAU)
        g.fill()
      })
    }
    if (world) targets.forEach(drawSign)
    g.restore()
  }

  return {
    cam,
    draw,
    event,
    shake,
    reset,
    /** Where a point on the track shows on the screen, in the units of the rect it was drawn into. */
    toScreen: (x, y) => [(x - cam.x) * cam.z * base + ox0 + vw / 2, (y - cam.y) * cam.z * base + oy0 + vh / 2]
  }
}
