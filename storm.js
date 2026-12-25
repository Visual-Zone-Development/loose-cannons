// Storms: dry on lap one, building through lap two, at full strength for the last. What each does to the grip,
// where the puddles lie, the tracks cars clear in snow, gusts and lightning. Nothing here draws; view.js and
// land.js show the same puddles and tracks, from the same `mask`, that the cars feel.
import { harm } from './guns.js'
import { TUNE } from './parts.js'
import { side } from './course.js'
import { WAY, waySide, wayAt } from './ways.js'
import { DT, H, LIMIT, N, START, W, TRACKS, at, clamp, dirAt, lerp, trackId } from './sim.js'
import { anySpot, arenaHere, spotAhead } from './arenas.js'
import { lapsOf } from './battle.js'
import { MAPS } from './tracks.js'

/**
 * Each at full strength. dim: how much of the road ahead is hidden from the computer drivers, as it is from you. grip, drift, accel, top: shares of what the car has in the dry. carry: of the speed a
 * slide gives back in the dry, how much it still does. This is what makes sliding about cost time; grip alone hardly does.
 */
export const STORMS = {
  rain: { name: 'Thunderstorm', grip: 0.38, drift: 0.54, accel: 0.76, top: 0.92, carry: 0.72, puddles: true, lightning: true },
  sand: { name: 'Sandstorm', tip: 'Get the wind behind you', dim: 0.35, grip: 0.48, drift: 0.62, accel: 0.78, top: 0.92, carry: 0.76, gusts: true },
  mud: { name: 'Autumn gale', grip: 0.34, drift: 0.5, accel: 0.64, top: 0.89, carry: 0.7, puddles: true },
  fog: { name: 'Sea fog', tip: 'Rivals cannot aim at you inside it', banks: true, grip: 0.42, drift: 0.56, accel: 0.76, top: 0.92, carry: 0.72 },
  // In snow these are for fresh snow, deep and slow; where cars have been it is nearly as good as dry.
  snow: { name: 'Blizzard', tip: 'Follow the tracks', dim: 0.2, grip: 0.26, drift: 0.42, accel: 0.5, top: 0.78, carry: 0.68, clears: true }
}
/** The time of day, which is a matter of its own: any map, storm or event goes with either. dim: how much less rivals see. */
export const HOURS = { day: { name: 'Day', dim: 0 }, night: { name: 'Night', dim: 0.55 } }
/** The hour a map is at unless someone asks for another. */
export const hourHere = () => MAPS.find((q) => q.id === trackId)?.hour ?? 'day'
/** How strong a storm is in each race of a cup, from start to finish: the same one all through, and worse every race. */
export const STAGES = [0.25, 0.65, 1]
/** Tuning. Laps are counted as the leader's distance; seconds and world units otherwise. */
export const WEATHER = {
  warn: 0.88, starts: 1, half: [1.25, 0.7], again: 2, full: 2.25,
  puddle: { every: [46, 84], long: [11, 19], wide: [54, 74], off: [44, 92], drag: 1.7, grip: 0.45 },
  // warn: seconds the arrow shows before it blows. along: what a wind right behind adds to the top speed; one ahead takes it.
  gust: { every: 4.6, time: 1.9, warn: 1, push: 930, along: 0.17, turn: [0.7, 2.4] },
  bolt: { every: [1.9, 3.2], warn: 1.5, size: 68, slow: 0.35, harm: 25, from: 0.35 },
  cleared: { better: 0.9, fades: 38 },
  // Banks of fog along the road: points of road from one to the next, how big; and the lighthouse, radians a second and to each side.
  bank: { every: [120, 165], r: [300, 390], deep: 0.5, cell: 40 },
  lamp: { turn: 0.55, wide: 0.17, reach: 3200 }
}
/** Which storm a made-up track gets, by its setting: one of these, or none, by chance. */
const BY_SETTING = { circuit: ['rain'], forest: ['mud', 'snow'], seaside: ['sand', 'fog'], dusk: ['rain'] }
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

/** stage: which race of a cup this is, 0 to 2; null for a race on its own, where the storm builds from lap to lap instead. */
export function newStorm(w, kind, stage = null) {
  let seed = (w.seed * 31 + 17) % 2147483647
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647, from = ([a, b]) => a + dice() * (b - a)
  for (let i = 0; i < 5; i++) dice()
  const A = arenaHere(), rows = LANES * (1 + w.ways.length), st = {
    ...STORMS[kind], kind, stage, amt: 0, told: 0, dice, from, puddles: [], strikes: [], gust: 0, wait: 0,
    wind: dice() * Math.PI * 2, next: WEATHER.bolt.every[1],
    // Two bytes a cell: how far cars have cleared the snow, and how deep a puddle is.
    mask: A ? plan(A) : { w: N, h: rows, data: new Uint8Array(N * rows * 2), version: 0 }, fade: 0
  }
  if (A) return inArena(st, A)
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
  if (st.banks) layBanks(st, w.ways)
  return st
}
/** An arena's mask is a plain picture of the ground from above, this many units to a cell. */
const FINE = 22
const plan = (A) => { const w = Math.ceil(A.W / FINE), h = Math.ceil(A.H / FINE); return { w, h, data: new Uint8Array(w * h * 2), version: 0, wide: w * FINE, deep: h * FINE } }
/** A storm where there is no road: puddles and banks of fog on open ground. */
function inArena(st, A) {
  const P = WEATHER.puddle, B = WEATHER.bank, apart = (list, x, y, d) => list.every((q) => Math.hypot(q.x - x, q.y - y) > d)
  const lots = STORMS[st.kind].puddles ? 11 : 0
  st.puddles = []
  for (let tries = 0; tries < 200 && st.puddles.length < lots; tries++) {
    const [x, y] = anySpot(A, st.dice), r = st.from(P.wide)
    if (!apart(st.puddles, x, y, 270) || Math.hypot(x - A.crown[0], y - A.crown[1]) < 150) continue
    st.puddles.push({ way: null, k: 0, off: 0, x, y, long: 0, wide: r })
    stamp(st, x, y, r * 2, 1, (d) => clamp(1 - d, 0, 1) * 255)
  }
  if (st.banks) {
    const spots = []
    for (let tries = 0; tries < 200 && spots.length < 8; tries++) {
      const [x, y] = anySpot(A, st.dice)
      if (apart(spots, x, y, 560)) spots.push({ x, y, r: st.from(B.r) * 0.85 })
    }
    st.haze = hazeOf(spots.map((q) => [q.x, q.y, q.r]), A.W, A.H)
    st.lamp = null
  }
  return st
}
/** Mark a round patch of the plan: f(0 in the middle to 1 at the edge) is how much. */
function stamp(st, x, y, r, which, f) {
  const m = st.mask, n = Math.ceil(r / FINE), a0 = Math.floor(x / FINE), b0 = Math.floor(y / FINE)
  for (let b = Math.max(0, b0 - n); b <= Math.min(m.h - 1, b0 + n); b++) for (let a = Math.max(0, a0 - n); a <= Math.min(m.w - 1, a0 + n); a++) {
    const d = Math.hypot((a + 0.5) * FINE - x, (b + 0.5) * FINE - y) / r, i = (b * m.w + a) * 2 + which
    if (d < 1) m.data[i] = Math.max(m.data[i], f(d))
  }
}
/** Fog lies in banks with clear road between: a coarse picture of how thick it is everywhere, which land.js draws and the rules read. */
function layBanks(st, ways) {
  const B = WEATHER.bank, spots = []
  for (let k = START + 70; k < N + START - 50; k += Math.round(st.from(B.every))) spots.push([...at(k % N), st.from(B.r)])
  for (const way of ways) for (let i = 80; i < way.pts.length - 50; i += Math.round(st.from(B.every))) spots.push([...way.pts[i], st.from(B.r)])
  const mark = MAPS.find((q) => q.id === trackId)?.landmark
  st.haze = hazeOf(spots, W, H)
  st.lamp = mark?.name === 'lighthouse' ? { x: mark.x, y: mark.z, a: st.dice() * Math.PI * 2 } : null
}
/** The coarse picture of these banks, [x, y, how big], over this much land. */
function hazeOf(spots, W, H) {
  const B = WEATHER.bank, pad = 500, nx = Math.ceil((W + pad * 2) / B.cell), nz = Math.ceil((H + pad * 2) / B.cell), data = new Uint8Array(nx * nz)
  for (const [x, y, r] of spots) for (let b = Math.max(0, Math.floor((y - r + pad) / B.cell)); b < Math.min(nz, (y + r + pad) / B.cell); b++) for (let a = Math.max(0, Math.floor((x - r + pad) / B.cell)); a < Math.min(nx, (x + r + pad) / B.cell); a++) {
    const d = Math.hypot((a + 0.5) * B.cell - pad - x, (b + 0.5) * B.cell - pad - y) / r
    data[b * nx + a] = Math.max(data[b * nx + a], 255 * clamp((1 - d) * 2.6, 0, 1))
  }
  return { data, nx, nz, x: -pad, z: -pad, wide: nx * B.cell, deep: nz * B.cell }
}
/** In the lighthouse's beam, where the fog is lit through. */
const lit = ({ lamp }, x, y) => {
  if (!lamp || Math.hypot(x - lamp.x, y - lamp.y) > WEATHER.lamp.reach) return false
  const d = Math.atan2(y - lamp.y, x - lamp.x) - lamp.a
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < WEATHER.lamp.wide
}
/** How thick the fog is at a spot, 0 to 1. */
export function fogAt(st, x, y) {
  const q = st?.haze
  if (!q || !st.amt || lit(st, x, y)) return 0
  const a = clamp(((x - q.x) / q.wide) * q.nx - 0.5, 0, q.nx - 1.001), b = clamp(((y - q.z) / q.deep) * q.nz - 0.5, 0, q.nz - 1.001), i = Math.floor(a), j = Math.floor(b), D = (n, m) => q.data[m * q.nx + n]
  return (lerp(lerp(D(i, j), D(i + 1, j), a - i), lerp(D(i, j + 1), D(i + 1, j + 1), a - i), b - j) / 255) * st.amt
}
/** Whether a car is out of sight in a bank of fog: no gun can lock on to it there. */
export const hidden = (w, car) => fogAt(w.storm, car.s.x, car.s.y) > WEATHER.bank.deep
/** How little a computer driver sees of the road, 0 to 1. */
export const blind = (w, car) => {
  const dark = HOURS[w.hour]?.dim ?? 0, st = w.storm
  return dark || st ? Math.max(dark, st ? (st.dim ?? 0) * st.amt : 0, st ? fogAt(st, car.s.x, car.s.y) : 0) * (1 - TUNE.ease.lights) : 0
}
/** The best line through snow near this one: where cars have been, unless it is far to go for. at: a point of the way, or of the track. */
export function clearLane(w, way, at, lane, wide) {
  const st = w.storm, row = way ? w.ways.indexOf(way) + 1 : 0
  if (!st?.clears || !(st.amt > 0.3)) return lane
  let best = 0.12, to = lane
  for (let o = -105; o <= 105; o += 21) {
    let sum = 0
    for (const d of [8, 16, 24]) sum += maskAt(st, { row, k: at + d, off: o * wide }, 0) / 3
    const score = sum - Math.abs(o * wide - lane) / 420
    if (score > best) (best = score), (to = o * wide)
  }
  return to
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
  if (w.arena) return { x: s.x, y: s.y }
  const on = s.on && wayAt([s.on], s, 40)
  if (on) return { row: w.ways.indexOf(s.on) + 1, k: on.i, off: on.off }
  const p = at(s.k), h = dirAt(s.k)
  return { row: 0, k: s.k, off: (s.y - p[1]) * Math.cos(h) - (s.x - p[0]) * Math.sin(h) }
}
function maskAt(st, spot, which) {
  if (spot.x !== undefined) {
    const { w, h, data } = st.mask, a = clamp(spot.x / FINE - 0.5, 0, w - 1.001), b = clamp(spot.y / FINE - 0.5, 0, h - 1.001), i = Math.floor(a), j = Math.floor(b), D = (n, m) => data[(m * w + n) * 2 + which]
    return lerp(lerp(D(i, j), D(i + 1, j), a - i), lerp(D(i, j + 1), D(i + 1, j + 1), a - i), b - j) / 255
  }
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
  const st = w.storm, Q = WEATHER
  if (!st?.amt || car.air > 0) return C
  const { wet, clear } = under(w, car), part = (v) => lerp(1, lerp(v, Math.max(v, Q.cleared.better), clear), st.amt), T = C.feel
  if (wet !== car.wet && (car.wet = wet)) w.ev.push(['splash', car])
  if (st.feelAt !== st.amt || st.feelOf !== T) Object.assign(st, { feelAt: st.amt, feelOf: T, feel: { ...T, carry: T.carry * lerp(1, st.carry, st.amt) } })
  // Suspension takes some of the sting out of puddles and deep snow, ballast out of the wind.
  const e = TUNE.ease.susp, g = wet ? lerp(Q.puddle.grip, 1, e) : 1, deep = (v) => (st.clears ? lerp(v, 1, e * 0.6) : v)
  // Wind from behind carries a car along, wind in its face holds it.
  const blow = 1 + (st.gust > 0 ? Q.gust.along * st.gust * st.amt * Math.cos(st.wind - Math.atan2(car.s.vy, car.s.vx)) : 0)
  const held = blow < 1 ? lerp(blow, 1, TUNE.ease.weight) : blow
  return { ...C, grip: C.grip * part(st.grip) * g, driftGrip: C.driftGrip * part(st.drift) * (wet ? 0.8 : 1), accel: C.accel * deep(part(st.accel)), top: C.top * deep(part(st.top)) * held, feel: st.feel }
}

/** Once a step: how strong it is, wind and lightning, and what each car clears or splashes through. */
export function moveStorm(w) {
  const st = w.storm, Q = WEATHER, R = w.race
  if (!st || R.count > 0) return
  const laps = lapsOf(w), a = Q.half
  // In a cup it is there within a few seconds of the start, and stays as it is.
  if (st.stage !== null) st.amt = Math.min(STAGES[st.stage], st.amt + DT * 0.3)
  const goal = st.stage !== null ? 0 : laps < Q.starts ? 0 : laps < Q.again ? a[1] * clamp((laps - Q.starts) / (a[0] - Q.starts), 0, 1) : lerp(a[1], 1, clamp((laps - Q.again) / (Q.full - Q.again), 0, 1))
  st.amt = Math.max(st.amt, goal)
  if (st.told < 1 && (st.stage !== null || laps > Q.warn)) w.ev.push(['storm', 1, st.name, (st.told = 1), STORMS[st.kind].tip, st.stage])
  if (st.stage === null && st.told < 2 && laps > Q.again) w.ev.push(['storm', 2, st.name, (st.told = 2)])
  if (!st.amt) return

  for (const car of w.cars) {
    const s = car.s
    if (car.height > 8) continue
    if (car.wet) {
      const drag = Math.exp(-Q.puddle.drag * st.amt * (1 - TUNE.ease.susp) * DT)
      s.vx *= drag
      s.vy *= drag
    }
    if (st.gust > 0) {
      const push = Q.gust.push * st.gust * st.amt * (1 - TUNE.ease.weight) * DT
      s.vx += Math.cos(st.wind) * push
      s.vy += Math.sin(st.wind) * push
    }
    if (st.clears && st.fade % 6 === car.id) {
      if (w.arena) {
        stamp(st, s.x, s.y, 40, 0, (d) => (d < 0.65 ? 255 : 190))
        continue
      }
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
    if (st.fade % Math.round((Q.cleared.fades * 120) / 64) === 0) for (let i = 0, D = st.mask.data; i < D.length; i += 2) if (D[i]) D[i] = Math.max(0, D[i] - 4)
    if (st.fade % 12 === 0) st.mask.version++
  }
  if (st.gusts) {
    const was = st.wait, G = Q.gust, from = G.every - G.time
    st.wait = (st.wait + DT) % G.every
    const f = (st.wait - from) / G.time
    st.gust = f > 0 ? Math.sin(f * Math.PI) : 0
    // Where it will blow is settled when the arrow comes up, and is never the same way twice.
    st.warn = clamp((st.wait - from + G.warn) / G.warn, 0, 1)
    if (st.warn > 0 && was < from - G.warn) st.wind += st.from(G.turn) * (st.dice() < 0.5 ? -1 : 1)
    if (f > 0 && was < from) w.ev.push(['gust'])
  }
  if (st.lamp) st.lamp.a += Q.lamp.turn * DT
  if (st.lightning) bolts(w, st)
}
function bolts(w, st) {
  const B = WEATHER.bolt
  if (st.amt > B.from && (st.next -= DT) <= 0) {
    st.next = st.from(B.every) / st.amt
    // Ahead of one of the cars, about where it will be: time enough to go round.
    const racing = w.cars.filter((c) => !c.time), car = racing[Math.floor(st.dice() * racing.length)]
    if (car && w.arena) st.strikes.push({ ...spotAhead(w.arena, car.s, Math.hypot(car.s.vx, car.s.vy) * B.warn * (0.5 + st.dice() * 0.5) + 60, (st.dice() - 0.5) * 1.6), t: B.warn })
    else if (car) {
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
      if (w.guns) harm(w, c, B.harm * (1 - TUNE.ease.seal))
    }
  }
  if (st.strikes.some((q) => q.t <= 0)) st.strikes = st.strikes.filter((q) => q.t > 0)
}
/** What a computer driver steers round: [{ way, i, k, off }]. */
export const stormHazards = (w) => (w.storm?.amt > 0.3 ? [...w.storm.strikes, ...w.storm.puddles] : [])
