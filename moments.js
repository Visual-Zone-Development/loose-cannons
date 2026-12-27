// Route coordinates are samples along the main road. Keep the set pieces outside
// both forks so taking the alternate road never skips the feature.
import { at, dirAt, trackId, DT } from './sim.js'

// Shader surface codes: 1 chevrons, 2 surf, 3 ice, 4 staggered gates, 5 boards.
export const MOMENTS = {
  picnic: { hint: 'Aim for pink', surface: 1, k: 976, span: 37, theme: 'picnic', colour: '#ff4565', note: 'Balloon Dash • Hit the pink carpet for a run at the jump.' },
  palm: { hint: 'Hit the boardwalk ramp', surface: 2, k: 532, span: 35, theme: 'palm', colour: '#42e6ef', note: 'Surf Break • Take the beach or climb the dunes. Jump off the boardwalk.' },
  timber: { hint: 'Ride the boards', surface: 5, k: 142, span: 64, theme: 'timber', colour: '#ffc35b', note: 'Saw Run • Race the boards before the bridge gives way.' },
  driftwood: { hint: 'Drift for charge', k: 747, span: 94, theme: 'driftwood', colour: '#76f7da', note: 'Breaker Bends • Drift between the buoys to charge faster.' },
  pinewood: { hint: 'Ice • Grip at edges', surface: 3, k: 535, span: 82, theme: 'pinewood', colour: '#a2eaff', note: 'Frozen Lake • Slide over the ice and dodge the crossing train.' },
  lantern: { hint: 'Link the gates', surface: 4, k: 1440, span: 98, theme: 'lantern', colour: '#ff9838', note: 'Lantern Run • Link three golden gates for a longer boost.' },
  switchback: { hint: 'Weave for boost', surface: 4, k: 121, span: 76, theme: 'lantern', colour: '#fb77d6', note: 'Ribbon Run • Weave between pink gates before the jump.' },
  short: { note: 'Lantern Bend • A tight dusk circuit for testing your setup.', k: 306, span: 34, theme: 'lantern', colour: '#ff9966' },
  lakeside: { note: 'Picnic Straight • Open bends and long shots past the blankets.', k: 730, span: 64, theme: 'picnic', colour: '#ffcc46' },
  forest: { note: 'Log Yard • Watch for the timber stacks on the winding road.', k: 1340, span: 65, theme: 'timber', colour: '#ed933f' },
  grand: { note: 'Beach Club • Look for the parasols on the long seaside run.', k: 2120, span: 90, theme: 'palm', colour: '#5bedcb' }
}

export const BOARD_HEIGHT = 13
export const BOARD_LENGTH = 6
export const BOARD_HALF = 106
export function boardHeight(s) {
  const d = MOMENTS.palm.k - s.k
  return !s.on && d >= 0 && d <= BOARD_LENGTH && Math.abs(offset(s)) <= BOARD_HALF
    ? BOARD_HEIGHT * (1 - d / BOARD_LENGTH) : 0
}

export function lanes(id) {
  switch (id) {
    case 'picnic': return [[0, 0, 6, 76]]
    case 'palm': return [[0, 0, BOARD_LENGTH, BOARD_HALF]]
    case 'timber': return [[0, 0, 64, 52]]
    case 'pinewood': return [[0, 0, 82, 88]]
    case 'lantern': case 'switchback':
      return [[-68, -52, 5, 46], [0, 52, 5, 46], [68, -52, 5, 46]]
    default: return []
  }
}

function offset(s) {
  const [x, y] = at(s.k), h = dirAt(s.k)
  return (s.y - y) * Math.cos(h) - (s.x - x) * Math.sin(h)
}

export function sectionHandling(s, C) {
  const m = MOMENTS[trackId]
  if (!m || s.on || !(Math.abs(s.k - m.k) <= m.span)) return C
  if (trackId === 'pinewood' && Math.abs(offset(s)) < 88)
    return { ...C, grip: C.grip * 0.58, driftGrip: C.driftGrip * 0.72 }
  if (trackId === 'timber' && Math.abs(offset(s)) < 52)
    return { ...C, top: C.top * 1.16, accel: C.accel * 1.32 }
  return C
}

export function crossSection(w, car, previous, fly) {
  const m = MOMENTS[trackId], s = car.s
  if (!m || s.on || s.grass || car.air > 0 || car.held > 0 || car.spin > 0 || car.time ||
      !(Math.abs(s.k - m.k) <= m.span)) return
  if (trackId === 'driftwood' && s.drift && (s.slip > 0.1 || Math.abs(s.yaw) > 0.9)) s.charge += DT * 0.65
  if (trackId === 'timber' || trackId === 'pinewood' || trackId === 'driftwood') return
  if (!(previous < s.k && s.k - previous < 5)) return
  const h = dirAt(s.k)
  if (s.vx * Math.cos(h) + s.vy * Math.sin(h) < 110) return
  for (const [index, [delta, centre, , width]] of lanes(trackId).entries()) {
    const k = m.k + delta
    if (previous >= k || s.k < k || Math.abs(offset(s) - centre) > width) continue
    if (car.gateLap !== s.laps) Object.assign(car, { gateLap: s.laps, gates: 0 })
    if (car.gates & (1 << index)) continue
    car.gates |= 1 << index
    if (trackId === 'palm') {
      fly(car, 0.31, 29, BOARD_HEIGHT)
      w.ev.push(['jump', car])
    } else {
      const duration = trackId === 'picnic' ? 0.85 : car.gates === 7 ? 1.15 : 0.42
      Object.assign(s, { boost: Math.max(s.boost, duration), boostN: Math.max(1, s.boostN) })
      w.ev.push(['strip', car])
    }
  }
}
