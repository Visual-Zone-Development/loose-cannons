// Armed races share a lap-by-lap weapon order and one self-reloading clip per driver.
// The rest of the fun stands beside the road: a gate that opens a shortcut after a few hits.
// Like race.js it never changes how the car drives.
import { CUT_HALF, along } from './course.js'
import { counterHit, movePursuit } from './pursuit.js'
import { blind, hidden } from './storm.js'
import { BODY } from './body.js'
import { clear, room } from './arenas.js'
import { comeBack, heatOf, loseCrown, targetOf } from './battle.js'
import { DT, LIMIT, N, TAU, TUNING, clamp, near, wrap } from './sim.js'

/** Every number worth tuning. Distances in world units (a car is 54 long), times in seconds, harm out of a car's health (body.js). */
export const GUNS = {
  wreck: 1.1, safe: 2.5, smoking: 35,
  // shots: pulls in a clip, gap: seconds between two, harm: of each of the two shots, apart: how far each barrel is from the middle, size: how much wider than itself
  // a car is to it. reload: from the last shot to a full clip; idle: how long without firing before a part-used one is filled.
  twin: { shots: 14, gap: 0.15, speed: 1150, life: 0.55, harm: 8, size: 9, apart: 11, reload: 1.6, idle: 1.2 },
  assist: 0.05, thing: 0.13, // a near miss is bent this far on to a car; and on to something beside the road
  trap: { size: 46, gate: 9 },
  open: 3, // pulls that hit the gate before it opens
  tyre: 4 // harm of driving into one
}
// Order comes from the original race seed. Never advance the world's random stream
// when choosing weapons, including when a client reconstructs a race online.
const extras = [
  { ...GUNS.twin, id: 'scatter', label: 'Scatter', role: 'Close spread', spread: [-.20, -.10, 0, .10, .20], speed: 1100, life: .31, harm: 8, gap: .34, tint: '#ff548c', sizeScale: .86 },
  { ...GUNS.twin, id: 'harpoon', label: 'Harpoon', role: 'Long range', spread: [0], speed: 1700, life: .64, harm: 33, gap: .38, tint: '#36e0ff', sizeScale: 1.55 },
  { ...GUNS.twin, id: 'vulcan', label: 'Vulcan', role: 'Rapid fire', spread: [0], speed: 1250, life: .44, harm: 9, gap: .075, tint: '#aeff61', sizeScale: .9 }
]
export function raceWeapons(seed) {
  const order = extras.slice()
  const first = order.splice(seed % order.length, 1)[0]
  if (Math.floor(seed / extras.length) % 2) order.reverse()
  return [{ ...GUNS.twin, label: 'Twin', role: 'Paired shots', tint: '#ffb637' }, first, ...order]
}
export const unlocked = (w, car) => w.weapons ? Math.min(car.s.laps + 2, w.race.laps + 1, w.weapons.length) : 0

const roll = (w) => (w.seed = (w.seed * 16807) % 2147483647) / 2147483647
/** A full clip in a car's gun. */
export const giveGun = (car) => {
  car.load = 0
  car.still = 0
  return (car.gun = { n: GUNS.twin.shots })
}

/** Take health off car. by: who did it, for the hit count and the messages. */
export function harm(w, car, n, by) {
  if (car.spin > 0 || car.safe > 0 || car.time) return false
  if (!car.bot) n *= w.level?.hurt ?? 1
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
  Object.assign(car, { health: 0, spin: w.level?.wreck ?? GUNS.wreck, spinFor: w.level?.wreck ?? GUNS.wreck, stun: 0, gun: null })
  Object.assign(car.s, { boost: 0, charge: 0, drift: false })
  w.ev.push(['out', car, by])
  if (w.crown) loseCrown(w, car, by)
  if (by && by !== car) w.ev.push(['credit', by, !w.crown && w.cars.every((c) => c === car || c.prog <= car.prog) ? 'leader' : 'wreck'])
  return true
}
/** The way a shot leaves: where the car aims, bent a little on to what it nearly points at. Challenge shots stay on the crosshair while drifting. Other shots inherit car velocity. */
function aimed(w, car, X, carry) {
  const s = car.s, range = X.speed * X.life
  let a = s.aim, best = 1
  const look = (x, y, vx, vy, limit) => {
    const t = Math.hypot(x - s.x, y - s.y) / X.speed, dx = x + (vx - s.vx * carry) * t - s.x, dy = y + (vy - s.vy * carry) * t - s.y, off = Math.abs(wrap(Math.atan2(dy, dx) - s.aim))
    if (Math.hypot(dx, dy) > range || off > limit || off / limit >= best) return
    best = off / limit
    a = Math.atan2(dy, dx)
  }
  for (const c of w.cars) if (c !== car && !(c.spin > 0) && !hidden(w, c) && (!w.arena || clear(w.arena, s.x, s.y, c.s.x, c.s.y))) look(c.s.x, c.s.y, c.s.vx, c.s.vy, GUNS.assist)
  for (const q of w.traps) if (!(q.down > 0)) look(q.x, q.y, 0, 0, GUNS.thing)
  w.challenge?.aim(w, look)
  if (w.hunt) {
    for (const q of w.hunt.foes) look(q.x, q.y, q.vx, q.vy, .21)
    for (const q of w.hunt.fire) look(q.x, q.y, s.vx, s.vy, .18)
  }
  if (w.event) for (const q of [...w.event.saucers, ...w.event.rocks]) look(q.x, q.y, 0, 0, GUNS.thing)
  return a
}

/** Preserve the weapon on each projectile across equipment changes. */
function release(w, car, X) {
  const carry = X.carry ?? 1, s = car.s, a = aimed(w, car, X, carry), c = Math.cos(a), n = Math.sin(a), pull = {}
  if (w.challenge || X.spread) {
    const angles = X.spread ?? [0, 0]
    angles.forEach((angle, i) => {
      const o = X.spread ? 0 : i ? X.apart : -X.apart
      w.shots.push({ kind: 'blaster', weapon: X, by: car, pull, x: s.x + c * 30 - n * o, y: s.y + n * 30 + c * o, vx: Math.cos(a + angle) * X.speed + s.vx * carry, vy: Math.sin(a + angle) * X.speed + s.vy * carry, a: a + angle, t: X.life, life: X.life })
    })
    w.ev.push(['shot', car, X.id])
    return
  }
  for (const o of [-X.apart, X.apart]) w.shots.push({ kind: 'blaster', by: car, pull, x: s.x + c * 30 - n * o, y: s.y + n * 30 + c * o, vx: c * X.speed + s.vx * carry, vy: n * X.speed + s.vy * carry, a, t: X.life, life: X.life })
  w.ev.push(['shot', car, 'blaster'])
}
function shoot(w, car, I) {
  if (Number.isInteger(I.slot) && I.slot >= 0 && I.slot < unlocked(w, car)) car.slot = I.slot
  const X = w.challenge?.gun ?? w.weapons?.[car.slot] ?? GUNS.twin, gun = car.gun
  car.gap = Math.max(0, car.gap - DT)
  if (!X.continuous) reload(w, car, Boolean(I.fire))
  if (!I.fire || !(gun.n > 0) || car.load > 0 || car.gap > 0 || car.spin > 0) return
  release(w, car, X)
  car.gap = X.gap / (w.challenge && w.overdrive > 0 ? 1.35 : 1)
  car.still = 0
  if (X.continuous || --gun.n > 0) return
  w.ev.push(['empty', car])
  car.load = X.reload
}
/** Fill the clip: when it is empty, or part used and left alone for a moment. */
function reload(w, car, fire) {
  const X = GUNS.twin
  if (car.load > 0) {
    if ((car.load -= DT) > 0) return
    car.load = 0
  } else if (!(car.gun.n < X.shots) || fire || (car.still += DT) <= X.idle) return
  car.still = 0
  car.gun.n = X.shots
  w.ev.push(['loaded', car])
}

/** Open the gate q. */
function spring(w, q, by) {
  const T = GUNS.trap
  q.down = T.gate + 5
  by.hits++
  w.ev.push(['trap', q.x, q.y, by, q.kind])
  w.gate = T.gate
}

/** A shot on the gate. The two of one pull count once. */
function hitTrap(w, q, b) {
  if (b.pull && q.pull === b.pull) return
  q.pull = b.pull
  if (--q.left <= 0) {
    q.left = GUNS.open
    return spring(w, q, b.by)
  }
  w.ev.push(['dent', q.x, q.y, b.by, q.left])
}

function moveShots(w) {
  const { size } = GUNS.twin
  for (const b of w.shots) {
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t -= DT
    if (w.arena && room(w.arena, b.x, b.y) < 0) {
      w.ev.push(['ping', b.x, b.y])
      b.t = -1
      continue
    }
    const damage = b.weapon?.harm ?? GUNS.twin.harm
    if (w.challenge?.hit(w, b, damage) || counterHit(w, b, damage)) {
      b.t = -1
      continue
    }
    // What stands beside the road comes first.
    const trap = w.traps.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < GUNS.trap.size + (q.kind === 'gate' ? 24 : 0))
    if (trap) {
      hitTrap(w, trap, b)
      b.t = -1
      continue
    }
    for (const c of w.cars) {
      if (c === b.by || c.spin > 0 || c.height > 30) continue
      const dx = b.x - c.s.x, dy = b.y - c.s.y, u = Math.cos(c.s.h), n = Math.sin(c.s.h)
      if (Math.abs(dx * u + dy * n) > 27 + size || Math.abs(dy * u - dx * n) > 15 + size) continue
      harm(w, c, damage, b.by)
      b.t = -1
      break
    }
  }
  w.shots = w.shots.filter((b) => b.t > 0)
}

/** One car's gun and its wreck, for one step after it has moved. */
export function moveGun(w, car, I) {
  if (car.spin > 0) {
    car.spin = Math.max(0, car.spin - DT)
    car.turn = car.spin > 0 ? (1 - car.spin / car.spinFor) ** 0.7 * TAU * 2 : 0
    if (!car.spin) {
      Object.assign(car, { health: BODY.health, safe: GUNS.safe })
      if (w.crown) comeBack(w, car)
    }
  } else car.safe = Math.max(0, car.safe - DT)
  car.calm += DT
  if (car.time) return void (car.gun = null)
  if (!car.gun) giveGun(car)
  shoot(w, car, I)
}
/** Once a step for everything that flies or waits. */
export function moveArms(w) {
  w.gate = Math.max(0, w.gate - DT)
  for (const q of w.traps) if (q.down > 0) q.down -= DT
  moveShots(w)
  movePursuit(w, harm)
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
  const s = car.s, ai = car.ai, X = GUNS.twin
  // In a battle, the longer someone keeps the crown the harder the others come for it.
  const heat = heatOf(w, car)
  ai.rest = (ai.rest ?? 2 + roll(w) * 2) - (DT / w.level.rest) * (1 + heat * 1.6)
  if (!car.gun || car.air > 0 || car.load > 0) return I
  // The bot in first can defend itself without changing its steering.
  if (w.hunt?.target === car.id && w.hunt.foes.length) {
    I.slot = 0
    const q = w.hunt.fire[0] ?? w.hunt.foes[0]
    const lag = Math.hypot(q.x - s.x, q.y - s.y) / X.speed
    const aim = Math.atan2(q.y - s.y + ((q.vy ?? s.vy) - s.vy) * lag, q.x - s.x + ((q.vx ?? s.vx) - s.vx) * lag)
    ai.aim += wrap(aim - ai.aim) * DT * 9
    Object.assign(I, { ax: Math.cos(ai.aim), ay: Math.sin(ai.aim), fire: Math.abs(wrap(aim - ai.aim)) < .14 })
    return I
  }
  const range = X.speed * X.life * 0.85, far = (q) => Math.hypot(q.x - s.x, q.y - s.y), ahead = (k) => (k - s.k + N) % N
  if (ai.rest <= 0 && !ai.mark) {
    const things = w.traps.filter((q) => {
      if (q.down > 0 || far(q) > range) return false
      return ahead(q.k) > 6 && ahead(q.k) < 60
    })
    // Whoever was hit a moment ago has had enough.
    const foes = w.cars.filter((c) => c !== car && !(c.spin > 0) && !(c.safe > 0) && !c.time && c.calm > 1.5 * (1 - heat) && !hidden(w, c) && far(c.s) < range && far(c.s) > 90)
    const gate = things.find((q) => q.kind === 'gate'), pick = (list) => list[Math.floor(roll(w) * list.length)]
    const q = w.crown ? targetOf(w, car, foes) : gate && roll(w) < 0.85 ? gate : hunted(w, foes) ?? pick(foes)
    if (q) Object.assign(ai, { mark: q, left: q.ai ? 3 + Math.floor(roll(w) * 3) : q.kind === 'gate' ? q.left : 1, miss: (roll(w) - 0.5) * (q.ai ? 0.34 * w.level.miss : 0.1) * (1 + blind(w, car)) * (1 - heat * 0.5), until: w.t + 1.6 })
    else ai.rest = 0.4
    if (q && w.weapons) {
      // Pick once for the entire burst. Gates need separate trigger pulls, so use Twin.
      const distance = q.ai ? far(q.s) : 0
      const weapon = distance < 185 ? 'scatter' : distance > 410 ? 'harpoon' : 'vulcan'
      const slot = w.weapons.findIndex((gun) => gun.id === weapon)
      I.slot = q.ai && slot > 0 && slot < unlocked(w, car) ? slot : 0
    }
  }
  const m = ai.mark
  if (!m) return I
  const at = m.ai ? m.s : m, distance = far(at)
  const gun = w.weapons?.[I.slot ?? car.slot] ?? X, lag = distance / gun.speed
  if (w.t > ai.until || distance > range * 1.15 || m.down > 0 || m.spin > 0 || (m.ai && hidden(w, m)) || (w.arena && !clear(w.arena, s.x, s.y, m.s.x, m.s.y))) return (Object.assign(ai, { mark: null, rest: 0.8 + roll(w) }), I)
  const to = Math.atan2(at.y + ((m.ai ? m.s.vy : 0) - s.vy) * lag - s.y, at.x + ((m.ai ? m.s.vx : 0) - s.vx) * lag - s.x) + ai.miss
  ai.aim += wrap(to - ai.aim) * Math.min(1, DT * 8)
  I.ax = Math.cos(ai.aim)
  I.ay = Math.sin(ai.aim)
  if (Math.abs(wrap(to - ai.aim)) > 0.08 || car.gap > 0) return I
  I.fire = true
  // Budget bursts in Twin pulls. Heavy rounds spend two, rapid single rounds half.
  ai.left -= gun.id === 'harpoon' || gun.id === 'scatter' ? 2 : gun.id === 'vulcan' ? .5 : 1
  if (ai.left <= 0) Object.assign(ai, { mark: null, rest: 3 + roll(w) * 3 })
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
