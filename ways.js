// The other ways round a race track: stretches where the road splits in two and joins up again. Both roads are
// always open. A way runs beside the main road at a distance, usually round the outside, so nearest-point
// progress and laps work on it as they do on the road itself.
import { H, LIMIT, N, TRACKS, at, dirAt, near, trackId, wrap } from './sim.js'

/** half: half its width; verge: the dirt beside it; island: grass between the two roads' rails; the rest in track points. */
export const WAY = { half: 95, verge: 32, island: 34, turnOff: 74, spans: [250, 220, 190, 168], most: 2, apart: 40 }
const smooth = (x) => x * x * (3 - 2 * x)

/** The point off units to the right of a way at its point i, and the way's direction there. */
export function waySide(way, i, off) {
  const n = way.pts.length, j = Math.max(0, Math.min(n - 1, Math.round(i))), [x, y] = way.pts[j], h = way.dirs[j]
  return [x - Math.sin(h) * off, y + Math.cos(h) * off, h]
}
/** Where a point is on a way: [nearest point of the way, distance to its right], or null when it is `more` outside it. */
export function onWay(way, x, y, more = 0) {
  const lim = WAY.half + WAY.verge + more
  let best = lim * lim, k = -1
  for (let i = 0; i < way.pts.length; i++) {
    const dx = x - way.pts[i][0], dy = y - way.pts[i][1], d = dx * dx + dy * dy
    if (d < best) {
      best = d
      k = i
    }
  }
  if (k < 0) return null
  const h = way.dirs[k]
  return [k, (y - way.pts[k][1]) * Math.cos(h) - (x - way.pts[k][0]) * Math.sin(h)]
}

function lay(ka, span, sign) {
  const D = sign * (LIMIT + 6 + WAY.half + WAY.verge + 6 + WAY.island), raw = []
  for (let i = 0; i <= span; i++) {
    const part = Math.min(1, i / WAY.turnOff, (span - i) / WAY.turnOff), off = D * smooth(part), [x, y] = at(ka + i), h = dirAt(ka + i)
    raw.push([x - Math.sin(h) * off, y + Math.cos(h) * off])
  }
  // Smoothed, then points as far apart as the road's.
  let P = raw
  for (let pass = 0; pass < 14; pass++) P = P.map((p, i) => (i < 2 || i > P.length - 3 ? p : [(P[i - 2][0] + p[0] * 2 + P[i + 2][0]) / 4, (P[i - 2][1] + p[1] * 2 + P[i + 2][1]) / 4]))
  const pts = [P[0]]
  let left = 10.6
  for (let i = 1; i < P.length; i++) {
    let [ax, ay] = P[i - 1]
    const [bx, by] = P[i]
    for (let d = Math.hypot(bx - ax, by - ay); d >= left; d = Math.hypot(bx - ax, by - ay)) {
      ax += ((bx - ax) / d) * left
      ay += ((by - ay) / d) * left
      pts.push([ax, ay])
      left = 10.6
    }
    left -= Math.hypot(bx - ax, by - ay)
  }
  const dirs = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)]
    return Math.atan2(b[1] - a[1], b[0] - a[0])
  })
  return { ka, kb: ka + span, sign, pts, dirs }
}
/** Room for it: smooth enough, clear of every other road, the shortcut and the sea. */
function fits(way, clearOf) {
  const { pts, dirs, ka, kb } = way, sea = TRACKS[trackId].setting === 'seaside' ? H - 210 : Infinity
  for (let i = 0; i < pts.length; i += 5) {
    const [x, y] = pts[i], [k, d] = near(x, y)
    if (y > sea || k < ka - 4 || k > kb + 4 || clearOf(x, y)) return false
    // Beside the stretch of road it should be beside, and a real distance from it: not folded into the inside of a hairpin.
    if (Math.abs(k - ka - (i / pts.length) * (kb - ka)) > 34) return false
    if (i > WAY.turnOff + 6 && i < pts.length - WAY.turnOff - 6 && d < LIMIT + WAY.half + WAY.verge + 10) return false
    for (let j = i + 60; j < pts.length; j += 5) if (Math.hypot(pts[j][0] - x, pts[j][1] - y) < 2 * (WAY.half + WAY.verge) + 40) return false
    if (i + 8 < pts.length && Math.abs(wrap(dirs[i + 8] - dirs[i])) > 85 / 165) return false
    // The nearest piece of road that isn't the one it leaves.
    for (let j = kb + 40; j < ka - 40 + N; j += 5) if (Math.hypot(at(j)[0] - x, at(j)[1] - y) < LIMIT + WAY.half + WAY.verge + 26) return false
    if (d > LIMIT * 2 + 330) return false
  }
  return true
}
/** The ways of the current race track. clearOf(x, y): ground that is taken. ramp: the ramp's track point, where nothing may turn off. */
export function findWays(ramp, clearOf) {
  const found = [], turns = [0], places = []
  for (let i = 0; i < N; i++) turns.push(turns[i] + wrap(dirAt(i + 1) - dirAt(i)))
  for (const span of WAY.spans) for (let ka = 56; ka + span < N - 26; ka += 7) places.push([ka, span, turns[ka + span] - turns[ka]])
  // The less the road turns in all, the nearer the two ways are in length, and the harder the choice. Long ones first among equals.
  places.sort((a, b) => Math.abs(a[2]) - a[1] / 400 - Math.abs(b[2]) + b[1] / 400)
  for (const [ka, span, turn] of places) {
    if (found.length >= WAY.most) break
    if (found.some((w) => ka < w.kb + WAY.apart && ka + span > w.ka - WAY.apart)) continue
    if (ramp > 0 && ((ramp > ka - 60 && ramp < ka + WAY.turnOff) || (ramp > ka + span - 95 && ramp < ka + span + 25))) continue
    // Round the outside first, where bends open up instead of tightening.
    for (const sign of turn > 0 ? [-1, 1] : [1, -1]) {
      const way = lay(ka, span, sign)
      if (!fits(way, clearOf)) continue
      found.push(way)
      break
    }
  }
  // One has boost strips on it, the other guns and repairs, so there is a reason to take either.
  return found.sort((a, b) => a.ka - b.ka).map((way, i) => ({ ...way, kind: i % 2 ? 'supply' : 'boost' }))
}
/** Whether a point is on any of these ways, or within `more` of one. */
export const inWays = (ways, x, y, more = 0) => ways.some((w) => onWay(w, x, y, more))
/** The way car s is on, if any: { way, i, off }. s.on remembers it, since another piece of road may come nearer. */
export function wayAt(ways, s, more = 0) {
  for (const way of ways) {
    if (s.on ? s.on !== way : s.k < way.ka - 8 || s.k > way.kb + 8) continue
    const spot = onWay(way, s.x, s.y, more)
    if (spot) return { way, i: spot[0], off: spot[1] }
  }
  return null
}
const beside = (way, i) => way.ka + Math.round((i / (way.pts.length - 1)) * (way.kb - way.ka))
/** For sim.js: the piece of road a car on a way is beside, and how far from it. */
export function locateOn(s) {
  const spot = s.on && onWay(s.on, s.x, s.y, 60)
  if (!spot) return null
  const k = beside(s.on, spot[0]), [x, y] = at(k)
  return [k, Math.hypot(s.x - x, s.y - y)]
}
/** Once a step: take note of turning on to a way and off it, and keep the car between its rails. */
export function railWay(ways, s, radius) {
  const d = locateOn(s)?.[1] ?? near(s.x, s.y)[1]
  if (d < LIMIT - 24) s.on = null
  else if (!s.on && d > LIMIT - 12) s.on = wayAt(ways, s, 14)?.way ?? null
  const on = s.on && wayAt([s.on], s, 60), lim = WAY.half + WAY.verge - radius
  if (d < LIMIT - 4 || !on || Math.abs(on.off) <= lim) return
  const h = on.way.dirs[on.i], q = Math.sign(on.off), nx = -Math.sin(h) * q, ny = Math.cos(h) * q, over = Math.abs(on.off) - lim, out = s.vx * nx + s.vy * ny
  s.x -= nx * over
  s.y -= ny * over
  if (out <= 0) return
  const hard = out > 70
  s.vx = (s.vx - out * nx) * (hard ? 0.88 : 1) - nx * out * (hard ? 0.35 : 0)
  s.vy = (s.vy - out * ny) * (hard ? 0.88 : 1) - ny * out * (hard ? 0.35 : 0)
  if (hard) s.ev.push(['wall', out, s.x + nx * radius, s.y + ny * radius])
}
