// Guns in a race. Every car has a gun with a small clip that reloads by itself, and can take a good many hits. It is a
// blaster unless another was bought in the shop, and any ammo goes with any gun (parts.js, shop.js). The rest of
// the fun stands beside the road: a gate that opens a shortcut after a few hits, and hay to drop across the road.
// Like race.js it never changes how the car drives.
import { CUT_HALF, along, side } from './course.js'
import { waySide } from './ways.js'
import { PAY, leading, pay, spill } from './coins.js'
import { TUNE, has, healthOf } from './parts.js'
import { DT, HALF, LIMIT, N, TAU, TUNING, clamp, lerp, near, wrap } from './sim.js'

/** Every number worth tuning. Distances in world units (a car is 54 long), times in seconds, harm out of 100 health. */
export const GUNS = {
  health: 100, wreck: 1.1, safe: 2.5, smoking: 35,
  // size: how much wider than itself a car is to this gun. spray: how many at once and how far apart. dose: how much of its
  // ammo's effect one shot carries. reload: from the last shot to a full clip; idle: how long without firing before a part-used one is filled.
  blaster: { name: 'Blaster', shots: 6, gap: 0.2, speed: 1150, life: 0.55, harm: 7, size: 9, dose: 1, reload: 1.8, idle: 1.4 },
  clip: { name: 'Long clip', shots: 10, gap: 0.2, speed: 1150, life: 0.55, harm: 7, size: 9, dose: 1, reload: 2.7, idle: 1.8 },
  long: { name: 'Longshot', shots: 2, gap: 0.45, speed: 1900, life: 0.55, harm: 21, size: 8, dose: 2.4, reload: 2.5, idle: 2 },
  scatter: { name: 'Scatter', shots: 3, gap: 0.6, speed: 1000, life: 0.3, harm: 5, size: 5, dose: 0.45, spray: [6, 0.2], reload: 2.3, idle: 1.6 },
  rocket: { name: 'Rockets', shots: 2, gap: 0.8, speed: 760, life: 1.1, harm: 30, size: 14, dose: 3, blast: 95, near: 14, shove: 220, reload: 4.4, idle: 3.4 },
  // reach: how far off it is any use, where that isn't its speed for its life.
  mortar: { name: 'Mortar', shots: 3, gap: 0.9, speed: 800, life: 0.8, reach: 600, harm: 32, size: 0, dose: 2.2, blast: 115, near: 22, shove: 240, nearest: 150, furthest: 600, snap: 140, reload: 3, idle: 2.4 },
  mines: { name: 'Mine dropper', shots: 3, gap: 0.7, speed: 1, life: 1, reach: 0, harm: 28, size: 0, dose: 2, blast: 84, near: 16, shove: 200, arm: 0.7, lasts: 14, trigger: 44, apart: 52, most: 36, reload: 3.6, idle: 3 },
  boomerang: { name: 'Boomerang', shots: 1, gap: 0.2, speed: 980, life: 1.7, reach: 480, harm: 15, size: 15, dose: 1.8, turns: 0.68, reload: 1.8, idle: 1 },
  burst: { name: 'Burst', shots: 4, gap: 0.75, speed: 1250, life: 0.52, harm: 6, size: 9, dose: 0.8, quick: [3, 0.07], reload: 2.2, idle: 1.6 },
  charge: { name: 'Charge cannon', shots: 2, gap: 0.3, speed: 1350, life: 0.62, harm: 40, size: 20, dose: 3, time: 0.9, least: 0.25, reload: 2.6, idle: 2 },
  assist: 0.05, thing: 0.13, // a near miss is bent this far on to a car; and on to something beside the road
  repair: { back: 10, mend: 50 },
  trap: { size: 46, back: 14, gate: 9, life: 9 },
  open: 3, // hits the gate takes; a rocket is worth all of them
  bale: { size: 34, slow: 0.4, harm: 8 },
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
  gold: { harm: 0.75 },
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
export const loadTime = (car) => GUNS[car.gun.kind].reload * (AMMO[car.parts?.ammo]?.reload ?? 1)

/** Take health off car. by: who did it, for the hit count and the messages. knock: driven into, which a shield doesn't stop. */
export function harm(w, car, n, by, knock = false) {
  if (car.spin > 0 || car.safe > 0 || car.time) return false
  if (car.shield && !knock) {
    car.shield = 0
    w.ev.push(['saved', car, by])
    return false
  }
  car.health -= n
  car.calm = 0
  if (by && by !== car) {
    by.hits++
    pay(w, by, n / PAY.harm, 'hit')
  }
  if (car.health > 0) {
    w.ev.push(['hurt', car, by])
    return true
  }
  const spin = GUNS.wreck * (has(car, 'wind') ? TUNE.wind.wreck : 1)
  Object.assign(car, { health: 0, spin, spun: spin, gun: null, cold: 0, chill: 0, burn: 0, jolt: 0, charge: 0, lock: false, queue: 0, spot: null })
  Object.assign(car.s, { boost: 0, charge: 0, drift: false })
  w.ev.push(['out', car, by])
  if (by && by !== car) {
    pay(w, by, PAY.wreck, 'wreck')
    if (leading(w) === car) pay(w, by, PAY.leader, 'leader')
  }
  spill(w, car)
  if (has(car, 'trunk')) goOff(w, car)
  return true
}
/** A bomb trunk, as its car is wrecked. */
function goOff(w, car) {
  const X = TUNE.trunk, { s } = car
  w.blasts.push({ x: s.x, y: s.y, r: X.r, t: 0.45, m: 0.45 })
  w.ev.push(['boom', s.x, s.y])
  for (const c of w.cars) {
    const dx = c.s.x - s.x, dy = c.s.y - s.y, d = Math.hypot(dx, dy) || 1
    if (c === car || d > X.r || c.height > 24 || c.safe > 0 || c.spin > 0) continue
    c.s.vx += (dx / d) * X.shove
    c.s.vy += (dy / d) * X.shove
    harm(w, c, X.harm, car)
  }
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
    const push = Math.min(A.most, A.push * n)
    car.s.vx += Math.cos(b.a) * push
    car.s.vy += Math.sin(b.a) * push
  }
  if (b.ammo === 'leech') b.by.health = Math.min(healthOf(b.by), b.by.health + dealt * A.back)
  if (b.ammo === 'gold') pay(w, b.by, dealt / PAY.gold, 'gold')
}
/** One shot finding a car: the damage, then the ammo. */
function strike(w, car, b, n) {
  const dealt = n * (AMMO[b.ammo]?.harm ?? 1)
  if (harm(w, car, dealt, b.by, b.ammo === 'pierce')) dose(w, car, b, dealt)
}
/** Cold, fire and shock wearing off, and what mends. */
function status(w, car) {
  car.thaw = Math.max(0, car.thaw - DT)
  if (car.cold > 0 && (car.cold -= DT) <= 0) Object.assign(car, { cold: 0, chill: 0, thaw: AMMO.ice.thaw })
  car.jolt = Math.max(0, car.jolt - DT)
  if (car.burn > 0) {
    if (car.wet) car.burn = 0
    else {
      car.burn -= DT
      if ((car.tick -= DT) <= 0) {
        car.tick += AMMO.fire.tick
        harm(w, car, AMMO.fire.burn, car.burnBy, true)
      }
    }
  }
  if (has(car, 'repair') && car.calm > TUNE.repair.calm && !(car.spin > 0)) car.health = Math.min(healthOf(car), car.health + TUNE.repair.each * DT)
  car.pricked = Math.max(0, car.pricked - DT)
  if (has(car, 'field') || (has(car, 'jets') && car.s.drift)) beside(w, car)
}
/** What a car does to those alongside it: a shock field to all, flame jets to those at its sides while it slides. */
function beside(w, car) {
  const s = car.s, F = TUNE.field, J = TUNE.jets, c = Math.cos(s.h), n = Math.sin(s.h)
  for (const you of w.cars) {
    if (you === car || you.spin > 0 || you.safe > 0 || you.time || car.spin > 0 || Math.abs(you.height - car.height) > 24) continue
    const dx = you.s.x - s.x, dy = you.s.y - s.y, along_ = dx * c + dy * n, across = Math.abs(dy * c - dx * n)
    if (has(car, 'field') && Math.hypot(dx, dy) < F.r) {
      if (you.s.boost > 0) w.ev.push(['jolt', you])
      you.s.boost = 0
      you.jolt = Math.max(you.jolt, F.jolt)
    }
    if (has(car, 'jets') && across > J.from && across < J.to && Math.abs(along_) < J.long) ignite(w, you, J.burn * DT * 8, car)
  }
}
/** Two cars touching, v fast: spikes and rams. nx, ny: from a to b. */
export function crash(w, a, b, v, nx, ny) {
  for (const [me, you, q] of [[a, b, 1], [b, a, -1]]) {
    if (has(me, 'spikes') && !(you.pricked > 0) && harm(w, you, TUNE.spikes.harm, me, true)) you.pricked = TUNE.spikes.again
    // Only for whoever drove into the other.
    if (!has(me, 'ram') || (me.s.vx * nx + me.s.vy * ny) * q < 60 || v < 60) continue
    you.s.vx += nx * q * v * TUNE.ram.push
    you.s.vy += ny * q * v * TUNE.ram.push
    if (v > TUNE.ram.hard) harm(w, you, TUNE.ram.harm, me, true)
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
  for (const c of w.cars) if (c !== car && !(c.spin > 0)) look(c.s.x, c.s.y, c.s.vx, c.s.vy, GUNS.assist)
  for (const q of w.traps) if (!(q.down > 0)) look(q.x, q.y, 0, 0, GUNS.thing)
  return a
}

/** One shot leaving a car at angle a. more: what this one has different from its gun. */
function send(w, car, kind, a, more = {}) {
  const X = GUNS[kind], s = car.s, ammo = car.parts?.ammo, v = X.speed * (AMMO[ammo]?.speed ?? 1)
  w.shots.push({ kind, ammo, by: car, x: s.x + Math.cos(a) * 30, y: s.y + Math.sin(a) * 30, vx: Math.cos(a) * v + s.vx, vy: Math.sin(a) * v + s.vy, a, t: X.life, life: X.life, ...more })
}
/** Where a mortar's bomb would come down, seen from the moving car: as far as the stick is pushed, or on to a car it points at. */
function spotFor(w, car, I) {
  const X = GUNS.mortar, s = car.s, m = Math.hypot(I.ax, I.ay), far = clamp(I.far ?? (s.aiming ? lerp(X.nearest, X.furthest, clamp((m - 0.3) / 0.65, 0, 1)) : 380), X.nearest, X.furthest)
  const x = s.x + Math.cos(s.aim) * far, y = s.y + Math.sin(s.aim) * far
  let spot = { x, y }, best = 1e9
  for (const c of w.cars) {
    if (c === car || c.spin > 0) continue
    // Where it will be by the time the bomb is down, as this car will see it.
    const cx = c.s.x + (c.s.vx - s.vx) * X.life, cy = c.s.y + (c.s.vy - s.vy) * X.life, d = Math.hypot(cx - x, cy - y), off = Math.hypot(cx - s.x, cy - s.y)
    // A stick is mostly pushed all the way, so a car right along the aim counts however near it is.
    // Pointing at where it is now is as good as pointing at where it will be.
    const past = (px, py) => Math.abs(wrap(Math.atan2(py - s.y, px - s.x) - s.aim)) < 0.15, along_ = off > 60 && off < X.furthest * 1.1 && (past(cx, cy) || past(c.s.x, c.s.y))
    if ((d < X.snap || along_) && d < best) (best = d), (spot = { x: cx, y: cy })
  }
  return spot
}
/** What pulling the trigger does with each gun. power: how full a charge cannon was. */
function release(w, car, power) {
  const { kind } = car.gun, X = GUNS[kind], s = car.s, ammo = car.parts?.ammo
  if (kind === 'mortar') w.bombs.push({ kind, ammo, by: car, fx: s.x, fy: s.y, x: car.spot.x + s.vx * X.life, y: car.spot.y + s.vy * X.life, age: 0 })
  else if (kind === 'mines') {
    // Three across, with room to go round.
    for (const o of [-X.apart, 0, X.apart]) {
      const x = s.x - Math.cos(s.h) * 72 - Math.sin(s.h) * o, y = s.y - Math.sin(s.h) * 72 + Math.cos(s.h) * o, [k] = near(x, y), [px, py, h] = side(k, 0)
      w.mines.push({ kind, ammo, by: car, n: w.volley, way: s.on ?? undefined, k, off: (y - py) * Math.cos(h) - (x - px) * Math.sin(h), fx: s.x, fy: s.y, x, y, age: 0 })
    }
    w.volley = (w.volley ?? 0) + 1
    if (w.mines.length > X.most) w.mines.splice(0, 3)
  } else if (kind === 'charge') send(w, car, kind, aimed(w, car, X), { harm: lerp(10, X.harm, power), size: lerp(9, X.size, power), dose: lerp(0.8, X.dose, power), power })
  else {
    const a = aimed(w, car, X), [count, wide] = X.spray ?? [1, 0]
    for (let i = 0; i < count; i++) send(w, car, kind, count > 1 ? a + lerp(-wide, wide, i / (count - 1)) : a)
    if (X.quick) Object.assign(car, { queue: X.quick[0] - 1, queueT: X.quick[1] })
  }
  w.ev.push(['shot', car, kind])
}
function shoot(w, car, I) {
  const { kind } = car.gun, X = GUNS[kind], fire = Boolean(I.fire)
  car.gap = Math.max(0, car.gap - DT)
  reload(w, car, fire)
  // The rest of a burst follows by itself.
  if (car.queue > 0 && !(car.spin > 0) && (car.queueT -= DT) <= 0) {
    car.queue--
    car.queueT += X.quick[1]
    send(w, car, kind, aimed(w, car, X))
    w.ev.push(['shot', car, kind])
  }
  const can = car.gun.n > 0 && !(car.load > 0) && !(car.gap > 0) && !(car.spin > 0)
  car.spot = kind === 'mortar' && can ? spotFor(w, car, I) : null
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
  car.gap = X.gap
  car.still = 0
  if (--car.gun.n > 0) return
  w.ev.push(['empty', car])
  car.load = loadTime(car)
}
/** Fill the clip: when it is empty, or half used and left alone for a moment. */
function reload(w, car, fire) {
  const X = GUNS[car.gun.kind]
  if (car.load > 0) {
    if ((car.load -= DT) > 0) return
    car.load = 0
  } else if (!(car.gun.n < X.shots) || fire || (car.still += DT) <= X.idle) return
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

/** Drop what stood beside the road at trap q on to it. */
function spring(w, q, by) {
  const T = GUNS.trap
  q.down = q.kind === 'gate' ? T.gate + 5 : T.back
  by.hits++
  w.ev.push(['trap', q.x, q.y, by, q.kind])
  if (q.kind === 'gate') return (w.gate = T.gate)
  // A wall of hay. On the road it leaves the far side open; it shuts a way altogether, because there is another.
  for (let i = 0; i < (q.way ? 7 : 6); i++) {
    const off = q.s * ((q.way ? 111 : HALF - 20) - i * 37), [x, y, h] = q.way ? waySide(q.way, q.i, off) : side(q.k, off)
    w.hazards.push({ kind: 'bale', k: q.k, way: q.way, i: q.i, off, x, y, h, fx: q.x, fy: q.y, age: 0, life: T.life, by })
  }
}

/** How many hits on the gate a shot counts for. */
const worth = (kind, power = 1) => (kind === 'rocket' || kind === 'mortar' ? GUNS.open : kind === 'charge' ? Math.max(1, power * GUNS.open) : kind === 'scatter' || kind === 'burst' ? 0.5 : 1)
function hitTrap(w, q, b) {
  if (q.kind !== 'gate') return spring(w, q, b.by)
  q.left -= worth(b.kind, b.power)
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
      if (!boom && b.kind !== 'boomerang' && b.ammo !== 'pierce' && has(c, 'mirror') && !(c.safe > 0) && ++c.caught % TUNE.mirror.every === 0) {
        // Back the way it came, and now it is this car's shot.
        const a = Math.atan2(b.by.s.y - c.s.y, b.by.s.x - c.s.x)
        Object.assign(b, { by: c, a, vx: Math.cos(a) * X.speed + c.s.vx, vy: Math.sin(a) * X.speed + c.s.vy, x: c.s.x + Math.cos(a) * 34, y: c.s.y + Math.sin(a) * 34, t: b.life })
        w.ev.push(['ping', b.x, b.y])
        break
      }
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

/** Bombs on their way down, and mines waiting for someone. */
function moveBombs(w) {
  for (const b of w.bombs) {
    if ((b.age += DT) < GUNS.mortar.life) continue
    const trap = w.traps.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < GUNS.mortar.blast)
    if (trap) hitTrap(w, trap, b)
    blow(w, b)
  }
  if (w.bombs.length) w.bombs = w.bombs.filter((b) => b.age < GUNS.mortar.life)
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
    car.turn = car.spin > 0 ? (1 - car.spin / (car.spun || GUNS.wreck)) ** 0.7 * TAU * 2 : 0
    if (!car.spin) {
      Object.assign(car, { health: healthOf(car), safe: GUNS.safe })
      if (has(car, 'wind')) Object.assign(s, { boost: TUNE.wind.boost, boostN: 3 })
    }
  } else car.safe = Math.max(0, car.safe - DT)
  car.calm += DT
  if (car.time) return void Object.assign(car, { gun: null, spot: null, charge: 0 })
  status(w, car)
  if (!car.gun) giveGun(car, gunOf(car))
  shoot(w, car, I)
  if (car.spin > 0 || car.height > 8) return
  for (const z of w.hazards) {
    if (z.kind !== 'bale' || z.age < 0.45 || Math.hypot(s.x - z.x, s.y - z.y) > GUNS.bale.size) continue
    z.life = 0
    w.ev.push(['bale', car, z.x, z.y])
    if (has(car, 'big')) continue
    s.vx *= GUNS.bale.slow
    s.vy *= GUNS.bale.slow
    if (z.by && z.by !== car && !(car.safe > 0)) pay(w, z.by, PAY.hay, 'hay')
    harm(w, car, GUNS.bale.harm, z.by, true)
  }
}
/** Once a step for everything that flies or waits. */
export function moveArms(w) {
  w.gate = Math.max(0, w.gate - DT)
  for (const q of [...w.traps, ...w.pickups]) if (q.down > 0) q.down -= DT
  moveShots(w)
  moveBombs(w)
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

/**
 * What a computer driver does with a gun, on top of the driving in I: a burst at someone it picks, or a shot at
 * something beside the road when that would help it or hinder someone.
 */
export function gunplay(w, car, I) {
  const s = car.s, ai = car.ai, X = car.gun && GUNS[car.gun.kind]
  ai.rest = (ai.rest ?? 2 + roll(w) * 2) - DT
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
      if (q.kind === 'gate') return ahead(q.k) > 6 && ahead(q.k) < 60
      // Someone else is about to get there, and this car isn't.
      return !(ahead(q.k) < 45) && w.cars.some((c) => c !== car && (q.k - c.s.k + N) % N < 40)
    })
    // Whoever was hit a moment ago has had enough.
    const foes = w.cars.filter((c) => c !== car && !(c.spin > 0) && !(c.safe > 0) && !c.time && c.calm > 1.5 && far(c.s) < range && far(c.s) > 90)
    const gate = things.find((q) => q.kind === 'gate'), pick = (list) => list[Math.floor(roll(w) * list.length)]
    const q = gate && roll(w) < 0.85 ? gate : things.length && roll(w) < 0.5 ? pick(things) : pick(foes)
    if (q) Object.assign(ai, { mark: q, left: q.ai ? 2 + Math.floor(roll(w) * 2) : q.kind === 'gate' ? Math.ceil(q.left / worth(car.gun.kind)) : 1, miss: (roll(w) - 0.5) * (q.ai ? 0.34 : 0.1), until: w.t + 1.6 })
    else ai.rest = 0.4
  }
  const m = ai.mark
  if (!m) return I
  const at = m.ai ? m.s : m, lag = far(at) / X.speed
  if (w.t > ai.until || far(at) > range * 1.15 || m.down > 0 || m.spin > 0) return (Object.assign(ai, { mark: null, rest: 0.8 + roll(w) }), I)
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
