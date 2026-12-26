// Keep the crown: whoever carries it scores a point a second, and the first to WIN has won. Wreck the carrier and it is yours.
// Carrying it changes nothing about a car. Arenas are in arenas.js; what a car, a gun or a part can do is the same as in a race.
import { JUMP, arenaHere, chart, clear, inward, lined, rampUnder, room, wet } from './arenas.js'
import { gunplay, giveGun } from './guns.js'
import { fly, inFront, roll } from './race.js'
import { DT, N, TUNING, clamp, noIn, wrap } from './sim.js'
import { crackSpan } from './events.js'
import { GUN_IDS, has } from './parts.js'

export const BATTLE = {
  win: 60, last: 45, // points to win, and from when it is nearly over
  reach: 54, // this near a crown that lies there takes it
  away: 520, // at least this far from the crown a wrecked car comes back
  sunk: 1.4, // seconds before a car that fell in the river is back
  heat: [10, 25], // held for this long the others come harder for it, and from then on as hard as they can
  again: 7, // seconds before another weapon lies where one was taken
  owed: 4 // a car that wrecks itself this soon after being hit was wrecked by whoever hit it
}

/** What everyone starts with, and has again after a wreck. */
const FIRST = { gun: 'blaster', twin: 1 }
/** Put a weapon in a car's hands: one picked up, or twin blasters when none is named. It stays until the car is wrecked. */
export function arm(car, kind) {
  car.parts = kind ? { gun: kind } : FIRST
  if (car.gun) giveGun(car, kind ?? FIRST.gun)
  Object.assign(car, { charge: 0, lock: false, queue: 0, spot: null })
}
/** Another weapon for a spot: one that lies nowhere else. */
const another = (w) => {
  const free = GUN_IDS.filter((id) => id !== FIRST.gun && !w.lying.some((q) => q.kind === id))
  return free[Math.floor(roll(w) * free.length)]
}
/** Weapons lying about: { x, y, kind, wait }, wait being the seconds until it is there. */
function moveGuns(w) {
  for (const q of w.lying) {
    if (q.wait > 0) {
      q.wait -= DT
      continue
    }
    const car = w.cars.find((c) => !(c.spin > 0) && !(c.held > 0) && c.height < 30 && Math.hypot(c.s.x - q.x, c.s.y - q.y) < BATTLE.reach)
    if (!car) continue
    arm(car, q.kind)
    w.ev.push(['armed', car, q.kind])
    Object.assign(q, { wait: BATTLE.again, kind: another(w) })
  }
}

/** Make a world of a race on an arena into a battle. */
export function setBattle(w) {
  const A = arenaHere()
  w.arena = A
  w.crown = { x: A.crown[0], y: A.crown[1], by: null, t: 0 }
  w.over = null
  w.lying = []
  for (const [x, y] of A.guns) w.lying.push({ x, y, wait: 0, kind: another(w) })
  w.race.strips = A.strips.map(([x, y, h]) => ({ x, y, h, k: 0, off: 0, down: 0 }))
  w.cars.forEach((c, i) => {
    arm(c)
    // steady: a gun without a clip, which doesn't grow either (guns.js).
    Object.assign(c, { steady: true, points: 0, kept: 0, now: 0, wrecked: 0, stuck: 0, hurtBy: null, hurtAt: -9 })
    Object.assign(c.ai, { think: i * 0.06, way: null, to: null, field: null })
    // Two and two, facing each other across the arena.
    const s = i % 3 ? 1 : -1, x = A.cx + s * (A.size[0] / 2 - 190), y = A.cy + (i < 2 ? 1 : -1) * 125
    put(c, x, y, s < 0 ? 0 : Math.PI)
  })
}
function put(c, x, y, h, v = 0) {
  Object.assign(c.s, { x, y, h, px: x, py: y, ph: h, aim: h, vx: Math.cos(h) * v, vy: Math.sin(h) * v, yaw: 0, charge: 0, drift: false, boost: 0, on: null })
}
/** How far along a battle or a race is, in laps of three: storms and events build up by it. */
export const lapsOf = (w) => (w.crown ? (Math.max(...w.cars.map((c) => c.points)) / BATTLE.win) * 3 : Math.max(...w.cars.map((c) => c.prog)) / N)

function take(w, car, from = null) {
  Object.assign(w.crown, { by: car, t: 0 })
  car.now = 0
  w.ev.push(['crown', car, from])
}
/** The crown off a car that is out: to whoever did it, or back to where it began. */
export function loseCrown(w, car, by) {
  if ((!by || by === car) && w.t - car.hurtAt < BATTLE.owed) by = car.hurtBy
  car.hurtBy = null
  arm(car)
  if (by && by !== car) by.wrecked++
  if (w.crown.by !== car) return
  if (by && by !== car && !(by.spin > 0)) return take(w, by, car)
  Object.assign(w.crown, { by: null, x: w.arena.crown[0], y: w.arena.crown[1], t: 0 })
  w.ev.push(['home', w.crown.x, w.crown.y])
}
/** Where a wrecked car comes back: the nearest open ground that is well away from the crown. */
export function comeBack(w, car) {
  const A = w.arena, { open, at } = chart(A), q = w.crown.by?.s ?? w.crown, s = car.s
  let best = null, d = 1e9
  for (const i of open) {
    const [x, y] = at(i), e = Math.hypot(x - s.x, y - s.y)
    if (e < d && Math.hypot(x - q.x, y - q.y) > BATTLE.away && !w.cars.some((c) => c !== car && Math.hypot(c.s.x - x, c.s.y - y) < 200)) (d = e), (best = [x, y])
  }
  if (best) put(car, ...best, Math.atan2(q.y - best[1], q.x - best[0]), 120)
  car.height = 0
}

/** Once a step for each car, after it has moved: walls, ramps and the river. */
export function hold(w, car) {
  const A = w.arena, s = car.s, d = room(A, s.x, s.y), R = TUNING.radius
  if (d < R) {
    const [nx, ny] = inward(A, s.x, s.y), v = -(s.vx * nx + s.vy * ny)
    s.x += nx * (R - d)
    s.y += ny * (R - d)
    if (v > 0) {
      // As the barrier beside a road does it.
      const hard = v > 70, k = hard ? TUNING.wallScrape : 1, out = nx * v * (hard ? TUNING.bounce : 0), up = ny * v * (hard ? TUNING.bounce : 0)
      s.vx = (s.vx + v * nx) * k + out
      s.vy = (s.vy + v * ny) * k + up
      if (hard) s.ev.push(['wall', v, s.x - nx * R, s.y - ny * R])
    }
  }
  if (!A.water.length || car.air > 0 || car.held > 0 || car.spin > 0) return
  const ramp = rampUnder(A, s.x, s.y)
  if (!(car.stun > 0)) car.height = ramp ? ramp[0] : 0
  if (ramp && ramp[0] > JUMP.high * 0.7 && s.vx * ramp[1] > JUMP.fast) {
    fly(car, JUMP.time, 62, JUMP.high)
    w.ev.push(['jump', car])
  } else if (wet(A, s.x, s.y, 8)) sink(w, car)
}
function sink(w, car) {
  Object.assign(car, { health: 0, spin: BATTLE.sunk, spinFor: BATTLE.sunk, stun: 0, gun: null, cold: 0, chill: 0, burn: 0, jolt: 0, charge: 0, lock: false, queue: 0, height: -16 })
  Object.assign(car.s, { vx: car.s.vx * 0.1, vy: car.s.vy * 0.1, boost: 0, charge: 0, drift: false })
  w.ev.push(['sunk', car])
  loseCrown(w, car, null)
}

/** Once a step for everyone: who has the crown, and for how long. */
export function moveCrown(w) {
  const q = w.crown
  if (w.race.count > 0 || w.over) return
  moveGuns(w)
  q.t += DT
  if (!q.by) {
    const near = w.cars.filter((c) => !(c.spin > 0) && !(c.held > 0) && c.height < 30 && Math.hypot(c.s.x - q.x, c.s.y - q.y) < BATTLE.reach)
    if (near.length) take(w, near.length > 1 ? near[Math.floor(roll(w) * near.length)] : near[0])
    return
  }
  const car = q.by
  // Hanging in a saucer's light nobody can get at it, so it doesn't count.
  if (car.held > 0) return
  car.points = Math.min(BATTLE.win, car.points + DT)
  car.now += DT
  car.kept = Math.max(car.kept, car.now)
  if (car.points < BATTLE.win) return
  w.over = car
  // Over for all at once: their times only say in which order they came.
  const R = w.race
  ;[...w.cars].sort((a, b) => b.points - a.points).forEach((c, i) => {
    c.time = R.t + i * 1e-3
    R.order.push(c.id)
    w.ev.push(['finish', c, i + 1, R.t])
  })
}

/** Down the slope of a field from a car: the furthest square on it that can be seen from here. */
function wayDown(A, s, field) {
  const map = chart(A)
  let i = map.near(s.x, s.y), seen = i
  for (let n = 0; n < 9; n++) {
    let next = i
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      const j = i + u + v * map.nx
      if (map.cost[j] && field[j] < field[next]) next = j
    }
    if (next === i) break
    i = next
    const [x, y] = map.at(i)
    if (n < 2 || clear(A, s.x, s.y, x, y, 30, true)) seen = i
  }
  return map.at(seen)
}
/** Everything on the ground worth going round: [x, y, how wide]. */
const dangers = (w) => [
  ...w.mines.map((q) => [q.x, q.y, 46, q.by]),
  ...(w.event?.on ? [...w.event.rocks.map((q) => [q.x, q.y, 80]), ...w.event.craters.map((q) => [q.x, q.y, 54]), ...w.event.saucers.map((q) => [q.x, q.y, 74]), ...w.event.cracks.filter((q) => q.shut === undefined).flatMap((q) => { const [a, b] = crackSpan(q); return [0.15, 0.5, 0.85].map((f) => { const o = a + (b - a) * f; return [q.x - Math.sin(q.h) * o, q.y + Math.cos(q.h) * o, 46] }) })] : []),
  ...(w.storm?.amt > 0.3 ? [...w.storm.strikes, ...w.storm.puddles].map((q) => [q.x, q.y, 60]) : [])
]
/** A computer driver in a battle: after the crown, or away from everyone with it. */
export function battler(w, car) {
  const A = w.arena, map = chart(A), s = car.s, ai = car.ai, I = noIn(), v = Math.hypot(s.vx, s.vy), holder = w.crown.by, mine = holder === car, foes = w.cars.filter((q) => q !== car && !(q.spin > 0))
  if (car.spin > 0 || w.race.count > 0) return I
  if ((ai.think -= DT) <= 0) {
    ai.think = 0.22 + roll(w) * 0.08
    if (!mine) {
      // Where the crown will be, not where it is; each looks further ahead than the next, so that they come from more sides than one.
      const q = holder?.s ?? w.crown, far = holder ? Math.min(0.9, Math.hypot(q.x - s.x, q.y - s.y) / 900) * [0.6, 0.9, 0.3, 1.2][car.id] : 0
      // With nothing but its blasters it takes a weapon that lies near its way, unless the crown is as near.
      const by = car.parts === FIRST && w.lying.filter((g) => !(g.wait > 0)).map((g) => [Math.hypot(g.x - s.x, g.y - s.y), g]).sort((a, b) => a[0] - b[0])[0]
      if (by && by[0] < 420 && by[0] < Math.hypot(q.x - s.x, q.y - s.y)) ai.field = map.field(by[1].x, by[1].y)
      else ai.field = map.field(q.x + (q.vx ?? 0) * far, q.y + (q.vy ?? 0) * far)
    } else {
      const own = map.field(s.x, s.y), theirs = foes.map((q) => map.field(q.s.x, q.s.y))
      let best = null, top = -1e9
      for (let n = 0; n < 60; n++) {
        const i = map.open[Math.floor(roll(w) * map.open.length)], [x, y] = map.at(i), room_ = Math.min(60, ...theirs.map((f) => f[i]))
        if (own[i] < 6 || own[i] > 900) continue
        const turn = Math.abs(wrap(Math.atan2(y - s.y, x - s.x) - s.h)), f = Math.min(room_ - own[i] * 0.75, 14) + own[i] * 0.12 - turn * 2 + (ai.to === i ? 4 : 0)
        if (f > top) (top = f), (best = i)
      }
      if (best !== null) ai.to = best
      if (ai.to !== null) ai.field = map.field(...map.at(ai.to))
    }
    if (ai.field) ai.way = wayDown(A, s, ai.field)
  }
  let to = ai.way ? Math.atan2(ai.way[1] - s.y, ai.way[0] - s.x) : s.h
  const gap = holder && !mine ? Math.hypot(holder.s.x - s.x, holder.s.y - s.y) : 1e9
  if (gap < 260 && clear(A, s.x, s.y, holder.s.x, holder.s.y, 28, true)) to = Math.atan2(holder.s.y + holder.s.vy * 0.2 - s.y, holder.s.x + holder.s.vx * 0.2 - s.x)
  // Round what lies there, on the side it is already on, unless a wall is.
  for (const [x, y, r, by] of dangers(w)) {
    const dx = x - s.x, dy = y - s.y, f = dx * Math.cos(to) + dy * Math.sin(to), o = dy * Math.cos(to) - dx * Math.sin(to)
    if (by === car || f < 0 || f > 90 + v * 0.45 || Math.abs(o) > r + 26) continue
    const turn = Math.atan2(r + 40, Math.max(60, f)) * (o > 0 ? -1 : 1), free = (a) => clear(A, s.x, s.y, s.x + Math.cos(a) * 150, s.y + Math.sin(a) * 150, 24, true)
    to += free(to + turn) || !free(to - turn) ? turn : -turn
    break
  }
  // By the river: across at a jump and quick enough, or off the throttle and back from the edge.
  let ease = 1
  if (A.water.length && !(car.air > 0) && [0.25, 0.45, 0.65].some((t) => wet(A, s.x + s.vx * t, s.y + s.vy * t, -30))) {
    const x = s.x - A.cx, y = s.y - A.cy
    if (lined(A, s.y, 20) && lined(A, s.y + s.vy * 0.4, 5) && Math.abs(s.vx) > JUMP.fast * 1.12 && Math.abs(x) > 170) to = s.vx > 0 ? 0 : Math.PI
    else {
      // On the bridge, along it; beside the water, away from it.
      to = Math.abs(y) < 200 ? Math.atan2(-y / 160, Math.sign(s.vx) || 1) : Math.atan2(-Math.sign(y) * 0.8, Math.sign(x) * 1.4)
      ease = v > 430 ? 0.35 : 0.8
    }
  }
  // Stuck against something: away from it.
  car.stuck = v < 60 && !(car.stun > 0) ? car.stuck + DT : 0
  if (car.stuck > 0.7) {
    const [x, y] = inward(A, s.x, s.y)
    to = Math.atan2(y, x) + 0.5
    if (car.stuck > 1.3) car.stuck = 0
  }
  const turn = wrap(to - s.h), pace = Math.min(ease, Math.abs(turn) > 1.2 && v > 420 ? 0.7 : 1)
  I.drift = s.drift ? Math.abs(turn) > 0.12 || (s.charge < 0.42 && Math.abs(turn) > 0.05) : v > 300 && Math.abs(turn) > 0.55 && Math.abs(turn) < 2.2 && !(car.air > 0)
  I.mx = Math.cos(to) * pace
  I.my = Math.sin(to) * pace
  const straight = Math.abs(turn) < 0.2 && v > 380 && !(car.air > 0) && !s.drift
  if (has(car, 'nitro')) I.extra = ease < 1 ? false : car.using ? Math.abs(turn) < 0.5 : straight && car.tank > 0.5 && clear(A, s.x, s.y, s.x + Math.cos(s.h) * 520, s.y + Math.sin(s.h) * 520, 30, true)
  if (has(car, 'jets')) I.extra = straight && car.tank >= 1 && inFront(w, car, 40, 200, 60)
  return car.time ? I : gunplay(w, car, I)
}
/** How hard a rival comes for whoever has the crown, 0 to 1. */
export const heatOf = (w, car) => (w.crown?.by && w.crown.by !== car ? clamp((w.crown.by.now - BATTLE.heat[0]) / (BATTLE.heat[1] - BATTLE.heat[0]), 0, 1) : 0)
/** Who a rival shoots at: the carrier if it can, whoever is about when it carries the crown itself, and nobody else. */
export const targetOf = (w, car, foes) => {
  const seen = foes.filter((q) => clear(w.arena, car.s.x, car.s.y, q.s.x, q.s.y))
  return w.crown.by === car ? seen[Math.floor(roll(w) * seen.length)] : seen.find((q) => q === w.crown.by) ?? null
}
