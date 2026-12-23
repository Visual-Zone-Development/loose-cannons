// The other ways round a race track: places where the road splits in two and joins up again much later. Both
// roads are always open. A way is a road of its own across open ground, not a lane beside the first one, so a car
// on one is told where it is by the way itself (s.on), never by whichever piece of track happens to be nearest.
import { H, LIMIT, N, TRACKS, W, at, dirAt, near, trackId, wrap } from './sim.js'

/**
 * half: half its width; verge: the dirt beside it; gap: at least this much ground between any two rails;
 * span: how much of the track a way may leave out, as a share of the lap; long: its length against that.
 * A way is drawn from a number. Drawing thousands to find two good ones takes a while, so that is done beforehand
 * (test/find-tracks.mjs) and a track carries the numbers of its ways.
 */
export const WAY = { half: 120, verge: 30, gap: 24, span: [0.16, 0.38], long: [0.8, 1.24], tight: 165, apart: 40 }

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

/** The track's nearest point and its distance, looked up from a coarse grid: thousands of drawings ask. */
function lookup() {
  const cell = 45, margin = 900, reach = LIMIT + 900, nx = Math.ceil((W + margin * 2) / cell), ny = Math.ceil((H + margin * 2) / cell), d = new Float32Array(nx * ny).fill(reach), ks = new Int16Array(nx * ny).fill(-1), r = Math.ceil((LIMIT + 330) / cell)
  // Read the same way whichever way round the track was turned.
  const turned = (x) => (TRACKS[trackId].mirror ? W - x : x)
  for (let i = 0; i < N; i += 4) {
    const [x, y] = at(i), cx = (turned(x) + margin) / cell - 0.5, cy = (y + margin) / cell - 0.5
    for (let b = Math.max(0, Math.floor(cy - r)); b <= Math.min(ny - 1, cy + r); b++)
      for (let a = Math.max(0, Math.floor(cx - r)); a <= Math.min(nx - 1, cx + r); a++) {
        const q = Math.hypot(a - cx, b - cy) * cell
        if (q < d[b * nx + a]) {
          d[b * nx + a] = q
          ks[b * nx + a] = i
        }
      }
  }
  return (x, y) => {
    const a = Math.round((turned(x) + margin) / cell - 0.5), b = Math.round((y + margin) / cell - 0.5)
    return a < 0 || b < 0 || a >= nx || b >= ny ? [-1, reach] : [ks[b * nx + a], d[b * nx + a]]
  }
}
/** A smooth line through these points, n steps between each two. */
function through(P, n) {
  const out = []
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]
    for (let j = 0; j < n; j++) {
      const t = j / n
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)))
    }
  }
  out.push(P.at(-1))
  return out
}
/** The same line as points 10.6 apart, like the road's, eased where it bends hard. */
function pave(line) {
  let P = line
  for (let pass = 0; pass < 45; pass++) P = P.map((p, i) => (i < 1 || i > P.length - 2 ? p : [0, 1].map((k) => (P[i - 1][k] + p[k] * 2 + P[i + 1][k]) / 4)))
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
  return { pts, dirs }
}

/** A function that draws way number n on the current track, or null where it doesn't work out. clearOf(x, y): ground that is taken. ramp: the ramp's track point, where nothing may turn off. */
export function wayDrawer(ramp, clearOf) {
  // On a track turned over left for right, everything to one side goes to the other.
  const flip = TRACKS[trackId].mirror ? -1 : 1
  let seed = 1
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const nearest = lookup(), room = LIMIT + WAY.half + WAY.verge + 12 + WAY.gap, sea = TRACKS[trackId].setting === 'seaside' ? H - 230 : Infinity
  /** Whether a point of the line is allowed there. Only its two ends may be near the track, and only where they leave and join it. */
  const free = (x, y, ka, kb, part) => {
    if (y > sea || clearOf(x, y)) return -1
    const [k, d] = nearest(x, y)
    if (d >= room) return d
    const start = k > ka - 30 && k < ka + 150 && part < 0.36, end = k > kb - 150 && k < kb + 30 && part > 0.64
    return start || end ? 0 : -1
  }
  return (n) => {
    seed = (Math.imul(n + 17, 48271) >>> 0) % 2147483646 + 1
    for (let i = 0; i < 4; i++) rnd()
    const span = Math.round(N * (WAY.span[0] + rnd() * (WAY.span[1] - WAY.span[0]))), ka = 52 + Math.floor(rnd() * (N - 52 - 24 - span)), kb = ka + span
    if (kb > N - 24 || (ramp > 0 && ((ramp > ka - 60 && ramp < ka + 95) || (ramp > kb - 110 && ramp < kb + 25)))) return null
    // From straight ahead, bearing off to one side; across the land between the track's own line pushed outwards and the direct line.
    const s0 = rnd() < 0.5 ? -flip : flip, t0 = dirAt(ka) + s0 * (0.15 + rnd() * 0.45), t1 = dirAt(kb) - (rnd() < 0.7 ? s0 : -s0) * (0.15 + rnd() * 0.45), A = at(ka), B = at(kb)
    const out = s0 * (room + 40 + rnd() * 620), blend = rnd() < 0.35 ? rnd() * 0.35 : 0.5 + rnd() * 0.5, count = Math.max(2, Math.round(span / 85)), from = [A[0] + Math.cos(t0) * 330, A[1] + Math.sin(t0) * 330], to = [B[0] - Math.cos(t1) * 330, B[1] - Math.sin(t1) * 330]
    const P = [A, [A[0] + Math.cos(t0 * 0.5 + dirAt(ka) * 0.5) * 150, A[1] + Math.sin(t0 * 0.5 + dirAt(ka) * 0.5) * 150], from]
    let ok = free(...from, ka, kb, 0.1) >= 0 && free(...to, ka, kb, 0.9) >= 0
    for (let i = 1; i < count && ok; i++) {
      const f = i / count, k = Math.round(ka + span * (0.12 + f * 0.76)), h = dirAt(k), [px, py] = at(k), hump = 0.75 + 0.25 * Math.sin(f * Math.PI), x = (px - Math.sin(h) * out * hump) * blend + (from[0] + (to[0] - from[0]) * f) * (1 - blend) + (rnd() - 0.5) * 190 * flip, y = (py + Math.cos(h) * out * hump) * blend + (from[1] + (to[1] - from[1]) * f) * (1 - blend) + (rnd() - 0.5) * 190
      ok = free(x, y, ka, kb, 0.1 + f * 0.8) >= 0
      P.push([x, y])
    }
    if (!ok) return null
    P.push(to, [B[0] - Math.cos(t1 * 0.5 + dirAt(kb) * 0.5) * 150, B[1] - Math.sin(t1 * 0.5 + dirAt(kb) * 0.5) * 150], B)
    const { pts, dirs } = pave(through(P, 14)), long = pts.length / span
    if (long < WAY.long[0] || long > WAY.long[1]) return null
    let apart = 0, tip = 0
    for (let i = 0; i < pts.length && ok; i += 4) {
      const d = free(...pts[i], ka, kb, i / pts.length)
      if (d < 0 || (i + 10 < pts.length && Math.abs(wrap(dirs[i + 10] - dirs[i])) > 106 / WAY.tight)) ok = false
      for (let j = i + 90; j < pts.length; j += 9) if (Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < 2 * (WAY.half + WAY.verge) + 40) ok = false
      if (!tip && d >= room) tip = i
      if (d > 0) apart += Math.min(d, 900) / 900
    }
    if (!ok || !tip) return null
    // The road it left lies to its left or its right, where they part.
    const [mx, my] = at(near(...pts[tip])[0]), h = dirs[tip], sign = (my - pts[tip][1]) * Math.cos(h) - (mx - pts[tip][0]) * Math.sin(h) > 0 ? -1 : 1
    return { n, ka, kb, pts, dirs, tip, sign, extra: pts.length - span, score: (apart * 4) / N + span / N }
  }
}
/** The best two of many drawings that keep clear of each other; or the best one, or none. */
export function bestWays(draw, tries) {
  const good = []
  for (let n = 0; n < tries; n++) {
    const way = draw(n)
    if (way) good.push(way)
  }
  // The best pair that keep clear of each other; or the best one.
  good.sort((a, b) => b.score - a.score)
  const clash = (a, b) => (a.ka < b.kb + WAY.apart && a.kb > b.ka - WAY.apart) || a.pts.some((p, i) => i % 9 === 0 && b.pts.some((q, j) => j % 9 === 0 && Math.hypot(p[0] - q[0], p[1] - q[1]) < 2 * (WAY.half + WAY.verge) + 50))
  let best = good.slice(0, 1), top = good[0]?.score ?? 0
  const few = good.slice(0, 140)
  for (let i = 0; i < few.length; i++)
    for (let j = i + 1; j < few.length; j++) {
      const score = few[i].score + few[j].score
      if (score <= top) break
      if (clash(few[i], few[j])) continue
      top = score
      best = [few[i], few[j]]
    }
  return best
}
/** The ways of the current race track, from the numbers it carries. One has boost strips on it, the other guns and repairs, so there is a reason to take either. The longer way round gets the boosts. */
export function findWays(ramp, clearOf) {
  const { ways = [] } = TRACKS[trackId], draw = ways.length ? wayDrawer(ramp, clearOf) : null, best = ways.map((n) => draw(n)).filter(Boolean), longest = Math.max(...best.map((w) => w.extra))
  return best.sort((a, b) => a.ka - b.ka).map((way) => ({ ...way, kind: way.extra === longest ? 'boost' : 'supply' }))
}
/** Whether a point is on any of these ways, or within `more` of one. */
export const inWays = (ways, x, y, more = 0) => ways.some((w) => onWay(w, x, y, more))

/** The way car s is on, or could turn on to here, if any: { way, i, off }. */
export function wayAt(ways, s, more = 0) {
  for (const way of ways) {
    if (s.on ? s.on !== way : s.k < way.ka - 8 || s.k > way.kb + 8) continue
    const spot = onWay(way, s.x, s.y, more)
    if (spot) return { way, i: spot[0], off: spot[1] }
  }
  return null
}
/** How far a point is from the track where this way leaves and joins it. */
function toTrack({ ka, kb }, x, y) {
  let d = 1e9
  for (const [a, b] of [[ka - 20, ka + 130], [kb - 130, kb + 25]]) for (let k = a; k <= b; k++) d = Math.min(d, Math.hypot(at(k)[0] - x, at(k)[1] - y))
  return d
}
/** For sim.js: how far round the lap a car on a way counts as being, and how far it is from the track. */
export function locateOn(s) {
  const spot = s.on && onWay(s.on, s.x, s.y, 240)
  if (!spot) return null
  const { ka, kb, pts } = s.on
  return [ka + Math.round((spot[0] / (pts.length - 1)) * (kb - ka)), toTrack(s.on, s.x, s.y)]
}
/** Once a step: take note of turning on to a way and off it, and keep the car between its rails. */
export function railWay(ways, s, radius) {
  const d = s.on ? toTrack(s.on, s.x, s.y) : (s.dist ?? 0) < LIMIT - 60 ? 0 : near(s.x, s.y)[1]
  if (d < LIMIT - 24) s.on = null
  else if (!s.on && d > LIMIT - 12) s.on = wayAt(ways, s, 14)?.way ?? null
  const on = s.on && wayAt([s.on], s, 240), lim = WAY.half + WAY.verge - radius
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
