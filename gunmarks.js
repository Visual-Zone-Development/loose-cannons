// The gun, shown at the car instead of in a corner: a ring round it with one piece for each shot, and a badge
// that jumps out over it when something big happens: a wreck that pays, the car frozen or on fire. Both are drawn on the 2D canvas over the race.

import { GUNS, loadTime } from './guns.js'
import { drawPart } from './icons.js'

const DARK = '#1a1230', TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v))
/** The ring's colour is the ammo's, or the gun's own without any. */
export const COLOURS = { blaster: '#ffcf33', clip: '#ffcf33', burst: '#ffcf33', long: '#ff9ee0', scatter: '#ff8a3a', rocket: '#ff5a47', mortar: '#ff8f5a', mines: '#ffc49a', boomerang: '#9dff5a', charge: '#fff08a', ice: '#8fe4ff', fire: '#ff7a2a', blast: '#ffb347', shock: '#c9a2ff', leech: '#ff6f9c', gold: '#ffe58a', pierce: '#dff3ff', slug: '#d6b48a' }
/** What a badge can say: { text, icon (a part's), colour }. */
export const BADGES = {
  frozen: { text: 'Frozen', icon: 'ice', colour: COLOURS.ice },
  alight: { text: 'On fire', icon: 'fire', colour: COLOURS.fire },
  jolt: { text: 'Shocked', icon: 'shock', colour: COLOURS.shock },
  primed: { text: 'Nitro ready', icon: 'nitro', colour: '#c98bff' },
  wreck: { text: 'Wreck', icon: 'gold', colour: COLOURS.blaster },
  leader: { text: 'Leader down', icon: 'gold', colour: COLOURS.blaster },
  hay: { text: 'Hay', icon: 'gold', colour: COLOURS.blaster }
}
/** Seconds the badge stays over the car, and then takes to drop into the ring. */
export const BADGE = { stay: 1.6, drop: 0.3 }

/** What the ring shows: { size, full, colour, loading }, or null for a car with nothing to fire. full counts parts of a shot while it reloads. */
export function ringOf(car) {
  if (!car.gun || car.spin > 0) return null
  const { kind, n } = car.gun, { shots } = GUNS[kind], loading = car.load > 0
  return { size: shots, loading, full: loading ? shots * clamp(1 - car.load / loadTime(car)) : n, colour: loading ? '#ffffff' : COLOURS[car.parts?.ammo ?? kind] }
}

/** at: { x, y, k } on the screen, k being how long 50 units of track are there. */
export function drawRing(g, car, at) {
  const ring = ringOf(car)
  if (!ring) return
  const { size, full, colour, loading } = ring, r = at.k * 1.12, gap = size > 2 ? 0.16 : 0.12, step = TAU / size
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
    if (part > 0) {
      g.globalAlpha = loading ? 0.75 : 1
      arc(from, from + long * part, 0.17, colour)
      g.globalAlpha = 1
    }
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
  const x = Math.max(box.x + half, Math.min(box.x + box.w - half, at.x)), y = Math.max(box.y + 26 * u, at.y - at.k * 1.25 - 26 * u)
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
