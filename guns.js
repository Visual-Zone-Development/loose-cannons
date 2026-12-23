// Guns in a race. A gun comes from a crate with a few shots in it, and cars can take a good many hits. The rest of
// the fun stands beside the road: gates, bales, tyres and oil to set off, and signs that give whoever hits them a perk.
// Like race.js it never changes how the car drives.
import { CUT_HALF, along, side } from './course.js'
import { DT, LIMIT, N, TAU, TUNING, clamp, lerp, near, targets, wrap } from './sim.js'

/** Every number worth tuning. Distances in world units (a car is 54 long), times in seconds, harm out of 100 health. */
export const GUNS = {
  health: 100, wreck: 1.1, safe: 2.5, smoking: 35,
  crate: { radius: 42, back: 7 },
  // size: how much wider than itself a car is to this gun. spray: how many at once and how far apart.
  blaster: { name: 'Blaster', shots: 10, gap: 0.2, speed: 1150, life: 0.55, harm: 9, size: 9 },
  scatter: { name: 'Scatter', shots: 4, gap: 0.6, speed: 1000, life: 0.3, harm: 5, size: 5, spray: [6, 0.2] },
  rocket: { name: 'Rocket', shots: 2, gap: 0.7, speed: 760, life: 1.1, harm: 30, size: 14, blast: 95, near: 14, shove: 220 },
  bouncer: { name: 'Bouncer', shots: 6, gap: 0.3, speed: 820, life: 1.6, harm: 12, size: 10 },
  assist: 0.05, thing: 0.13, // a near miss is bent this far on to a car; and on to something beside the road
  sign: { size: 34, back: 9, boost: 1, mend: 50 },
  trap: { size: 46, back: 14, gate: 8, life: 9 },
  bale: { size: 34, slow: 0.4, harm: 8 },
  tyre: 4 // harm of driving into one
}
export const KINDS = ['blaster', 'blaster', 'scatter', 'rocket', 'bouncer']
export const armed = (car) => Boolean(car.gun)
const roll = (w) => (w.seed = (w.seed * 16807) % 2147483647) / 2147483647
export const giveGun = (car, kind) => (car.gun = { kind, n: GUNS[kind].shots })

/** Take health off car. by: who did it, for the hit count and the messages. */
export function harm(w, car, n, by) {
  if (car.spin > 0 || car.safe > 0 || car.time) return false
  car.health -= n
  car.calm = 0
  if (by && by !== car) by.hits++
  if (car.health > 0) {
    w.ev.push(['hurt', car, by])
    return true
  }
  Object.assign(car, { health: 0, spin: GUNS.wreck, gun: null })
  Object.assign(car.s, { boost: 0, charge: 0, drift: false })
  w.ev.push(['out', car, by])
  return true
}

/** The way a shot leaves: where the car aims, bent a little on to what it nearly points at. Shots keep the car's own speed. */
function aimed(w, car, X) {
  const s = car.s, range = X.speed * X.life
  let a = s.aim, best = 1
  const look = (x, y, vx, vy, limit) => {
    const t = Math.hypot(x - s.x, y - s.y) / X.speed, dx = x + (vx - s.vx) * t - s.x, dy = y + (vy - s.vy) * t - s.y, off = Math.abs(wrap(Math.atan2(dy, dx) - s.aim))
    if (Math.hypot(dx, dy) > range || off > limit || off / limit >= best) return
    best = off / limit
    a = Math.atan2(dy, dx)
  }
  for (const c of w.cars) if (c !== car && !(c.spin > 0)) look(c.s.x, c.s.y, c.s.vx, c.s.vy, GUNS.assist)
  for (const q of [...w.traps, ...targets]) if (!(q.down > 0)) look(q.x, q.y, 0, 0, GUNS.thing)
  return a
}

function shoot(w, car, fire) {
  car.gap = Math.max(0, car.gap - DT)
  if (!fire || !car.gun || car.gap > 0 || car.spin > 0) return
  const { kind } = car.gun, X = GUNS[kind], s = car.s, a = aimed(w, car, X), [count, wide] = X.spray ?? [1, 0]
  for (let i = 0; i < count; i++) {
    const b = count > 1 ? a + lerp(-wide, wide, i / (count - 1)) : a
    w.shots.push({ kind, by: car, x: s.x + Math.cos(b) * 30, y: s.y + Math.sin(b) * 30, vx: Math.cos(b) * X.speed + s.vx, vy: Math.sin(b) * X.speed + s.vy, a: b, t: X.life, life: X.life })
  }
  w.ev.push(['shot', car, kind])
  car.gap = X.gap
  if (--car.gun.n > 0) return
  car.gun = null
  w.ev.push(['empty', car])
}

function blow(w, b, hit) {
  const X = GUNS.rocket
  w.blasts.push({ x: b.x, y: b.y, r: X.blast, t: 0.35, m: 0.35 })
  w.ev.push(['boom', b.x, b.y])
  for (const c of w.cars) {
    const dx = c.s.x - b.x, dy = c.s.y - b.y, d = Math.hypot(dx, dy) || 1
    if (d > X.blast || c === b.by || c.height > 24) continue
    if (!(c.safe > 0)) {
      c.s.vx += (dx / d) * X.shove
      c.s.vy += (dy / d) * X.shove
    }
    harm(w, c, c === hit ? X.harm : X.near, b.by)
  }
}

/** Drop what stood beside the road at trap q on to it. */
function spring(w, q, by) {
  const T = GUNS.trap
  q.down = q.kind === 'gate' ? T.gate + 5 : T.back
  by.hits++
  w.ev.push(['trap', q.x, q.y, by, q.kind])
  if (q.kind === 'gate') return (w.gate = T.gate)
  const drop = (kind, off, more = 0) => {
    const k = (q.k + more + N) % N, [x, y, h] = side(k, off)
    w.hazards.push({ kind, k, off, x, y, h, fx: q.x, fy: q.y, age: 0, life: T.life, by })
  }
  if (q.kind === 'oil') drop('oil', q.s * 30)
  // Two loose rows of tyres with gaps; or a wall of bales that leaves only the far side open.
  if (q.kind === 'tyres') for (let i = 0; i < 6; i++) drop('tyre', q.s * (74 - i * 29), i % 2 ? 4 : -4)
  if (q.kind === 'bales') for (let i = 0; i < 4; i++) drop('bale', q.s * (78 - i * 36))
}

function perk(w, q, by) {
  q.down = GUNS.sign.back
  by.hits++
  w.ev.push(['hit', q.x, q.y, by], ['perk', by, q.perk])
  if (q.perk === 'speed') Object.assign(by.s, { boost: Math.max(by.s.boost, GUNS.sign.boost), boostN: 2 })
  if (q.perk === 'shield') by.health = Math.min(GUNS.health, by.health + GUNS.sign.mend)
  if (q.perk === 'ammo') giveGun(by, by.gun?.kind ?? 'blaster')
}

function moveShots(w) {
  for (const b of w.shots) {
    const X = GUNS[b.kind], boom = b.kind === 'rocket'
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t -= DT
    if (b.kind === 'bouncer') {
      const [k, d] = near(b.x, b.y), [px, py] = side(k, 0), lim = LIMIT - 9
      if (d > lim) {
        const nx = (b.x - px) / d, ny = (b.y - py) / d, out = b.vx * nx + b.vy * ny
        if (out > 0) {
          b.x = px + nx * lim
          b.y = py + ny * lim
          b.vx -= 2 * out * nx
          b.vy -= 2 * out * ny
          w.ev.push(['ping', b.x, b.y])
        }
      }
    }
    // What stands beside the road comes first: a bouncer would never reach it otherwise.
    const size = (n) => n + (b.kind === 'bouncer' ? 30 : 0)
    const trap = w.traps.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < size(GUNS.trap.size) + (q.kind === 'gate' ? 24 : 0))
    const sign = !trap && targets.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < size(GUNS.sign.size))
    if (trap || sign) {
      if (trap) spring(w, trap, b.by)
      else perk(w, sign, b.by)
      if (boom) blow(w, b)
      b.t = -1
      continue
    }
    for (const c of w.cars) {
      if (c === b.by || c.spin > 0 || c.height > 30) continue
      const dx = b.x - c.s.x, dy = b.y - c.s.y, u = Math.cos(c.s.h), n = Math.sin(c.s.h)
      if (Math.abs(dx * u + dy * n) > 27 + X.size || Math.abs(dy * u - dx * n) > 15 + X.size) continue
      if (boom) blow(w, b, c)
      else harm(w, c, X.harm, b.by)
      b.t = -1
      break
    }
    if (boom && b.t <= 0 && b.t > -1) blow(w, b)
  }
  w.shots = w.shots.filter((b) => b.t > 0)
}

/** One car's gun, crates and wreck, for one step after it has moved. */
export function moveGun(w, car, fire) {
  const s = car.s
  if (car.spin > 0) {
    car.spin = Math.max(0, car.spin - DT)
    car.turn = car.spin > 0 ? (1 - car.spin / GUNS.wreck) ** 0.7 * TAU * 2 : 0
    if (!car.spin) Object.assign(car, { health: GUNS.health, safe: GUNS.safe })
  } else car.safe = Math.max(0, car.safe - DT)
  car.calm += DT
  if (car.time) return void (car.gun = null)
  shoot(w, car, fire)
  if (car.spin > 0 || car.height > 8) return
  if (!car.gun)
    for (const c of w.crates)
      if (!(c.down > 0) && Math.hypot(c.x - s.x, c.y - s.y) < GUNS.crate.radius) {
        c.down = GUNS.crate.back
        giveGun(car, KINDS[Math.floor(roll(w) * KINDS.length)])
        w.ev.push(['crate', car, c.x, c.y])
        break
      }
  for (const z of w.hazards) {
    if (z.kind !== 'bale' || z.age < 0.45 || Math.hypot(s.x - z.x, s.y - z.y) > GUNS.bale.size) continue
    s.vx *= GUNS.bale.slow
    s.vy *= GUNS.bale.slow
    z.life = 0
    w.ev.push(['bale', car, z.x, z.y])
    harm(w, car, GUNS.bale.harm, z.by)
  }
}
/** Once a step for everything that flies or waits. */
export function moveArms(w) {
  w.gate = Math.max(0, w.gate - DT)
  for (const q of [...w.traps, ...w.crates, ...targets]) if (q.down > 0) q.down -= DT
  moveShots(w)
  for (const b of w.blasts) b.t -= DT
  w.blasts = w.blasts.filter((b) => b.t > 0)
}

/** The shortcut's rails: the road's own barrier knows nothing of them. */
export function railCut(w, s) {
  if (!w.cut || near(s.x, s.y)[1] < LIMIT - 4) return
  const [t, off] = along(w.cut, s.x, s.y), lim = CUT_HALF - TUNING.radius
  if (t < 0 || t > w.cut.long || Math.abs(off) <= lim) return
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
  if (!X || car.air > 0) return I
  const range = X.speed * X.life * 0.85, far = (q) => Math.hypot(q.x - s.x, q.y - s.y), ahead = (k) => (k - s.k + N) % N
  if (ai.rest <= 0 && !ai.mark) {
    const things = w.traps.filter((q) => {
      if (q.down > 0 || far(q) > range) return false
      if (q.kind === 'gate') return ahead(q.k) > 6 && ahead(q.k) < 60
      // Someone else is about to get there, and this car isn't.
      return !(ahead(q.k) < 45) && w.cars.some((c) => c !== car && (q.k - c.s.k + N) % N < 40)
    })
    const signs = targets.filter((q) => !(q.down > 0) && far(q) < range && (q.perk === 'speed' || (q.perk === 'shield' && car.health < 50)))
    // Whoever was hit a moment ago has had enough.
    const foes = w.cars.filter((c) => c !== car && !(c.spin > 0) && !(c.safe > 0) && !c.time && c.calm > 1.5 && far(c.s) < range && far(c.s) > 90)
    const gate = things.find((q) => q.kind === 'gate'), pick = (list) => list[Math.floor(roll(w) * list.length)]
    const q = gate && roll(w) < 0.85 ? gate : things.length + signs.length && roll(w) < 0.6 ? pick([...things, ...signs]) : pick(foes)
    if (q) Object.assign(ai, { mark: q, left: q.s && q.ai ? 2 + Math.floor(roll(w) * 2) : 1, miss: (roll(w) - 0.5) * (q.ai ? 0.34 : 0.1), until: w.t + 1.6 })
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
  if (Math.abs(wrap(to - ai.aim)) > 0.08 || car.gap > 0) return I
  I.fire = true
  if (--ai.left <= 0) Object.assign(ai, { mark: null, rest: 2.2 + roll(w) * 2.6 })
  return I
}

/** Whether a computer driver is on its way through the open shortcut, and where it steers. */
export function throughCut(w, car) {
  const { cut } = w, s = car.s, ai = car.ai
  if (!cut) return null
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
