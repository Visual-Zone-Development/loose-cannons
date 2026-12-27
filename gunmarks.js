// The gun, shown at the car instead of in a corner: a ring round it with one piece for each shot, and a badge
// that jumps out over it for a wreck. Both are drawn on the 2D canvas over the race.

import { BODY } from './body.js'
import { GUNS } from './guns.js'
import { drawPart } from './icons.js'

const DARK = '#1a1230', TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v))
const GOLD = '#ffcf33'
/** What a badge can say: { text, icon, colour }. */
export const BADGES = {
  wreck: { text: 'Wreck', icon: 'damage', colour: GOLD },
  leader: { text: 'Leader down', icon: 'damage', colour: GOLD }
}
/** Seconds the badge stays over the car, and then takes to drop into the ring. */
export const BADGE = { stay: 1.6, drop: 0.3 }

/** What the ring shows: { size, full, colour }, or null for a car with nothing to fire. full counts parts of a shot while it reloads. */
export function ringOf(car) {
  if (!car.gun || car.spin > 0) return null
  const { shots, reload } = GUNS.twin, loading = car.load > 0
  // In a battle there is no clip: one ring, full again when the next shot is ready.
  if (car.steady) return { size: 1, full: clamp(1 - car.gap / GUNS.battle.gap), colour: GOLD }
  return { size: shots, full: loading ? shots * clamp(1 - car.load / reload) : car.gun.n, colour: loading ? '#ffffff' : GOLD }
}

/** at: { x, y, k } on the screen, k being how long 50 units of track are there. */
export function drawRing(g, car, at) {
  const ring = ringOf(car)
  if (!ring) return
  const { size, full, colour } = ring, r = at.k * 1.12, gap = Math.min(0.16, 0.8 / size + 0.04), step = TAU / size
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
    arc(from - 0.05, from + long + 0.05, 0.29, DARK)
    arc(from, from + long, 0.17, '#4a4068')
    if (part > 0) arc(from, from + long * part, 0.17, colour)
  }
  g.restore()
}

/** The health bar's place above the ring: { x, y, w, h }. */
export const barAt = (at) => ({ x: at.x - at.k * 1.05, y: at.y - at.k * 1.5, w: at.k * 2.1, h: at.k * 0.3 })
/** What the health bar shows: { left (0 to 1), colour }, or null for a car that is out. */
export function healthMark(car) {
  if (car.spin > 0) return null
  return { left: clamp(car.health / BODY.health), colour: car.health <= GUNS.smoking ? '#ff4a3c' : '#6fdc5a' }
}
/** Your health, always above the ring, never under it. */
export function drawHealth(g, car, at) {
  const mark = healthMark(car)
  if (!mark) return
  const { x, y, w, h } = barAt(at), edge = Math.max(2.5, h * 0.2)
  g.save()
  g.fillStyle = DARK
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
