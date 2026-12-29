// The Chaos cup's events: an earthquake, a meteor shower and flying saucers. In a cup it is the same one in all
// three races, a little in the first and a lot in the last; in a race on its own lap one is calm and it builds from there. Each shows where it will be before it is there, and none ever leaves a road with no way past.
// Nothing here draws; eventview.js shows it. What every car's springs take off is in body.js.
import { harm } from './guns.js'
import { side } from './course.js'
import { BODY } from './body.js'
import { WAY, waySide, wayAt } from './ways.js'
import { anySpot, room, spotAhead, wet } from './arenas.js'
import { lapsOf } from './battle.js'
import { DT, HALF, N, START, clamp, lerp } from './sim.js'

/**
 * How much of its event each race of a cup has: again: seconds between two blows, share: of the cracks there would be,
 * most: saucers at a time. Cracks never open close ahead of a car, so quakes too close together would hurt less, not more.
 */
export const CHAOS = {
  quake: [{ again: 20, share: 0.35 }, { again: 9, share: 0.75 }, { again: 7.5, share: 1.9 }],
  meteor: [{ again: 1.95 }, { again: 0.86 }, { again: 0.38 }],
  ufo: [{ again: 11, most: 1 }, { again: 4.8, most: 1 }, { again: 1.6, most: 2 }]
}
export const EVENTS = {
  quake: { name: 'Earthquakes', tip: 'Go round the cracks, or up a slab' },
  meteor: { name: 'Meteor showers', tip: 'Keep out of the shadows' },
  ufo: { name: 'Flying saucers', tip: 'Keep out of the light' }
}
/** Tuning. Seconds, world units, and points of road (10.6 units) where it says so. again: between two of them, on lap two and on the last. */
export const EVENT = {
  warn: 0.88, // laps in, when it is announced
  // long: the crack, along the road; in: how far past the middle it reaches, as a share of half the road; slab: [middle as a share, half as wide, how long].
  // stuck: seconds spent climbing out.
  quake: { again: [8, 5.5], shake: 1.3, long: 64, in: 0.2, slab: [0.42, 34, 66], each: [7, 2], clear: 72, apart: 46, grip: 0.45, slow: 0.15, stuck: 1, harm: 24, fast: 280 },
  // show: how long the shadow is there.
  meteor: { again: [0.75, 0.48], show: 1.5, size: 78, harm: 32, slow: 0.15, stuck: 0.7, push: 200, crater: 54, lasts: 40, most: 40, room: 100, top: 0.6, grip: 0.45, drag: 1.9, rough: 5 },
  // stays: before it goes somewhere else; arrives: its light harms nobody yet; back: points of road.
  ufo: { again: [1.6, 0.9], stays: 7, arrives: 1.1, ahead: 62, pace: 7, swing: 2.3, reach: 0.6, size: 74, most: [1, 2], hold: 1.6, high: 120, back: 42, after: 250, safe: 1.2, harm: 10 }
}

/** stage: which race of a cup this is, 0 to 2; null for one on its own, which builds from lap to lap instead. */
export function newEvent(w, kind, stage = null) {
  let seed = (w.seed * 47 + 29) % 2147483647
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 5; i++) dice()
  return { kind, ...EVENTS[kind], dice, stage, on: 0, told: 0, wait: stage === null ? 0.4 : 5, turn: 1, shake: 0, cracks: [], rocks: [], craters: [], saucers: [] }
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
  if (w.arena) return spotAhead(w.arena, s, more * 10.6, off)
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
  const laps = lapsOf(w), much = CHAOS[st.kind][st.stage]
  if (!st.told && (much || laps > EVENT.warn)) w.ev.push(['event', st.kind, much ? `${st.name}, ${['gentle', 'stronger', 'at their worst'][st.stage]}. ${st.tip}.` : `${st.name} coming. ${st.tip}.`, (st.told = 1)])
  st.on = much ? 1 : laps < 1 ? 0 : laps < R.laps - 1 ? 1 : 2
  if (!st.on) return
  st.wait -= DT
  const next = () => (st.wait = (much?.again ?? EVENT[st.kind].again[st.on - 1]) * (0.85 + st.dice() * 0.3) * w.level.calm)
  ;({ quake, meteor, ufo })[st.kind](w, st, next)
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
  if (st.wait <= 0 && !w.guest) {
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
    if (w.arena) return breakUp(w, st)
    for (const [way, n] of [[null, Q.each[0]], ...w.ways.map((q) => [q, Q.each[1]])]) for (let tries = 0, left = Math.max(way ? 0 : 1, Math.round(n * (CHAOS.quake[st.stage]?.share ?? 1))); left && tries < 30; tries++) {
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
      stun(car, Q.slow, Q.stuck, BODY.ease.susp, true)
      car.fell = Q.stuck + 0.8
      w.ev.push(['fell', car])
      if (w.guns) harm(w, car, Q.harm * (1 - BODY.ease.susp), null)
      break
    }
  }
}

/** Cracks across open ground, any way round: clear of walls, water, the crown's place and every car. */
function breakUp(w, st) {
  const A = w.arena, Q = EVENT.quake, ends = (q) => crackSpan(q).map((o) => [q.x - Math.sin(q.h) * o, q.y + Math.cos(q.h) * o]), free = (x, y) => room(A, x, y) > 26 && !wet(A, x, y, -40)
  const most = Math.round(6 * (CHAOS.quake[st.stage]?.share ?? 1))
  for (let tries = 0, n = 0; tries < 90 && n < most; tries++) {
    const [x, y] = anySpot(A, st.dice), q = { way: null, k: 0, off: 0, x, y, h: st.dice() * Math.PI * 2, s: st.dice() < 0.5 ? -1 : 1, age: -Q.shake }
    if (!free(x, y) || !ends(q).every(([a, b]) => free(a, b)) || Math.hypot(x - A.crown[0], y - A.crown[1]) < 230) continue
    if (w.cars.some(({ s }) => Math.hypot(s.x + s.vx * 0.5 - x, s.y + s.vy * 0.5 - y) < 380) || st.cracks.some((c) => Math.hypot(c.x - x, c.y - y) < 400)) continue
    st.cracks.push(q)
    n++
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
  if (st.wait <= 0 && !w.guest) {
    next()
    const all = racing(w), car = all[Math.floor(st.dice() * all.length)], t = M.show + 0.05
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
      stun(car, M.slow, M.stuck, BODY.ease.weight)
      car.s.vx += (dx / d) * M.push * (1 - BODY.ease.weight)
      car.s.vy += (dy / d) * M.push * (1 - BODY.ease.weight)
      if (w.guns) harm(w, car, M.harm)
      w.ev.push(['struck', car, 'rock'])
    }
    // A crater, unless that would leave too little road beside it.
    if (w.arena) {
      if (st.craters.length < 14 && room(w.arena, q.x, q.y) > 0 && st.craters.every((c) => Math.hypot(c.x - q.x, c.y - q.y) > M.crater * 2 + M.room)) st.craters.push({ ...q, age: 0 })
    } else if (st.craters.length < M.most && plain(w, q.k ?? -999, q.way ? 0 : 20) && [-6, 0, 6].every((d) => roomPast([...st.craters, q], q.way, (q.i ?? q.k) + d) >= M.room)) st.craters.push({ ...q, age: 0 })
  }
  if (st.rocks.some((q) => q.t <= 0)) st.rocks = st.rocks.filter((q) => q.t > 0)
  for (const q of st.craters) q.age += DT
  if (st.craters.some((q) => q.age > M.lasts)) st.craters = st.craters.filter((q) => q.age <= M.lasts)
  for (const car of w.cars) {
    const rough = !(car.height > 8) && st.craters.some((q) => Math.hypot(car.s.x - q.x, car.s.y - q.y) < M.crater)
    if (rough && !car.rough) {
      w.ev.push(['rough', car])
      if (w.guns) harm(w, car, M.rough * (1 - BODY.ease.susp), null)
    }
    car.rough = rough
    if (!rough) continue
    const drag = Math.exp(-M.drag * (1 - BODY.ease.susp) * DT)
    car.s.vx *= drag
    car.s.vy *= drag
  }
}

function ufo(w, st, next) {
  const U = EVENT.ufo
  if (st.wait <= 0 && !w.guest && st.saucers.length < (CHAOS.ufo[st.stage]?.most ?? U.most[st.on - 1])) {
    // Mostly in front of whoever leads, so that everyone comes past it.
    const all = racing(w).sort((a, b) => b.prog - a.prog), car = st.dice() < 0.6 ? w.crown?.by ?? all[0] : all[Math.floor(st.dice() * all.length)]
    next()
    if (car) {
      const q = aheadOf(w, car, U.ahead + Math.floor(st.dice() * 24), 0)
      st.saucers.push({ ...q, j: q.i ?? q.k, t: 0, turn: st.dice() * 6 })
      w.ev.push(['saucer', q.x, q.y])
    }
  }
  for (const q of st.saucers) {
    q.t += DT
    q.j += U.pace * DT
    if (w.arena) drift(w, q)
    if (q.way && q.j > q.way.pts.length - 4) q.t = U.stays + 1
    if (q.t > U.stays) continue
    if (!w.arena) Object.assign(q, placed(q.way, q.j, Math.sin(q.turn + q.t * U.swing) * U.reach * half(q.way)))
    if (q.t < U.arrives) continue
    for (const car of w.cars) {
      if (car.time || car.held > 0 || car.spin > 0 || car.safe > 0 || car.height > 8 || Math.hypot(car.s.x - q.x, car.s.y - q.y) > U.size) continue
      lift(w, car)
    }
  }
  if (st.saucers.some((q) => q.t > U.stays)) st.saucers = st.saucers.filter((q) => q.t <= U.stays)
}
/** In an arena a saucer makes for the crown, no faster than along a road, swinging as it goes. */
function drift(w, q) {
  const U = EVENT.ufo, to = w.crown.by?.s ?? w.crown, a = Math.atan2(to.y - q.y, to.x - q.x), v = U.pace * 10.6, swing = Math.cos(q.turn + q.t * U.swing) * U.swing * 60
  q.x += (Math.cos(a) * v - Math.sin(a) * swing) * DT
  q.y += (Math.sin(a) * v + Math.cos(a) * swing) * DT
}
/** Knocked out of its stride: most of the speed gone at once, and none to be had for a while. deep: down in a hole. less: what its upgrades take off. */
function stun(car, slow, time, less, deep = false) {
  const keep = lerp(slow, 1, less * 0.6)
  Object.assign(car.s, { vx: car.s.vx * keep, vy: car.s.vy * keep, boost: 0, charge: 0 })
  car.stun = car.stunFor = time * (1 - less)
  car.deep = deep
}
/** Up it goes; let() sets it down again. */
function lift(w, car) {
  const s = car.s, less = 1 - BODY.ease.weight
  car.held = car.heldFor = EVENT.ufo.hold * less
  car.heldAt = { x: s.x, y: s.y, h: s.h, back: EVENT.ufo.back * less }
  Object.assign(s, { vx: 0, vy: 0, boost: 0, charge: 0, drift: false, yaw: 0 })
  w.ev.push(['lifted', car])
  if (w.guns) harm(w, car, EVENT.ufo.harm * less, null)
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
  if (w.arena) {
    // Where it hung, going the way it went.
    Object.assign(s, { vx: Math.cos(s.h) * U.after, vy: Math.sin(s.h) * U.after })
    car.safe = Math.max(car.safe, U.safe * 0.5)
    w.ev.push(['dropped', car])
    return
  }
  // Set down a little further back on the same road, but never behind the line it has crossed.
  const on = s.on && wayAt([s.on], s, 60), q = on ? placed(s.on, Math.max(1, on.i - back), on.off * 0.6) : placed(null, s.k - Math.round(Math.min(back, Math.max(0, ((s.k - START + N) % N) - 2))), 0)
  Object.assign(s, { x: q.x, y: q.y, px: q.x, py: q.y, h: q.h, ph: q.h, vx: Math.cos(q.h) * U.after, vy: Math.sin(q.h) * U.after })
  if (!on) s.k = q.k
  car.safe = Math.max(car.safe, U.safe)
  w.ev.push(['dropped', car])
}

/** Once a step after a car has moved: hardly crawling while it is stunned. */
export function holdBack(car) {
  if (!(car.stun > 0)) return
  const s = car.s, v = Math.hypot(s.vx, s.vy), most = 90
  car.stun -= DT
  if (v > most) Object.assign(s, { vx: (s.vx * most) / v, vy: (s.vy * most) / v })
  if (car.deep) car.height = car.stun > 0 ? -15 * Math.min(1, Math.sin(clamp(car.stun / car.stunFor, 0, 1) * Math.PI) * 1.6) : 0
}

/** The handling C as the event leaves it for this car, now. The very same object for a car it doesn't touch. */
export function eventful(w, car, C) {
  const st = w.event
  if (!st?.on || car.air > 0) return C
  if (car.rough) {
    const M = EVENT.meteor, e = BODY.ease.susp, g = lerp(M.grip, 1, e)
    return { ...C, top: C.top * lerp(M.top, 1, e), grip: C.grip * g, driftGrip: C.driftGrip * g }
  }
  // While the ground shakes nothing holds the road as it should.
  if (st.shake > 0) {
    const g = lerp(EVENT.quake.grip, 1, BODY.ease.susp)
    return { ...C, grip: C.grip * g, driftGrip: C.driftGrip * g }
  }
  return C
}

/** What a computer driver steers round: [{ way, i, k, off }]. */
export const eventHazards = (w) => (w.event?.on ? [...w.event.rocks.filter((q) => q.t < EVENT.meteor.show), ...w.event.craters, ...w.event.saucers] : [])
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
