// A race or a battle as it goes over the network: everything about a world that changes, small enough to send thirty times
// a second. The one who decides (server-rules.js) packs it; every player's copy (online.js) unpacks it into a world of its own,
// made from the same setup, so whatever never changes (the road, the puddles, the fog) is never sent.
import { FLEET } from './pursuit.js'
import { EVENT } from './events.js'
import { GUNS } from './guns.js'
import { DT, N, START, clamp } from './sim.js'

// --- Numbers that move all the time, as text: a bit for each that isn't nought, then those as 32-bit numbers ---
const text = (bytes) => btoa(String.fromCharCode(...bytes))
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export function pack(list) {
  const marks = Math.ceil(list.length / 8), some = list.filter(Boolean), out = new Uint8Array(marks + some.length * 4), view = new DataView(out.buffer)
  let at = marks
  list.forEach((v, i) => {
    if (!v) return
    out[i >> 3] |= 1 << (i & 7)
    view.setFloat32(at, Number(v), true)
    at += 4
  })
  return text(out)
}
export function unpack(s, count) {
  const b = bytes(s), view = new DataView(b.buffer), out = new Array(count).fill(0)
  let at = Math.ceil(count / 8)
  for (let i = 0; i < count; i++) if (b[i >> 3] & (1 << (i & 7))) (out[i] = view.getFloat32(at, true)), (at += 4)
  return out
}

/** What of a car changes all the time, of its motion (car.s) and beside it; what only now and then; and what is only yes or no. */
export const MOVING = ['x', 'y', 'h', 'vx', 'vy', 'yaw', 'aim', 'charge', 'boost', 'k']
export const RARE = {
  s: ['boostN', 'cp', 'laps', 'last'],
  car: ['health', 'spinFor', 'time', 'best', 'chain', 'airFor', 'airHigh', 'airBase', 'wake', 'heldFor', 'stunFor', 'gates', 'gateLap', 'hits', 'kept', 'wrecked', 'hurtAt', 'slot']
}
/** Seconds still to go, and seconds gone by. A clock that runs is sent once, as the moment it ends or began, and not again while it runs. */
export const CLOCKS = { left: ['load', 'gap', 'spin', 'safe', 'chainT', 'air', 'slick', 'held', 'fell', 'stun'], gone: ['still', 'points', 'now'] }
export const IS = { s: ['drift', 'aiming', 'lapOn'], car: ['bot', 'wet', 'leap', 'deep', 'rough', 'inCrossing', 'braking'] }
/** What isn't sent: worked out afresh at every step, or only of use to whoever decides. */
export const LEFT = { s: ['px', 'py', 'ph', 't', 'lap', 'slip', 'dist', 'grass', 'ev', 'on'], car: ['id', 's', 'ai', 'gun', 'hurtBy', 'heldAt', 'place', 'stuck', 'skill', 'turn', 'height', 'calm', 'prog', 'seenK', 'wasFast'] }

const FAST = MOVING.length, SLOW = RARE.s.length + RARE.car.length + CLOCKS.left.length + CLOCKS.gone.length + 10
/** The yes-or-noes in one number. */
const flags = (of, names) => names.reduce((sum, name, i) => sum + (of[name] ? 2 ** i : 0), 0)
const unflag = (of, names, n) => names.forEach((name, i) => (of[name] = Boolean(n & (1 << i))))
const thousandths = (v) => Math.round(v * 1000) / 1000
/** Whether a clock that counts up is running: the one since the last shot until the clip has filled, a battle's while the car has the crown. */
const running = (w, car, k) => (k === 'still' ? !(car.load > 0) && car.gun && car.gun.n < GUNS.twin.shots : w.crown?.by === car && !(car.held > 0))
/** What of a car changes only now and then, as text. */
function packRare(w, car) {
  const { s } = car, at = car.held > 0 ? car.heldAt : null, on = w.t + 1 // never nought, which would say there is none
  return pack([
    ...RARE.s.map((k) => s[k]), ...RARE.car.map((k) => (k === 'wake' ? Math.round(car.wake * 40) / 40 : k === 'kept' ? Math.floor(car.kept ?? 0) : car[k])),
    ...CLOCKS.left.map((k) => (car[k] > 0 ? thousandths(car[k] + on) : 0)), ...CLOCKS.gone.map((k) => (running(w, car, k) ? thousandths(on - car[k]) : k === 'still' ? 0 : thousandths(car[k] ?? 0))),
    flags(s, IS.s), flags(car, IS.car), at?.x, at?.y, at?.h, at?.back, car.gun ? car.gun.n + 1 : 0, (s.on ? w.ways.indexOf(s.on) + 1 : 0) + (car.hurtBy ? (car.hurtBy.id + 1) * 8 : 0),
    // When it began this lap: the lap's own clock never stops. And how high it stands, on a ramp or down a hole.
    s.lapOn ? thousandths(w.race.t - s.lap) : 0, car.air > 0 || car.held > 0 ? 0 : Math.round(car.height)
  ])
}
/** How far a car has come in all, from its lap and where it is; the grid lies before the line. */
const progOf = (s) => {
  const rel = (((s.k - START) % N) + N) % N
  return s.laps * N + rel - (s.cp === 0 && rel > N * 0.75 ? N : 0)
}
function unpackCar(w, car, moving, rare) {
  const m = car.s, b = unpack(rare, SLOW)
  MOVING.forEach((k, i) => (m[k] = moving[i]))
  for (const k of RARE.s) m[k] = b.shift()
  for (const k of RARE.car) car[k] = b.shift()
  const on = w.t + 1, clocks = b.splice(0, CLOCKS.left.length + CLOCKS.gone.length), [i, j, x, y, h, back, n, more, began, height] = b
  CLOCKS.left.forEach((k, a) => (car[k] = clocks[a] ? Math.max(0, clocks[a] - on) : 0))
  unflag(m, IS.s, i)
  unflag(car, IS.car, j)
  car.heldAt = { x, y, h, back }
  car.gun = n ? { n: n - 1 } : null
  car.hurtBy = w.cars[(more >> 3) - 1] ?? null
  car.seenK = m.k
  if (!w.crown) car.prog = progOf(m)
  CLOCKS.gone.forEach((k, a) => {
    const v = clocks[CLOCKS.left.length + a]
    car[k] = running(w, car, k) ? on - v : v
  })
  car.height = car.air > 0 ? Math.sin(clamp(car.air / car.airFor, 0, 1) * Math.PI) * car.airHigh + car.airBase * clamp(car.air / car.airFor, 0, 1) : car.held > 0 ? Math.sin(clamp(car.held / car.heldFor, 0, 1) * Math.PI) * EVENT.ufo.high : height
  Object.assign(m, { on: w.ways[(more & 7) - 1] ?? null, px: m.x, py: m.y, ph: m.h, lap: m.lapOn ? w.race.t - began : 0 })
}

/** The rest of a world that is a number: [read, write]. */
const WORLD = [
  [(w) => w.race.count, (w, v) => (w.race.count = v)], [(w) => w.race.t, (w, v) => (w.race.t = v)], [(w) => w.race.twisted, (w, v) => (w.race.twisted = v)],
  [(w) => w.gate, (w, v) => (w.gate = v)], [(w) => w.traps[0]?.down, (w, v) => w.traps[0] && (w.traps[0].down = v)], [(w) => w.traps[0]?.left, (w, v) => w.traps[0] && (w.traps[0].left = v)],
  [(w) => (w.race.crossing ? w.race.crossing.lap + 1 : 0), (w, v) => w.race.crossing && (w.race.crossing.lap = v - 1)], [(w) => w.race.crossing?.age, (w, v) => w.race.crossing && (w.race.crossing.age = v)],
  [(w) => w.storm?.amt, (w, v) => w.storm && (w.storm.amt = v)], [(w) => w.storm?.lamp?.a, (w, v) => w.storm?.lamp && (w.storm.lamp.a = v)],
  [(w) => w.event?.on, (w, v) => w.event && (w.event.on = v)], [(w) => w.event?.shake, (w, v) => w.event && (w.event.shake = v)],
  [(w) => w.crown?.x, (w, v) => w.crown && (w.crown.x = v)], [(w) => w.crown?.y, (w, v) => w.crown && (w.crown.y = v)], [(w) => w.crown?.t, (w, v) => w.crown && (w.crown.t = v)],
  [(w) => (w.crown?.by ? w.crown.by.id + 1 : 0), (w, v) => w.crown && (w.crown.by = w.cars[v - 1] ?? null)], [(w) => (w.over ? w.over.id + 1 : 0), (w, v) => (w.over = w.cars[v - 1] ?? null)]
]

// --- Things that come and go. Each is sent once, as it was when it was new, and once more when it is gone: what it does
// in between follows from how long ago that was ---
const wayNo = (w, q) => (q.way ? w.ways.indexOf(q.way) + 1 : 0), place = (w, no, j) => ({ way: w.ways[no - 1] ?? null, [no ? 'i' : 'k']: j }), j = (q) => q.i ?? q.k ?? 0
/** list: where it is kept; out: what is sent; back: made again, `ago` seconds later; stale: whether it has to be sent again. */
const THINGS = {
  shots: {
    list: (w) => w.shots, set: (w, l) => (w.shots = l),
    out: (w, q) => [q.by.id, (q.pull.no ??= w.born), q.x, q.y, q.vx, q.vy, q.t, ...(q.weapon ? [w.weapons.indexOf(q.weapon)] : [])],
    back: (w, [by, pull, x, y, vx, vy, t, slot], ago, own) => ({ kind: 'blaster', ...(slot ? { weapon: w.weapons[slot], life: w.weapons[slot].life } : {}), by: w.cars[by], pull: (own.pulls[pull] ??= { no: pull }), x: x + vx * ago, y: y + vy * ago, vx, vy, a: Math.atan2(vy, vx), t: t - ago })
  },
  strikes: {
    list: (w) => w.storm?.strikes, set: (w, l) => w.storm && (w.storm.strikes = l),
    out: (w, q) => [wayNo(w, q), j(q), q.off, q.x, q.y, q.t], back: (w, [no, at, off, x, y, t], ago) => ({ ...place(w, no, at), off, x, y, t: t - ago })
  },
  rocks: {
    list: (w) => w.event?.rocks, set: (w, l) => w.event && (w.event.rocks = l),
    out: (w, q) => [wayNo(w, q), j(q), q.off, q.x, q.y, q.h, q.t, q.turn], back: (w, [no, at, off, x, y, h, t, turn], ago) => ({ ...place(w, no, at), off, x, y, h, t: t - ago, turn })
  },
  craters: {
    list: (w) => w.event?.craters, set: (w, l) => w.event && (w.event.craters = l),
    out: (w, q) => [wayNo(w, q), j(q), q.off, q.x, q.y, q.h, q.age, q.turn], back: (w, [no, at, off, x, y, h, age, turn], ago) => ({ ...place(w, no, at), off, x, y, h, age: age + ago, turn })
  },
  cracks: {
    list: (w) => w.event?.cracks, set: (w, l) => w.event && (w.event.cracks = l), stale: (q) => q.shut !== undefined,
    out: (w, q) => [wayNo(w, q), j(q), q.x, q.y, q.h, q.s, q.age, q.shut ?? -1], back: (w, [no, at, x, y, h, s, age, shut], ago) => ({ ...place(w, no, at), off: 0, x, y, h, s, age: age + ago, ...(shut >= 0 ? { shut: shut - ago } : {}) })
  },
  saucers: {
    // In an arena it goes where the crown does, so there is no telling.
    list: (w) => w.event?.saucers, set: (w, l) => w.event && (w.event.saucers = l), stale: (q, w) => (w.arena ? q.t : false),
    out: (w, q) => [wayNo(w, q), q.j, q.x, q.y, q.h, q.t, q.turn], back: (w, [no, at, x, y, h, t, turn], ago) => ({ ...place(w, no, at), off: 0, j: at + EVENT.ufo.pace * ago, x, y, h, t: t + ago, turn })
  },
  hazards: {
    list: (w) => w.hazards, set: (w, l) => (w.hazards = l),
    out: (w, q) => [q.kind === 'oil' ? 1 : 0, q.k, q.off, q.x, q.y, q.h, q.fx, q.fy, q.age], back: (w, [oil, k, off, x, y, h, fx, fy, age], ago) => ({ kind: oil ? 'oil' : 'tyre', k, off, x, y, h, fx, fy, age: age + ago, life: Infinity })
  },
  // Only those a new lap brought; the others were there from the start.
  strips: {
    list: (w) => w.race.strips.filter((q) => q.late), set: (w, l) => (w.race.strips = [...w.race.strips.filter((q) => !q.late), ...l]),
    out: (w, q) => [q.k, q.off, q.x, q.y, q.h], back: (w, [k, off, x, y, h]) => ({ k, off, x, y, h, late: true })
  }
}

// The pursuit follows the leader around bends. Send the moving parts only.
// The gap history and wave selection stay on the server.
const kinds = Object.keys(FLEET)
const enemy = ['slot', 'sign', 'x', 'y', 'h', 'vx', 'vy', 'hp', 'age', 'wait', 'lane', 'hit']
const round = ['slot', 'x', 'y', 'h', 'age', 'lane', 'off', 'ahead', 'dx', 'dy']
function packHunt(hunt) {
  if (!hunt) return ''
  const row = (q, keys) => [kinds.indexOf(q.kind), ...keys.map(k => q[k])]
  return [hunt.target, hunt.rank, hunt.foes.length, hunt.fire.length].join('') +
    pack([...hunt.foes.flatMap(q => row(q, enemy)), ...hunt.fire.flatMap(q => row(q, round))])
}
function readHunt(text) {
  if (!text) return null
  const [target, rank, n, m] = text.slice(0, 4).split('').map(Number)
  const data = unpack(text.slice(4), n * (1 + enemy.length) + m * (1 + round.length))
  const read = keys => {
    const q = { kind: kinds[data.shift()], hp: 1 }
    for (const k of keys) q[k] = data.shift()
    return q
  }
  return { target, rank, age: 0, foes: Array.from({ length: n }, () => read(enemy)), fire: Array.from({ length: m }, () => read(round)) }
}

/** Write a world into `to`, the part of the shared state that is the race, as it is after `tick` steps. */
export function writeWorld(w, tick, to) {
  to.tick = tick
  to.hunt = packHunt(w.hunt)
  to.w = pack(WORLD.map(([read]) => read(w)))
  // All in one text: a text of its own for each car costs half as much again.
  to.cars = pack(w.cars.flatMap(({ s }) => MOVING.map((k) => s[k])))
  to.rare ??= {}
  for (const car of w.cars) to.rare[car.id] = packRare(w, car)
  for (const [name, { list, out, stale }] of Object.entries(THINGS)) {
    const all = list(w)
    if (!all) continue
    const sent = (to[name] ??= {}), here = new Set()
    for (const q of all) {
      if (!q.no) (q.no = w.born = (w.born ?? 0) + 1)
      const mark = stale?.(q, w) ?? false
      if (!sent[q.no] || q.marked !== mark) (sent[q.no] = [tick, ...out(w, q)]), (q.marked = mark)
      here.add(String(q.no))
    }
    for (const no of Object.keys(sent)) if (!here.has(no)) delete sent[no]
  }
}
/** Make world w what was written, as it was then. */
export function readWorld(w, from) {
  w.t = from.tick * DT
  w.hunt = readHunt(from.hunt)
  unpack(from.w, WORLD.length).forEach((v, i) => WORLD[i][1](w, v))
  const moving = unpack(from.cars, FAST * w.cars.length)
  w.cars.forEach((car, i) => unpackCar(w, car, moving.slice(i * FAST), from.rare[car.id]))
  w.race.order = w.cars.filter((c) => c.time).sort((a, b) => a.time - b.time).map((c) => c.id)
  const own = { pulls: {} }
  for (const [name, { set, back }] of Object.entries(THINGS)) set(w, Object.entries(from[name] ?? {}).map(([no, [born, ...v]]) => Object.assign(back(w, v, (from.tick - born) * DT, own), { no: Number(no) })))
}

// --- What a player does, in ten letters. Repeat the absolute slot so lost packets cannot double-switch. ---
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', two = (n) => LETTERS[n >> 6] + LETTERS[n & 63], back = (s, i) => LETTERS.indexOf(s[i]) * 64 + LETTERS.indexOf(s[i + 1])
const fine = (v) => Math.round((Math.max(-1, Math.min(1, v || 0)) + 1) * 2047), coarse = (n) => Math.max(-1, Math.min(1, n / 2047 - 1))
export const INPUT = 10
const STYLES = ['go', 'steer', 'classic']
export function packInput(I, style = 'go') {
  const aiming = Math.hypot(I.ax || 0, I.ay || 0) > 0.3, a = aiming ? Math.round(((Math.atan2(I.ay, I.ax) + Math.PI) / (2 * Math.PI)) * 4095) : 0
  return two(fine(I.mx)) + two(fine(I.my)) + two(a) + LETTERS[Math.max(0, STYLES.indexOf(style)) | (I.drift ? 4 : 0) | (I.fire ? 8 : 0) | (aiming ? 16 : 0)] + LETTERS[Math.round(Math.min(1, I.thr || 0) * 63)] + LETTERS[Math.round(Math.min(1, I.brake || 0) * 63)] + LETTERS[I.slot ?? 0]
}
/** { I, style }; nothing pressed for anything that isn't one. */
export function unpackInput(s) {
  if (typeof s !== 'string' || s.length !== INPUT || [...s].some((c) => !LETTERS.includes(c))) return { I: { mx: 0, my: 0, thr: 0, brake: 0, drift: false, ax: 0, ay: 0, fire: false }, style: 'go' }
  const f = LETTERS.indexOf(s[6]), a = (back(s, 4) / 4095) * 2 * Math.PI - Math.PI, on = Boolean(f & 16)
  return { I: { slot: LETTERS.indexOf(s[9]), mx: coarse(back(s, 0)), my: coarse(back(s, 2)), thr: LETTERS.indexOf(s[7]) / 63, brake: LETTERS.indexOf(s[8]) / 63, drift: Boolean(f & 4), ax: on ? Math.cos(a) : 0, ay: on ? Math.sin(a) : 0, fire: Boolean(f & 8) }, style: STYLES[f & 3] ?? 'go' }
}

// --- What happened, with cars by their number ---
export const packEvent = (e) => e.map((v) => (v && typeof v === 'object' ? { c: v.id } : typeof v === 'number' ? Math.round(v * 100) / 100 : v ?? null))
export const unpackEvent = (w, e) => e.map((v) => (v && typeof v === 'object' ? w.cars[v.c] : v))
