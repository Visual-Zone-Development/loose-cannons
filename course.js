// What a track carries besides road: perk signs, crates, the traps beside it, and the shortcut behind
// its gates. Worked out once a track, from the road itself. The rules and the scenery both read it.
import { WAY, findWays, inWays, waySide } from './ways.js'
import { LIMIT, N, at, dirAt, near, targets, TRACKS, trackId, wrap } from './sim.js'

/** The first track's signs in order: [perk, how far it slides to and fro]. */
const TEST_SIGNS = [['ammo', 0], ['speed', 60], ['shield', 0], ['ammo', 0], ['speed', 60], ['shield', 50], ['ammo', 0], ['speed', 60], ['shield', 0]]
/** Crates sit near the edge of the road, away from the quick way round. */
const TEST_CRATES = [[86, 66], [205, -66], [345, 66], [505, -66]]
/** Each shortcut leaves the road at the first track point and joins it at the second. None skips a lap checkpoint. */
const CUTS = { short: [220, 355], lakeside: [1474, 1828], forest: [2278, 2554], grand: [1546, 1971] }
/** Half the width of a shortcut, rail to rail. */
export let CUT_HALF = 80

/** The point beside the road at track point k, off units to the right, and the road's direction there. */
export const side = (k, off) => {
  const p = at(k), h = dirAt(k)
  return [p[0] - Math.sin(h) * off, p[1] + Math.cos(h) * off, h]
}

/**
 * The best shortcut a race track has room for: a straight lane that leaves the road and joins it again without
 * too sharp a turn at either end, touches no other piece of road and saves a good stretch. Null without one.
 */
function findCut(ramp) {
  const found = [], from = (i, j) => (j - i + N) % N
  for (let ka = 60; ka < N - 60; ka += 5)
    for (let span = 70; span < N * 0.23 && ka + span < N - 12; span += 5) {
      const a = at(ka), b = at(ka + span), long = Math.hypot(b[0] - a[0], b[1] - a[1]), saved = span * 10.6 - long
      if (long < 600 || long > 1700 || saved < 420) continue
      const dir = Math.atan2(b[1] - a[1], b[0] - a[0]), into = Math.abs(wrap(dir - dirAt(ka))), out = Math.abs(wrap(dirAt(ka + span) - dir))
      if (into > 1.05 || out > 1.05 || from(ka - 35, ramp) < 80 || from(ka + span - 35, ramp) < 80) continue
      found.push([ka, ka + span, long, dir, saved - (into + out) * 260])
    }
  found.sort((p, q) => q[4] - p[4])
  for (const [ka, kb, long, dir] of found.slice(0, 60)) {
    const [x, y] = at(ka)
    let clear = true, outside = 0
    for (let t = 0; t <= long && clear; t += 24) {
      const [k, d] = near(x + Math.cos(dir) * t, y + Math.sin(dir) * t)
      if (d > LIMIT + 14) outside++
      // Only the two ends may be close to road.
      if (d < LIMIT + 60 && Math.abs(k - ka) > 46 && Math.abs(k - kb) > 46) clear = false
    }
    if (clear && outside > 4) return [ka, kb]
  }
  return null
}

let current = null
let currentOf = null
/** { signs, crates, shields, traps, cut } for the current track. */
export function course() {
  if (currentOf === trackId) return current
  currentOf = trackId
  CUT_HALF = TRACKS[trackId].race ? 115 : 80
  const { race, ramp = -999 } = TRACKS[trackId], ends = race ? findCut(ramp) : CUTS[trackId], [ka, kb] = ends ?? [0, 1], a = at(ka), b = at(kb), long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const cut = { ka, kb, x: a[0], y: a[1], ux: (b[0] - a[0]) / long, uy: (b[1] - a[1]) / long, long, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  /** Where the shortcut crosses the rail, from either end. */
  const mouth = (from, by) => {
    let t = from
    while (near(cut.x + cut.ux * t, cut.y + cut.uy * t)[1] < LIMIT + 8) t += by
    return { t, x: cut.x + cut.ux * t, y: cut.y + cut.uy * t }
  }
  cut.gates = ends && [mouth(0, 4), mouth(long, -4)]

  const ways = race ? findWays(ramp, (x, y) => ends && inCut(cut, x, y, 185)) : []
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
  const apart = (i, j) => Math.min((i - j + N) % N, (j - i + N) % N)
  // In a race the forks are for room to drive, and where the roads join it all happens at once: a row of coins (crates in Practice) right
  // across for everyone, and hay on both sides. One more row on any long stretch without either.
  const split = (k, more = 0) => ways.some((q) => k > q.ka - more && k < q.kb + more), rows = ways.map((q) => (q.kb + 24) % N).map((k) => (apart(k, 20) < 46 ? 68 : k)) // never on the grid
  if (race) for (let k = 70; k < N; k += 10) if (!split(k, 24) && apart(k, ramp) > 45 && apart(k, 20) > 40 && rows.every((q) => apart(k, q) > 270)) rows.push(k)
  const crates = race ? rows.flatMap((k) => [-105, -35, 35, 105].map((off) => [k, off])) : trackId === 'short' ? TEST_CRATES : Array.from({ length: Math.floor(N / 170) }, (_, i) => [90 + i * 170, i % 2 ? -66 : 66])

  // Shields to drive over, few enough to race for, off the quick way round by turns.
  const some = Math.max(2, Math.round(N / 600)), shields = Array.from({ length: some }, (_, i) => [Math.round(110 + (i * N) / some) % N, i % 2 ? -62 : 62])

  // Tyre stacks and oil barrels by turns, or in a race bales to block the road, on whichever side has room.
  const KINDS = race ? ['bales'] : ['tyres', 'oil']
  const traps = [], gap = N / Math.round(N / 118)
  for (let i = 0; i < Math.round(N / 118); i++)
    place: for (const nudge of race && split(Math.round(66 + i * gap)) && i % 2 ? [] : [0, 10, -10, 20, -20, 30])
      for (const s of i % 2 ? [1, -1] : [-1, 1]) {
        const k = Math.round(66 + i * gap + nudge) % N, [x, y] = side(k, s * (LIMIT + 32))
        if (near(x, y)[1] < LIMIT + 28 || (ends && inCut(cut, x, y, 70)) || inWays(ways, x, y, 40) || (race && (apart(k, ramp) < 40 || apart(k, 20) < 30)) || signs.some((q) => Math.hypot(q.x - x, q.y - y) < 125 + q.far)) continue
        traps.push({ kind: KINDS[traps.length % KINDS.length], k, s, x, y })
        break place
      }
  // At each fork, hay that can shut the other way in.
  for (const way of ways) {
    const i = way.tip + 8, off = way.sign * (WAY.half + WAY.verge + 30), [x, y] = waySide(way, i, off)
    if (near(x, y)[1] > LIMIT + 24) traps.push({ kind: 'bales', k: near(...way.pts[i])[0], s: way.sign, x, y, way, i })
    for (const s of [-1, 1]) {
      const k = (way.kb + 58) % N, [x, y] = side(k, s * (LIMIT + 32))
      if (near(x, y)[1] > LIMIT + 26 && !(ends && inCut(cut, x, y, 60)) && !inWays(ways, x, y, 40) && traps.every((q) => Math.hypot(q.x - x, q.y - y) > 130)) traps.push({ kind: 'bales', k, s, x, y })
    }
  }
  // Hitting the bar at the way in opens both gates.
  if (ends) traps.push({ kind: 'gate', k: ka, s: 0, x: cut.gates[0].x, y: cut.gates[0].y })
  current = { signs, crates, shields, traps, ways, cut: ends ? cut : null }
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
