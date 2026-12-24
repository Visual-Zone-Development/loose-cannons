// Coins: what a race pays, and those lying on the road. Where you finish never pays, so whoever is behind can earn as
// much as whoever leads: points are for places, coins are for what you do. They are spent in the shop, see shop.js.
import { side } from './course.js'
import { TUNE, has } from './parts.js'
import { DT, N, START } from './sim.js'
import { waySide } from './ways.js'

/** What each thing pays. harm: damage dealt for one coin. */
export const PAY = {
  base: 10, road: 1, drift: [0, 0.4, 2, 5], harm: 7, wreck: 8, leader: 8, hay: 4, land: 1, pass: 1.5, gold: 8,
  spill: [3, 0.2, 9] // out of a wreck: this many, this share of what it has earned, and no more than this
}
const COIN = { reach: 46, fly: 0.5, life: 10, along: 5 }
/** What sets a cup apart: `pay` multiplies what some things earn. */
export const RULES = {
  drift: { line: 'Drifting pays double.', pay: { drift: 2 } },
  fight: { line: 'Hits and wrecks pay double.', pay: { hit: 2, wreck: 2 } },
  bounty: { line: 'Triple bounty for wrecking the leader.', pay: { leader: 3 } },
  road: { line: 'Coins on the road count double.', pay: { road: 2 } },
  rich: { line: 'Everyone starts with double the coins.', pay: {}, start: 2 }
}

/** A coin is worth its whole number; what is left over counts towards the next. kind: what earned it, for the rule and the result. */
export function pay(w, car, n, kind) {
  if (!w.guns || car.time || !(n > 0)) return
  car.owed[kind] = (car.owed[kind] ?? 0) + n * (w.rule?.pay[kind] ?? 1)
  const whole = Math.floor(car.owed[kind] + 1e-9)
  if (!whole) return
  car.owed[kind] -= whole
  car.purse += whole
  car.earned[kind] = (car.earned[kind] ?? 0) + whole
  w.ev.push(['coin', car, whole, kind])
}
export const leading = (w) => w.cars.reduce((a, b) => (b.prog > a.prog ? b : a))

/** Rows of coins: where the roads join, on the ways, and near the edges of the road, where they take a little daring. */
export function layCoins(w, rows) {
  const list = []
  const row = (way, k, off, n) => {
    for (let i = 0; i < n; i++) {
      const at = k + i * COIN.along
      if (way && at > way.pts.length - 8) break
      const [x, y] = way ? waySide(way, at, off) : side(at, off)
      list.push({ way, [way ? 'i' : 'k']: way ? at : (at + N) % N, off, x, y, took: {} })
    }
  }
  for (const [k, off] of rows) row(null, k, off, 2)
  for (const way of w.ways) {
    const long = way.pts.length, supply = way.kind === 'supply'
    for (const [f, off] of supply ? [[0.24, -46], [0.24, 46], [0.6, 0]] : [[0.3, 40]]) row(way, Math.round(long * f), off, 4)
  }
  // On the road itself: out near the edge, never by the ramp, the start or a fork's mouth.
  const free = (k) => [START, w.race.ramp?.k, ...w.ways.flatMap((q) => [q.ka, q.kb]), ...rows.map(([j]) => j)].every((j) => j === undefined || Math.abs(((k - j + N * 1.5) % N) - N / 2) > 34)
  let put = 0
  for (let k = 40; k < N && put < 3; k += 7) if (free(k) && free(k + 24)) {
    row(null, k, put % 2 ? 104 : -104, 4)
    put++
    k += Math.floor(N / 5)
  }
  return list
}
/** Whether this coin is there for this car: each car finds its own coins on every lap, so nobody can clear the road for the rest. */
export const there = (c, car) => (c.free ? c.age > COIN.fly && c.from !== car : c.took[car.id] !== car.s.laps)

/** Coins fly out of a wreck, for anyone else to take. */
export function spill(w, car) {
  const [least, share, most] = PAY.spill, n = Math.min(car.purse, most, Math.round(least + car.purse * share))
  if (!(n > 0)) return
  car.purse -= n
  const { s } = car
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4, r = 40 + (i % 3) * 22
    w.coins.push({ free: true, from: car, age: 0, fx: s.x, fy: s.y, x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r })
  }
}
export function moveCoins(w) {
  for (const c of w.coins) if (c.free) c.age += DT
  for (const car of w.cars) {
    if (car.time || car.spin > 0 || car.height > 30) continue
    const reach = has(car, 'magnet') ? TUNE.magnet.reach : COIN.reach
    for (const c of w.coins) {
      const dx = c.x - car.s.x, dy = c.y - car.s.y
      if (Math.abs(dx) > reach || Math.abs(dy) > reach || dx * dx + dy * dy > reach * reach || !there(c, car)) continue
      if (c.free) c.age = 1e9
      else c.took[car.id] = car.s.laps
      pay(w, car, PAY.road, 'road')
    }
  }
  if (w.coins.some((c) => c.age > COIN.life)) w.coins = w.coins.filter((c) => !(c.age > COIN.life))
  passes(w)
}
/** Getting past someone pays, once in a while for each. */
function passes(w) {
  for (const a of w.cars) for (const b of w.cars) {
    if (a === b) continue
    const now = a.prog > b.prog + 2, was = a.ahead[b.id]
    if (now === was || (!now && a.prog > b.prog - 2)) continue
    a.ahead[b.id] = now
    if (now && was === false && w.t - (a.passed[b.id] ?? -99) > 9 && !(b.spin > 0)) {
      a.passed[b.id] = w.t
      if (w.race.t > 4) pay(w, a, PAY.pass, 'pass')
    }
  }
}
