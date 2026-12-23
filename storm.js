// Storms: dry on lap one, building through lap two, at full strength for the last. What each does to the grip,
// where the puddles lie, the tracks cars clear in snow, gusts and lightning. Nothing here draws; view.js and
// land.js show the same puddles and tracks, from the same `mask`, that the cars feel.
import { harm } from './guns.js'
import { side } from './course.js'
import { WAY, waySide, wayAt } from './ways.js'
import { DT, LIMIT, N, START, TRACKS, at, clamp, dirAt, lerp, trackId } from './sim.js'
import { MAPS } from './tracks.js'

/**
 * Each at full strength. grip, drift, accel, top: shares of what the car has in the dry. charge: how much quicker a
 * drift charges, and boost: how much longer the boost lasts, since cars slide so much more.
 */
export const STORMS = {
  rain: { name: 'Thunderstorm', grip: 0.5, drift: 0.64, accel: 0.84, top: 0.95, charge: 1.05, boost: 1.12, puddles: true, lightning: true },
  sand: { name: 'Sandstorm', grip: 0.62, drift: 0.74, accel: 0.86, top: 0.95, charge: 1.05, boost: 1.1, gusts: true },
  mud: { name: 'Autumn gale', grip: 0.44, drift: 0.6, accel: 0.72, top: 0.92, charge: 1.08, boost: 1.15, puddles: true },
  fog: { name: 'Sea fog', grip: 0.66, drift: 0.76, accel: 0.88, top: 0.96, charge: 1.05, boost: 1.1 },
  // In snow these are for fresh snow; where cars have been it is nearly as good as dry.
  snow: { name: 'Blizzard', grip: 0.36, drift: 0.52, accel: 0.7, top: 0.9, charge: 1.08, boost: 1.15, clears: true },
  night: { name: 'Night storm', grip: 0.56, drift: 0.68, accel: 0.86, top: 0.95, charge: 1.05, boost: 1.12, puddles: true, lightning: true }
}
/** Tuning. Laps are counted as the leader's distance; seconds and world units otherwise. */
export const WEATHER = {
  warn: 0.88, starts: 1, half: [1.3, 0.55], again: 2, full: 2.25,
  puddle: { every: [60, 105], long: [10, 17], wide: [50, 70], off: [44, 92], drag: 1.3, grip: 0.5 },
  gust: { every: 5.2, time: 1.7, push: 640 },
  bolt: { every: [3.2, 5], warn: 1.5, size: 62, slow: 0.4, harm: 22, from: 0.35 },
  cleared: { better: 0.88, fades: 50 }
}
/** Which storm a made-up track gets, by its setting: one of these, or none, by chance. */
const BY_SETTING = { circuit: ['rain'], forest: ['mud', 'snow'], seaside: ['sand', 'fog'], dusk: ['night', 'rain'] }
/** Across the road the mask has this many cells, for the track and for each way in turn. */
export const LANES = 16

/** The storm for the current track, or null. Its own dice, so everything else in the race falls as it would without. */
export function stormHere(seed) {
  const own = MAPS.find((q) => q.id === trackId)?.storm
  if (own) return own
  const T = TRACKS[trackId]
  if (!T.made) return null
  const n = Math.floor(seed / 7) % 4, list = BY_SETTING[T.setting]
  return n < 2 ? list[n % list.length] : null
}

export function newStorm(w, kind) {
  let seed = (w.seed * 31 + 17) % 2147483647
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647, from = ([a, b]) => a + dice() * (b - a)
  for (let i = 0; i < 5; i++) dice()
  const rows = LANES * (1 + w.ways.length), st = {
    ...STORMS[kind], kind, amt: 0, told: 0, dice, from, puddles: [], strikes: [], gust: 0, wait: 0,
    wind: dice() * Math.PI * 2, next: WEATHER.bolt.every[1],
    // Two bytes a cell: how far cars have cleared the snow, and how deep a puddle is.
    mask: { w: N, h: rows, data: new Uint8Array(N * rows * 2), version: 0 }, fade: 0
  }
  if (st.puddles && STORMS[kind].puddles) {
    const P = WEATHER.puddle, ramp = w.race.ramp
    const lay = (way, k, long) => {
      const half = way ? WAY.half / 155 : 1, off = from(P.off) * half * (dice() < 0.5 ? -1 : 1), q = { way, off, long, wide: from(P.wide) * half, [way ? 'i' : 'k']: k }
      const [x, y] = way ? waySide(way, k, off) : side(k, off)
      st.puddles.push(Object.assign(q, { x, y }))
      paintPuddle(st, w.ways, q)
    }
    for (let k = START + 45; k < N + START - 45; k += Math.round(from(P.every))) {
      if (ramp && Math.abs(((k - ramp.k + N * 1.5) % N) - N / 2) < 45) continue
      lay(null, k % N, from(P.long))
    }
    for (const way of w.ways) for (let i = 45; i < way.pts.length - 40; i += Math.round(from(P.every))) lay(way, i, from(P.long))
  } else st.puddles = []
  return st
}
const cell = (st, row, lane, k) => ((row * LANES + lane) * st.mask.w + ((Math.round(k) % N) + N) % N) * 2
const laneOf = (off) => clamp(((off + LIMIT) / (2 * LIMIT)) * LANES - 0.5, 0, LANES - 1)
function paintPuddle(st, ways, q) {
  const row = q.way ? ways.indexOf(q.way) + 1 : 0, k0 = q.way ? q.i : q.k
  for (let d = -Math.ceil(q.long * 1.5); d <= q.long * 1.5; d++) for (let j = 0; j < LANES; j++) {
    const off = ((j + 0.5) / LANES) * 2 * LIMIT - LIMIT, r = Math.hypot(d / q.long, (off - q.off) / q.wide), i = cell(st, row, j, k0 + d) + 1
    st.mask.data[i] = Math.max(st.mask.data[i], clamp(1 - r / 2, 0, 1) * 255)
  }
}
/** Where a car is on the mask: { row, k, off }. */
function spotOf(w, s) {
  const on = s.on && wayAt([s.on], s, 40)
  if (on) return { row: w.ways.indexOf(s.on) + 1, k: on.i, off: on.off }
  const p = at(s.k), h = dirAt(s.k)
  return { row: 0, k: s.k, off: (s.y - p[1]) * Math.cos(h) - (s.x - p[0]) * Math.sin(h) }
}
function maskAt(st, spot, which) {
  const l = laneOf(spot.off), a = Math.floor(l), b = Math.min(LANES - 1, a + 1), D = st.mask.data
  return lerp(D[cell(st, spot.row, a, spot.k) + which], D[cell(st, spot.row, b, spot.k) + which], l - a) / 255
}
/** A puddle spreads as the storm builds: this deep and deeper is water. */
export const waterline = (amt) => 1 - 0.5 * amt
/** What is under the car: { wet: in a puddle, clear: 0 to 1, how far the snow is gone }. */
export function under(w, car) {
  const st = w.storm, spot = spotOf(w, car.s)
  return { wet: st.puddles.length > 0 && st.amt > 0.2 && maskAt(st, spot, 1) > waterline(st.amt), clear: st.clears ? maskAt(st, spot, 0) : 0, spot }
}

/** The handling C as the storm leaves it for this car, now. */
export function stormy(w, car, C) {
  const st = w.storm, W = WEATHER
  if (!st?.amt || car.air > 0) return C
  const { wet, clear } = under(w, car), part = (v) => lerp(1, lerp(v, Math.max(v, W.cleared.better), clear), st.amt), T = C.feel
  if (wet !== car.wet && (car.wet = wet)) w.ev.push(['splash', car])
  if (st.feelAt !== st.amt || st.feelOf !== T) Object.assign(st, { feelAt: st.amt, feelOf: T, feel: { ...T, chargeBy: T.chargeBy / lerp(1, st.charge, st.amt), boostTime: T.boostTime.map((t) => t * lerp(1, st.boost, st.amt)) } })
  const g = wet ? W.puddle.grip : 1
  return { ...C, grip: C.grip * part(st.grip) * g, driftGrip: C.driftGrip * part(st.drift) * (wet ? 0.8 : 1), accel: C.accel * part(st.accel), top: C.top * part(st.top), feel: st.feel }
}

/** Once a step: how strong it is, wind and lightning, and what each car clears or splashes through. */
export function moveStorm(w) {
  const st = w.storm, W = WEATHER, R = w.race
  if (!st || R.count > 0) return
  const laps = Math.max(...w.cars.map((c) => c.prog)) / N, a = W.half
  const goal = laps < W.starts ? 0 : laps < W.again ? a[1] * clamp((laps - W.starts) / (a[0] - W.starts), 0, 1) : lerp(a[1], 1, clamp((laps - W.again) / (W.full - W.again), 0, 1))
  st.amt = Math.max(st.amt, goal)
  if (st.told < 1 && laps > W.warn) w.ev.push(['storm', 1, st.name, (st.told = 1)])
  if (st.told < 2 && laps > W.again) w.ev.push(['storm', 2, st.name, (st.told = 2)])
  if (!st.amt) return

  for (const car of w.cars) {
    const s = car.s
    if (car.height > 8) continue
    if (car.wet) {
      const drag = Math.exp(-W.puddle.drag * st.amt * DT)
      s.vx *= drag
      s.vy *= drag
    }
    if (st.gust > 0) {
      s.vx += Math.cos(st.wind) * W.gust.push * st.gust * st.amt * DT
      s.vy += Math.sin(st.wind) * W.gust.push * st.gust * st.amt * DT
    }
    if (st.clears && st.fade % 6 === car.id) {
      const spot = spotOf(w, s), l = Math.round(laneOf(spot.off))
      // Two wheels' width and a little more, along what it covered since last time.
      for (let d = -3; d <= 3; d++) for (const [o, v] of [[-1, 190], [0, 255], [1, 190]]) if (l + o >= 0 && l + o < LANES) {
        const i = cell(st, spot.row, l + o, spot.k + d)
        st.mask.data[i] = Math.max(st.mask.data[i], v)
      }
    }
  }
  st.fade++
  if (st.clears) {
    // The snow comes back: a step every so often, for the whole track.
    if (st.fade % Math.round((W.cleared.fades * 120) / 64) === 0) for (let i = 0, D = st.mask.data; i < D.length; i += 2) if (D[i]) D[i] = Math.max(0, D[i] - 4)
    if (st.fade % 12 === 0) st.mask.version++
  }
  if (st.gusts) {
    const was = st.wait
    st.wait = (st.wait + DT) % W.gust.every
    const f = (st.wait - (W.gust.every - W.gust.time)) / W.gust.time
    st.gust = f > 0 ? Math.sin(f * Math.PI) : 0
    if (f > 0 && was < W.gust.every - W.gust.time) {
      // Never quite the same way twice.
      st.wind += (st.dice() - 0.5) * 1.2
      w.ev.push(['gust'])
    }
  }
  if (st.lightning) bolts(w, st)
}
function bolts(w, st) {
  const B = WEATHER.bolt
  if (st.amt > B.from && (st.next -= DT) <= 0) {
    st.next = st.from(B.every) / st.amt
    // Ahead of one of the cars, about where it will be: time enough to go round.
    const racing = w.cars.filter((c) => !c.time), car = racing[Math.floor(st.dice() * racing.length)]
    if (car) {
      const s = car.s, ahead = Math.round((Math.hypot(s.vx, s.vy) * B.warn) / 10.6 + 6 + st.dice() * 16), on = s.on && wayAt([s.on], s, 40), way = on && on.i + ahead < s.on.pts.length ? s.on : null
      const off = (st.dice() - 0.5) * 2 * (way ? 62 : 90), i = way ? on.i + ahead : 0, k = way ? 0 : ((on ? s.on.kb + on.i + ahead - s.on.pts.length : s.k + ahead) + N) % N
      const [x, y] = way ? waySide(way, i, off) : side(k, off)
      st.strikes.push({ way, i, k, off, x, y, t: B.warn })
    }
  }
  for (const q of st.strikes) {
    if ((q.t -= DT) > 0) continue
    const hit = w.cars.filter((c) => !(c.height > 8) && !c.time && Math.hypot(c.s.x - q.x, c.s.y - q.y) < B.size)
    w.ev.push(['bolt', q.x, q.y])
    for (const c of hit) {
      c.s.vx *= B.slow
      c.s.vy *= B.slow
      c.s.boost = 0
      w.ev.push(['struck', c])
      if (w.guns) harm(w, c, B.harm)
    }
  }
  if (st.strikes.some((q) => q.t <= 0)) st.strikes = st.strikes.filter((q) => q.t > 0)
}
/** What a computer driver steers round: [{ way, i, k, off }]. */
export const stormHazards = (w) => (w.storm?.amt > 0.3 ? [...w.storm.strikes, ...w.storm.puddles] : [])
