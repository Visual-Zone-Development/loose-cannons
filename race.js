// The drift race: grid, countdown, positions, finish, the jump, boost chains, and the drivers who race you.
// No shooting. Like combat.js it only wraps the driving in sim.js; stepWorld() there calls in here.
import { side } from './course.js'
import { DT, KART, LIMIT, N, S, START, TRACKS, TUNING, clamp, dirAt, near, noIn, trackId, wrap } from './sim.js'

/** Every number of the race worth tuning. Seconds and world units (a car is 54 long). */
export const RACE = {
  count: 3.6, // from the lights to GO, with a moment to look first
  chain: { most: 4, each: 0.035, grace: 0.7 }, // boost again before the last one is this long gone, and it counts up
  jump: { fast: 330, time: 0.62, high: 62, land: 0.7 }, // quick enough to fly, and the boost for landing on the road
  wake: { near: 60, far: 330, wide: 42, build: 0.5, fade: 0.9, top: 0.09 },
  // Rivals behind the player find a little speed and those ahead ease off: [track points away for all of it, how much].
  chase: [110, 0.1],
  ease: [120, 0.15]
}
/** Where the ramp stands on each race track: a track point. */
const RAMPS = { switchback: 480 }
export const RAMP = { long: 74, half: 70, high: 20 }
/** How each rival drives: what its car can do, the drift it waits for, and how often it lets go too soon. */
export const SKILL = [
  { pace: 1, hold: 0.8, slip: 0.1 },
  { pace: 1, hold: 0.8, slip: 0.15, top: 0.945 },
  { pace: 1, hold: 0.8, slip: 0.3, top: 0.91 },
  { pace: 1, hold: 0.4, slip: 0.35, top: 0.875 }
]
const GRID = [[-22, 42], [-4, -42], [-10, 42], [-16, -42]]
export const isRace = (id = trackId) => Boolean(TRACKS[id].race)

/** Where the current track's ramp is and which way it points; null without one. */
export function rampAt() {
  const k = RAMPS[trackId]
  if (!k) return null
  const [x, y, h] = side(k, 0)
  return { k, x, y, h }
}

/** Set the cars of a fresh world on the grid, the player last. */
export function lineUp(w) {
  w.race = { count: RACE.count, laps: TRACKS[trackId].race, t: 0, order: [], ramp: rampAt() }
  for (const c of w.cars) placeCar(c)
}
export function placeCar(c) {
  const [back, off] = GRID[c.id], k = START + back, [x, y, h] = side(k, off)
  Object.assign(c.s, { x, y, h, px: x, py: y, ph: h, aim: h, k: (k + N) % N })
  Object.assign(c, { safe: 0, shield: 0, prog: back, seenK: (k + N) % N, chain: 0, chainT: 0, air: 0, height: 0, wake: 0, time: 0, best: 0, place: c.id ? c.id : 4 })
}

/** First to last: those who have finished, then by how far they have come. */
export const standings = (w) => [...w.cars].sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || b.prog - a.prog)
/** 1 for the leader. */
export const placeOf = (w, car) => standings(w).indexOf(car) + 1

/** How tight the road is at k: radians per unit travelled, right-hand bends positive. */
const curve = (k, w = 7) => wrap(dirAt(k + w) - dirAt(k - w)) / (2 * w * 10.6)
let curves = null, curvesOf = null
const bendAt = (k) => {
  if (curvesOf !== trackId) {
    curvesOf = trackId
    curves = Array.from({ length: N }, (_, i) => curve(i))
  }
  return curves[((Math.round(k) % N) + N) % N]
}

/**
 * A driver who drifts. how: 'drift' as good as skill says; 'brake' lifts for the bends and never drifts; 'hold' keeps
 * the stick at full and only steers. The last two are what the game is measured against.
 */
export function racer(w, car, skill = SKILL[car.id], how = 'drift') {
  const s = car.s, ai = car.ai, I = noIn(), k = s.k ?? near(s.x, s.y)[0], v = Math.hypot(s.vx, s.vy)
  let most = 0, total = 0
  // The bend coming up, from here to about 0.75 s ahead.
  for (let i = 0; i < 1.1 * v / 10.6; i += 2) {
    const b = bendAt(k + i)
    if (i < 0.45 * v / 10.6) total += b * 2 * 10.6
    if (Math.abs(b) > Math.abs(most)) most = b
  }
  const here = bendAt(k + 4 + v * 0.012)
  // Inside on the bend itself, each on a line of its own, and its own side of the road elsewhere.
  let lane = Math.abs(most) > 0.0018 ? Math.sign(most) * [44, 48, 14, -16][car.id] : [0, -42, 42, 4][car.id]
  // Round whoever is just ahead, on the side with more room, rather than into the back of them.
  const c = Math.cos(s.h), n = Math.sin(s.h)
  for (const { s: q } of w.cars) {
    if (q === s || how !== 'drift') continue
    const dx = q.x - s.x, dy = q.y - s.y, f = dx * c + dy * n, r = dy * c - dx * n
    if (f > 0 && f < 130 && Math.abs(r) < 48) lane = clamp(ai.lane - (Math.abs(r) < 6 ? (car.id % 2 ? 1 : -1) : Math.sign(r)) * 60, -66, 66)
  }
  ai.lane += clamp(lane - ai.lane, -150 * DT, 150 * DT)
  // Straight at the ramp, from the middle of the road.
  const { ramp } = w.race, before = ramp ? (ramp.k - k + N) % N : N, lining = before < 42 || car.air > 0
  if (lining) ai.lane += clamp(clamp(ai.lane, -40, 40) * 0.5 - ai.lane, -200 * DT, 200 * DT)
  const look = 8 + v * (s.drift ? 0.021 : 0.018), [x, y] = side(k + Math.round(look), ai.lane)
  let to = Math.atan2(y - s.y, x - s.x)
  const grips = (KART.turn * KART.feel.turnAtTop) / Math.max(v, 1)
  let pace = skill.pace
  if (how === 'brake' && Math.abs(most) > 0.0016) pace = clamp(Math.sqrt(grips / Math.abs(most)) * 1.02, 0.5, 1)
  if (how === 'drift') {
    if (!s.drift) {
      ai.held = null
      const need = bendAt(k + v * 0.025)
      if (v > 260 && !(lining && before < 30) && Math.abs(need) > grips * 0.72 && !(car.air > 0)) I.drift = true
    } else {
      ai.held ??= ((w.seed = (w.seed * 16807) % 2147483647) / 2147483647 < skill.slip ? 0.2 : skill.hold)
      // Let go once the bend is done, or the other way round: hold on a little to reach the next boost.
      const over = Math.abs(here) < grips * 0.55 || Math.sign(here) !== Math.sign(s.yaw || here)
      I.drift = !(over && (s.charge >= ai.held || Math.abs(total) < 0.12 || Math.sign(total) !== Math.sign(s.yaw)))
      if (s.charge < ai.held && s.charge > KART.feel.stages[0] * 0.6 && Math.abs(total) > 0.1 && Math.sign(total) === Math.sign(s.yaw)) I.drift = true
    }
    // Sliding, the car travels to the outside of where it points: point further in.
    if (s.drift) to += clamp(wrap(s.h - Math.atan2(s.vy, s.vx)), -0.6, 0.6) * 0.55
  }
  I.mx = Math.cos(to) * pace
  I.my = Math.sin(to) * pace
  return I
}

/** Before a car's step: what it may do now, and its handling this moment. Returns [I, C]. */
export function beforeStep(w, car, I, C) {
  const R = w.race, s = car.s
  if (R.count > 0) return [noIn(), C]
  const W = RACE.wake, c = Math.cos(s.h), n = Math.sin(s.h)
  const behind = !(car.air > 0) && w.cars.some(({ s: q }) => {
    const dx = q.x - s.x, dy = q.y - s.y, f = dx * c + dy * n
    return q !== s && f > W.near && f < W.far && Math.abs(dy * c - dx * n) < W.wide && q.vx * c + q.vy * n > 300
  })
  car.wake = clamp(car.wake + (behind ? DT / W.build : -DT / W.fade), 0, 1)
  let more = (car.id ? SKILL[car.id].top - 1 : 0) + car.wake * W.top + (s.boost > 0 ? Math.max(0, car.chain - 1) * RACE.chain.each : 0)
  if (car.id && !car.time) {
    const gap = w.cars[0].prog - car.prog
    more += gap > 0 ? clamp(gap / RACE.chase[0], 0, 1) * RACE.chase[1] : -clamp(-gap / RACE.ease[0], 0, 1) * RACE.ease[1]
  }
  if (more) C = { ...C, top: C.top * (1 + more) }
  if (car.air > 0) {
    // Nothing to steer against up there; the throttle keeps the speed.
    I = { ...I, brake: 0, drift: false }
    C = { ...C, turn: C.turn * 0.25, grip: 0.3 }
  }
  return [I, C]
}

/** After a car's step: jump, land, chain boosts, count laps and places. */
export function afterStep(w, car) {
  const R = w.race, s = car.s, J = RACE.jump
  let d = s.k - car.seenK
  if (d > N / 2) d -= N
  if (d < -N / 2) d += N
  car.prog += d
  car.seenK = s.k
  if (car.chainT > 0 && !(s.boost > 0) && (car.chainT -= DT) <= 0) car.chain = 0
  for (const e of s.ev) {
    if (e[0] === 'boost') {
      car.chain = Math.min(RACE.chain.most, car.chain + 1)
      car.chainT = RACE.chain.grace
      if (car.chain > 1) w.ev.push(['chain', car, car.chain])
    }
    if (e[0] === 'lap') car.best = Math.min(car.best || 1e9, e[1])
  }
  if (car.air > 0) {
    car.air -= DT
    const f = clamp(car.air / J.time, 0, 1)
    car.height = Math.sin(f * Math.PI) * J.high + RAMP.high * f
    if (car.air <= 0) {
      car.height = 0
      const clean = near(s.x, s.y)[1] < TUNING.half + 12
      if (clean) Object.assign(s, { boost: Math.max(s.boost, J.land), boostN: Math.max(s.boost > 0 ? s.boostN : 0, 1) })
      w.ev.push(['land', car, clean])
    }
  } else if (R.ramp) {
    const q = R.ramp, dx = s.x - q.x, dy = s.y - q.y, f = dx * Math.cos(q.h) + dy * Math.sin(q.h), o = dy * Math.cos(q.h) - dx * Math.sin(q.h), on = Math.abs(o) < RAMP.half && Math.abs(f) < RAMP.long / 2
    car.height = on ? (f / RAMP.long + 0.5) * RAMP.high : 0
    if (on && f > RAMP.long / 2 - 12 && s.vx * Math.cos(q.h) + s.vy * Math.sin(q.h) > J.fast) {
      car.air = J.time
      w.ev.push(['jump', car])
    }
  }
  if (!car.time && s.laps >= R.laps) {
    car.time = R.t
    R.order.push(car.id)
    w.ev.push(['finish', car, R.order.length, R.t])
  }
}

/** Once a step for the race itself: the lights, then the clock. */
export function moveRace(w) {
  const R = w.race
  if (R.count > 0) {
    const was = Math.ceil(R.count)
    R.count -= DT
    if (R.count <= 0) {
      R.count = 0
      w.ev.push(['go'])
    } else if (Math.ceil(R.count) < was && was <= 4) w.ev.push(['light', Math.ceil(R.count)])
  } else R.t += DT
}
