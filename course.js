// What a track carries besides road: its other roads, and the shortcut behind its gates. Worked out once a track, from
// the road itself. The rules and the scenery both read it.
import { findWays } from './ways.js'
import { arenaHere } from './arenas.js'
import { LIMIT, N, at, dirAt, near, TRACKS, trackId, wrap } from './sim.js'

/** Half the width of a shortcut, rail to rail. */
export const CUT_HALF = 115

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
/** { traps, ways, cut } for the current track: the other roads, and a shortcut where there is room for one, behind the gate among the traps. */
export function course() {
  if (currentOf === trackId) return current
  currentOf = trackId
  // An arena has no road to leave, and nothing beside one.
  if (arenaHere()) return (current = { traps: [], ways: [], cut: null })
  const { ramp = -999 } = TRACKS[trackId], ends = findCut(ramp)
  if (!ends) return (current = { traps: [], ways: findWays(ramp, () => false), cut: null })
  const [ka, kb] = ends, a = at(ka), b = at(kb), long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const cut = { ka, kb, x: a[0], y: a[1], ux: (b[0] - a[0]) / long, uy: (b[1] - a[1]) / long, long, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  /** Where the shortcut crosses the rail, from either end. */
  const mouth = (from, by) => {
    let t = from
    while (near(cut.x + cut.ux * t, cut.y + cut.uy * t)[1] < LIMIT + 8) t += by
    return { t, x: cut.x + cut.ux * t, y: cut.y + cut.uy * t }
  }
  cut.gates = [mouth(0, 4), mouth(long, -4)]
  // Hitting the bar at the way in opens both gates.
  const gate = { kind: 'gate', k: ka, s: 0, x: cut.gates[0].x, y: cut.gates[0].y }
  return (current = { traps: [gate], ways: findWays(ramp, (x, y) => inCut(cut, x, y, 185)), cut })
}

/** How far along the shortcut a point is, and how far to its right. */
export const along = (cut, x, y) => [(x - cut.x) * cut.ux + (y - cut.y) * cut.uy, -(x - cut.x) * cut.uy + (y - cut.y) * cut.ux]
/** Whether a point is on the shortcut, or within `more` of it. */
export function inCut(cut, x, y, more = 0) {
  if (!cut) return false
  const [t, off] = along(cut, x, y)
  return t > -more && t < cut.long + more && Math.abs(off) < CUT_HALF + more
}
