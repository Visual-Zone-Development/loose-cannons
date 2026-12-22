// The three ways to use the right stick that replace the guns: a power shot that everyone sees
// coming (duel), traps beside the track to set off (traps), and a bomb thrown at a spot (lob). Each
// car holds one go at most, earned by a drift boost or an ammo sign. A shove works in all three.
import { FIGHT, assisted, chance, explode, fighting, hurt, knock, launch, shove } from './combat.js'
import { along, side } from './course.js'
import { DT, LIMIT, N, clamp, lerp, near, targets, wrap } from './sim.js'

export const TOOLS = {
  duel: { charge: 0.8, lock: 0.75, speed: 1300, life: 0.7, arm: 130, size: 14 },
  traps: { speed: 1250, life: 0.6, size: 46, back: 12, tyres: 6, tyreLife: 8, tyreSize: 31, oilLife: 9, oil: [74, 46], slick: 0.75, gate: 6 },
  lob: { nearest: 170, furthest: 640, flight: 0.8, blast: 95, shove: 260 },
  mercy: 15, // rivals look for someone else for this long after a car was hit
  shove: { reach: 80, wide: 1, force: 330, lunge: 80, again: 2 }
}
/** What the go is called on screen. */
export const TOOL_NAMES = { duel: 'Power shot', traps: 'Trap shot', lob: 'Lob' }

/** The spot a lob is thrown at: as far as the stick is pushed, or where the mouse points (I.far). */
function lobSpot(s, I) {
  const L = TOOLS.lob, m = Math.hypot(I.ax, I.ay), far = clamp(I.far ?? (s.aiming ? lerp(L.nearest, L.furthest, clamp((m - 0.3) / 0.65, 0, 1)) : 380), L.nearest, L.furthest)
  return { x: s.x + Math.cos(s.aim) * far, y: s.y + Math.sin(s.aim) * far }
}

/** Barge whoever is beside you the way you aim, or whoever is nearest if you aren't aiming. */
function barge(w, car) {
  const V = TOOLS.shove, s = car.s, others = w.cars.filter((c) => c !== car && fighting(c) && Math.hypot(c.s.x - s.x, c.s.y - s.y) < V.reach)
  const angle = (c) => Math.atan2(c.s.y - s.y, c.s.x - s.x)
  let a = s.aim
  if (!s.aiming && others.length) a = angle(others.reduce((p, c) => (Math.hypot(c.s.x - s.x, c.s.y - s.y) < Math.hypot(p.s.x - s.x, p.s.y - s.y) ? c : p)))
  car.shoveWait = V.again
  s.vx += Math.cos(a) * V.lunge
  s.vy += Math.sin(a) * V.lunge
  let hit = null
  for (const c of others) {
    if (Math.abs(wrap(angle(c) - a)) > V.wide || c.safe > 0) continue
    hit = c
    c.s.vx += Math.cos(a) * V.force
    c.s.vy += Math.sin(a) * V.force
    // It shakes a charge loose, which is the answer to someone lining you up from close by.
    if (c.charge > 0) Object.assign(c, { charge: 0, lock: false })
  }
  w.ev.push(['shove', car, hit, a])
}

/** One car's go and its shove, for one step. */
export function useTools(w, car, I) {
  const s = car.s, busy = car.block > 0 || !fighting(car), fresh = I.fire && !car.fireHeld
  car.fireHeld = Boolean(I.fire)
  car.shoveWait = Math.max(0, car.shoveWait - DT)
  car.slick = Math.max(0, car.slick - DT)
  car.spot = null
  if (car.id && !car.has && (car.ai.earn -= DT) <= 0) {
    car.has = true
    car.ai.earn = 5 + chance(w) * 5
  }
  if (I.extra && !car.extraHeld && car.shoveWait <= 0 && !busy) barge(w, car)
  car.extraHeld = Boolean(I.extra)
  if (fresh && !car.has && !busy) w.ev.push(['dry', car])
  if (busy || !car.has) {
    car.charge = 0
    car.lock = false
    return
  }
  if (w.mode === 'duel') {
    const D = TOOLS.duel
    // Letting go early keeps the shot; near the end it is on its way. The aim is live until it leaves.
    if (car.charge > 0 && !I.fire && !car.lock) car.charge = 0
    if (!(car.charge > 0) && !fresh) return
    if (!(car.charge > 0)) w.ev.push(['charge', car])
    car.charge += DT / D.charge
    if (!car.lock && car.charge >= D.lock) {
      car.lock = true
      w.ev.push(['lock', car])
    }
    if (car.charge < 1) return
    launch(w, car, 'power', assisted(w, car, D.speed, D.speed * D.life, true), D.speed, D.life, { arm: D.arm, size: D.size, speed: D.speed })
    // It keeps the speed of the car it left, so pointing at a car that drives along with you is enough.
    const b = w.shots.at(-1)
    b.vx += s.vx
    b.vy += s.vy
    Object.assign(car, { has: false, charge: 0, lock: false })
    w.ev.push(['shot', car, 'power'])
  } else if (w.mode === 'traps') {
    if (!fresh) return
    const T = TOOLS.traps
    launch(w, car, 'trap', nudge(w, s), T.speed, T.life)
    car.has = false
    w.ev.push(['shot', car, 'trap'])
  } else {
    car.spot = lobSpot(s, I)
    if (!fresh) return
    // Like the power shot it keeps the car's speed: point at a car, and it comes down where that car is going.
    const { flight } = TOOLS.lob
    w.bombs.push({ by: car, fx: s.x, fy: s.y, x: car.spot.x + s.vx * flight, y: car.spot.y + s.vy * flight, age: 0 })
    Object.assign(car, { has: false, spot: null })
    w.ev.push(['shot', car, 'lob'])
  }
}

/** Traps and signs don't move much, so a near miss is bent on to them. */
function nudge(w, s) {
  let best = 0.14, a = s.aim
  for (const q of [...w.traps, ...targets]) {
    const to = Math.atan2(q.y - s.y, q.x - s.x), d = Math.abs(wrap(to - s.aim))
    if (!(q.down > 0) && d < best && Math.hypot(q.x - s.x, q.y - s.y) < 750) {
      best = d
      a = to
    }
  }
  return a
}

function spring(w, trap, by) {
  const T = TOOLS.traps
  trap.down = trap.kind === 'gate' ? T.gate + 4 : T.back
  by.hits++
  w.ev.push(['trap', trap.x, trap.y, by, trap.kind])
  if (trap.kind === 'gate') w.gate = T.gate
  if (trap.kind === 'oil') {
    const [x, y, h] = side(trap.k, trap.s * 26)
    w.hazards.push({ kind: 'oil', x, y, h, fx: trap.x, fy: trap.y, age: 0, life: T.oilLife, by })
  }
  if (trap.kind === 'tyres')
    for (let i = 0; i < T.tyres; i++) {
      // Two loose rows across the road, with gaps a careful driver can find.
      const [x, y] = side(trap.k + (i % 2 ? 4 : -4) + Math.round((chance(w) - 0.5) * 5), trap.s * (72 - i * 29 + (chance(w) - 0.5) * 12))
      w.hazards.push({ kind: 'tyre', x, y, fx: trap.x, fy: trap.y, age: -i * 0.04, life: T.tyreLife, by })
    }
}

/** Everything these tools leave on the track, for one step. */
export function moveTools(w) {
  const T = TOOLS.traps, L = TOOLS.lob
  w.gate = Math.max(0, w.gate - DT)
  for (const q of w.traps) if (q.down > 0) q.down -= DT
  for (const b of w.shots) {
    if (b.kind !== 'trap') continue
    const q = w.traps.find((q) => !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < (q.kind === 'gate' ? T.size + 24 : T.size))
    if (!q) continue
    b.t = -1
    spring(w, q, b.by)
  }
  w.shots = w.shots.filter((b) => b.t > 0)

  for (const z of w.hazards) {
    z.age += DT
    if (z.age < 0.45) continue
    for (const c of w.cars) {
      if (!fighting(c) || c.safe > 0) continue
      const dx = c.s.x - z.x, dy = c.s.y - z.y
      if (z.kind === 'oil') {
        const f = dx * Math.cos(z.h) + dy * Math.sin(z.h), r = -dx * Math.sin(z.h) + dy * Math.cos(z.h)
        if ((f / T.oil[0]) ** 2 + (r / T.oil[1]) ** 2 > 1) continue
        if (!(c.slick > 0)) {
          c.s.yaw += (r > 0 ? 1 : -1) * 2.6
          w.ev.push(['slip', c])
        }
        c.slick = T.slick
      } else if (z.age < z.life && Math.hypot(dx, dy) < (c.block > 0 ? FIGHT.block.reach : T.tyreSize)) {
        const facing = Math.abs(wrap(Math.atan2(-dy, -dx) - c.s.aim)) < FIGHT.block.half
        if (c.block > 0 && facing) w.ev.push(['block', c, z.x, z.y, false])
        else if (Math.hypot(dx, dy) < T.tyreSize) {
          c.s.vx *= 0.5
          c.s.vy *= 0.5
          w.ev.push(['bump', 200, z.x, z.y, c])
          hurt(w, c, 1, z.by)
        } else continue
        z.age = Infinity
      }
    }
  }
  w.hazards = w.hazards.filter((z) => z.age < z.life)

  for (const b of w.bombs) {
    b.age += DT
    if (b.age < L.flight) continue
    w.blasts.push({ x: b.x, y: b.y, r: L.blast, t: 0.35, m: 0.35 })
    w.ev.push(['boom', b.x, b.y])
    for (const c of w.cars) {
      const d = Math.hypot(c.s.x - b.x, c.s.y - b.y)
      if (d > L.blast || c === b.by || c.safe > 0) continue
      shove(c, b.x, b.y, L.shove)
      // The bumper soaks up the blast, whichever way it faces.
      if (c.block > 0) w.ev.push(['block', c, (c.s.x + b.x) / 2, (c.s.y + b.y) / 2, false])
      else hurt(w, c, 1, b.by)
    }
    for (const q of targets) if (!(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < L.blast * 0.8) knock(w, q, b.by)
  }
  w.bombs = w.bombs.filter((b) => b.age < L.flight)
}

/** What a computer driver does with these tools, on top of the driving in I. */
export function tactics(w, car, I, { k, lead, pace }) {
  const s = car.s, ai = car.ai, ahead = (i) => (i - k + N) % N
  const far = (c) => Math.hypot(c.s.x - s.x, c.s.y - s.y), others = w.cars.filter((c) => c !== car && fighting(c) && c.safe <= 0)
  // Whoever is in front would otherwise take every shot.
  const game = others.filter((c) => c.calm > TOOLS.mercy || w.t < TOOLS.mercy)
  const pick = (list) => list[Math.floor(chance(w) * list.length)] ?? null
  const steer = (x, y, p = pace) => {
    const d = Math.atan2(y - s.y, x - s.x)
    I.mx = Math.cos(d) * p
    I.my = Math.sin(d) * p
  }
  const aim = (x, y, hurry = 7) => {
    ai.aim += wrap(Math.atan2(y - s.y, x - s.x) - ai.aim) * Math.min(1, DT * hurry)
    I.ax = Math.cos(ai.aim)
    I.ay = Math.sin(ai.aim)
    return Math.abs(wrap(Math.atan2(y - s.y, x - s.x) - ai.aim)) < 0.05
  }

  // Through open gates, about half the time.
  const [t] = along(w.cut, s.x, s.y), inside = near(s.x, s.y)[1] > LIMIT + 6
  if (w.gate > 1 && !ai.cut && !ai.passed && ahead(w.cut.ka) < 26) {
    ai.passed = true
    ai.cut = chance(w) < 0.5
  }
  if (ahead(w.cut.ka) > 40) ai.passed = false
  if (ai.cut && (t > w.cut.long - 120 || (!inside && !(w.gate > 0)))) ai.cut = false
  if (ai.cut) steer(w.cut.x + w.cut.ux * (Math.max(t, 0) + 190), w.cut.y + w.cut.uy * (Math.max(t, 0) + 190), 0.9)

  // Round what is lying on the road.
  for (const z of w.hazards) {
    const dx = z.x - s.x, dy = z.y - s.y, f = dx * Math.cos(s.h) + dy * Math.sin(s.h), r = -dx * Math.sin(s.h) + dy * Math.cos(s.h)
    if (z.by === car || f < 0 || f > 230 || Math.abs(r) > (z.kind === 'oil' ? 60 : 38)) continue
    z.seen ??= {}
    z.seen[car.id] ??= chance(w) < 0.6
    if (z.seen[car.id]) ai.lane = clamp(ai.lane - (Math.sign(r) || 1) * 230 * DT, -66, 66)
  }
  // Out from under a bomb.
  for (const b of w.bombs) {
    if (b.by === car || b.age < 0.25) continue
    const left = TOOLS.lob.flight - b.age, x = s.x + s.vx * left, y = s.y + s.vy * left
    if (Math.hypot(x - b.x, y - b.y) > TOOLS.lob.blast + 20) continue
    b.seen ??= {}
    b.seen[car.id] ??= chance(w)
    if (b.seen[car.id] < 0.4) {
      I.mx *= 0.45
      I.my *= 0.45
    } else if (b.seen[car.id] < 0.6 && left < 0.25) I.block = true
  }
  // Someone's charge line lies across this car: block it, swerve, or don't notice.
  for (const c of others) {
    if (!(c.charge > 0.3)) {
      if (ai.watch === c) ai.watch = null
      continue
    }
    const a = c.s.aim, to = Math.atan2(s.y - c.s.y, s.x - c.s.x)
    if (Math.abs(wrap(to - a)) > 0.14 || far(c) > 900) continue
    if (ai.watch !== c) {
      ai.watch = c
      ai.answer = chance(w)
    }
    if (ai.answer < 0.15) {
      aim(c.s.x, c.s.y, 12)
      const arrives = (1 - c.charge) * TOOLS.duel.charge + far(c) / TOOLS.duel.speed
      if (arrives < FIGHT.block.time * 0.7) I.block = true
      return I
    }
    if (ai.answer < 0.4 && c.lock) ai.lane = clamp(ai.lane + (ai.lane > 0 ? -1 : 1) * 230 * DT, -66, 66)
  }

  const close = others.find((c) => far(c) < TOOLS.shove.reach * 0.85)
  if (close && car.shoveWait <= 0 && chance(w) < 0.3 * DT) {
    I.extra = true
    ai.aim = Math.atan2(close.s.y - s.y, close.s.x - s.x)
    I.ax = Math.cos(ai.aim)
    I.ay = Math.sin(ai.aim)
    return I
  }

  ai.wait -= DT
  if (!car.has || ai.wait > 0) return I
  const rest = () => (ai.wait = 2.5 + chance(w) * 3.5)
  if (w.mode === 'duel') {
    if (!ai.plan || !fighting(ai.plan) || far(ai.plan) > 760) {
      if (car.charge > 0) return (rest(), (ai.plan = null), I)
      ai.plan = pick(game.filter((c) => far(c) > 230 && far(c) < 620))
      ai.miss = (chance(w) - 0.5) * 0.24
      return I
    }
    const c = ai.plan, lag = far(c) / TOOLS.duel.speed
    const x = c.s.x + (c.s.vx - s.vx) * lag, y = c.s.y + (c.s.vy - s.vy) * lag, d = Math.atan2(y - s.y, x - s.x) + ai.miss
    const ready = aim(s.x + Math.cos(d) * 300, s.y + Math.sin(d) * 300, 6)
    I.fire = car.charge > 0 || ready
    if (car.charge > 1 - DT * 2) {
      ai.plan = null
      rest()
    }
  } else if (w.mode === 'traps') {
    const wanted = (q) => {
      if (q.down > 0 || Math.hypot(q.x - s.x, q.y - s.y) > 560) return false
      if (q.kind === 'gate') return ahead(q.k) > 10 && ahead(q.k) < 48
      if (q.kind) return ahead(q.k) > N - 40 && others.some((c) => (q.k - (c.s.k ?? 0) + N) % N < 45)
      return q.perk === 'speed' && lead < 0
    }
    if (!ai.plan || !wanted(ai.plan)) ai.plan = [...w.traps, ...targets].find(wanted) ?? null
    if (ai.plan && aim(ai.plan.x, ai.plan.y, 9)) {
      I.fire = !car.fireHeld
      ai.plan = null
      rest()
    }
  } else {
    const reach = game.filter((c) => far(c) > 200 && far(c) < 560), c = reach.includes(ai.plan) ? ai.plan : (ai.plan = pick(reach))
    if (!c) return I
    const lag = TOOLS.lob.flight, x = c.s.x + (c.s.vx - s.vx) * lag, y = c.s.y + (c.s.vy - s.vy) * lag
    ai.off ??= [(chance(w) - 0.5) * 150, (chance(w) - 0.5) * 150]
    const ready = aim(x + ai.off[0], y + ai.off[1], 9)
    I.far = Math.hypot(x + ai.off[0] - s.x, y + ai.off[1] - s.y)
    if (ready && I.far < TOOLS.lob.furthest) {
      I.fire = !car.fireHeld
      ai.off = ai.plan = null
      rest()
    }
  }
  return I
}
