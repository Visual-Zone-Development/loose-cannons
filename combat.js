// The fighting rules: shields, blocking, the blaster, the four extra weapons, crates, the signs you
// shoot for perks, and the rival drivers.
// It wraps the driving in sim.js without changing it: every car is still moved by step(). Nothing
// here draws or reads a controller, and all chance comes from the world's own seed.
import { CUT_HALF, along, course, side } from './course.js'
import { GUNS, moveArms, moveGun, railCut } from './guns.js'
import { locateOn, railWay, wayAt } from './ways.js'
import { moveStorm } from './storm.js'
import { moveEvent } from './events.js'
import { hourHere } from './storm.js'
import { arenaHere } from './arenas.js'
import { battler, hold, moveCrown, setBattle } from './battle.js'
import { afterStep, beforeStep, isRace, lineUp, moveRace, placeCar, racer } from './race.js'
import { moveTools, tactics, useTools } from './tools.js'
import { DT, H, KART, LIMIT, N, PRESETS, S, START, TAU, TUNING, W, at, clamp, dirAt, lerp, near, newSim, noIn, setDetour, setLocate, step, targets, wrap } from './sim.js'

/** Every number worth tuning in a fight. Distances in world units (a car is 54 long), times in seconds. */
export const FIGHT = {
  shields: 3, // with Guns; the other modes have one at most, picked up off the road
  pickup: { radius: 42, back: 16, tempts: 0.2 },
  regenAfter: 5, regenEvery: 4, // shields come back once nothing has hit you for a while
  grace: 0.35, // after losing a shield, so one burst can't strip them all at once
  spin: 1, safe: 2, startSafe: 2.5, // spun out, then untouchable
  hitRadius: 27, // for blasts and mines
  body: [29, 17], // for shots: half the car's length and width, and a little over
  block: { time: 0.45, perfect: 0.18, again: 2, half: 0.85, reach: 62, scatterFrom: 110 },
  signs: { size: 30, back: 6, boost: 1, slide: 0.9 },
  dodge: { notice: 430, swerve: 0.55, block: 0.3, across: 62 },
  blaster: { clip: 6, gap: 0.24, reload: 1.1, topUpAfter: 2.5, rechargeAfter: 0.5, rechargeEvery: 0.35, perBoost: 2, speed: 1150, life: 0.8 },
  scatter: { shots: 4, gap: 0.6, pellets: 6, spread: 0.24, speed: 1050, life: 0.27, heavy: 4 },
  rocket: { shots: 3, gap: 0.8, speed: 520, topSpeed: 860, accel: 700, life: 1.5, blast: 95, shove: 300 },
  bouncer: { shots: 5, gap: 0.35, speed: 820, life: 2.2 },
  mine: { shots: 3, gap: 0.5, toss: 210, flight: 0.35, arm: 0.7, life: 25, trigger: 36, blast: 70, shove: 220, most: 10 },
  // On a straight the car keeps gaining, and more so in the air behind another car. It is all gone by the next bend.
  rush: { top: 0.34, accel: 0.6, build: 0.8, fade: 0.35, straight: 0.45, turning: 0.9, boosted: 0.1 },
  tow: { top: 0.14, near: 60, far: 340, wide: 40, build: 0.45, fade: 0.9 },
  chase: { far: 90, top: 0.22 }, // rivals who have dropped behind drive faster, so there is always someone to fight
  bump: { radius: 25, bounce: 0.35 },
  crate: { radius: 40, back: 6 }
}
/** The weapons that come from crates, in the order the d-pad steps through them. */
export const EXTRAS = { scatter: 'Scatter', rocket: 'Rocket', bouncer: 'Bouncer', mine: 'Mines' }
/** What the right stick is for: the three new ideas, and the guns they are measured against. */
export const MODES = { duel: 'Duel', traps: 'Traps', lob: 'Lob', guns: 'Guns' }
/** How the blaster gets its shots back. */
export const RELOADS = { reload: 'Reloads when empty', recharge: 'Slow recharge', drift: 'Drift to refill' }

/** How far off a shot may be and still be bent to a car, or to a sign. */
export const AIMS = { off: { label: 'Off', car: 0, sign: 0.06 }, light: { label: 'Light', car: 0.05, sign: 0.08 }, full: { label: 'Full', car: 0.14, sign: 0.14 } }
/** What shooting a sign gives. */
export const PERKS = { speed: 'Speed', shield: 'Shield back', ammo: 'Blaster full' }
/** The most shields a car can hold. */
export const most = (w) => (w.mode === 'guns' ? FIGHT.shields : 1)
function newCar(id, k = START, off = 0) {
  const s = newSim()
  if (id) {
    const [x, y, h] = side(k, off)
    Object.assign(s, { x, y, h, px: x, py: y, ph: h, aim: h })
  }
  return {
    id, s,
    shield: FIGHT.shields, calm: 0, grace: 0, spin: 0, turn: 0, safe: FIGHT.startSafe,
    ammo: FIGHT.blaster.clip, gap: 0, reload: 0, rest: 0,
    extra: null, extraGap: 0,
    block: 0, blockWait: 0, blockHeld: false,
    // For tools.js: the one shot in hand, how far it is charged, and whether it is past calling off.
    has: true, charge: 0, lock: false, fireHeld: false, spot: null, shoveWait: 0, slick: 0,
    rush: 0, tow: 0, // how far the straight, and the air behind another car, have built up: 0 to 1
    hits: 0, outs: 0,
    ai: { earn: 6 + id * 2, plan: null, cut: false, lane: off, skill: [1, 0.97, 0.95, 0.92][id] ?? 0.95, burst: 0, wait: 2.5 + id * 0.7, aim: s.h, miss: 0, dodge: 0, side: 0, guard: null, sign: null }
  }
}
const GRID = [null, [START + 9, -46], [START + 9, 46], [START + 18, 0]]

/** On a race track there is no fighting, whatever the mode asked for: see race.js. rivals: how many computer cars, 0 to 3. reload: a key of RELOADS. rush: gain speed on straights. */
export function newWorld({ mode = 'guns', rivals = 0, reload = 'reload', aim = 'off', rush = false, round = 2, guns = false, storm = false, event = null, level = 'easy', stage = null, hour = null, seed = 7, parts = [] } = {}) {
  if (isRace()) mode = 'race'
  const { crates, shields, traps, cut, ways = [] } = course()
  const w = { t: 0, guns: mode === 'race' && guns, mode, reload, aim, rush, seed, ways, cut, gate: 0, traps: traps.map((q) => ({ ...q, down: 0, left: GUNS.open })), hazards: [], bombs: [], volley: 0, cars: [newCar(0)], shots: [], mines: [], blasts: [], crates: (mode === 'guns' || mode === 'race' ? crates : []).map(([k, off]) => ({ k, off, x: side(k, off)[0], y: side(k, off)[1], down: 0 })), pickups: (mode === 'guns' ? [] : shields).map(([k, off]) => ({ k, off, x: side(k, off)[0], y: side(k, off)[1], down: 0 })), ev: [] }
  for (const t of targets) t.down = 0
  if (mode !== 'guns') w.cars[0].shield = 0
  placeSigns(w)
  setLocate(null)
  setRivals(w, rivals)
  if (mode === 'race') {
    // What each car has on, by its number.
    w.cars.forEach((c, i) => (c.parts = (guns && parts[i]) || {}))
    w.hour = hour ?? hourHere()
    lineUp(w, round, guns, storm, event, level, stage)
    if (arenaHere()) setBattle(w)
    setLocate(locateOn)
    setDetour((s, d) => {
      // In an arena the walls are battle.js's own.
      if (w.crown || s.on || wayAt(w.ways, s, 14)) return true
      if (!guns || !cut) return false
      const [t, off] = along(cut, s.x, s.y)
      return t > 0 && t < cut.long && Math.abs(off) < CUT_HALF + 12 && (w.gate > 0 || d > LIMIT + 4)
    })
    return w
  }
  // The way through the gates: open to all for a while, and to whoever is already inside when they close.
  setDetour((s, d) => {
    const [t, off] = along(cut, s.x, s.y)
    return t > 0 && t < cut.long && Math.abs(off) < CUT_HALF + 12 && (w.gate > 0 || d > LIMIT + 4)
  })
  return w
}
/** The signs share sim.js's targets: each gets a perk here, and some slide along the barrier. */
function placeSigns({ t, mode, guns }) {
  targets.forEach((q, i) => {
    const { x, y, h, perk, far } = course().signs[i], d = Math.sin(t * FIGHT.signs.slide + i) * far
    // Where shields lie on the road, the signs that gave them give speed.
    q.perk = mode !== 'guns' && !guns && perk === 'shield' ? 'speed' : perk
    q.x = x + Math.cos(h) * d
    q.y = y + Math.sin(h) * d
  })
}
export function setRivals(w, n) {
  w.cars.length = Math.min(w.cars.length, n + 1)
  // One that joins mid-drive starts a little way ahead of the player.
  while (w.cars.length <= n) {
    const id = w.cars.length, [k, off] = GRID[id], me = w.cars[0].s
    const car = newCar(id, w.t ? (me.k ?? START) + 20 + id * 12 : k, off)
    car.shield = w.mode === 'guns' ? FIGHT.shields : 0
    w.cars.push(car)
    if (w.race) placeCar(car)
  }
}
/** Hand over a full load of an extra weapon. */
export const giveExtra = (car, kind) => (car.extra = { kind, n: FIGHT[kind].shots })
export function cycleExtra(car, dir = 1) {
  const all = Object.keys(EXTRAS), i = car.extra ? all.indexOf(car.extra.kind) : dir > 0 ? -1 : 0
  giveExtra(car, all[(i + dir + all.length) % all.length])
}

export const chance = (w) => (w.seed = (w.seed * 16807) % 2147483647) / 2147483647
export const fighting = (c) => c.spin <= 0

/** n shields' worth of harm. The last shield always soaks up the whole hit. */
export function hurt(w, car, n, by, volley = 0) {
  if (car.spin > 0 || car.safe > 0) return false
  if (car.grace > 0 && !(volley && car.volley === volley)) return false
  car.calm = 0
  car.charge = 0
  car.lock = false
  car.volley = volley
  if (by && by !== car) by.hits++
  if (car.shield > 0) {
    car.shield = Math.max(0, car.shield - n)
    car.grace = FIGHT.grace
    w.ev.push(['hurt', car, by])
  } else {
    car.spin = FIGHT.spin
    car.outs++
    w.ev.push(['out', car, by])
  }
  return true
}

export function shove(car, x, y, force) {
  const dx = car.s.x - x, dy = car.s.y - y, d = Math.hypot(dx, dy) || 1
  car.s.vx += (dx / d) * force
  car.s.vy += (dy / d) * force
}
/** direct: the car it went off against, which takes both shields' worth. */
export function explode(w, x, y, { blast, shove: force }, by, direct) {
  w.blasts.push({ x, y, r: blast, t: 0.35, m: 0.35 })
  w.ev.push(['boom', x, y])
  for (const c of w.cars) {
    const d = Math.hypot(c.s.x - x, c.s.y - y)
    if (c !== direct && d > blast + FIGHT.hitRadius * 0.6) continue
    if (c.safe <= 0) shove(c, x, y, force)
    if (c !== by || direct === c) hurt(w, c, c === direct ? 2 : 1, by)
  }
  for (const q of targets) if (!(q.down > 0) && Math.hypot(q.x - x, q.y - y) < blast + 20) knock(w, q, by)
}
export function knock(w, q, by) {
  q.down = FIGHT.signs.back
  w.ev.push(['hit', q.x, q.y, by])
  if (!by) return
  by.hits++
  if (q.perk === 'speed') Object.assign(by.s, { boost: FIGHT.signs.boost, boostN: 2 })
  if (q.perk === 'shield' && fighting(by)) by.shield = Math.min(most(w), by.shield + 1)
  if (q.perk === 'ammo') Object.assign(by, { ammo: FIGHT.blaster.clip, reload: 0, has: true })
  w.ev.push(['perk', by, q.perk])
}

/** Bend a shot slightly towards what it nearly points at, meeting a moving car where it will be. How much is the player's Aim help; rivals always get a light touch. carried: the shot also has the car's own speed. */
export function assisted(w, car, speed, range, carried = false) {
  const s = car.s, ox = carried ? s.vx : 0, oy = carried ? s.vy : 0
  const help = AIMS[car.id ? 'light' : w.aim]
  let best = 1, a = s.aim
  const look = (x, y, limit) => {
    const r = Math.hypot(x - s.x, y - s.y), to = Math.atan2(y - s.y, x - s.x), d = Math.abs(wrap(to - s.aim))
    if (r < range && d < limit && d < best) {
      best = d
      a = to
    }
  }
  const lead = (x, y, vx, vy, limit) => {
    const t = Math.hypot(x - s.x, y - s.y) / speed
    look(x + (vx - ox) * t, y + (vy - oy) * t, limit)
  }
  for (const q of targets) if (!(q.down > 0)) lead(q.x, q.y, 0, 0, help.sign)
  for (const c of w.cars)
    if (c !== car && fighting(c)) lead(c.s.x, c.s.y, c.s.vx, c.s.vy, help.car)
  return a
}
export const launch = (w, car, kind, a, speed, life, more) => w.shots.push({ kind, by: car, x: car.s.x + Math.cos(a) * 30, y: car.s.y + Math.sin(a) * 30, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, a, t: life, life, ...more })

function blaster(w, car, fire) {
  const B = FIGHT.blaster
  car.gap -= DT
  car.rest += DT
  if (car.reload > 0) {
    car.reload -= DT
    if (car.reload <= 0) {
      car.reload = 0
      car.ammo = B.clip
      w.ev.push(['loaded', car])
    }
  } else if (fire && car.gap <= 0) {
    if (car.ammo > 0) {
      launch(w, car, 'blaster', assisted(w, car, B.speed, B.speed * B.life), B.speed, B.life)
      car.gap = B.gap
      car.rest = 0
      car.ammo--
      w.ev.push(['shot', car, 'blaster'])
    } else {
      // Empty and still pulling: a click, not a shot (only where it doesn't reload by itself).
      car.gap = B.gap * 2
      car.rest = 0
      w.ev.push(['dry', car])
    }
  }
  if (w.reload === 'reload' && car.reload <= 0 && (car.ammo === 0 || (car.ammo < B.clip && car.rest > B.topUpAfter))) car.reload = B.reload
  if (w.reload !== 'reload') car.reload = 0
  if (w.reload === 'recharge' && car.ammo < B.clip && car.rest > B.rechargeAfter + B.rechargeEvery) {
    car.ammo++
    car.rest = B.rechargeAfter
  }
}

function extra(w, car, fire) {
  car.extraGap -= DT
  if (!fire || !car.extra || car.extraGap > 0) return
  const { kind } = car.extra, X = FIGHT[kind], s = car.s
  if (kind === 'scatter') {
    const a = assisted(w, car, X.speed, X.speed * X.life), v = ++w.volley
    for (let i = 0; i < X.pellets; i++) launch(w, car, kind, a + lerp(-X.spread, X.spread, i / (X.pellets - 1)), X.speed, X.life, { volley: v })
  } else if (kind === 'rocket') launch(w, car, kind, assisted(w, car, 700, 700), X.speed, X.life)
  else if (kind === 'bouncer') launch(w, car, kind, s.aim, X.speed, X.life)
  else {
    const a = s.aiming ? s.aim : s.h + Math.PI, r = s.aiming ? X.toss : 50
    let x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r
    const [k, d] = near(x, y), lim = LIMIT - 24
    if (d > lim) {
      x = S[k][0] + ((x - S[k][0]) / d) * lim
      y = S[k][1] + ((y - S[k][1]) / d) * lim
    }
    w.mines.push({ x, y, fx: s.x, fy: s.y, by: car, age: 0 })
    if (w.mines.length > X.most) w.mines.shift()
  }
  w.ev.push(['shot', car, kind])
  car.extraGap = X.gap
  if (--car.extra.n <= 0) car.extra = null
}

/** A press swings the bumper out towards where the car aims, for a moment; then it has to recharge. */
function guard(w, car, press) {
  const G = FIGHT.block, fresh = press && !car.blockHeld
  car.blockHeld = press
  if (car.block > 0) {
    car.block = fighting(car) ? car.block - DT : 0
    if (car.block <= 0) Object.assign(car, { block: 0, blockWait: G.again })
  } else if (car.blockWait > 0) car.blockWait = Math.max(0, car.blockWait - DT)
  else if (fresh && fighting(car)) {
    car.block = G.time
    w.ev.push(['guard', car])
  }
}
/** Does the bumper of car c meet shot b? Scatter fired from close up gets through. */
function meets(c, b) {
  const G = FIGHT.block
  if (!(c.block > 0) || (b.kind === 'scatter' && (b.life - b.t) * FIGHT.scatter.speed < G.scatterFrom)) return false
  const dx = b.x - c.s.x, dy = b.y - c.s.y
  return Math.hypot(dx, dy) < G.reach && dx * b.vx + dy * b.vy < 0 && Math.abs(wrap(Math.atan2(dy, dx) - c.s.aim)) < G.half
}
/** Stopped; or, when the bumper has only just swung out, sent back to whoever fired it. */
function parry(w, c, b) {
  const G = FIGHT.block, perfect = c.block > G.time - G.perfect, foe = b.by
  w.ev.push(['block', c, b.x, b.y, perfect])
  if (!perfect) return (b.t = -1)
  const v = Math.hypot(b.vx, b.vy), t = Math.hypot(foe.s.x - b.x, foe.s.y - b.y) / v
  b.a = Math.atan2(foe.s.y + foe.s.vy * t - b.y, foe.s.x + foe.s.vx * t - b.x)
  Object.assign(b, { by: c, vx: Math.cos(b.a) * v, vy: Math.sin(b.a) * v, t: b.life, seen: null, arm: 0, volley: b.volley ? -b.volley : 0 })
}
/** Whether a point is on the car itself, seen from its own front and side. */
function touches(s, x, y, more = 0) {
  const dx = x - s.x, dy = y - s.y, c = Math.cos(s.h), n = Math.sin(s.h)
  return Math.abs(dx * c + dy * n) < FIGHT.body[0] + more && Math.abs(dy * c - dx * n) < FIGHT.body[1] + more
}

function moveShots(w) {
  for (const b of w.shots) {
    if (b.kind === 'rocket') {
      const v = Math.min(FIGHT.rocket.topSpeed, Math.hypot(b.vx, b.vy) + FIGHT.rocket.accel * DT)
      b.vx = Math.cos(b.a) * v
      b.vy = Math.sin(b.a) * v
    }
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t -= DT
    if (b.kind === 'bouncer') {
      const [k, d] = near(b.x, b.y), lim = LIMIT - 9
      if (d > lim) {
        const nx = (b.x - S[k][0]) / d, ny = (b.y - S[k][1]) / d, vn = b.vx * nx + b.vy * ny
        b.x = S[k][0] + nx * lim
        b.y = S[k][1] + ny * lim
        if (vn > 0) {
          b.vx -= 2 * vn * nx
          b.vy -= 2 * vn * ny
          w.ev.push(['ping', b.x, b.y])
        }
      }
    }
    for (const c of w.cars) {
      if (c === b.by || !(b.t > 0) || c.spin > 0 || b.kind === 'trap') continue
      // A power shot passes over anyone close beside whoever fired it.
      if (b.arm && (b.life - b.t) * b.speed < b.arm) continue
      if (meets(c, b)) {
        parry(w, c, b)
        continue
      }
      if (!touches(c.s, b.x, b.y, b.size)) continue
      b.t = -1
      if (b.kind === 'rocket') explode(w, b.x, b.y, FIGHT.rocket, b.by, c)
      else if (b.kind === 'scatter') {
        // The first pellet takes a shield, and a second goes only if most of the blast lands.
        const landed = (c.pellets?.v === b.volley ? c.pellets.n : 0) + 1
        c.pellets = { v: b.volley, n: landed }
        if (landed === 1) hurt(w, c, 1, b.by, b.volley)
        else if (landed === FIGHT.scatter.heavy && c.shield > 0 && c.volley === b.volley) hurt(w, c, 1, null, b.volley)
      } else hurt(w, c, b.harm ?? 1, b.by)
    }
    for (const q of targets)
      if (b.t > 0 && !(q.down > 0) && Math.hypot(q.x - b.x, q.y - b.y) < FIGHT.signs.size) {
        b.t = -1
        if (b.kind === 'rocket') explode(w, b.x, b.y, FIGHT.rocket, b.by)
        else knock(w, q, b.by)
      }
    if (b.kind === 'rocket' && b.t <= 0 && b.t > -1) explode(w, b.x, b.y, FIGHT.rocket, b.by)
  }
  w.shots = w.shots.filter((b) => b.t > 0)
}

function moveMines(w) {
  const M = FIGHT.mine
  for (const m of w.mines) {
    m.age += DT
    if (m.age < M.arm) continue
    const c = w.cars.find((q) => q.spin <= 0 && q.safe <= 0 && Math.hypot(q.s.x - m.x, q.s.y - m.y) < M.trigger)
    if (!c) continue
    m.age = Infinity
    explode(w, m.x, m.y, M, m.by, c)
  }
  w.mines = w.mines.filter((m) => m.age < M.life)
}

/** Cars push each other apart, and share the speed they meet with. */
function bump(w) {
  const { radius, bounce } = FIGHT.bump
  for (let i = 0; i < w.cars.length; i++)
    for (let j = i + 1; j < w.cars.length; j++) {
      // One in the air flies over the other.
      if (Math.abs((w.cars[i].height ?? 0) - (w.cars[j].height ?? 0)) > 24) continue
      const a = w.cars[i].s, b = w.cars[j].s, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
      if (d >= radius * 2) continue
      const nx = dx / d, ny = dy / d, push = (radius * 2 - d) / 2
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
      const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      if (v <= 0) continue
      const q = (v * (1 + bounce)) / 2
      a.vx -= nx * q
      a.vy -= ny * q
      b.vx += nx * q
      b.vy += ny * q
      if (v > 90) w.ev.push(['bump', v, (a.x + b.x) / 2, (a.y + b.y) / 2, w.cars[i], w.cars[j]])
    }
}

/** What a computer driver does this step: follow the road in its own lane, and take shots in bursts. */
export function rival(w, car) {
  const s = car.s, ai = car.ai, I = noIn(), k = s.k ?? near(s.x, s.y)[0], v = Math.hypot(s.vx, s.vy)
  // Keep to a lane of its own, wandering a little; go for a crate when empty-handed, and round a mine.
  let lane = [0, -46, 46, 4][car.id] + Math.sin(w.t * 0.23 + car.id * 2.1) * 18
  const ahead = (i) => (i - k + N) % N
  // A shield tempts a rival now and then. Otherwise it drives round, so most are left for the player and most
  // rivals are open to a hit.
  for (const c of w.pickups) {
    if (car.shield || c.down > 0 || ahead(c.k) >= 34) continue
    c.seen ??= {}
    c.seen[car.id] ??= chance(w) < FIGHT.pickup.tempts
    if (c.seen[car.id]) lane = c.off
    else if (lane * c.off > 0) lane = -Math.sign(c.off) * 12
  }
  if (!car.extra) for (const c of w.crates) if (!(c.down > 0) && ahead(c.k) < 30) lane = c.off
  for (const m of w.mines) {
    const [mk] = near(m.x, m.y)
    if (ahead(mk) > 24) continue
    const h = dirAt(mk), off = -(m.x - at(mk)[0]) * Math.sin(h) + (m.y - at(mk)[1]) * Math.cos(h)
    if (Math.abs(off - ai.lane) < 48) lane = off > 0 ? off - 62 : off + 62
  }
  ai.lane += clamp(lane - ai.lane, -70 * DT, 70 * DT)
  // See a shot coming: swerve, block it, or miss it, decided once a shot.
  for (const b of w.shots) {
    // (A power shot was there to see while it charged, so it gets no second chance here.)
    if (b.by === car || b.kind === 'trap' || b.kind === 'power' || b.seen?.[car.id]) continue
    const dx = s.x - b.x, dy = s.y - b.y, r = Math.hypot(dx, dy), bv = Math.hypot(b.vx, b.vy)
    if (r > FIGHT.dodge.notice || (dx * b.vx + dy * b.vy) / (r * bv) < 0.9) continue
    b.seen = { ...b.seen, [car.id]: true }
    const roll = chance(w)
    if (roll < FIGHT.dodge.block && car.blockWait <= 0) {
      ai.guard = b
      ai.early = 0.05 + chance(w) * 0.27 // some of these are good enough to send it back
    }
    else if (roll < FIGHT.dodge.block + FIGHT.dodge.swerve) {
      // Out of its path: to whichever side of its line the car already is.
      const across = b.vx * dy - b.vy * dx, along = b.vx * Math.cos(s.h) + b.vy * Math.sin(s.h)
      ai.side = Math.sign(across * (along || 1)) || 1
      ai.dodge = 0.5
    }
  }
  ai.dodge -= DT
  if (ai.dodge > 0) ai.lane = clamp(ai.lane + ai.side * 260 * DT, -FIGHT.dodge.across, FIGHT.dodge.across)
  const [x, y] = side(k + 13 + Math.round(v * 0.013), ai.lane), d = Math.atan2(y - s.y, x - s.x)
  const bend = Math.abs(wrap(dirAt(k + 34) - dirAt(k + 4)))
  let pace = clamp(1.06 - bend * 0.36, 0.45, 1) * ai.skill
  // Far ahead of the player it eases off, so there is always someone to fight.
  const me = w.cars[0].s, lead = ((k - (me.k ?? START) + N * 1.5) % N) - N / 2
  if (car.id && lead > 45) pace *= 0.8
  // Hang back from a car just ahead, so they string out instead of driving in a clump.
  const room = w.mode === 'guns' ? 190 : 280
  for (const c of w.cars) {
    if (c === car || !car.id || (!c.id && w.mode === 'guns')) continue
    const dx = c.s.x - s.x, dy = c.s.y - s.y, fwd = dx * Math.cos(s.h) + dy * Math.sin(s.h)
    if (fwd > 0 && Math.hypot(dx, dy) < room) pace *= 0.86
  }
  I.mx = Math.cos(d) * pace
  I.my = Math.sin(d) * pace
  if (w.mode !== 'guns') return tactics(w, car, I, { k, lead, pace })

  if (ai.guard) {
    const b = ai.guard, r = Math.hypot(b.x - s.x, b.y - s.y)
    if (!(b.t > 0) || b.by === car || r > FIGHT.dodge.notice * 1.3) ai.guard = null
    else {
      ai.aim = Math.atan2(b.y - s.y, b.x - s.x)
      I.ax = Math.cos(ai.aim)
      I.ay = Math.sin(ai.aim)
      I.block = r < FIGHT.block.reach + Math.hypot(b.vx, b.vy) * ai.early
      return I
    }
  }

  let foe = null, range = 470
  for (const c of w.cars) {
    const r = Math.hypot(c.s.x - s.x, c.s.y - s.y)
    if (c !== car && fighting(c) && c.safe <= 0 && r < range) {
      range = r
      foe = c
    }
  }
  // A sign worth having goes first: a shield when hurt, shots when low, speed when behind.
  if (ai.wait <= 0 && ai.burst <= 0) {
    const wants = { shield: car.shield < FIGHT.shields, ammo: car.ammo <= 2, speed: lead < 0 }
    ai.sign = chance(w) < 0.5 ? targets.find((q) => !(q.down > 0) && wants[q.perk] && Math.hypot(q.x - s.x, q.y - s.y) < 420) : null
  }
  const sign = ai.sign && !(ai.sign.down > 0) && Math.hypot(ai.sign.x - s.x, ai.sign.y - s.y) < 520 ? ai.sign : null
  if (!foe && !sign) return I
  const t = range / 1000
  const to = sign ? Math.atan2(sign.y - s.y, sign.x - s.x) + ai.miss * 0.3 : Math.atan2(foe.s.y + foe.s.vy * t - s.y, foe.s.x + foe.s.vx * t - s.x) + ai.miss
  ai.aim += wrap(to - ai.aim) * Math.min(1, DT * 7)
  I.ax = Math.cos(ai.aim)
  I.ay = Math.sin(ai.aim)
  ai.wait -= DT
  if (ai.wait <= 0) {
    // A burst of two or three with a wobble, or one go with whatever came out of a crate.
    if (ai.burst <= 0) {
      ai.burst = 0.3 + chance(w) * 0.45
      ai.miss = (chance(w) - 0.5) * 0.6
      ai.special = Boolean(car.extra) && chance(w) < 0.5
    }
    ai.burst -= DT
    if (ai.special) I.extra = true
    else I.fire = true
    if (ai.burst <= 0 || (ai.special && car.extraGap > 0)) {
      ai.burst = 0
      ai.wait = 1.6 + chance(w) * 2
    }
  }
  return I
}

/** Whether car follows close enough behind another to be pulled along. */
function towed(w, { s }) {
  const T = FIGHT.tow, c = Math.cos(s.h), n = Math.sin(s.h)
  return w.cars.some((q) => {
    const dx = q.s.x - s.x, dy = q.s.y - s.y, f = dx * c + dy * n
    return q.s !== s && f > T.near && f < T.far && Math.abs(dy * c - dx * n) < T.wide && q.s.vx * c + q.s.vy * n > 300
  })
}
/** The handling C with what the straight, the tow and the chase add to its speed. Turning and grip stay as tuned. */
function quicker(w, car, J, C, style) {
  const R = FIGHT.rush, T = FIGHT.tow, { s } = car, v = Math.hypot(s.vx, s.vy), yaw = Math.abs(s.yaw)
  const flat = fighting(car) && !s.drift && !s.grass && (style === 'go' ? Math.hypot(J.mx, J.my) : J.thr) > 0.85 && yaw < R.turning && !(car.slick > 0)
  if (!flat) car.rush = Math.max(0, car.rush - DT / R.fade)
  else if (yaw < R.straight && v > C.top * 0.85) car.rush = Math.min(1, car.rush + DT / R.build)
  car.tow = flat && v > 300 && towed(w, car) ? Math.min(1, car.tow + DT / T.build) : Math.max(0, car.tow - DT / T.fade)
  let more = s.boost > 0 ? car.rush * R.boosted : car.rush * R.top + car.tow * T.top
  if (car.id) {
    const behind = (((w.cars[0].s.k ?? START) - (s.k ?? START) + N * 1.5) % N) - N / 2
    more += clamp(behind / FIGHT.chase.far, 0, 1) * FIGHT.chase.top
  }
  return more > 0 ? { ...C, top: C.top * (1 + more), accel: C.accel * (1 + car.rush * R.accel) } : C
}

/** On oil the car keeps going the way it was going, and barely turns. */
const SLICK = (C) => ({ grip: C.grip * 0.1, driftGrip: C.driftGrip * 0.25, turn: C.turn * 0.45 })
/** The shortcut's own rails, which the road's barrier knows nothing about. */
function keepInCut(w, s) {
  if (near(s.x, s.y)[1] < LIMIT - 4) return
  const { cut } = w, [t, off] = along(cut, s.x, s.y), lim = CUT_HALF - TUNING.radius
  if (t < 0 || t > cut.long || Math.abs(off) <= lim) return
  const q = Math.sign(off), nx = -cut.uy * q, ny = cut.ux * q, over = Math.abs(off) - lim, vn = s.vx * nx + s.vy * ny
  s.x -= nx * over
  s.y -= ny * over
  if (vn <= 0) return
  const hard = vn > 70
  s.vx = (s.vx - vn * nx) * (hard ? TUNING.wallScrape : 1) - nx * vn * (hard ? TUNING.bounce : 0)
  s.vy = (s.vy - vn * ny) * (hard ? TUNING.wallScrape : 1) - ny * vn * (hard ? TUNING.bounce : 0)
  if (hard) s.ev.push(['wall', vn, s.x + nx * TUNING.radius, s.y + ny * TUNING.radius])
}

/** The same step where there is only racing. A car that has finished is driven round by the computer. */
function stepRace(w, I, style, tuning = KART) {
  moveRace(w)
  for (const car of w.cars) {
    const mine = car.id === 0 && I && !car.time
    const [J, C] = beforeStep(w, car, mine ? I : w.crown ? battler(w, car) : racer(w, car), mine ? tuning : KART)
    if (!(w.race.count > 0)) step(car.s, { ...J, fire: false }, mine ? style : 'go', C)
    if (w.crown) {
      car.s.ev = car.s.ev.filter((e) => e[0] !== 'lap')
      if (!(w.race.count > 0)) hold(w, car)
    } else if (!(w.race.count > 0)) railWay(w.ways, car.s, TUNING.radius)
    if (w.guns && !(w.race.count > 0)) {
      railCut(w, car.s)
      moveGun(w, car, J)
    }
    afterStep(w, car)
    for (const e of car.s.ev) w.ev.push([e[0], ...e.slice(1), car])
    car.s.ev.length = 0
  }
  bump(w)
  if (w.storm) moveStorm(w)
  if (w.event) moveEvent(w)
  if (w.guns && !(w.race.count > 0)) moveArms(w)
  if (w.crown) moveCrown(w)
}

/**
 * One fixed step of 1/120 s for everything. I: the player's controls as sim.js takes them, plus
 * `extra` for the second weapon and `block` for the bumper; null lets the computer drive the player's car too (the title).
 */
export function stepWorld(w, I, style, tuning) {
  w.t += DT
  if (w.race) return stepRace(w, I, style, tuning)
  const down = targets.map((q) => q.down)
  placeSigns(w)
  for (const car of w.cars) {
    const mine = car.id === 0 && I
    const J = fighting(car) ? (mine ? I : rival(w, car)) : { ...noIn(), brake: 0.35 }
    const s = car.s
    let C = mine ? tuning : PRESETS.Balanced
    if (w.rush) C = quicker(w, car, J, C, mine ? style : 'go')
    step(s, { ...J, fire: false }, mine ? style : 'go', car.slick > 0 ? { ...C, ...SLICK(C) } : C)
    keepInCut(w, s)
    if (car.spin > 0) {
      car.spin -= DT
      car.turn = car.spin > 0 ? (1 - car.spin / FIGHT.spin) ** 0.7 * TAU * 2 : 0
      if (car.spin <= 0) Object.assign(car, { spin: 0, shield: w.mode === 'guns' ? FIGHT.shields : 0, safe: FIGHT.safe, calm: 0 })
    } else car.safe = Math.max(0, car.safe - DT)
    car.grace -= DT
    car.calm += DT
    if (w.mode === 'guns' && car.shield < FIGHT.shields && car.spin <= 0 && car.calm > FIGHT.regenAfter) {
      car.shield++
      car.calm = FIGHT.regenAfter - FIGHT.regenEvery
      w.ev.push(['shield', car])
    }
    for (const e of s.ev) {
      if (e[0] === 'boost' && !car.has) {
        car.has = true
        if (w.mode !== 'guns') w.ev.push(['ready', car])
      }
      if (e[0] === 'boost' && w.reload === 'drift') car.ammo = Math.min(FIGHT.blaster.clip, car.ammo + e[1] * FIGHT.blaster.perBoost)
      w.ev.push([e[0], ...e.slice(1), car])
    }
    s.ev.length = 0
    guard(w, car, Boolean(J.block))
    // The bumper is in the way: no shooting while it is out.
    if (w.mode !== 'guns') useTools(w, car, J)
    else {
      blaster(w, car, Boolean(J.fire) && !(car.block > 0))
      extra(w, car, Boolean(J.extra) && !(car.block > 0))
    }
    for (const c of w.pickups)
      if (!(c.down > 0) && !car.shield && fighting(car) && Math.hypot(c.x - s.x, c.y - s.y) < FIGHT.pickup.radius) {
        c.down = FIGHT.pickup.back
        c.seen = null
        car.shield = 1
        w.ev.push(['shield', car])
      }
    for (const c of w.crates)
      if (!(c.down > 0) && Math.hypot(c.x - s.x, c.y - s.y) < FIGHT.crate.radius) {
        c.down = FIGHT.crate.back
        giveExtra(car, Object.keys(EXTRAS)[Math.floor(chance(w) * 4)])
        w.ev.push(['crate', car, c.x, c.y])
      }
  }
  // step() counts the targets down once per car; they should come back at the same rate however many drive.
  targets.forEach((q, i) => (q.down = down[i] - (down[i] > 0 ? DT : 0)))
  for (const c of [...w.crates, ...w.pickups]) if (c.down > 0) c.down -= DT
  bump(w)
  moveShots(w)
  moveMines(w)
  moveTools(w)
  for (const b of w.blasts) b.t -= DT
  w.blasts = w.blasts.filter((b) => b.t > 0)
  w.shots = w.shots.filter((b) => b.x > -200 && b.y > -200 && b.x < W + 200 && b.y < H + 200)
}
