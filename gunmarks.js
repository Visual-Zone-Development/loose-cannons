// The gun, shown at the car instead of in a corner: a ring round it with one piece for each shot, and a badge
// that jumps out over it when something big happens: a wreck that pays, the car frozen or on fire. Both are drawn on the 2D canvas over the race.

import { GUNS, bigNext, growth, loadTime } from './guns.js'
import { drawPart } from './icons.js'
import { GROWN, has, healthOf, powerOf } from './parts.js'

const DARK = '#1a1230', TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v))
/** The ring's colour is the ammo's, or the gun's own without any. */
export const COLOURS = { blaster: '#ffcf33', burst: '#ffcf33', long: '#ff9ee0', scatter: '#ff8a3a', rocket: '#ff5a47', mines: '#ffc49a', boomerang: '#9dff5a', charge: '#fff08a', ice: '#8fe4ff', fire: '#ff7a2a', blast: '#ffb347', shock: '#c9a2ff', leech: '#ff6f9c', pierce: '#dff3ff', slug: '#d6b48a' }
const BIG = '#ff6a1a'
/** What a badge can say: { text, icon (a part's), colour }. */
export const BADGES = {
  frozen: { text: 'Frozen', icon: 'ice', colour: COLOURS.ice },
  alight: { text: 'You are on fire', icon: 'fire', colour: COLOURS.fire },
  jolt: { text: 'Shocked', icon: 'shock', colour: COLOURS.shock },
  wound: { text: 'Pull out!', icon: 'sling', colour: '#5ff0e6' },
  wreck: { text: 'Wreck', icon: 'damage', colour: COLOURS.blaster },
  leader: { text: 'Leader down', icon: 'damage', colour: COLOURS.blaster }
}
/** Seconds the badge stays over the car, and then takes to drop into the ring. */
export const BADGE = { stay: 1.6, drop: 0.3 }

/** What the ring shows: { size, full, colour, loading, big }, or null for a car with nothing to fire. full counts parts of a shot while it reloads; big: the last piece is a big shot, and 'next' once it is the only one left. */
export function ringOf(car) {
  if (!car.gun || car.spin > 0) return null
  const { kind, n } = car.gun, { shots } = GUNS[kind], loading = car.load > 0
  // In a battle there is no clip: one ring, full again when the next shot is ready.
  if (car.steady) return { size: 1, loading: false, full: clamp(1 - car.gap / GUNS[kind].battle[0]), colour: COLOURS[car.parts?.ammo ?? kind], big: false }
  return { size: shots, loading, full: loading ? shots * clamp(1 - car.load / loadTime(car)) : n, colour: loading ? '#ffffff' : COLOURS[car.parts?.ammo ?? kind], big: bigNext(car) ? 'next' : has(car, 'last') }
}

/** at: { x, y, k } on the screen, k being how long 50 units of track are there. */
export function drawRing(g, car, at) {
  const ring = ringOf(car)
  if (!ring) return
  const { size, full, colour, loading, big } = ring, r = at.k * 1.12, gap = size > 2 ? 0.16 : 0.12, step = TAU / size
  g.save()
  g.translate(at.x, at.y)
  // It lies on the road, and the camera looks down at a slant.
  g.scale(1, 0.8)
  g.lineCap = 'butt'
  const arc = (from, to, width, ink) => {
    g.lineWidth = at.k * width
    g.strokeStyle = ink
    g.beginPath()
    g.arc(0, 0, r, from, to)
    g.stroke()
  }
  for (let i = 0; i < size; i++) {
    const from = -Math.PI / 2 + i * step + gap / 2, long = step - gap, part = clamp(full - i)
    // The big one is fat and orange, and is the last to go.
    const fat = big && !i ? (big === 'next' ? 0.36 : 0.26) : 0.17
    arc(from - 0.05, from + long + 0.05, fat + 0.12, DARK)
    arc(from, from + long, fat, '#4a4068')
    if (part > 0) {
      g.globalAlpha = loading ? 0.75 : 1
      arc(from, from + long * part, fat, big && !i ? BIG : colour)
      g.globalAlpha = 1
    }
  }
  g.restore()
}

/** The arcs under the ring, for what a speed part has in store: [how full, colour, ready]. A slingshot shows only while it winds up. */
export function storesOf(car) {
  if (car.spin > 0) return []
  const out = []
  if (has(car, 'nitro')) out.push([car.tank, '#c98bff', car.tank >= 1])
  if (has(car, 'jets')) out.push([car.tank, '#5fd0ff', car.tank >= 1])
  if (has(car, 'sling') && car.sling > 0) out.push([car.sling, '#2fd0c8', car.sling >= 1])
  return out
}
export function drawStores(g, car, at) {
  storesOf(car).forEach(([full, colour, ready], i) => {
    const r = at.k * (1.52 + i * 0.34), from = Math.PI * 0.84, to = Math.PI * 0.16
    g.save()
    g.translate(at.x, at.y)
    g.scale(1, 0.8)
    for (const [width, ink, end] of [[0.32, DARK, 1], [0.18, '#4a4068', 1], [0.18, ready ? '#ffffff' : colour, full], ...(ready ? [[0.1, colour, 1]] : [])]) {
      if (!(end > 0)) continue
      const more = width > 0.3 ? 0.04 : 0
      g.lineWidth = at.k * width
      g.strokeStyle = ink
      g.beginPath()
      g.arc(0, 0, r, from + more, from + (to - from) * end - more, true)
      g.stroke()
    }
    g.restore()
  })
}

/** The health bar's place above the ring: { x, y, w, h }. */
export const barAt = (at) => ({ x: at.x - at.k * 1.05, y: at.y - at.k * 1.5, w: at.k * 2.1, h: at.k * 0.3 })
/** What the health bar shows: { left (0 to 1), colour, burning }, or null for a car that is out. */
export function healthMark(car) {
  if (car.spin > 0) return null
  const burning = car.burn > 0, weak = car.health <= GUNS.smoking
  return { left: clamp(car.health / healthOf(car)), colour: burning ? COLOURS.fire : weak ? '#ff4a3c' : '#6fdc5a', burning }
}
/** The thin gold bar over your health: how near the weapon is to its next level. Gone once it is fully grown. Its place: { x, y, w, h }. */
export function growthAt(at) {
  const { x, y, w, h } = barAt(at)
  return { x, y: y - h * 0.86, w, h: h * 0.42 }
}
export function drawGrowth(g, car, at) {
  if (car.spin > 0 || car.steady || powerOf(car) >= GROWN) return
  const { x, y, w, h } = growthAt(at), edge = Math.max(2, h * 0.35), f = growth(car)
  g.fillStyle = DARK
  g.beginPath()
  g.roundRect(x - edge, y - edge, w + edge * 2, h + edge * 2, h * 0.6)
  g.fill()
  g.fillStyle = '#5a4f78'
  g.fillRect(x, y, w, h)
  g.fillStyle = COLOURS.blaster
  if (f > 0) g.fillRect(x, y, Math.max(h, w * f), h)
}
/** Your health, always above the ring, never under it. On fire it turns orange behind a flame and flickers. */
export function drawHealth(g, car, at, t = 0, calm = false) {
  const mark = healthMark(car)
  if (!mark) return
  const { x, y, w, h } = barAt(at), edge = Math.max(2.5, h * 0.2)
  g.save()
  g.fillStyle = mark.burning && !calm && Math.sin(t * 22) > 0 ? '#ffd23a' : DARK
  g.beginPath()
  g.roundRect(x - edge, y - edge, w + edge * 2, h + edge * 2, h * 0.5)
  g.fill()
  g.fillStyle = '#5a4f78'
  g.beginPath()
  g.roundRect(x, y, w, h, h * 0.32)
  g.fill()
  if (mark.left > 0) {
    g.fillStyle = mark.colour
    g.beginPath()
    g.roundRect(x, y, Math.max(h * 0.5, w * mark.left), h, h * 0.32)
    g.fill()
  }
  if (mark.burning) {
    g.fillStyle = DARK
    g.beginPath()
    g.arc(x - h * 0.3, y + h / 2, h * 1.05, 0, TAU)
    g.fill()
    drawPart(g, 'fire', x - h * 0.3, y + h / 2, h * 1.55, '#ffb01f')
  }
  g.restore()
}

/**
 * The wind, beside the car: an arrow the way it will push, hollow and blinking before a gust and solid while it blows, gold when it is
 * behind you. storm: as storm.js keeps it; heading: the way the car travels.
 */
export function drawWind(g, storm, heading, at, calm = false) {
  const { warn = 0, gust = 0, wind, amt } = storm
  if (!(amt > 0.3) || !(warn > 0)) return
  const blowing = gust > 0, x = Math.cos(wind), y = Math.sin(wind) * 0.8, behind = Math.cos(wind - heading) > 0.5, u = at.k, far = u * (2.1 + (blowing && !calm ? gust * 0.35 : 0))
  g.save()
  g.translate(at.x + x * far, at.y + y * far)
  g.rotate(Math.atan2(y, x))
  g.globalAlpha = blowing ? 1 : calm ? 0.8 : 0.55 + 0.45 * Math.abs(Math.sin(warn * Math.PI * 2.5))
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(u * 0.85, 0)
  for (const [a, b] of [[0.1, 0.62], [0.1, 0.27], [-0.75, 0.27], [-0.75, -0.27], [0.1, -0.27], [0.1, -0.62]]) g.lineTo(a * u, b * u)
  g.closePath()
  g.lineWidth = u * 0.26
  g.strokeStyle = DARK
  g.stroke()
  g.fillStyle = blowing ? (behind ? COLOURS.blaster : '#ffffff') : DARK
  g.fill()
  g.lineWidth = u * 0.1
  g.strokeStyle = behind ? COLOURS.blaster : '#ffffff'
  g.stroke()
  g.restore()
}

/** How big the badge is and how far it has dropped, t seconds in; null once it is gone. calm: no bounce. */
export function badgeAt(t, calm = false) {
  if (t < 0 || t > BADGE.stay + BADGE.drop) return null
  const size = calm ? 1 : t < 0.14 ? 0.4 + (t / 0.14) * 0.85 : t < 0.24 ? 1.25 - ((t - 0.14) / 0.1) * 0.25 : 1
  return { size, dropped: clamp((t - BADGE.stay) / BADGE.drop) }
}

/** badge: { text, icon, colour }. font(size) is the font to say it in; scale follows Text size; box is what it must stay inside. */
export function drawBadge(g, { text, icon, colour: ink }, t, at, { font, scale = 1, calm = false, box }) {
  const how = badgeAt(t, calm)
  if (!how) return
  const { size, dropped } = how, u = 1.2 * scale
  g.save()
  g.font = font(25)
  const w = g.measureText(text).width + 68, half = (w / 2) * u
  const x = Math.max(box.x + half, Math.min(box.x + box.w - half, at.x)), y = Math.max(box.y + 26 * u, at.y - at.k * 2.05 - 26 * u)
  g.translate(x + (at.x - x) * dropped, y + (at.y - y) * dropped)
  g.scale(u * size * (1 - dropped * 0.8), u * size * (1 - dropped * 0.8))
  g.fillStyle = DARK
  g.beginPath()
  g.roundRect(-w / 2 - 3, -26, w + 6, 52, 14)
  g.fill()
  g.fillStyle = ink
  g.beginPath()
  g.roundRect(-w / 2, -23, w, 46, 12)
  g.fill()
  g.fillStyle = DARK
  g.beginPath()
  g.arc(-w / 2 + 26, 0, 18, 0, TAU)
  g.fill()
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(text, -w / 2 + 52, 1)
  drawPart(g, icon, -w / 2 + 26, 0, 24, ink)
  g.restore()
}
