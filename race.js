import { advanceCrossing, crossingHandling, crossingLane, newCrossing } from './crossings.js'
import { boardHeight, sectionHandling, crossSection } from './moments.js'
// The drift race: grid, countdown, positions, finish, the jump, boost chains, and the drivers who race you.
// No shooting. Like combat.js it only wraps the driving in sim.js; stepWorld() there calls in here.
import { side } from './course.js'
import { AMMO, GUNS, gunplay, harm, throughCut } from './guns.js'
import { TUNE, has, healthOf, inStorm } from './parts.js'
import { WAY, waySide, wayAt } from './ways.js'
import { eventful, eventHazards, holdBack, holdCar, newEvent, pastCracks } from './events.js'
import { climbing } from './hills.js'
import { blind, clearLane, newStorm, stormHazards, stormHere, stormy } from './storm.js'
import { DT, HALF, KART, LIMIT, N, S, START, TRACKS, TUNING, clamp, dirAt, near, noIn, trackId, wrap } from './sim.js'

/** Every number of the race worth tuning. Seconds and world units (a car is 54 long). */
export const RACE = {
  count: 3.6, // from the lights to GO, with a moment to look first
  chain: { most: 4, each: 0.035, grace: 0.7 }, // boost again before the last one is this long gone, and it counts up
  jump: { fast: 330, time: 0.62, high: 62, land: 0.7 }, // quick enough to fly, and the boost for landing on the road
  wake: { near: 60, far: 330, wide: 42, build: 0.5, fade: 0.9, top: 0.09 },
  // At the start of laps two and three something changes, one after the other and never the same twice in a race.
  // patches: how many on the track; clear: nothing lands this close ahead of a car, and apart: nor this close to another; in track points.
  twist: { patches: 4, clear: 75, apart: 90, land: 0.5 },
  oil: { long: 74, wide: 42, time: 0.4, off: 44 },
  tyre: { size: 33, slow: 0.62 },
  strip: { long: 44, half: 30, boost: 0.7 },
  // Rivals behind the player find a little speed and those ahead ease off, all of it this many track points away. How much: LEVELS.
  chase: [110],
  ease: [120]
}
export const RAMP = { long: 74, half: 70, high: 20 }
/** How each rival drives: what its car can do, the drift it waits for, and how often it lets go too soon. */
export const SKILL = [
  { pace: 1, hold: 0.8, slip: 0.1 },
  { pace: 1, hold: 0.8, slip: 0.15, top: 0.972 },
  { pace: 1, hold: 0.8, slip: 0.3, top: 0.95 },
  { pace: 1, hold: 0.4, slip: 0.3, top: 0.942 }
]
/**
 * How hard the game is. top: added to what the rivals' cars can do. chase, ease: how much more speed those behind the player find, and how much those
 * ahead give away. slip: how often they get a drift wrong, against SKILL. miss: how wide they shoot, rest: how long between, hunt: how often they go
 * for whoever leads. hurt: what the player's car suffers. wreck: seconds lost to one. wall: damage of running into a barrier, for each unit of speed
 * over 230. calm: the time between two of an event's blows.
 */
export const LEVELS = {
  easy: { name: 'Easy', line: 'Rivals wait for you, and crashes cost little.', top: 0, chase: 0.1, ease: 0.12, slip: 1, miss: 1, rest: 1, hunt: 0, hurt: 1, wreck: 1.1, wall: 0, calm: 1.3 },
  hard: { name: 'Hard', line: 'Rivals race to win. Walls hurt, and a wreck costs you places.', top: 0.056, chase: 0.12, ease: 0.008, slip: 0.5, miss: 0.7, rest: 0.75, hunt: 0.45, hurt: 1.15, wreck: 1.8, wall: 0.06, calm: 1 },
  brutal: { name: 'Brutal', line: 'Faster rivals who go for the leader. Every mistake counts.', top: 0.078, chase: 0.13, ease: 0, slip: 0.2, miss: 0.5, rest: 0.55, hunt: 0.6, hurt: 1.4, wreck: 2.3, wall: 0.1, calm: 0.8 }
}
/** How a rival's day is going: added to what its car can do, by turns and by chance. */
const FORM = 0.012
/** On a track nobody has seen before, the player learns it as they go: rivals are this much slower, and fluff this share of their bends. */
const NEW = { slower: 0, warming: 0.012, fluff: 0.06 }
export const TWISTS = { oil: 'Oil on the track', tyres: 'Loose tyres', strips: 'Boost strips' }
/** Points for each place in a cup race. */
export const POINTS = [10, 7, 4, 2]
const GRID = [[-22, 42], [-4, -42], [-10, 42], [-16, -42]]
export const isRace = (id = trackId) => Boolean(TRACKS[id].race)

export const roll = (w) => (w.seed = (w.seed * 16807) % 2147483647) / 2147483647
function shuffled(w, list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(roll(w) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Where the current track's ramp is and which way it points; null without one. */
export function rampAt() {
  const k = TRACKS[trackId].ramp
  if (!k) return null
  const [x, y, h] = side(k, 0)
  return { k, x, y, h }
}

/** Set the cars of a fresh world on the grid, the player last. round: 0 to 2, how far into a cup; rivals warm up. guns: see guns.js. storm: whether one may come, see storm.js. event: which of events.js comes instead, if any. level: one of LEVELS. stage: which race of a cup, 0 to 2, for how strong
 * the storm or event is; storm may then be the kind of storm the whole cup has. */
export function lineUp(w, round = 2, guns = false, storm = false, event = null, level = 'easy', stage = null) {
  w.level = LEVELS[level]
  w.guns = guns
  w.pickups = []
  w.crates = []
  if (!guns) w.traps = []
  // Seeds close together start alike; a few turns set them apart.
  for (let i = 0; i < 6; i++) roll(w)
  // Boost strips on the ways, enough of them that either road is worth taking.
  const strips = []
  for (const way of w.ways) {
    const put = (f, off) => {
      const i = Math.round(way.pts.length * f), [x, y, h] = waySide(way, i, off)
      return { way, i, off, x, y, h, k: near(x, y)[0], down: 0 }
    }
    // A strip makes up for about 18 points of road: enough of them that the longer way round is worth it.
    const n = clamp(Math.round(way.extra / 18) + 2, 3, 9)
    for (let i = 0; i < n; i++) strips.push(put(0.24 + (0.6 * i) / Math.max(1, n - 1), [44, -44, 0][i % 3]))
  }
  // Who is quick today: the three rivals' skills, dealt out afresh each race.
  const deal = shuffled(w, SKILL.slice(1)), made = TRACKS[trackId].made
  for (const c of w.cars) c.skill = c.id ? { ...deal[c.id - 1], top: deal[c.id - 1].top + (roll(w) - 0.5) * 2 * FORM - (made ? NEW.slower + (2 - round) * NEW.warming : 0), fluff: made ? NEW.fluff : 0 } : SKILL[0]
  w.race = { crossing: newCrossing(), count: RACE.count, laps: TRACKS[trackId].race, t: 0, order: [], ramp: rampAt(), twists: shuffled(w, Object.keys(TWISTS)), strips, twisted: 0 }
  w.event = event ? newEvent(w, event, stage) : null
  const kind = storm && !event && (typeof storm === 'string' ? storm : stormHere(w.seed))
  w.storm = kind ? newStorm(w, kind, stage) : null
  for (const c of w.cars) placeCar(c)
}
export function placeCar(c) {
  const [back, off] = GRID[c.id], k = START + back, [x, y, h] = side(k, off)
  Object.assign(c.s, { on: null, x, y, h, px: x, py: y, ph: h, aim: h, k: (k + N) % N })
  Object.assign(c, { gateLap: -1, gates: 0, braking: false, safe: 0, shield: 0, prog: back, seenK: (k + N) % N, chain: 0, chainT: 0, air: 0, height: 0, wake: 0, slick: 0, wet: false, parts: c.parts ?? {}, health: healthOf(c), xp: c.parts?.xp ?? 0, gun: null, load: 0, still: 0, charge: 0, lock: false, queue: 0, queueT: 0, spot: null, tank: 1, using: false, sling: 0, slung: 0, jet: false, thrown: false, tossed: 0, airFor: RACE.jump.time, airHigh: RACE.jump.high, airBase: RAMP.high, held: 0, leap: false, fell: 0, stun: 0, deep: false, rough: false, extraHeld: false, wasFast: 0, cold: 0, chill: 0, thaw: 0, burn: 0, jolt: 0, tick: 0, gap: 0, spin: 0, turn: 0, calm: 9, time: 0, best: 0, place: c.id ? c.id : 4 })
}

/** First to last: those who have finished, then by how far they have come. */
export const standings = (w) => [...w.cars].sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || (w.crown ? b.points - a.points || a.id - b.id : b.prog - a.prog))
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

const wayBend = (way, i) => {
  const n = way.dirs.length, a = Math.max(0, Math.min(n - 1, Math.round(i) - 6)), b = Math.max(0, Math.min(n - 1, Math.round(i) + 6))
  return b > a ? wrap(way.dirs[b] - way.dirs[a]) / ((b - a) * 10.6) : 0
}
/** Which road a computer driver is on: { way, at } on a way it chose at the fork, null on the track. */
function chooseWay(w, car, k) {
  const ai = car.ai
  for (const way of w.ways) {
    const to = way.ka - k
    if (to > 24 || to < 0) {
      if (ai.asked === way && to > 24) ai.asked = null
      continue
    }
    if (ai.asked === way) continue
    ai.asked = way
    ai.way = roll(w) < 0.5 ? way : null
  }
  // Bumped on to the other road: carry on along that one.
  if (car.s.on) ai.way = car.s.on
  if (!ai.way) return null
  const spot = wayAt([ai.way], car.s, 60)
  if (spot && spot.i < ai.way.pts.length - 6) return { way: ai.way, at: spot.i }
  if (spot || k > ai.way.ka + 6 || k < ai.way.ka - 30) {
    ai.way = null
    return null
  }
  // Not there yet.
  return { way: ai.way, at: k - ai.way.ka }
}

/**
 * A driver who drifts. how: 'drift' as good as skill says; 'brake' lifts for the bends and never drifts; 'hold' keeps
 * the stick at full and only steers. The last two are what the game is measured against.
 */
export function racer(w, car, skill = car.skill ?? SKILL[car.id], how = 'drift') {
  const s = car.s, ai = car.ai, I = noIn(), k = s.k ?? near(s.x, s.y)[0], v = Math.hypot(s.vx, s.vy)
  // The road it follows: the track, or the way it chose at a fork. Both are read by points ahead.
  const way = chooseWay(w, car, k), from = way ? way.at : k, bend = way ? (j) => wayBend(way.way, from + j) : (j) => bendAt(k + j), place = way ? (j, off) => (from + j < way.way.pts.length ? waySide(way.way, from + j, off) : side(way.way.kb + from + j - way.way.pts.length, off)) : (j, off) => side(k + j, off)
  const wide = (way ? WAY.half : HALF) / 95, on = (q) => (q.way ?? null) === (way?.way ?? null), ahead = (q) => (way ? q.i - from : (q.k - k + N) % N)
  let most = 0, total = 0
  // The bend coming up, from here to about 0.75 s ahead.
  for (let i = 0; i < 1.1 * v / 10.6; i += 2) {
    const b = bend(i)
    if (i < 0.45 * v / 10.6) total += b * 2 * 10.6
    if (Math.abs(b) > Math.abs(most)) most = b
  }
  const here = bend(4 + v * 0.012)
  // Inside on the bend itself, each on a line of its own, and its own side of the road elsewhere.
  let lane = Math.abs(most) > 0.0018 ? Math.sign(most) * [44, 48, 14, -16][car.id] * wide : [0, -42, 42, 4][car.id] * wide
  // A rival sees no more in fog and darkness than you do: it eases off sooner, wanders and gets more bends wrong.
  const dim = car.id ? blind(w, car) : 0
  if (dim) lane += Math.sin(w.t * 1.1 + car.id * 2.1) * 48 * dim * wide
  if (w.storm?.clears && how === 'drift') lane = clearLane(w, way?.way ?? null, from, lane, wide)
  // Round what lies on the road, and over a boost strip.
  if (how === 'drift') {
    for (const q of w.race.strips) if (on(q) && ahead(q) > 0 && ahead(q) < 34) lane = q.off
    for (const q of [...w.hazards, ...stormHazards(w), ...eventHazards(w)]) if (on(q) && ahead(q) > 0 && ahead(q) < 38 && Math.abs(q.off - lane) < 56) lane = q.off > 0 ? q.off - 64 : q.off + 64
  }
  if (w.event && how === 'drift') lane = pastCracks(w, way?.way ?? null, from, lane)
  // Round most of the mines it can see.
  for (const q of w.mines) if (how === 'drift' && q.by !== car && (car.id + q.n) % 2 && !q.way === !way && !way && ahead(q) > 0 && ahead(q) < 34 && Math.abs(q.off - lane) < 60) lane = q.off > 0 ? q.off - 70 : q.off + 70
  // Round whoever is just ahead, on the side with more room, rather than into the back of them.
  const c = Math.cos(s.h), n = Math.sin(s.h)
  for (const { s: q } of w.cars) {
    if (q === s || how !== 'drift') continue
    const dx = q.x - s.x, dy = q.y - s.y, f = dx * c + dy * n, r = dy * c - dx * n
    if (f > 0 && f < 130 && Math.abs(r) < 48) lane = clamp(ai.lane - (Math.abs(r) < 6 ? (car.id % 2 ? 1 : -1) : Math.sign(r)) * 60, -66 * wide, 66 * wide)
  }
  if (!way) lane = crossingLane(w.race.crossing, k, lane, v)
  ai.lane += clamp(lane - ai.lane, -150 * DT, 150 * DT)
  // Straight at the ramp, from the middle of the road.
  const { ramp } = w.race, before = ramp ? (ramp.k - k + N) % N : N, lining = !way && before < 42 || car.air > 0
  if (lining) ai.lane += clamp(clamp(ai.lane, -40, 40) * 0.5 - ai.lane, -200 * DT, 200 * DT)
  const look = 8 + v * (s.drift ? 0.021 : 0.018), [x, y] = place(Math.round(look), ai.lane)
  let to = Math.atan2(y - s.y, x - s.x)
  const grips = (KART.turn * KART.feel.turnAtTop) / Math.max(v, 1)
  let pace = skill.pace * (Math.abs(most) > 0.0016 ? 1 - 0.13 * dim : 1)
  if (how === 'brake' && Math.abs(most) > 0.0016) pace = clamp(Math.sqrt(grips / Math.abs(most)) * 1.02, 0.5, 1)
  if (how === 'drift') {
    if (!s.drift) {
      ai.held = null
      const need = bend(v * 0.025)
      if (v > 260 && !(lining && before < 30) && Math.abs(need) > grips * 0.72 && !(car.air > 0)) {
        // Now and then a rival misses the moment and runs wide.
        if (!(ai.fluff > w.t) && ai.fluffed !== (ai.fluffed = Math.round(k / 40)) && roll(w) < (skill.fluff ?? 0) + 0.22 * dim) ai.fluff = w.t + 0.4
        I.drift = !(ai.fluff > w.t)
      }
    } else {
      ai.held ??= (roll(w) < skill.slip * (car.id ? w.level.slip : 1) ? 0.2 : skill.hold)
      // Let go once the bend is done, or the other way round: hold on a little to reach the next boost.
      const over = Math.abs(here) < grips * 0.55 || Math.sign(here) !== Math.sign(s.yaw || here)
      I.drift = !(over && (s.charge >= ai.held || Math.abs(total) < 0.12 || Math.sign(total) !== Math.sign(s.yaw)))
      if (s.charge < ai.held && s.charge > KART.feel.stages[0] * 0.6 && Math.abs(total) > 0.1 && Math.sign(total) === Math.sign(s.yaw)) I.drift = true
    }
    // Sliding, the car travels to the outside of where it points: point further in.
    if (s.drift) to += clamp(wrap(s.h - Math.atan2(s.vy, s.vx)), -0.6, 0.6) * 0.55
  }
  if (w.guns && how === 'drift') {
    const go = throughCut(w, car)
    if (go) {
      to = Math.atan2(go[1] - s.y, go[0] - s.x)
      I.drift = Math.abs(wrap(to - s.h)) > 0.35
      // Lifts off for a sharp turning.
      if (Math.abs(wrap(to - s.h)) > 0.5 && v > 430) pace = 0.6
    }
    if (car.id) gunplay(w, car, I)
    const straight = !s.drift && v > 420 && Math.abs(most) < 0.0011 && !(car.air > 0)
    // The tank on a straight, where it goes furthest, and down to the last drop.
    if (has(car, 'nitro')) I.extra = car.using ? !s.drift && Math.abs(most) < 0.002 : straight && car.tank > 0.55 && !(s.boost > 0)
    // Over whoever is just ahead, or a hole.
    if (has(car, 'jets')) I.extra = straight && !lining && car.tank >= 1 && (inFront(w, car, 40, 200, 60) || (w.event?.cracks ?? []).some((q) => on(q) && ahead(q) > 8 && ahead(q) < 26))
  }
  I.mx = Math.cos(to) * pace
  I.my = Math.sin(to) * pace
  return I
}

/** Whether another car is right ahead, between these distances and no further to the side than wide. fast: only one going at speed. */
export const inFront = (w, { s }, from, to, wide, fast = 0) => {
  const c = Math.cos(s.h), n = Math.sin(s.h)
  return w.cars.some(({ s: q }) => {
    const dx = q.x - s.x, dy = q.y - s.y, f = dx * c + dy * n
    return q !== s && f > from && f < to && Math.abs(dy * c - dx * n) < wide && q.vx * c + q.vy * n >= fast
  })
}
/** Off the ground for this long. base: how high it was already. */
export const fly = (car, time, high, base = 0) => Object.assign(car, { air: time, airFor: time, airHigh: high, airBase: base })
/** Throw a car into the air: no steering until it is down again, and no boost for landing. */
export function toss(w, car) {
  const T = TUNE.last
  if (car.tossed > w.t || car.air > 0 || car.held > 0 || car.spin > 0 || car.time) return
  car.tossed = w.t + T.again
  fly(car, T.time, T.high)
  car.thrown = true
  Object.assign(car.s, { boost: 0, charge: 0, drift: false, vx: car.s.vx * 0.55, vy: car.s.vy * 0.55 })
}
/** The parts on the one button: nitro for as long as it is held, or one leap from a full tank. */
function press(w, car, I) {
  const s = car.s, free = !(car.spin > 0) && !(car.air > 0) && !(car.held > 0) && !(car.stun > 0), T = TUNE.nitro
  const was = car.using
  car.using = false
  if (!w.guns || !I.extra || !free) return
  if (has(car, 'nitro') && (was ? car.tank > 0 : car.tank > T.least)) {
    car.using = true
    car.tank = Math.max(0, car.tank - DT / T.lasts)
    Object.assign(s, { boost: Math.max(s.boost, DT * 3), boostN: 3 })
    if (!was) w.ev.push(['nitro', car])
  }
  if (has(car, 'jets') && !car.extraHeld && car.tank >= 1) {
    car.tank = 0
    car.jet = true
    fly(car, TUNE.jets.time, TUNE.jets.high)
    w.ev.push(['jet', car])
  }
}
/** The slingshot: wound up behind another car, let go by pulling out from behind it. */
function slingshot(w, car, behind) {
  const T = TUNE.sling, s = car.s
  car.slung = Math.max(0, car.slung - DT)
  if (!w.guns || !has(car, 'sling')) return
  const was = car.sling
  if (behind) {
    car.sling = Math.min(1, was + DT / T.wind)
    if (was < 1 && car.sling >= 1) w.ev.push(['wound', car])
  } else if (was >= 1 && !(car.air > 0) && inFront(w, car, -40, RACE.wake.far + 60, 200)) {
    Object.assign(car, { sling: 0, slung: T.boost })
    Object.assign(s, { boost: Math.max(s.boost, T.boost), boostN: 3 })
    w.ev.push(['sling', car])
  } else car.sling = Math.max(0, was >= 1 ? 0 : was - DT / T.fade)
}
/** Coming down from the jets: everyone near is shoved aside. */
function slam(w, car) {
  const J = TUNE.jets
  w.ev.push(['slam', car])
  for (const c of w.cars) {
    const dx = c.s.x - car.s.x, dy = c.s.y - car.s.y, d = Math.hypot(dx, dy) || 1
    if (c === car || d > J.reach || c.height > 24 || c.safe > 0 || c.time) continue
    c.s.vx += (dx / d) * J.push * (1 - TUNE.ease.weight)
    c.s.vy += (dy / d) * J.push * (1 - TUNE.ease.weight)
    harm(w, c, J.harm, car, true)
  }
}

/** Before a car's step: what it may do now, and its handling this moment. Returns [I, C]. */
export function beforeStep(w, car, I, C) {
  const R = w.race, s = car.s
  if (R.count > 0) return [noIn(), C]
  car.wasFast = Math.hypot(s.vx, s.vy)
  car.braking = I.brake > 0.05
  press(w, car, I)
  car.extraHeld = Boolean(I.extra)
  if (car.held > 0) return [noIn(), C]
  if (car.spin > 0) return [{ ...noIn(), brake: 0.3 }, C]
  const W = RACE.wake, behind = !(car.air > 0) && inFront(w, car, W.near, W.far, W.wide, 300)
  slingshot(w, car, behind)
  car.wake = clamp(car.wake + (behind ? DT / W.build : -DT / W.fade), 0, 1)
  let more = (car.id ? (car.skill ?? SKILL[car.id]).top - 1 + w.level.top : 0) + car.wake * W.top + (s.boost > 0 ? Math.max(0, car.chain - 1) * RACE.chain.each : 0) + (car.using ? TUNE.nitro.more : 0) + (car.slung > 0 && s.boost > 0 ? TUNE.sling.more : 0)
  if (car.id && !car.time && !w.crown) {
    const gap = w.cars[0].prog - car.prog
    more += gap > 0 ? clamp(gap / RACE.chase[0], 0, 1) * w.level.chase : -clamp(-gap / RACE.ease[0], 0, 1) * w.level.ease
  }
  if (more) C = { ...C, top: C.top * (1 + more) }
  // Oil takes most of the grip for a moment, whatever you do with the stick.
  if (!(car.air > 0) && Math.abs(s.vx) + Math.abs(s.vy) > 30) C = climbing(s, C)
  if (!(car.air > 0)) C = sectionHandling(s, C)
  C = crossingHandling(w, car, C)
  if (w.storm) C = inStorm(C, stormy(w, car, C))
  if (w.event) C = eventful(w, car, C)
  if (car.cold > 0) C = { ...C, grip: C.grip * AMMO.ice.grip, driftGrip: C.driftGrip * AMMO.ice.grip, top: C.top * AMMO.ice.top, accel: C.accel * AMMO.ice.accel }
  if (car.jolt > 0) C = { ...C, top: C.top * AMMO.shock.top }
  if (car.slick > 0) C = { ...C, grip: C.grip * 0.22, driftGrip: C.driftGrip * 0.35, turn: C.turn * 0.7 }
  if (car.air > 0) {
    // Nothing to steer against up there; the throttle keeps the speed.
    I = { ...I, brake: 0, drift: false }
    // The jets steer a little.
    C = car.jet ? { ...C, turn: C.turn * 0.6, grip: 2.5 } : { ...C, turn: C.turn * 0.25, grip: 0.3 }
  }
  return [I, C]
}

/** After a car's step: jump, land, chain boosts, count laps and places. */
export function afterStep(w, car) {
  const R = w.race, s = car.s, J = RACE.jump
  holdCar(w, car)
  holdBack(car)
  let d = s.k - car.seenK
  if (d > N / 2) d -= N
  if (d < -N / 2) d += N
  car.prog += d
  crossSection(w, car, car.seenK, fly)
  car.seenK = s.k
  if (car.chainT > 0 && !(s.boost > 0) && (car.chainT -= DT) <= 0) car.chain = 0
  for (const e of s.ev) {
    if (e[0] === 'boost') {
      car.chain = Math.min(RACE.chain.most, car.chain + 1)
      car.chainT = RACE.chain.grace
      if (car.chain > 1) w.ev.push(['chain', car, car.chain])
    }
    if (e[0] === 'wall' && w.guns && w.level.wall && e[1] > 230) {
      w.ev.push(['crunch', car, e[1]])
      harm(w, car, Math.min(30, (e[1] - 230) * w.level.wall * (w.crown ? 0.5 : 1)), null, true)
    }
    if (e[0] === 'lap') car.best = Math.min(car.best || 1e9, e[1])
  }
  if (s.drift && s.charge > 0 && !car.using && car.tank < 1 && (has(car, 'nitro') || has(car, 'jets'))) {
    car.tank = Math.min(1, car.tank + DT / TUNE[has(car, 'nitro') ? 'nitro' : 'jets'].fill)
    if (car.tank >= 1) w.ev.push(['primed', car])
  }
  if (car.air > 0) {
    car.air -= DT
    const f = clamp(car.air / car.airFor, 0, 1)
    car.height = Math.sin(f * Math.PI) * car.airHigh + car.airBase * f
    if (car.air <= 0) {
      car.height = 0
      const { jet, thrown } = car, clean = Boolean(s.on) || Boolean(w.crown) || near(s.x, s.y)[1] < HALF + 12
      Object.assign(car, { jet: false, thrown: false })
      if (jet) slam(w, car)
      if (clean && !thrown) Object.assign(s, { boost: Math.max(s.boost, J.land), boostN: Math.max(s.boost > 0 ? s.boostN : 0, 1) })
      w.ev.push(['land', car, clean && !thrown])
    }
  } else if (car.leap) {
    // Off a slab the earthquake threw up.
    car.leap = false
    fly(car, J.time, J.high, RAMP.high)
    w.ev.push(['jump', car])
  } else if (car.held > 0) {
    // Hanging in the light, above it all.
  } else if (R.ramp) {
    const q = R.ramp, dx = s.x - q.x, dy = s.y - q.y, f = dx * Math.cos(q.h) + dy * Math.sin(q.h), o = dy * Math.cos(q.h) - dx * Math.sin(q.h), on = Math.abs(o) < RAMP.half && Math.abs(f) < RAMP.long / 2
    car.height = on ? (f / RAMP.long + 0.5) * RAMP.high : 0
    if (on && f > RAMP.long / 2 - 12 && s.vx * Math.cos(q.h) + s.vy * Math.sin(q.h) > J.fast) {
      fly(car, J.time, J.high, RAMP.high)
      w.ev.push(['jump', car])
    }
  }
  if (trackId === 'palm' && !car.air && !(car.held > 0)) car.height = Math.max(car.height, boardHeight(s))
  meet(w, car)
  // No laps and no line in a battle: see battle.js.
  if (w.crown) return
  if (s.laps > R.twisted && s.laps < R.laps && !car.time) twist(w)
  if (!car.time && s.laps >= R.laps) {
    car.time = R.t
    R.order.push(car.id)
    w.ev.push(['finish', car, R.order.length, R.t])
  }
}

/** Something new on the track for everyone, as the leader starts a lap. */
function twist(w) {
  // A storm is surprise enough: nothing else lands on the road.
  if (w.storm || w.event) return void w.race.twisted++
  const R = w.race, T = RACE.twist, kind = R.twists[R.twisted++ % R.twists.length]
  for (let tries = 0, left = T.patches; left && tries < 60; tries++) {
    const k = Math.floor(roll(w) * N), ahead = (j) => (k - j + N) % N
    // Never dropped on anyone, nor where they couldn't see it coming, nor in the way of the ramp or the start.
    if (w.cars.some((c) => ahead(c.s.k) < T.clear || ahead(c.s.k) > N - 8) || (R.ramp && (ahead(R.ramp.k) > N - 45 || ahead(R.ramp.k) < 60)) || ahead(START) < 25) continue
    if (w.hazards.some((q) => Math.abs(q.k - k) < T.apart) || R.strips.some((q) => Math.abs(q.k - k) < T.apart)) continue
    left--
    const way = roll(w) < 0.5 ? -1 : 1
    if (kind === 'strips') {
      const off = way * 38, [x, y, h] = side(k, off)
      R.strips.push({ k, off, x, y, h })
      continue
    }
    const [fx, fy] = side(k, way * (LIMIT + 30)), drop = (off, more) => {
      const [x, y, h] = side(k, off)
      w.hazards.push({ k, off, x, y, h, fx, fy, age: 0, life: Infinity, ...more })
    }
    if (kind === 'oil') drop(way * RACE.oil.off, { kind: 'oil' })
    // Half the road blocked; the other half is the way through.
    else for (const o of [80, 48, 16]) drop(way * o, { kind: 'tyre' })
  }
  w.ev.push(['twist', kind])
}
/** A car against what lies on the road. */
function meet(w, car) {
  const s = car.s
  car.slick = Math.max(0, car.slick - DT)
  if (car.height > 8) return
  for (const z of w.hazards) {
    if (z.age < RACE.twist.land || (z.by === car && z.age < 1.5)) continue
    const dx = s.x - z.x, dy = s.y - z.y
    if (z.kind === 'tyre') {
      if (Math.hypot(dx, dy) > RACE.tyre.size) continue
      z.life = 0
      w.ev.push(['tyre', car, z.x, z.y])
      s.vx *= RACE.tyre.slow
      s.vy *= RACE.tyre.slow
      if (w.guns) harm(w, car, GUNS.tyre, z.by, true)
    } else if (((dx * Math.cos(z.h) + dy * Math.sin(z.h)) / RACE.oil.long) ** 2 + ((dy * Math.cos(z.h) - dx * Math.sin(z.h)) / RACE.oil.wide) ** 2 < 1) {
      if (!(car.slick > 0)) w.ev.push(['slip', car])
      car.slick = RACE.oil.time
    }
  }
  for (const q of w.race.strips) {
    const dx = s.x - q.x, dy = s.y - q.y
    if (Math.abs(dx * Math.cos(q.h) + dy * Math.sin(q.h)) > RACE.strip.long || Math.abs(dy * Math.cos(q.h) - dx * Math.sin(q.h)) > RACE.strip.half) continue
    if (!(s.boost > RACE.strip.boost - 0.1)) {
      w.ev.push(['strip', car])
      Object.assign(s, { boost: RACE.strip.boost, boostN: Math.max(1, s.boost > 0 ? s.boostN : 0) })
    }
  }
}

/** Once a step for the race itself: the lights, then the clock. */
export function moveRace(w) {
  advanceCrossing(w)
  const R = w.race
  for (const z of w.hazards) z.age += DT
  if (w.hazards.some((z) => z.age >= z.life)) w.hazards = w.hazards.filter((z) => z.age < z.life)
  if (R.count > 0) {
    const was = Math.ceil(R.count)
    R.count -= DT
    if (R.count <= 0) {
      R.count = 0
      w.ev.push(['go'])
    } else if (Math.ceil(R.count) < was && was <= 4) w.ev.push(['light', Math.ceil(R.count)])
  } else R.t += DT
}
