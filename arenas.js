// The battle arenas: open places with walls, where a race has a road. Each is a track to the rest of the game (TRACKS), so weapons, parts, storms,
// events and the drawing work in it as they do in a race; what they ask of a road they ask of these shapes instead.
import { TRACKS, clamp, even, trackId } from './sim.js'

/** Ground left round the outside for what stands there. */
const EDGE = 620, D = Math.PI / 180
const curve = (x, a, b) => ({ arc: [x, 0, 545, a * D, b * D], r: 24 })
/**
 * Inside the outer wall (size, round corners of `round`) and outside every block in `blocks`, measured from the middle, y down; a car is 54 long.
 * A block: { c: [x, y], r } a disc; { a, b, r } a wall with round ends; { arc: [x, y, R, from, to], r } a curved one. water: [x, y, half wide, half deep];
 * jumps: [x, y, half deep], a pair of ramps across it. guns: where a weapon lies to be picked up. crown: where it starts, and comes back to. inset: how far in from the wall the lap runs that
 * the rest of the game counts by.
 */
const DRAWN = [
  {
    id: 'ring', name: 'The ring', setting: 'circuit', size: [2360, 1760], round: 880, inset: 340, crown: [0, 330], landmark: { name: 'balloons', x: 0, y: -10, size: 1 },
    note: 'Two rings with gaps between them. There is always another way round.',
    blocks: [{ c: [0, 0], r: 200 }, curve(300, -72, -22), curve(300, 22, 72), curve(-300, 108, 158), curve(-300, 202, 252), { a: [-130, -545], b: [130, -545], r: 24 }, { a: [-130, 545], b: [130, 545], r: 24 }],
    guns: [[0, -360], [820, 560], [-820, 560], [820, -560], [-820, -560]],
    strips: [[0, -712, 0], [0, 712, Math.PI], [990, 0, Math.PI / 2], [-990, 0, -Math.PI / 2]]
  },
  {
    id: 'river', name: 'Split river', setting: 'forest', size: [2760, 1760], round: 480, inset: 280, crown: [0, 0], landmark: { name: 'axe', x: -790, y: 0, size: 1.05 },
    note: 'One wide bridge, and two jumps for whoever is fast enough. Slow cars get wet.',
    blocks: [{ c: [-790, 0], r: 250 }, { c: [790, 0], r: 250 }],
    water: [[0, -535, 105, 345], [0, 535, 105, 345]], jumps: [[0, -540, 130], [0, 540, 130]],
    guns: [[1130, 560], [-1130, 560], [1130, -560], [-1130, -560], [430, -400], [-430, 400]],
    strips: [[-420, -540, 0], [420, 540, Math.PI]]
  }
]
/** How a ramp by the water works: its middle this far from the river's, half as long as this, this high; quick enough to fly, and for how long. */
export const JUMP = { from: 152, half: 40, high: 24, fast: 400, time: 0.72 }

/** All of it moved so that nothing lies below nought, which is what the rest of the game expects of a track. */
function moved(A) {
  const cx = A.size[0] / 2 + EDGE, cy = A.size[1] / 2 + EDGE, at = ([x, y, ...more]) => [x + cx, y + cy, ...more]
  return {
    ...A, cx, cy, W: cx * 2, H: cy * 2, crown: at(A.crown), landmark: { ...A.landmark, x: A.landmark.x + cx, z: A.landmark.y + cy }, strips: A.strips.map(at), guns: A.guns.map(at), water: (A.water ?? []).map(at), jumps: (A.jumps ?? []).map(at),
    blocks: A.blocks.map((q) => ({ ...q, ...(q.c ? { c: at(q.c) } : q.a ? { a: at(q.a), b: at(q.b) } : { arc: at(q.arc) }) }))
  }
}
export const ARENAS = DRAWN.map(moved)
export const arenaOf = (id) => ARENAS.find((q) => q.id === id)
/** The arena in hand, or null on a track with a road. */
export const arenaHere = () => TRACKS[trackId]?.arena ?? null

/** Points along a rectangle with round corners, once round, clockwise from its top left. */
function rounded(cx, cy, hw, hh, r, step = 26) {
  const out = [], line = (x0, y0, x1, y1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 0; i < n; i++) if (Math.hypot(x1 - x0, y1 - y0) > 1) out.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]) }
  const turn = (x, y, a) => { const n = Math.max(3, Math.round((r * Math.PI) / 2 / step)); for (let i = 0; i < n; i++) { const t = a + (i / n) * (Math.PI / 2); out.push([x + Math.cos(t) * r, y + Math.sin(t) * r]) } }
  line(cx - hw + r, cy - hh, cx + hw - r, cy - hh)
  turn(cx + hw - r, cy - hh + r, -Math.PI / 2)
  line(cx + hw, cy - hh + r, cx + hw, cy + hh - r)
  turn(cx + hw - r, cy + hh - r, 0)
  line(cx + hw - r, cy + hh, cx - hw + r, cy + hh)
  turn(cx - hw + r, cy + hh - r, Math.PI / 2)
  line(cx - hw, cy + hh - r, cx - hw, cy - hh + r)
  turn(cx - hw + r, cy - hh + r, Math.PI)
  return out
}
const round = (x, y, r, a, b, step = 20) => { const n = Math.max(4, Math.round((Math.abs(b - a) * r) / step)); return Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r] }) }
/** The edge of a block, once round. */
function edgeOf(q) {
  if (q.c) return round(...q.c, q.r, 0, Math.PI * 2, 24).slice(0, -1)
  if (q.a) { const h = Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0]), n = Math.round(Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) / 26), side = (s) => Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n, f = s > 0 ? t : 1 - t; return [q.a[0] + (q.b[0] - q.a[0]) * f + Math.sin(h) * q.r * s, q.a[1] + (q.b[1] - q.a[1]) * f - Math.cos(h) * q.r * s] }); return [...side(1), ...round(...q.b, q.r, h - Math.PI / 2, h + Math.PI / 2, 12), ...side(-1), ...round(...q.a, q.r, h + Math.PI / 2, h + Math.PI * 1.5, 12)] }
  const [x, y, R, a, b] = q.arc, end = (t, from) => round(x + Math.cos(t) * R, y + Math.sin(t) * R, q.r, from, from + Math.PI, 12)
  return [...round(x, y, R + q.r, a, b, 26).slice(1, -1), ...end(b, b), ...round(x, y, R - q.r, b, a, 26).slice(1, -1), ...end(a, a + Math.PI)]
}
/** Every wall as a closed line of points: the outer one first, then the blocks. */
export const wallsOf = (A) => (A.walls ??= [rounded(A.cx, A.cy, A.size[0] / 2, A.size[1] / 2, A.round), ...A.blocks.map(edgeOf)])

/** How far p is outside a block; less than nought inside it. */
function off(q, x, y) {
  if (q.c) return Math.hypot(x - q.c[0], y - q.c[1]) - q.r
  if (q.a) {
    const [ax, ay] = q.a, dx = q.b[0] - ax, dy = q.b[1] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) - q.r
  }
  const [cx, cy, R, a, b] = q.arc, mid = (a + b) / 2, half = (b - a) / 2, dx = x - cx, dy = y - cy, w = Math.atan2(dy, dx) - mid, t = mid + clamp(Math.atan2(Math.sin(w), Math.cos(w)), -half, half)
  return Math.hypot(dx - Math.cos(t) * R, dy - Math.sin(t) * R) - q.r
}
/** Room at a spot: how far the nearest wall is, less than nought inside one. */
export function room(A, x, y) {
  const r = A.round, a = Math.abs(x - A.cx) - A.size[0] / 2 + r, b = Math.abs(y - A.cy) - A.size[1] / 2 + r
  let d = r - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0)
  for (const q of A.blocks) d = Math.min(d, off(q, x, y))
  return d
}
/** Which way is away from the nearest wall. */
export function inward(A, x, y) {
  const a = room(A, x + 2, y) - room(A, x - 2, y), b = room(A, x, y + 2) - room(A, x, y - 2), n = Math.hypot(a, b) || 1
  return [a / n, b / n]
}
/** In the water, or with `more` this far inside its edge; less than nought: this close to it. */
export const wet = (A, x, y, more = 0) => A.water.some(([a, b, w, h]) => Math.abs(x - a) < w - more && Math.abs(y - b) < h - more)
/** On the line of a jump, with this much to spare. */
export const lined = (A, y, more = 0) => A.jumps.some(([, b, h]) => Math.abs(y - b) < h - more)
/** How high the ramp under a spot is, and which way it goes up: [height, 1 or -1 along x]; null off a ramp. */
export function rampUnder(A, x, y) {
  for (const [a, b, h] of A.jumps) for (const s of [-1, 1]) {
    const f = (x - a - s * JUMP.from) * -s
    if (Math.abs(y - b) < h && Math.abs(f) < JUMP.half) return [(f / JUMP.half / 2 + 0.5) * JUMP.high, -s]
  }
  return null
}
/** Nothing in the way between two spots. gap: this much room beside the line. drive: for a car, which the river stops too, except straight over a jump. */
export function clear(A, x0, y0, x1, y1, gap = 6, drive = false) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 45), over = drive && lined(A, y0, 30) && lined(A, y1, 30) && Math.abs(y1 - y0) < Math.abs(x1 - x0) * 0.35
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n
    if ((i < n && room(A, x, y) < gap) || (drive && !over && wet(A, x, y, -45))) return false
  }
  return true
}

const CELL = 60
/** The arena as squares to find a way through: where a car fits, and how dear it is to drive there. Made once. */
export function chart(A) {
  if (A.chart) return A.chart
  const nx = Math.ceil(A.size[0] / CELL) + 1, ny = Math.ceil(A.size[1] / CELL) + 1, at = (i) => [((i % nx) - (nx - 1) / 2) * CELL + A.cx, (Math.floor(i / nx) - (ny - 1) / 2) * CELL + A.cy], cost = new Float32Array(nx * ny)
  for (let i = 0; i < cost.length; i++) {
    const [x, y] = at(i), d = room(A, x, y), jump = A.jumps.some(([a, b, h]) => Math.abs(y - b) < h - 40 && Math.abs(x - a) < 260)
    cost[i] = d < 34 ? 0 : jump ? 1.6 : wet(A, x, y, -45) ? 0 : d < 75 || wet(A, x, y, -110) ? 2.4 : 1
  }
  const near = (x, y) => {
    const a = clamp(Math.round((x - A.cx) / CELL + (nx - 1) / 2), 0, nx - 1), b = clamp(Math.round((y - A.cy) / CELL + (ny - 1) / 2), 0, ny - 1)
    if (cost[b * nx + a]) return b * nx + a
    let best = 0, d = 1e9
    for (let j = 0; j < cost.length; j++) if (cost[j]) {
      const [p, q] = at(j), e = Math.hypot(p - x, q - y)
      if (e < d) (d = e), (best = j)
    }
    return best
  }
  /** How far every square is from a spot, by the way a car would drive. */
  const field = (x, y) => {
    const d = new Float32Array(cost.length).fill(1e9), todo = [near(x, y)]
    d[todo[0]] = 0
    for (let h = 0; h < todo.length; h++) {
      const i = todo[h], a = i % nx, b = Math.floor(i / nx)
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        if ((!u && !v) || a + u < 0 || a + u >= nx || b + v < 0 || b + v >= ny) continue
        const j = i + u + v * nx
        // Never across the corner of a wall.
        if (!cost[j] || (u && v && (!cost[i + u] || !cost[i + v * nx]))) continue
        const e = d[i] + (u && v ? Math.SQRT2 : 1) * cost[j]
        if (e < d[j] - 1e-3) (d[j] = e), todo.push(j)
      }
    }
    return d
  }
  const open = [...cost.keys()].filter((i) => cost[i] === 1 && room(A, ...at(i)) > 110)
  return (A.chart = { nx, ny, at, near, field, open, cost })
}
/** A square with room all round, by the dice of whoever asks. */
export const anySpot = (A, dice) => { const { open, at } = chart(A); return at(open[Math.floor(dice() * open.length)]) }
/** A spot about this far ahead of a car, on open ground: { x, y, h }. aside: -1 to 1, how far to one side. */
export function spotAhead(A, s, far, aside = 0) {
  const h = Math.hypot(s.vx, s.vy) > 60 ? Math.atan2(s.vy, s.vx) : s.h
  for (let f = 1; f > 0.05; f -= 0.12) {
    const x = s.x + Math.cos(h) * far * f - Math.sin(h) * aside * 130, y = s.y + Math.sin(h) * far * f + Math.cos(h) * aside * 130
    if (room(A, x, y) > 30 && !wet(A, x, y, -10)) return { way: null, k: 0, off: 0, x, y, h }
  }
  return { way: null, k: 0, off: 0, x: s.x, y: s.y, h }
}

for (const A of ARENAS) {
  let loop = null
  // half: the width the game takes a road for, where it asks for one; nothing here is held to it.
  const track = { name: A.name, race: 3, half: 130, verge: 0, ponds: [], arena: A, setting: A.setting, W: A.W, H: A.H, get S() { return (loop ??= even(rounded(A.cx, A.cy, A.size[0] / 2 - A.inset, A.size[1] / 2 - A.inset, Math.max(60, A.round - A.inset), 10))) } }
  Object.defineProperty(TRACKS, A.id, { value: track, enumerable: false })
}
