// What a track carries besides road: perk signs, crates, the traps beside it, and the shortcut behind
// its gates. Worked out once a track, from the road itself. The rules and the scenery both read it.
import { LIMIT, N, at, dirAt, near, targets, TRACKS, trackId, wrap } from './sim.js'

/** The first track's signs in order: [perk, how far it slides to and fro]. */
const TEST_SIGNS = [['ammo', 0], ['speed', 60], ['shield', 0], ['ammo', 0], ['speed', 60], ['shield', 50], ['ammo', 0], ['speed', 60], ['shield', 0]]
/** Crates sit near the edge of the road, away from the quick way round. */
const TEST_CRATES = [[86, 66], [205, -66], [345, 66], [505, -66]]
/** Each shortcut leaves the road at the first track point and joins it at the second. None skips a lap checkpoint. */
const CUTS = { short: [220, 355], lakeside: [1474, 1828], forest: [2278, 2554], grand: [1546, 1971] }
/** Half the width of a shortcut, rail to rail. */
export const CUT_HALF = 80

/** The point beside the road at track point k, off units to the right, and the road's direction there. */
export const side = (k, off) => {
  const p = at(k), h = dirAt(k)
  return [p[0] - Math.sin(h) * off, p[1] + Math.cos(h) * off, h]
}

let current = null
let currentOf = null
/** { signs, crates, shields, traps, cut } for the current track. */
export function course() {
  if (currentOf === trackId) return current
  currentOf = trackId
  // A race track is only road: see race.js.
  if (TRACKS[trackId].race) return (current = { signs: [], crates: [], shields: [], traps: [], cut: null })
  const [ka, kb] = CUTS[trackId], a = at(ka), b = at(kb), long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const cut = { ka, kb, x: a[0], y: a[1], ux: (b[0] - a[0]) / long, uy: (b[1] - a[1]) / long, long, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  /** Where the shortcut crosses the rail, from either end. */
  const mouth = (from, by) => {
    let t = from
    while (near(cut.x + cut.ux * t, cut.y + cut.uy * t)[1] < LIMIT + 8) t += by
    return { t, x: cut.x + cut.ux * t, y: cut.y + cut.uy * t }
  }
  cut.gates = [mouth(0, 4), mouth(long, -4)]

  let plain = 0
  const signs = targets.map(({ x, y }, i) => {
    const [k] = near(x, y), h = dirAt(k), spot = { x, y, h }
    if (trackId === 'short') return { ...spot, perk: TEST_SIGNS[i][0], far: TEST_SIGNS[i][1] }
    // Speed signs go on the outside of bends, and slide.
    const left = Math.sign((x - at(k)[0]) * Math.sin(h) - (y - at(k)[1]) * Math.cos(h)), bend = wrap(dirAt(k + 22) - dirAt(k - 22))
    if (left * bend > 0.55) {
      const clear = (d) => [-d, d].every((q) => near(x + Math.cos(h) * q, y + Math.sin(h) * q)[1] > LIMIT + 24)
      return { ...spot, perk: 'speed', far: [60, 45, 30, 15].find(clear) ?? 0 }
    }
    return { ...spot, perk: plain++ % 2 ? 'shield' : 'ammo', far: 0 }
  })
  const crates = trackId === 'short' ? TEST_CRATES : Array.from({ length: Math.floor(N / 170) }, (_, i) => [90 + i * 170, i % 2 ? -66 : 66])

  // Shields to drive over, few enough to race for, off the quick way round by turns.
  const some = Math.max(2, Math.round(N / 600)), shields = Array.from({ length: some }, (_, i) => [Math.round(110 + (i * N) / some) % N, i % 2 ? -62 : 62])

  // Tyre stacks and oil barrels by turns, on whichever side has room.
  const traps = [], gap = N / Math.round(N / 118)
  for (let i = 0; i < Math.round(N / 118); i++)
    place: for (const nudge of [0, 10, -10, 20, -20, 30])
      for (const s of i % 2 ? [1, -1] : [-1, 1]) {
        const k = Math.round(66 + i * gap + nudge) % N, [x, y] = side(k, s * (LIMIT + 32))
        if (near(x, y)[1] < LIMIT + 28 || inCut(cut, x, y, 70) || signs.some((q) => Math.hypot(q.x - x, q.y - y) < 125 + q.far)) continue
        traps.push({ kind: traps.length % 2 ? 'oil' : 'tyres', k, s, x, y })
        break place
      }
  // Hitting the bar at the way in opens both gates.
  traps.push({ kind: 'gate', k: ka, s: 0, x: cut.gates[0].x, y: cut.gates[0].y })
  current = { signs, crates, shields, traps, cut }
  return current
}

/** How far along the shortcut a point is, and how far to its right. */
export const along = (cut, x, y) => [(x - cut.x) * cut.ux + (y - cut.y) * cut.uy, -(x - cut.x) * cut.uy + (y - cut.y) * cut.ux]
/** Whether a point is on the shortcut, or within `more` of it. */
export function inCut(cut, x, y, more = 0) {
  if (!cut) return false
  const [t, off] = along(cut, x, y)
  return t > -more && t < cut.long + more && Math.abs(off) < CUT_HALF + more
}
