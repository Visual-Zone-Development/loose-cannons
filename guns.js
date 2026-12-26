// Guns in a race. Every car has a gun with a small clip that reloads by itself, and can take a good many hits. It is a
// blaster unless another was chosen for the cup, grows by hitting people, and any ammo goes with any gun (parts.js). The rest of
// the fun stands beside the road: a gate that opens a shortcut after a few hits.
// Like race.js it never changes how the car drives.
import { CUT_HALF, along, side } from './course.js'
import { waySide } from './ways.js'
import { blind, hidden } from './storm.js'
import { GROWN, OWN, TUNE, has, healthOf, powerOf } from './parts.js'
import { toss } from './race.js'
import { clear, room } from './arenas.js'
import { comeBack, heatOf, loseCrown, targetOf } from './battle.js'
import { DT, HALF, LIMIT, N, TAU, TUNING, clamp, lerp, near, wrap } from './sim.js'

/** Every number worth tuning. Distances in world units (a car is 54 long), times in seconds, harm out of a car's health (parts.js). */
export const GUNS = {
  wreck: 1.1, safe: 2.5, smoking: 35,
  // size: how much wider than itself a car is to this gun. spray: how many at once and how far apart. dose: how much of its
  // ammo's effect one shot carries. reload: from the last shot to a full clip; idle: how long without firing before a part-used one is filled.
  blaster: { name: 'Blaster', battle: [0.45, 2.4], shots: 6, gap: 0.2, speed: 1150, life: 0.55, harm: 7, size: 9, dose: 1, reload: 1.8, idle: 1.4 },
  long: { name: 'Longshot', battle: [0.9, 2.3], shots: 2, gap: 0.45, speed: 1900, life: 0.55, harm: 21, size: 8, dose: 2.4, reload: 2.5, idle: 2 },
  scatter: { name: 'Scatter', battle: [0.7, 2.2], shots: 3, gap: 0.6, speed: 1000, life: 0.3, harm: 5, size: 5, dose: 0.45, spray: [6, 0.2], reload: 2.3, idle: 1.6 },
  rocket: { name: 'Rockets', battle: [1.3, 2.1], shots: 2, gap: 0.8, speed: 760, life: 1.1, harm: 30, size: 14, dose: 3, blast: 95, near: 14, shove: 220, reload: 4.4, idle: 3.4 },
  // battle: [seconds between shots, times the harm] in a battle, where no gun has a clip: each shot counts, and there is always another.
  // reach: how far off it is any use, where that isn't its speed for its life.
  // grows: how fast hits make it grow, where that would take too long or too little.
  mines: { name: 'Mine dropper', battle: [1.7, 1.9], grows: 1.8, shots: 3, gap: 0.7, speed: 1, life: 1, reach: 0, harm: 28, size: 0, dose: 2, blast: 84, near: 16, shove: 200, arm: 0.7, lasts: 14, trigger: 44, apart: 52, most: 36, reload: 3.6, idle: 3 },
  boomerang: { name: 'Boomerang', battle: [0.95, 2.2], grows: 0.8, shots: 1, gap: 0.2, speed: 980, life: 1.7, reach: 480, harm: 15, size: 15, dose: 1.8, turns: 0.68, reload: 1.8, idle: 1 },
  burst: { name: 'Burst', battle: [0.75, 2.4], shots: 4, gap: 0.75, speed: 1250, life: 0.52, harm: 6, size: 9, dose: 0.8, quick: [3, 0.07], reload: 2.2, idle: 1.6 },
  charge: { name: 'Charge cannon', battle: [0.3, 2], shots: 2, gap: 0.3, speed: 1350, life: 0.62, harm: 40, size: 20, dose: 3, time: 0.9, least: 0.25, reload: 2.6, idle: 2 },
  assist: 0.05, thing: 0.13, // a near miss is bent this far on to a car; and on to something beside the road
  trap: { size: 46, gate: 9 },
  open: 3, // hits the gate takes; a rocket is worth all of them
  tyre: 4 // harm of driving into one
}
/** What ammo does, on top of the hit, for one blaster shot's worth (dose 1). harm: the share of the gun's own damage it keeps. */
export const AMMO = {
  // thaw: how long after it has worn off before the same car can be frozen again.
  ice: { harm: 0.75, time: 0.6, most: 1.8, grip: 0.75, top: 0.62, accel: 0.6, thaw: 1.5 },
  fire: { harm: 0.75, time: 1.1, most: 4, tick: 0.5, burn: 2.5 },
  // wider: what it does for a gun that goes off anyway.
  blast: { harm: 0.85, r: 72, splash: 0.6, shove: 60, reload: 1.3, wider: 1.4 },
  shock: { harm: 0.75, time: 0.35, most: 1, top: 0.9 },
  leech: { harm: 0.75, back: 0.7 },
  pierce: { harm: 0.8, most: 3 },
  slug: { harm: 1, speed: 0.78, push: 95, most: 260 }
}
const roll = (w) => (w.seed = (w.seed * 16807) % 2147483647) / 2147483647
export const giveGun = (car, kind) => {
  car.load = 0
  car.still = 0
  return (car.gun = { kind, n: GUNS[kind].shots })
}
/** The gun a car came with, or bought. */
export const gunOf = (car) => car.parts?.gun ?? 'blaster'
/** Seconds this car's gun takes to load. */
export const loadTime = (car) => GUNS[car.gun.kind].reload * (AMMO[car.parts?.ammo]?.reload ?? 1) * (1 - TUNE.power.load * (powerOf(car) - 1))

/** Damage done to others makes a weapon grow, there and then: harder, quicker to load, and with ammo of its own at the last. */
function grow(w, car, n) {
  const power = powerOf(car), need = TUNE.power.need[power - 1]
  if (!need || car.steady) return
  car.xp = (car.xp ?? 0) + n
  if (car.xp < need) return
  car.xp -= need
  // A new object, so that nothing goes on reading the old one.
  car.parts = { ...car.parts, power: power + 1, ...(power + 1 >= GROWN ? { ammo: car.parts?.ammo ?? OWN[gunOf(car)] } : {}) }
  w.ev.push(['power', car, power + 1])
}
/** How far a weapon is to its next level, 0 to 1; 1 when fully grown. */
export const growth = (car) => Math.min(1, (car.xp ?? 0) / (TUNE.power.need[powerOf(car) - 1] ?? 1e-9) || (powerOf(car) >= GROWN ? 1 : 0))

/** Take health off car. by: who did it, for the hit count and the messages. knock: driven into, which a shield doesn't stop. */
export function harm(w, car, n, by, knock = false) {
  if (car.spin > 0 || car.safe > 0 || car.time) return false
  if (car.shield && !knock) {
    car.shield = 0
    w.ev.push(['saved', car, by])
    return false
  }
  if (by && by !== car) grow(w, by, Math.min(n, car.health) * (GUNS[gunOf(by)].grows ?? 1))
  if (car.id === 0) n *= w.level?.hurt ?? 1
  car.health -= n
  car.calm = 0
  if (by && by !== car) {
    by.hits++
    Object.assign(car, { hurtBy: by, hurtAt: w.t })
  }
  if (car.health > 0) {
    w.ev.push(['hurt', car, by])
    return true
  }
  Object.assign(car, { health: 0, spin: w.level?.wreck ?? GUNS.wreck, spinFor: w.level?.wreck ?? GUNS.wreck, stun: 0, gun: null, cold: 0, chill: 0, burn: 0, jolt: 0, charge: 0, lock: false, queue: 0, spot: null })
  Object.assign(car.s, { boost: 0, charge: 0, drift: false })
  w.ev.push(['out', car, by])
  if (w.crown) loseCrown(w, car, by)
  if (by && by !== car) w.ev.push(['credit', by, !w.crown && w.cars.every((c) => c === car || c.prog <= car.prog) ? 'leader' : 'wreck'])
  return true
}
/** Set a car alight for this many more seconds. */
export function ignite(w, car, time, by) {
  if (car.spin > 0 || car.safe > 0 || car.time || car.wet) return
  if (!(car.burn > 0)) {
    car.tick = AMMO.fire.tick
    w.ev.push(['alight', car])
  }
  car.burn = Math.min(AMMO.fire.most, car.burn + time)
  car.burnBy = by
}
/** What ammo does to the car it hits, for a shot that was not stopped. dealt: the damage it did. */
function dose(w, car, b, dealt) {
  const A = AMMO[b.ammo], n = b.dose ?? GUNS[b.kind].dose
  if (!A || car.spin > 0) return
  if (b.ammo === 'ice') {
    // Slowed for a moment, never held there: once thawed, a car is safe from it for a while.
    if (car.thaw > 0 && !(car.cold > 0)) return
    if (!(car.cold > 0)) w.ev.push(['frozen', car])
    const more = Math.min(A.time * n, A.most - car.chill)
    car.cold += more
    car.chill += more
  }
  if (b.ammo === 'fire') ignite(w, car, A.time * n, b.by)
  if (b.ammo === 'shock') {
    if (car.s.boost > 0 || !(car.jolt > 0)) w.ev.push(['jolt', car])
    car.jolt = Math.min(A.most, car.jolt + A.time * n)
    Object.assign(car.s, { boost: 0, charge: 0 })
  }
  if (b.ammo === 'slug') {
    const push = Math.min(A.most, A.push * n) * (1 - TUNE.ease.weight)
    car.s.vx += Math.cos(b.a) * push
    car.s.vy += Math.sin(b.a) * push
  }
  if (b.ammo === 'leech') b.by.health = Math.min(healthOf(b.by), b.by.health + dealt * A.back)
}
/** One shot finding a car: the damage, then the ammo. */
function strike(w, car, b, n) {
  const dealt = n * (b.by.steady ? GUNS[b.kind].battle[1] : 1) * (AMMO[b.ammo]?.harm ?? 1) * (1 + TUNE.power.harm * (powerOf(b.by) - 1))
  if (!harm(w, car, dealt, b.by, b.ammo === 'pierce')) return
  dose(w, car, b, dealt)
  if (b.big && !b.banged) bang(w, car, b)
}
/** The big last shot of a clip going off against a car: up it goes, and whoever is beside it is knocked away. Less for a gun whose clip is short. */
function bang(w, hit, b) {
  const T = TUNE.last, f = clamp(GUNS[b.kind].shots / 6, T.least, 1), x = hit.s.x, y = hit.s.y
  b.banged = true
  w.blasts.push({ x, y, r: T.r, t: 0.35, m: 0.35 })
  w.ev.push(['bang', x, y])
  for (const c of w.cars) {
    const dx = c.s.x - x, dy = c.s.y - y, d = Math.hypot(dx, dy) || 1
    if (c === b.by || d > T.r || c.height > 24 || c.safe > 0) continue
    if (c !== hit) {
      c.s.vx += (dx / d) * T.shove
      c.s.vy += (dy / d) * T.shove
    } else toss(w, c)
    harm(w, c, (c === hit ? T.harm : T.near) * f, b.by, true)
  }
}
/** Cold, fire and shock wearing off, and what mends. */
function status(w, car) {
  // Ice keeps its full time: slowing people is all it does.
  const off = DT / (1 - TUNE.ease.seal)
  car.thaw = Math.max(0, car.thaw - DT)
  if (car.cold > 0 && (car.cold -= DT) <= 0) Object.assign(car, { cold: 0, chill: 0, thaw: AMMO.ice.thaw })
  car.jolt = Math.max(0, car.jolt - off)
  if (car.burn > 0) {
    if (car.wet) car.burn = 0
    else {
      car.burn -= off
      if ((car.tick -= DT) <= 0) {
        car.tick += AMMO.fire.tick
        harm(w, car, AMMO.fire.burn, car.burnBy, true)
      }
    }
  }
}
/** The way a shot leaves: where the car aims, bent a little on to what it nearly points at. Shots keep the car's own speed. */
function aimed(w, car, X) {
  const s = car.s, range = X.reach ?? X.speed * X.life
  let a = s.aim, best = 1
  const look = (x, y, vx, vy, limit) => {
    const t = Math.hypot(x - s.x, y - s.y) / X.speed, dx = x + (vx - s.vx) * t - s.x, dy = y + (vy - s.vy) * t - s.y, off = Math.abs(wrap(Math.atan2(dy, dx) - s.aim))
    if (Math.hypot(dx, dy) > range || off > limit || off / limit >= best) return
    best = off / limit
    a = Math.atan2(dy, dx)
  }
  for (const c of w.cars) if (c !== car && !(c.spin > 0) && !hidden(w, c) && (!w.arena || clear(w.arena, s.x, s.y, c.s.x, c.s.y))) look(c.s.x, c.s.y, c.s.vx, c.s.vy, GUNS.assist)
  for (const q of w.traps) if (!(q.down > 0)) look(q.x, q.y, 0, 0, GUNS.thing)
  return a
}

/** One shot leaving a car at angle a. more: what this one has different from its gun. o: how far to the side of the middle. */
function send(w, car, kind, a, { o = 0, ...more } = {}) {
  const X = GUNS[kind], s = car.s, ammo = car.parts?.ammo, v = X.speed * (AMMO[ammo]?.speed ?? 1)
  w.shots.push({ kind, ammo, by: car, x: s.x + Math.cos(a) * 30 - Math.sin(a) * o, y: s.y + Math.sin(a) * 30 + Math.cos(a) * o, vx: Math.cos(a) * v + s.vx, vy: Math.sin(a) * v + s.vy, a, t: X.life, life: X.life, ...more })
}
/** A shot from each barrel: two of them side by side with twin guns, the first of which is the big one, if either is. */
function both(w, car, kind, a, { big, ...more } = {}) {
  const size = more.size ?? GUNS[kind].size
  for (const o of has(car, 'twin') ? [-TUNE.twin, TUNE.twin] : [0]) send(w, car, kind, a, { ...more, o, ...(big && o <= 0 ? { big, size: size + TUNE.last.size } : {}) })
}
/** Whether the next shot is the big one. */
export const bigNext = (car) => has(car, 'last') && car.gun?.n === 1 && !(car.load > 0)
/** What pulling the trigger does with each gun. power: how full a charge cannon was. */
function release(w, car, power) {
  const { kind } = car.gun, X = GUNS[kind], s = car.s, ammo = car.parts?.ammo, big = bigNext(car)
  if (kind === 'mines') {
    // Three across, with room to go round; twin guns drop a second row behind the first.
    for (const back of has(car, 'twin') ? [72, 136] : [72]) for (const o of [-X.apart, 0, X.apart]) {
      const x = s.x - Math.cos(s.h) * back - Math.sin(s.h) * o, y = s.y - Math.sin(s.h) * back + Math.cos(s.h) * o, [k] = near(x, y), [px, py, h] = side(k, 0)
      // Not into a wall, nor the water.
      if (w.arena && room(w.arena, x, y) < 16) continue
      w.mines.push({ kind, ammo, by: car, n: w.volley, way: s.on ?? undefined, k, off: (y - py) * Math.cos(h) - (x - px) * Math.sin(h), fx: s.x, fy: s.y, x, y, age: 0, big: big && !o && back === 72 })
    }
    w.volley = (w.volley ?? 0) + 1
    if (w.mines.length > X.most) w.mines.splice(0, w.mines.length - X.most)
  } else if (kind === 'charge') both(w, car, kind, aimed(w, car, X), { big, harm: lerp(10, X.harm, power), size: lerp(9, X.size, power), dose: lerp(0.8, X.dose, power), power })
  else {
    const a = aimed(w, car, X), [count, wide] = X.spray ?? [1, 0]
    for (let i = 0; i < count; i++) both(w, car, kind, count > 1 ? a + lerp(-wide, wide, i / (count - 1)) : a, { big: big && i === count >> 1 })
    if (X.quick) Object.assign(car, { queue: X.quick[0] - 1, queueT: X.quick[1] })
  }
  w.ev.push(['shot', car, kind])
  if (big) w.ev.push(['big', car])
}
function shoot(w, car, I) {
  const { kind } = car.gun, X = GUNS[kind], fire = Boolean(I.fire)
  car.gap = Math.max(0, car.gap - DT)
  reload(w, car, fire)
  // The rest of a burst follows by itself.
  if (car.queue > 0 && !(car.spin > 0) && (car.queueT -= DT) <= 0) {
    car.queue--
    car.queueT += X.quick[1]
    both(w, car, kind, aimed(w, car, X))
    w.ev.push(['shot', car, kind])
  }
  const can = car.gun.n > 0 && !(car.load > 0) && !(car.gap > 0) && !(car.spin > 0)
  let power = 1
  if (kind === 'charge') {
    if (!can) return void Object.assign(car, { charge: 0, lock: false })
    if (fire) {
      if (!(car.charge > 0)) w.ev.push(['charge', car])
      car.charge = Math.min(1, car.charge + DT / X.time)
      if (car.charge >= 1 && !car.lock) {
        car.lock = true
        w.ev.push(['lock', car])
      }
      return
    }
    power = car.charge
    Object.assign(car, { charge: 0, lock: false })
    // Let go almost at once, it keeps the shot.
    if (power < X.least) return
  } else if (!fire || !can) return
  release(w, car, power)
  car.gap = car.steady ? X.battle[0] : X.gap
  car.still = 0
  if (car.steady) return
  if (--car.gun.n > 0) return
  w.ev.push(['empty', car])
  car.load = loadTime(car)
}
/** Fill the clip: when it is empty, or half used and left alone for a moment. A big last shot waits for as long as you like. */
function reload(w, car, fire) {
  const X = GUNS[car.gun.kind]
  if (car.load > 0) {
    if ((car.load -= DT) > 0) return
    car.load = 0
  } else if (!(car.gun.n < X.shots) || (X.shots > 1 && bigNext(car)) || fire || (car.still += DT) <= X.idle * (1 - TUNE.power.load * (powerOf(car) - 1))) return
  car.still = 0
  car.gun.n = X.shots
  w.ev.push(['loaded', car])
}

/** An explosive shell going off: whoever is near the car it hit gets some of it. */
function splash(w, b, hit, n) {
  const A = AMMO.blast
  w.blasts.push({ x: b.x, y: b.y, r: A.r, t: 0.24, m: 0.24 })
  w.ev.push(['pop', b.x, b.y])
  for (const c of w.cars) {
    const dx = c.s.x - b.x, dy = c.s.y - b.y, d = Math.hypot(dx, dy) || 1
    if (d > A.r || c === b.by || c.height > 24 || c.safe > 0) continue
    c.s.vx += (dx / d) * A.shove * GUNS[b.kind].dose
    c.s.vy += (dy / d) * A.shove * GUNS[b.kind].dose
    if (c !== hit) harm(w, c, n * A.splash, b.by)
  }
}
/** A rocket, bomb or mine going off. hit: the car it struck, if it did. */
function blow(w, b, hit) {
  const X = GUNS[b.kind], r = X.blast * (b.ammo === 'blast' ? AMMO.blast.wider : 1)
  w.blasts.push({ x: b.x, y: b.y, r, t: 0.35, m: 0.35 })
  w.ev.push(['boom', b.x, b.y])
  for (const c of w.cars) {
    const dx = c.s.x - b.x, dy = c.s.y - b.y, d = Math.hypot(dx, dy) || 1
    if (d > r || c === b.by || c.height > 24) continue
    if (!(c.safe > 0)) {
      c.s.vx += (dx / d) * X.shove
      c.s.vy += (dy / d) * X.shove
    }
    strike(w, c, b, c === hit || (!hit && d < r * 0.5) ? X.harm : X.near)
  }
}

/** Open the gate q. */
function spring(w, q, by) {
  const T = GUNS.trap
  q.down = T.gate + 5
  by.hits++
  w.ev.push(['trap', q.x, q.y, by, q.kind])
  w.gate = T.gate
}

/** How many hits on the gate a shot counts for. */
const worth = (kind, power = 1, big = false) => (big || kind === 'rocket' ? GUNS.open : kind === 'charge' ? Math.max(1, power * GUNS.open) : kind === 'scatter' || kind === 'burst' ? 0.5 : 1)
function hitTrap(w, q, b) {
  q.left -= worth(b.kind, b.power, b.big)
  if (q.left <= 0) {
    q.left = GUNS.open
    return spring(w, q, b.by)
  }
  w.ev.push(['dent', q.x, q.y, b.by, Math.ceil(q.left)])
}

function moveShots(w) {
  for (const b of w.shots) {
    const X = GUNS[b.kind], boom = b.kind === 'rocket'
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t -= DT
    if (b.kind === 'boomerang' && b.t < X.life * X.turns) {
      // Round, and back to whoever threw it. On the way back it may hit the same car again.
      if (!b.back) Object.assign(b, { back: true, seen: null })
      const to = Math.atan2(b.by.s.y - b.y, b.by.s.x - b.x), f = Math.min(1, DT * 7)
      b.vx += (Math.cos(to) * X.speed + b.by.s.vx - b.vx) * f
      b.vy += (Math.sin(to) * X.speed + b.by.s.vy - b.vy) * f
      b.a = Math.atan2(b.vy, b.vx)
      if (Math.hypot(b.x - b.by.s.x, b.y - b.by.s.y) < 40) {
        b.t = -1
        if (b.by.gun?.kind === 'boomerang' && b.by.load > 0) b.by.load = Math.min(b.by.load, 0.05)
        w.ev.push(['caught', b.by])
        continue
      }
    }
    // A wall stops anything but a boomerang, which turns back.
    if (w.arena && room(w.arena, b.x, b.y) < 0) {
      if (b.kind === 'boomerang') {
        b.t = Math.min(b.t, X.life * X.turns)
        continue
      }
      if (boom) blow(w, b)
      else w.ev.push(['ping', b.x, b.y])
      b.t = -1
      continue
    }
    // What stands beside the road comes first.
    const size = b.size ?? X.size, trap = w.traps.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < GUNS.trap.size + (q.kind === 'gate' ? 24 : 0))
    if (trap) {
      hitTrap(w, trap, b)
      if (boom) blow(w, b)
      if (b.kind === 'boomerang') b.t = Math.min(b.t, X.life * X.turns)
      else b.t = -1
      continue
    }
    for (const c of w.cars) {
      if (c === b.by || c.spin > 0 || c.height > 30 || b.seen?.has(c)) continue
      const dx = b.x - c.s.x, dy = b.y - c.s.y, u = Math.cos(c.s.h), n = Math.sin(c.s.h)
      if (Math.abs(dx * u + dy * n) > 27 + size || Math.abs(dy * u - dx * n) > 15 + size) continue
      if (boom) blow(w, b, c)
      else {
        strike(w, c, b, b.harm ?? X.harm)
        if (b.ammo === 'blast') splash(w, b, c, b.harm ?? X.harm)
      }
      ;(b.seen ??= new Set()).add(c)
      // On through this one, to whoever is behind it.
      if (b.kind === 'boomerang' || (b.ammo === 'pierce' && b.seen.size < AMMO.pierce.most)) continue
      b.t = -1
      break
    }
    if (boom && b.t <= 0 && b.t > -1) blow(w, b)
  }
  w.shots = w.shots.filter((b) => b.t > 0)
}

/** Mines waiting for someone. */
function moveMines(w) {
  const M = GUNS.mines
  for (const m of w.mines) {
    m.age += DT
    if (m.age < M.arm) continue
    const c = w.cars.find((q) => q !== m.by && !(q.spin > 0) && !(q.safe > 0) && !(q.height > 8) && !q.time && Math.hypot(q.s.x - m.x, q.s.y - m.y) < M.trigger)
    if (!c) continue
    m.age = Infinity
    blow(w, { ...m, a: c.s.h + Math.PI / 2 }, c)
  }
  if (w.mines.some((m) => m.age >= M.lasts)) w.mines = w.mines.filter((m) => m.age < M.lasts)
}

/** One car's gun, what it suffers from, and its wreck, for one step after it has moved. */
export function moveGun(w, car, I) {
  const s = car.s
  if (car.spin > 0) {
    car.spin = Math.max(0, car.spin - DT)
    car.turn = car.spin > 0 ? (1 - car.spin / car.spinFor) ** 0.7 * TAU * 2 : 0
    if (!car.spin) {
      Object.assign(car, { health: healthOf(car), safe: GUNS.safe })
      if (w.crown) comeBack(w, car)
    }
  } else car.safe = Math.max(0, car.safe - DT)
  car.calm += DT
  if (car.time) return void Object.assign(car, { gun: null, spot: null, charge: 0 })
  status(w, car)
  if (!car.gun) giveGun(car, gunOf(car))
  shoot(w, car, I)
}
/** Once a step for everything that flies or waits. */
export function moveArms(w) {
  w.gate = Math.max(0, w.gate - DT)
  for (const q of w.traps) if (q.down > 0) q.down -= DT
  moveShots(w)
  moveMines(w)
  for (const b of w.blasts) b.t -= DT
  w.blasts = w.blasts.filter((b) => b.t > 0)
}

/** The shortcut's rails: the road's own barrier knows nothing of them. */
export function railCut(w, s) {
  if (!w.cut || near(s.x, s.y)[1] < LIMIT - 4) return
  const [t, off] = along(w.cut, s.x, s.y), lim = CUT_HALF - TUNING.radius
  // Someone further off than this is on another road altogether.
  if (t < 0 || t > w.cut.long || Math.abs(off) <= lim || Math.abs(off) > lim + 40) return
  const q = Math.sign(off), nx = -w.cut.uy * q, ny = w.cut.ux * q, over = Math.abs(off) - lim, out = s.vx * nx + s.vy * ny
  s.x -= nx * over
  s.y -= ny * over
  if (out > 0) {
    s.vx = (s.vx - out * nx) * 0.96 - nx * out * 0.3
    s.vy = (s.vy - out * ny) * 0.96 - ny * out * 0.3
  }
}

/** Whoever leads, when this rival goes for them; how often is a matter of the level. */
const hunted = (w, foes) => (w.level.hunt && roll(w) < w.level.hunt ? foes.find((c) => w.cars.every((q) => q.prog <= c.prog)) : null)
/**
 * What a computer driver does with a gun, on top of the driving in I: a burst at someone it picks, or a shot at
 * something beside the road when that would help it or hinder someone.
 */
export function gunplay(w, car, I) {
  const s = car.s, ai = car.ai, X = car.gun && GUNS[car.gun.kind]
  // In a battle, the longer someone keeps the crown the harder the others come for it.
  const heat = heatOf(w, car)
  ai.rest = (ai.rest ?? 2 + roll(w) * 2) - (DT / w.level.rest) * (1 + heat * 1.6)
  if (!X || car.air > 0 || car.load > 0) return I
  if (car.gun.kind === 'mines') {
    // For whoever is close behind, now and then.
    const c = Math.cos(s.h), n = Math.sin(s.h)
    if (ai.rest <= 0 && w.cars.some((q) => {
      const dx = q.s.x - s.x, dy = q.s.y - s.y, back = -(dx * c + dy * n)
      return q !== car && back > 90 && back < 420 && Math.abs(dy * c - dx * n) < 90
    })) {
      I.fire = true
      ai.rest = 1.6 + roll(w) * 2.5
    }
    return I
  }
  const range = (X.reach ?? X.speed * X.life) * 0.85, far = (q) => Math.hypot(q.x - s.x, q.y - s.y), ahead = (k) => (k - s.k + N) % N
  if (ai.rest <= 0 && !ai.mark) {
    const things = w.traps.filter((q) => {
      if (q.down > 0 || far(q) > range) return false
      return ahead(q.k) > 6 && ahead(q.k) < 60
    })
    // Whoever was hit a moment ago has had enough.
    const foes = w.cars.filter((c) => c !== car && !(c.spin > 0) && !(c.safe > 0) && !c.time && c.calm > 1.5 * (1 - heat) && !hidden(w, c) && far(c.s) < range && far(c.s) > 90)
    const gate = things.find((q) => q.kind === 'gate'), pick = (list) => list[Math.floor(roll(w) * list.length)]
    const q = w.crown ? targetOf(w, car, foes) : gate && roll(w) < 0.85 ? gate : hunted(w, foes) ?? pick(foes)
    if (q) Object.assign(ai, { mark: q, left: q.ai ? 2 + Math.floor(roll(w) * 2) : q.kind === 'gate' ? Math.ceil(q.left / worth(car.gun.kind)) : 1, miss: (roll(w) - 0.5) * (q.ai ? 0.34 * w.level.miss : 0.1) * (1 + blind(w, car)) * (1 - heat * 0.5), until: w.t + 1.6 })
    else ai.rest = 0.4
  }
  const m = ai.mark
  if (!m) return I
  const at = m.ai ? m.s : m, lag = far(at) / X.speed
  if (w.t > ai.until || far(at) > range * 1.15 || m.down > 0 || m.spin > 0 || (m.ai && hidden(w, m)) || (w.arena && !clear(w.arena, s.x, s.y, m.s.x, m.s.y))) return (Object.assign(ai, { mark: null, rest: 0.8 + roll(w) }), I)
  const to = Math.atan2(at.y + ((m.ai ? m.s.vy : 0) - s.vy) * lag - s.y, at.x + ((m.ai ? m.s.vx : 0) - s.vx) * lag - s.x) + ai.miss
  ai.aim += wrap(to - ai.aim) * Math.min(1, DT * 8)
  I.ax = Math.cos(ai.aim)
  I.ay = Math.sin(ai.aim)
  I.far = far(at)
  // A charge is held until it is full, wherever the aim is by then, and let go.
  if (car.gun.kind === 'charge' && car.charge > 0) {
    if (car.charge >= 1) Object.assign(ai, { mark: null, rest: 2.5 + roll(w) * 3 })
    else I.fire = true
    return I
  }
  if (Math.abs(wrap(to - ai.aim)) > 0.08 || car.gap > 0) return I
  I.fire = true
  if (--ai.left <= 0) Object.assign(ai, { mark: null, rest: 3 + roll(w) * 3 })
  return I
}

/** Whether a computer driver is on its way through the open shortcut, and where it steers. */
export function throughCut(w, car) {
  const { cut } = w, s = car.s, ai = car.ai
  // From a way there is no turning into it.
  if (!cut || s.on) return (ai.cut = false), null
  const [t, off] = along(cut, s.x, s.y), ahead = (cut.ka - s.k + N) % N, inside = near(s.x, s.y)[1] > LIMIT + 6
  if (w.gate > 1 && !ai.cut && !ai.passed && ahead < 27) {
    ai.passed = true
    ai.cut = roll(w) < 0.7
  }
  if (ahead > 40) ai.passed = false
  if (ai.cut && (t > cut.long - 70 || (!inside && !(w.gate > 0)))) ai.cut = false
  // Missed the turning: never mind, on round the road.
  if (ai.cut && !inside && t > 90 && Math.abs(off) > CUT_HALF + 10) Object.assign(ai, { cut: false, passed: true })
  if (!ai.cut) return null
  const on = clamp(t, 0, cut.long) + 190
  return [cut.x + cut.ux * on, cut.y + cut.uy * on]
}
