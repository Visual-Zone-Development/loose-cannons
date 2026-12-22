// Everything on the track is drawn here: ground, tyre marks, sparks, targets, the car, trees and
// the camera. The drawing is the design page's, unchanged; it only learned to draw into any
// rectangle, so the game, the title screen and the cover art all show the same track.
import { TAU, clamp, wrap, lerp, TUNING, W, H, S, at, dirAt, START, near, LIMIT, rnd, targets } from './sim.js'

const GRASS = '#86c95c'
const SPARK = ['#fff', '#4db8ff', '#ffb01f', '#e05cff']

const outline = () => {
  const p = new Path2D()
  S.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)))
  p.closePath()
  return p
}

const trees = []
for (let i = 0; i < 900 && trees.length < 130; i++) {
  const x = rnd() * W, y = rnd() * H, r = 24 + rnd() * 20
  if (near(x, y)[1] > LIMIT + r + 16 && ((x - 2090) / 360) ** 2 + ((y - 410) / 200) ** 2 > 1.15 && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < (t.r + r) * 0.8) && !targets.some((t) => Math.hypot(t.x - x, t.y - y) < r + 48) && !(x > 850 && x < 1420 && y > 1690)) trees.push({ x, y, r, k: rnd() })
}
trees.sort((a, b) => a.y - b.y)

/** The ground, in world units, on any context: pond, barrier, grass verge, kerbs, road, start line. */
export function paintGround(x) {
  x.save()
  x.lineJoin = 'round'
  const p = outline()
  x.fillStyle = GRASS
  x.fillRect(0, 0, W, H)
  x.fillStyle = '#5fb7de'
  x.beginPath()
  x.ellipse(2090, 410, 330, 170, -0.12, 0, TAU)
  x.fill()
  x.strokeStyle = '#f0dfa6'
  x.lineWidth = 16
  x.stroke()
  x.strokeStyle = '#ffffff55'
  x.lineWidth = 5
  for (const [a, b, l] of [[1950, 360, 90], [2130, 440, 130], [2240, 340, 70]]) {
    x.beginPath()
    x.moveTo(a, b)
    x.lineTo(a + l, b)
    x.stroke()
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

// The painted ground is shared by every view, and painted again only when its sharpness changes.
let ground = null
let groundScale = 0
function groundAt(scale) {
  if (groundScale !== scale) {
    ground = layerCanvas(scale)
    paintGround(ground.getContext('2d'))
    groundScale = scale
  }
  return ground
}

/**
 * One camera on the track, with its own tyre marks and particles.
 * vector: paint the ground as shapes every time (for big still pictures); skidScale: sharpness of the marks.
 */
export function createView({ vector = false, skidScale = 0.7 } = {}) {
  const cam = { x: 0, y: 0, z: 1 }
  let parts = []
  let trauma = 0
  let lastSk = null
  let vw = 1, vh = 1, base = 1, ox0 = 0, oy0 = 0
  const skid = layerCanvas(skidScale)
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
  function drawCar(x, y, h, steer, aim) {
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
    for (let z = 4; z <= 11; z++)
      layer(x, y, h, z, () => {
        g.fillStyle = z < 11 ? '#a81f13' : '#ef4330'
        rr(-27, -14, 54, 28, 9)
      })
    layer(x, y, h, 11, () => {
      g.fillStyle = '#fff'
      g.fillRect(-26, -4, 52, 8)
      g.fillStyle = '#ffe9a8'
      rr(21, -12, 5, 7, 2)
      rr(21, 5, 5, 7, 2)
      g.fillStyle = '#8a130b'
      rr(-27, -11, 4, 6, 1)
      rr(-27, 5, 4, 6, 1)
    })
    for (let z = 12; z <= 18; z++)
      layer(x, y, h, z, () => {
        g.fillStyle = z < 18 ? '#22303d' : '#ff6652'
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

  /** What one simulation event looks like. Sound, rumble, laps and words are the game's. */
  function event([e, a, b, c]) {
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
  }

  /** Clean track, camera on the car. */
  function reset(s) {
    skid.getContext('2d').clearRect(0, 0, W, H)
    lastSk = null
    parts = []
    trauma = 0
    cam.x = s.x
    cam.y = s.y
  }

  /**
   * Draw the car s into rect. dt 0 holds everything still (paused); al is how far between the last
   * two physics steps this frame falls. calm: no shake, less zoom. low: fewer extras for a slow device.
   * hold: { x, y, z } fixes the camera, for still pictures.
   */
  function draw(ctx, rect, s, dt, al, { calm = false, low = false, hold = null } = {}) {
    g = ctx
    vw = rect.w
    vh = rect.h
    ox0 = rect.x
    oy0 = rect.y
    base = Math.sqrt((vw * vh) / (1250 * 700))
    const x = lerp(s.px, s.x, al), y = lerp(s.py, s.y, al), h = s.ph + wrap(s.h - s.ph) * al, sp = Math.hypot(s.vx, s.vy), C = TUNING.camera, K = 1 - Math.exp(-C.smooth * dt)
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
    else g.drawImage(groundAt(low ? 1 : 1.4), 0, 0, W, H)
    /* tyre marks */
    const rx = x - Math.cos(h) * 18, ry = y - Math.sin(h) * 18, pn = [-Math.sin(h) * 15, Math.cos(h) * 15], marks = !s.grass && sp > 90 && (s.drift || s.slip > 0.22)
    if (dt > 0) {
      if (marks && lastSk) {
        const q = skid.getContext('2d')
        q.strokeStyle = '#15161a50'
        q.lineWidth = 8
        for (const o of [-1, 1]) {
          q.beginPath()
          q.moveTo(lastSk[0] + lastSk[2] * o, lastSk[1] + lastSk[3] * o)
          q.lineTo(rx + pn[0] * o, ry + pn[1] * o)
          q.stroke()
        }
      }
      lastSk = marks ? [rx, ry, ...pn] : null
    }
    g.drawImage(skid, 0, 0, W, H)
    if (dt > 0 && !(low && Math.random() < 0.5)) {
      const o = Math.random() < 0.5 ? -1 : 1, a = rx + pn[0] * o, b = ry + pn[1] * o
      if (s.grass && sp > 80) puff(a, b, -s.vx * 0.15, -s.vy * 0.15, 0.45, 7, '#a98b52')
      else if (marks) puff(a, b, -s.vx * 0.1, -s.vy * 0.1, 0.5, 8, '#ffffff')
      if (s.drift && s.charge > 0) {
        const n = TUNING.stages.filter((q) => s.charge >= q).length
        if (n) puff(a, b, -s.vx * 0.3 + (Math.random() - 0.5) * 160, -s.vy * 0.3 + (Math.random() - 0.5) * 160, 0.25, 4.5, SPARK[n])
      }
      if (s.boost > 0) puff(rx - Math.cos(h) * 12, ry - Math.sin(h) * 12, -s.vx * 0.3, -s.vy * 0.3, 0.3, 10, SPARK[s.boostN])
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
    for (const q of targets) {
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
    drawCar(x, y, h, clamp(s.yaw * 0.16, -0.5, 0.5), s.aim)
    g.lineCap = 'round'
    for (const b of s.shots) {
      g.strokeStyle = '#ffcf33'
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02)
      g.lineTo(b.x, b.y)
      g.stroke()
      g.strokeStyle = '#fff'
      g.lineWidth = 4
      g.stroke()
    }
    g.lineCap = 'butt'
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
    g.restore()
  }

  return {
    cam,
    draw,
    event,
    reset,
    /** Where a point on the track shows on the screen, in the units of the rect it was drawn into. */
    toScreen: (x, y) => [(x - cam.x) * cam.z * base + ox0 + vw / 2, (y - cam.y) * cam.z * base + oy0 + vh / 2]
  }
}
