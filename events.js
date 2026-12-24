// The Chaos cup's events: an earthquake, a meteor shower, giant waves and a flying saucer. Lap one is calm; from lap two on they
// come, more often on the last. Each shows where it will be before it is there, and none ever leaves a road with no way past.
// Nothing here draws; eventview.js shows it. What a car's upgrades take off is in parts.js.
import { harm } from './guns.js'
import { side } from './course.js'
import { ease, has } from './parts.js'
import { WAY, waySide, wayAt } from './ways.js'
import { DT, HALF, N, START, clamp, lerp } from './sim.js'

export const EVENTS = {
  quake: { name: 'Earthquake', tip: 'Go round the cracks, or up a slab' },
  meteor: { name: 'Meteor shower', tip: 'Keep out of the shadows' },
  wave: { name: 'Giant waves', tip: 'Stay just ahead and ride them' },
  ufo: { name: 'Flying saucer', tip: 'Keep out of its light' }
}
/** Tuning. Seconds, world units, and points of road (10.6 units) where it says so. again: between two of them, on lap two and on the last. */
export const EVENT = {
  warn: 0.88, // laps in, when it is announced
  // long: the crack, along the road; in: how far past the middle it reaches, as a share of half the road; slab: [middle as a share, half as wide, how long].
  quake: { again: [9.5, 7], shake: 1.4, long: 60, in: 0.1, slab: [0.46, 36, 66], each: [5, 2], clear: 75, apart: 60, grip: 0.5, slow: 0.3, harm: 12, fast: 280 },
  // show: how long the shadow is there; more: what Big lights add to that for each level.
  meteor: { again: [1.15, 0.8], show: 1.5, more: 0.35, size: 70, harm: 20, slow: 0.4, push: 260, crater: 52, lasts: 26, most: 26, room: 112, top: 0.7, grip: 0.55, drag: 1.1 },
  // Points of road: from: how far behind the last car it starts; ride: how far ahead of it a car is carried; deep: the water.
  wave: { again: [8, 5], from: 42, faster: 1.12, ride: 17, deep: 20, lasts: 22, top: 1.16, accel: 1.25, grip: 0.4, push: 620, drag: 1.0 },
  // stays: before it goes somewhere else; arrives: its light harms nobody yet; back: points of road.
  ufo: { again: [2.6, 1.6], stays: 7, arrives: 1.3, ahead: 66, pace: 7, swing: 1.9, reach: 0.56, size: 70, hold: 1.5, high: 120, back: 24, after: 330, safe: 1.4 }
}

export function newEvent(w, kind) {
  let seed = (w.seed * 47 + 29) % 2147483647
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 5; i++) dice()
  return { kind, ...EVENTS[kind], dice, on: 0, told: 0, wait: 0.4, turn: 1, shake: 0, cracks: [], rocks: [], craters: [], wave: null, saucer: null }
}
const half = (way) => (way ? WAY.half : HALF)
/** A spot on the track, or on a way: { way, i or k, off, x, y, h }. j may lie between two points. */
export const placed = (way, j, off) => {
  // Between two points of the road, so that what moves along it moves smoothly.
  const on = (i) => (way ? waySide(way, i, off) : side(((i % N) + N) % N, off)), i = Math.floor(j), f = j - i, [a, b] = on(i), [c, d] = f ? on(i + 1) : [a, b], x = lerp(a, c, f), y = lerp(b, d, f), h = on(i)[2]
  return { way, [way ? 'i' : 'k']: way ? j : ((j % N) + N) % N, off, x, y, h }
}
/** A spot this many points of road ahead of a car, on the road it is on; null where that road is about to join another. */
function aheadOf(w, car, more, off) {
  const s = car.s, on = s.on && wayAt([s.on], s, 40)
  if (!on) return placed(null, s.k + more, off * HALF)
  return on.i + more < s.on.pts.length - 6 ? placed(s.on, on.i + more, off * WAY.half) : placed(null, s.on.kb + on.i + more - s.on.pts.length, off * HALF)
}
const racing = (w) => w.cars.filter((c) => !c.time)
/** Where q is from a car's middle: [along the road there, to its right]. */
const from = (q, s) => {
  const dx = s.x - q.x, dy = s.y - q.y, c = Math.cos(q.h), n = Math.sin(q.h)
  return [dx * c + dy * n, dy * c - dx * n]
}

/** Once a step. */
export function moveEvent(w) {
  const st = w.event, R = w.race
  if (!st || R.count > 0) return
  const laps = Math.max(...w.cars.map((c) => c.prog)) / N
  if (!st.told && laps > EVENT.warn) w.ev.push(['event', st.kind, `${st.name} coming. ${st.tip}.`, (st.told = 1)])
  st.on = laps < 1 ? 0 : laps < R.laps - 1 ? 1 : 2
  if (!st.on) return
  st.wait -= DT
  const next = () => (st.wait = EVENT[st.kind].again[st.on - 1] * (0.85 + st.dice() * 0.3))
  ;({ quake, meteor, wave, ufo })[st.kind](w, st, next)
}

/** Which part of the road a crack takes, from its middle line to the right: [from, to]. */
export const crackSpan = (q) => {
  const a = -EVENT.quake.in * half(q.way), b = half(q.way) + 48
  return q.s > 0 ? [a, b] : [-b, -a]
}
export const slabAt = (q) => q.s * EVENT.quake.slab[0] * half(q.way)
/** Never by the start, the ramp, or where roads part and join. */
const plain = (w, k, more) => [START, w.race.ramp?.k, ...w.ways.flatMap((q) => [q.ka, q.kb])].every((j) => j === undefined || Math.abs(((k - j + N * 1.5) % N) - N / 2) > more)
function quake(w, st, next) {
  const Q = EVENT.quake
  if (st.wait <= 0) {
    next()
    st.shake = Q.shake
    w.ev.push(['quake'])
    // What was open closes, and the road breaks somewhere else.
    for (const q of st.cracks) q.shut ??= 0.5
    // Never under anyone, nor too close ahead of them to see it coming.
    const near = (way, j) => w.cars.some(({ s }) => {
      if (way) return s.on === way ? Math.abs(j - (wayAt([way], s, 40)?.i ?? j) - Q.clear / 2) < Q.clear / 2 + 8 : !s.on && Math.abs(j - (s.k - way.ka) - Q.clear / 2) < Q.clear / 2 + 8
      const to = (j - s.k + N) % N
      return to < Q.clear || to > N - 8
    })
    for (const [way, n] of [[null, Q.each[0]], ...w.ways.map((q) => [q, Q.each[1]])]) for (let tries = 0, left = n; left && tries < 30; tries++) {
      const j = way ? 40 + Math.floor(st.dice() * (way.pts.length - 80)) : Math.floor(st.dice() * N)
      if ((!way && !plain(w, j, 34)) || near(way, j) || st.cracks.some((q) => q.way === way && Math.abs((q.i ?? q.k) - j) < Q.apart)) continue
      st.cracks.push({ ...placed(way, j, 0), s: st.dice() < 0.5 ? -1 : 1, age: -Q.shake })
      left--
    }
  }
  st.shake = Math.max(0, st.shake - DT)
  for (const q of st.cracks) {
    q.age += DT
    if (q.shut !== undefined) q.shut -= DT
  }
  if (st.cracks.some((q) => q.shut <= 0)) st.cracks = st.cracks.filter((q) => !(q.shut <= 0))
  for (const car of w.cars) {
    car.fell = Math.max(0, (car.fell ?? 0) - DT)
    if (car.height > 8 || car.fell > 0 || car.air > 0 || car.held > 0) continue
    for (const q of st.cracks) {
      if (q.age < 0 || q.shut !== undefined) continue
      const [f, o] = from(q, car.s), [a, b] = crackSpan(q), [, wide, long] = Q.slab, s = car.s, v = s.vx * Math.cos(q.h) + s.vy * Math.sin(q.h)
      if (Math.abs(o - slabAt(q)) < wide && f < -Q.long / 2 + 10 && f > -Q.long / 2 - long && v > Q.fast) {
        // Up the slab and over.
        if (f > -Q.long / 2 - 14) car.leap = true
        break
      }
      if (Math.abs(f) > Q.long / 2 || o < a || o > b) continue
      const keep = lerp(Q.slow, 1, ease(car, 'susp'))
      s.vx *= keep
      s.vy *= keep
      s.boost = 0
      car.fell = 1.2
      w.ev.push(['fell', car])
      if (w.guns) harm(w, car, Q.harm * (1 - ease(car, 'susp')), null, true)
      break
    }
  }
}

/** The widest way past at a point of a road, with these craters on it. */
export function roomPast(list, way, j) {
  const h = half(way), { crater } = EVENT.meteor
  const taken = list.filter((q) => q.way === way && Math.abs((q.i ?? q.k) - j) < 11).map((q) => [q.off - crater, q.off + crater]).sort((a, b) => a[0] - b[0])
  let at = -h, best = 0
  for (const [a, b] of taken) (best = Math.max(best, a - at)), (at = Math.max(at, b))
  return Math.max(best, h - at)
}
function meteor(w, st, next) {
  const M = EVENT.meteor
  if (st.wait <= 0) {
    next()
    const all = racing(w), car = all[Math.floor(st.dice() * all.length)], t = M.show + M.more * 2
    // About where that car will be, in time to go round.
    if (car) {
      const q = aheadOf(w, car, Math.round((Math.hypot(car.s.vx, car.s.vy) * t) / 10.6 + 4 + st.dice() * 14), (st.dice() - 0.5) * 1.5)
      st.rocks.push({ ...q, t, turn: st.dice() * 6 })
    }
  }
  for (const q of st.rocks) {
    if ((q.t -= DT) > 0) continue
    w.ev.push(['impact', q.x, q.y])
    for (const car of w.cars) {
      const dx = car.s.x - q.x, dy = car.s.y - q.y, d = Math.hypot(dx, dy) || 1
      if (d > M.size || car.height > 8 || car.time || car.held > 0) continue
      Object.assign(car.s, { vx: car.s.vx * M.slow + (dx / d) * M.push * (1 - ease(car, 'weight')), vy: car.s.vy * M.slow + (dy / d) * M.push * (1 - ease(car, 'weight')), boost: 0 })
      if (w.guns) harm(w, car, M.harm)
      w.ev.push(['struck', car, 'rock'])
    }
    // A crater, unless that would leave too little road beside it.
    if (st.craters.length < M.most && plain(w, q.k ?? -999, q.way ? 0 : 20) && [-6, 0, 6].every((d) => roomPast([...st.craters, q], q.way, (q.i ?? q.k) + d) >= M.room)) st.craters.push({ ...q, age: 0 })
  }
  if (st.rocks.some((q) => q.t <= 0)) st.rocks = st.rocks.filter((q) => q.t > 0)
  for (const q of st.craters) q.age += DT
  if (st.craters.some((q) => q.age > M.lasts)) st.craters = st.craters.filter((q) => q.age <= M.lasts)
  for (const car of w.cars) {
    const rough = !(car.height > 8) && st.craters.some((q) => Math.hypot(car.s.x - q.x, car.s.y - q.y) < M.crater)
    if (rough && !car.rough) w.ev.push(['rough', car])
    car.rough = rough
    if (!rough) continue
    const drag = Math.exp(-M.drag * (1 - ease(car, 'susp')) * DT)
    car.s.vx *= drag
    car.s.vy *= drag
  }
}

/** Where a car is to the wave: points of road ahead of its front, less than none in the water. */
export const aheadOfWave = (w, car) => (w.event?.wave ? car.prog - w.event.wave.p : 1e9)
function wave(w, st, next) {
  const V = EVENT.wave
  if (!st.wave) {
    const all = racing(w)
    if (st.wait > 0 || !all.length) return
    st.wave = { p: Math.min(...all.map((c) => c.prog)) - V.from, t: 0, v: 0 }
    w.ev.push(['wave'])
  }
  const q = st.wave
  q.t += DT
  // A little quicker than the cars are going, whatever the track.
  const all = racing(w), pace = all.reduce((n, c) => n + Math.min(720, Math.hypot(c.s.vx, c.s.vy)), 0) / Math.max(1, all.length) / 10.6
  q.v = q.v ? lerp(q.v, pace * V.faster, DT * 0.5) : pace * V.faster
  q.p += clamp(q.v, 34, 78) * DT
  for (const car of w.cars) {
    const a = car.prog - q.p, was = car.wash
    car.wash = !car.time && a < 0 && a > -V.deep && !(car.height > 20)
    if (car.wash && !was) {
      car.washed = st.dice() < 0.5 ? -1 : 1
      w.ev.push(['wash', car])
    }
    if (!car.wash) continue
    const s = car.s, less = 1 - ease(car, 'weight'), drag = Math.exp(-V.drag * less * DT), push = V.push * less * DT * car.washed
    s.vx = s.vx * drag - Math.sin(s.h) * push
    s.vy = s.vy * drag + Math.cos(s.h) * push
  }
  if (q.t > V.lasts || q.p > Math.max(...w.cars.map((c) => c.prog)) + 40) {
    st.wave = null
    for (const car of w.cars) car.wash = false
    next()
  }
}

function ufo(w, st, next) {
  const U = EVENT.ufo
  if (!st.saucer) {
    // Mostly in front of whoever leads, so that everyone comes past it.
    const all = racing(w).sort((a, b) => b.prog - a.prog), car = all[st.dice() < 0.6 ? 0 : Math.floor(st.dice() * all.length)]
    if (st.wait > 0 || !car) return
    const q = aheadOf(w, car, U.ahead, 0)
    st.saucer = { ...q, j: q.i ?? q.k, t: 0, turn: st.dice() * 6 }
    w.ev.push(['saucer', q.x, q.y])
  }
  const q = st.saucer
  q.t += DT
  q.j += U.pace * DT
  if (q.t > U.stays || (q.way && q.j > q.way.pts.length - 4)) {
    st.saucer = null
    return void next()
  }
  Object.assign(q, placed(q.way, q.j, Math.sin(q.turn + q.t * U.swing) * U.reach * half(q.way)))
  if (q.t < U.arrives) return
  for (const car of w.cars) {
    if (car.time || car.held > 0 || car.spin > 0 || car.safe > 0 || car.height > 8 || Math.hypot(car.s.x - q.x, car.s.y - q.y) > U.size) continue
    lift(w, car)
  }
}
/** Up it goes; let() sets it down again. */
function lift(w, car) {
  const s = car.s, less = 1 - ease(car, 'weight')
  car.held = car.heldFor = EVENT.ufo.hold * less
  car.heldAt = { x: s.x, y: s.y, h: s.h, back: EVENT.ufo.back * less }
  Object.assign(s, { vx: 0, vy: 0, boost: 0, charge: 0, drift: false, yaw: 0 })
  w.ev.push(['lifted', car])
}
/** A car in the saucer's light, once a step after it has moved. */
export function holdCar(w, car) {
  if (!(car.held > 0)) return
  const s = car.s, U = EVENT.ufo, { x, y, back } = car.heldAt
  car.held -= DT
  Object.assign(s, { x, y, vx: 0, vy: 0 })
  car.height = Math.sin(clamp(car.held / car.heldFor, 0, 1) * Math.PI) * U.high
  if (car.held > 0) return
  car.held = car.height = 0
  // Set down a little further back on the same road, but never behind the line it has crossed.
  const on = s.on && wayAt([s.on], s, 60), q = on ? placed(s.on, Math.max(1, on.i - back), on.off * 0.6) : placed(null, s.k - Math.round(Math.min(back, Math.max(0, ((s.k - START + N) % N) - 2))), 0)
  Object.assign(s, { x: q.x, y: q.y, px: q.x, py: q.y, h: q.h, ph: q.h, vx: Math.cos(q.h) * U.after, vy: Math.sin(q.h) * U.after })
  if (!on) s.k = q.k
  car.safe = Math.max(car.safe, U.safe)
  w.ev.push(['dropped', car])
}

/** The handling C as the event leaves it for this car, now. The very same object for a car it doesn't touch. */
export function eventful(w, car, C) {
  const st = w.event
  if (!st?.on || car.air > 0) return C
  if (car.rough) {
    const M = EVENT.meteor, e = ease(car, 'susp'), g = has(car, 'leap') ? 1 : lerp(M.grip, 1, e)
    return { ...C, top: C.top * lerp(M.top, 1, e), grip: C.grip * g, driftGrip: C.driftGrip * g }
  }
  // While the ground shakes nothing holds the road as it should.
  if (st.shake > 0) {
    const g = lerp(EVENT.quake.grip, 1, ease(car, 'susp'))
    return { ...C, grip: C.grip * g, driftGrip: C.driftGrip * g }
  }
  const V = EVENT.wave
  if (car.wash) {
    const g = lerp(V.grip, 1, ease(car, 'weight'))
    return { ...C, grip: C.grip * g, driftGrip: C.driftGrip * g }
  }
  const a = aheadOfWave(w, car)
  if (a >= 0 && a < V.ride) return { ...C, top: C.top * V.top, accel: C.accel * V.accel }
  return C
}

/** What a computer driver steers round: [{ way, i, k, off }]. */
export const eventHazards = (w) => (w.event?.on ? [...w.event.rocks.filter((q) => q.t < EVENT.meteor.show), ...w.event.craters, ...(w.event.saucer ? [w.event.saucer] : [])] : [])
/** Its lane past a crack ahead: the side that is whole. at: a point of the way, or of the track. */
export function pastCracks(w, way, at, lane) {
  for (const q of w.event?.cracks ?? []) {
    const to = way ? q.i - at : (q.k - at + N) % N
    if ((q.way ?? null) !== way || !(to > 0 && to < 46) || q.shut !== undefined) continue
    const [a, b] = crackSpan(q)
    if (lane > a - 34 && lane < b + 34) return -q.s * half(way) * 0.52
  }
  return lane
}
/** Everything there is to look out for now, for the map: [{ x, y }]. */
export const dangers = (w) => [
  ...(w.event?.on ? [...w.event.rocks, ...w.event.craters, ...w.event.cracks, ...(w.event.saucer ? [w.event.saucer] : [])] : []),
  ...(w.storm?.amt > 0.3 ? [...w.storm.puddles, ...w.storm.strikes] : [])
]
