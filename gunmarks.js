// The gun, shown at the car instead of in a corner: a ring round it with one piece for each shot, and a badge
// that jumps out over it saying what a crate gave. Both are drawn on the 2D canvas over the race.

import { GUNS, UPGRADES } from './guns.js'
import { WEAPON_ICONS, drawPerk } from './icons.js'

const DARK = '#1a1230', TAU = Math.PI * 2, clamp = (v) => Math.max(0, Math.min(1, v))
/** Each thing a crate gives has a colour of its own, the same on its badge and on the ring. */
export const COLOURS = { blaster: '#ffcf33', scatter: '#ff8a3a', rocket: '#ff5a47', bouncer: '#9dff5a', quick: '#5fd0ff', shield: '#7fe3ff', turbo: '#e05cff' }
/** Seconds the badge stays over the car, and then takes to drop into the ring. */
export const BADGE = { stay: 1.6, drop: 0.3 }

/** What the ring shows: { size, full, colour, loading }, or null for a car with nothing to fire. full counts parts of a shot while it reloads. */
export function ringOf(car) {
  if (!car.gun || car.spin > 0) return null
  const { kind, n } = car.gun, { shots, reload } = GUNS[kind], loading = car.load > 0
  return { size: shots, loading, full: loading ? shots * clamp(1 - car.load / reload) : n, colour: loading ? '#ffffff' : car.quick > 0 && kind === 'blaster' ? COLOURS.quick : COLOURS[kind] }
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

/** How big the badge is and how far it has dropped, t seconds after the crate; null once it is gone. calm: no bounce. */
export function badgeAt(t, calm = false) {
  if (t < 0 || t > BADGE.stay + BADGE.drop) return null
  const size = calm ? 1 : t < 0.14 ? 0.4 + (t / 0.14) * 0.85 : t < 0.24 ? 1.25 - ((t - 0.14) / 0.1) * 0.25 : 1
  return { size, dropped: clamp((t - BADGE.stay) / BADGE.drop) }
}

/** kind: what the crate gave. font(size) is the font to say it in; scale follows Text size; box is what it must stay inside. */
export function drawBadge(g, kind, t, at, { font, scale = 1, calm = false, box }) {
  const how = badgeAt(t, calm)
  if (!how) return
  const { size, dropped } = how, ink = COLOURS[kind], u = 1.35 * scale
  g.save()
  g.font = font(25)
  const w = g.measureText(UPGRADES[kind]).width + 68, half = (w / 2) * u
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
  g.fillText(UPGRADES[kind], -w / 2 + 52, 1)
  g.translate(-w / 2 + 26, 0)
  g.scale(0.68, 0.68)
  if (WEAPON_ICONS[kind]) {
    if (kind === 'rocket') g.rotate(-0.6)
    WEAPON_ICONS[kind](g)
  } else drawPerk(g, kind === 'turbo' ? 'speed' : kind, ink)
  g.restore()
}
