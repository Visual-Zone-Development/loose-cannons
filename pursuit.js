// Most Wanted. Pursuers are targets, never entrants in the race. Only the
// authority picks a wave. Guests run its movement and gunfire between snapshots.
import { DT, HALF, clamp, lerp, wrap } from './sim.js'
import { placed } from './events.js'
import { WAY } from './ways.js'
import { palmIsland } from './island.js'

export const FLEET = {
  buggy: { name: 'Interceptor', hp: 48, radius: 31, harm: 16, flight: .56 },
  picnic: { name: 'Bomber balloon', hp: 48, radius: 39, harm: 22, flight: .92 },
  palm: { name: 'Speedboat', hp: 48, radius: 40, harm: 18, flight: .73 },
  timber: { name: 'Logging truck', hp: 64, radius: 40, harm: 20, flight: .82 },
  driftwood: { name: 'Gunship', hp: 56, radius: 40, harm: 12, flight: .5 },
  pinewood: { name: 'Snowplough', hp: 64, radius: 40, harm: 18, flight: .8 },
  lantern: { name: 'Firework truck', hp: 56, radius: 36, harm: 16, flight: .72 },
  boss: { name: 'The Warden', hp: 144, radius: 49, harm: 20, flight: .64 }
}
export const WARNING = .85
const separation = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const live = q => q.hp > 0

// Sample the leader's progress every tenth of a second. Compare second place
// with where first actually was three seconds ago, even under snow or boost.
function breakaway(w) {
  if (w.cars.length < 2 || w.crown || w.race.order.length) return null
  let first = w.cars[0], second = -Infinity
  for (let i = 1; i < w.cars.length; i++) {
    const c = w.cars[i]
    if (c.prog > first.prog) {
      second = first.prog
      first = c
    } else second = Math.max(second, c.prog)
  }
  if (w.breakaway?.id !== first.id) w.breakaway = { id: first.id, history: [], next: w.t }
  const gap = w.breakaway
  if (w.t >= gap.next) {
    gap.history.unshift(first.prog)
    if (gap.history.length > 31) gap.history.pop()
    gap.next += .1
  }
  const active = w.hunt?.target === first.id
  if (first.time || first.spin > 0 || first.prog - second < (active ? 60 : 85) ||
      !(gap.history[active ? 15 : 30] >= second)) return null
  return first
}

// Use the same progress mapping as locateOn. Continue along the main road
// beyond the fork and smooth the ten-unit steps in the car's sample number.
function sample(s, ahead, off) {
  const way = s.on
  if (!way) return placed(null, s.k + ahead, off)
  const end = way.pts.length - 1
  const i = (s.k - way.ka) * end / (way.kb - way.ka) + ahead
  return i < end ? placed(way, i, off) : placed(null, way.kb + i - end, off)
}
function road(s, ahead, off) {
  const p = sample(s, 0, 0)
  const along = (s.x - p.x) * Math.cos(p.h) + (s.y - p.y) * Math.sin(p.h)
  return sample(s, ahead + clamp(along / 10.6, -.6, .6), off)
}
function coast(w, s, ahead) {
  // The two inside roads leave the beach entirely.
  if (!s.on && w.ways.some(q => s.k > q.ka && s.k < q.kb)) return null
  const sea = palmIsland(w.ways)
  for (let off = -275; off >= -395; off -= 30) {
    const p = road(s, ahead, off)
    if (sea.distance(p.x, p.y) < -245) return p
  }
  return null
}
function startWave(w, hunt, car) {
  const { rank, wave } = hunt
  const boat = w.track === 'palm' && (rank === 2 || rank === 3) && coast(w, car.s, 22)
  const local = FLEET[w.track] && (w.track !== 'palm' || boat) ? w.track : 'buggy'
  const kinds = rank === 4 ? ['boss'] : rank === 3 ? [local, 'buggy'] : [rank === 1 ? 'buggy' : local]
  hunt.wave++
  hunt.foes = kinds.map((kind, slot) => {
    const sign = (slot + wave) % 2 ? 1 : -1
    const p = kind === 'palm' ? boat : road(car.s, 43 - slot * 12, sign * 122)
    return { kind, slot, sign, x: p.x, y: p.y, h: p.h, vx: 0, vy: 0, hp: FLEET[kind].hp,
      age: 0, wait: 1.75 + slot * .95, lane: 0, hit: 0 }
  })
  w.ev.push(['wanted', car, kinds[0], rank])
}

function salvo(q, half) {
  const offsets = q.kind === 'boss' ? [0, q.lane > 0 ? -96 : 96] :
    q.kind === 'driftwood' ? [-36, 0, 36] : q.kind === 'palm' ? [0, q.sign * 78] : [0]
  return offsets.map(d => clamp(q.lane + d, -half, half)).filter((v, i, a) => !i || Math.abs(v - a[i-1]) > 26)
}
// Derive sights from the locked lane, including the first frame after a snapshot.
export function warningMarks(q, s) {
  if (q.wait > WARNING) return []
  return salvo(q, (s.on ? WAY.half : HALF) - 22).map(lane => road(s, 12, lane))
}
function follow(w, hunt, q, car) {
  const s = car.s, half = (s.on ? WAY.half : HALF) - 22
  q.age += DT
  q.hit = Math.max(0, q.hit - DT)
  const entry = Math.max(0, 1 - q.age / 1.1)
  const off = q.sign * (entry * 114 + (1 - entry) * (hunt.rank === 3 ? 60 + 20 * Math.sin(q.age * 2) : 65 * Math.cos(q.age * 1.5)))
  const ahead = 32 - 10 * q.slot + 11 * entry + 3 * Math.sin(q.age * 2)
  const p = q.kind === 'palm' ? coast(w, s, 22) : road(s, ahead, off)
  if (!p || separation(s, p) > 570 || separation(q, p) > 230 || q.age > (q.kind === 'boss' ? 11 : 6.5)) {
    q.hp = 0
    return
  }
  const dx = (p.x - q.x) * 16, dy = (p.y - q.y) * 16
  q.x += dx * DT
  q.y += dy * DT
  q.vx = lerp(q.vx, dx, .15)
  q.vy = lerp(q.vy, dy, .15)
  q.h += wrap(p.h - q.h) * DT * 16
  if (q.wait > WARNING) {
    const mid = road(s, 0, 0)
    q.lane = clamp((s.y - mid.y) * Math.cos(mid.h) - (s.x - mid.x) * Math.sin(mid.h), -half, half)
  }
  q.wait -= DT
  if (q.wait > 0) return
  // The body lags its guide through bends. Blend that difference away over
  // the flight so the projectile starts on the model and lands in its lane.
  const start = q.kind === 'palm' ? 22 : ahead, edge = q.kind === 'palm' ? -275 : off
  const origin = road(s, start, edge)
  for (const lane of salvo(q, half)) {
    hunt.fire.push({ kind: q.kind, slot: q.slot, lane, age: 0, x: q.x, y: q.y, h: q.h, hp: 1,
      ahead: start, off: edge, dx: q.x - origin.x, dy: q.y - origin.y })
  }
  q.wait = q.kind === 'boss' ? 1.65 : 2.1
  w.ev.push(['volley', q.x, q.y])
}

// Hostile rounds cross the locked lane once, with no homing after launch.
// Their horizontal position is also the place to shoot, even during a bounce.
function advance(w, b, car, harm) {
  const spec = FLEET[b.kind], s = car.s
  b.age += DT
  const f = b.age / spec.flight
  const off = lerp(b.off, b.lane, Math.min(1, f * 1.4))
  const p = road(s, b.ahead * (1 - f), off)
  b.x = p.x + b.dx * (1 - f)
  b.y = p.y + b.dy * (1 - f)
  b.h = p.h
  if (f >= 1) {
    b.hp = 0
    const range = b.kind === 'timber' || b.kind === 'pinewood' ? 56 : 38
    if (car.height < 28 && separation(s, b) <= range && car.safe <= 0 && !(car.spin > 0)) {
      harm(w, car, spec.harm, null)
      if (b.kind === 'pinewood') car.slick = Math.max(car.slick, .45)
    }
    w.ev.push(['burst', b.x, b.y])
  }
}

export function movePursuit(w, harm) {
  if (w.crown || w.cars.length < 2 || !w.guns || w.race.count > 0) return
  const car = w.guest ? w.cars[w.hunt?.target] : breakaway(w)
  if (!car || w.hunt && w.hunt.target !== car.id) {
    w.hunt = null
    return
  }
  const hunt = w.hunt ??= { target: car.id, wave: 0, rank: 1, age: 0, next: 0, foes: [], fire: [] }
  hunt.age += DT / w.level.calm
  if (!hunt.foes.length && !hunt.fire.length && !w.guest && (hunt.next -= DT) <= 0) {
    const tier = Math.min(hunt.wave + 1, 1 + Math.floor(hunt.age / 7))
    hunt.rank = tier >= 4 && car.s.laps >= w.race.laps - 1 && !w.breakaway.boss ? 4 : Math.min(3, tier)
    if (hunt.rank === 4) w.breakaway.boss = true
    startWave(w, hunt, car)
    hunt.next = 3 * w.level.calm
  }
  for (const q of hunt.foes) if (live(q)) follow(w, hunt, q, car)
  for (const b of hunt.fire) if (live(b)) advance(w, b, car, harm)
  hunt.foes = hunt.foes.filter(live)
  hunt.fire = hunt.fire.filter(live)
}

// The same shot can only hit one thing. A downed enemy takes its salvo with it.
export function counterHit(w, b, damage) {
  const hunt = w.hunt
  if (hunt) {
    for (const shot of hunt.fire) {
      if (!live(shot) || separation(b, shot) > (shot.kind === 'timber' || shot.kind === 'pinewood' ? 38 : 25)) continue
      shot.hp = 0
      w.ev.push(['burst', shot.x, shot.y])
      return true
    }
    for (const q of hunt.foes) {
      if (!live(q) || separation(q, b) > FLEET[q.kind].radius) continue
      q.hp -= damage
      q.hit = .11
      if (live(q)) w.ev.push(['ping', b.x, b.y])
      else {
        for (const shot of hunt.fire) if (shot.slot === q.slot) shot.hp = 0
        const s = b.by.s
        s.boostN = Math.max(1, s.boost > 0 ? s.boostN : 0)
        s.boost = Math.max(.55, s.boost)
        w.ev.push(['takedown', q.x, q.y, b.by, q.kind])
      }
      return true
    }
  }
  // Aim at a saucer's light or the centre of a falling meteor's shadow.
  if (w.event) for (const list of [w.event.saucers, w.event.rocks]) {
    const i = list.findIndex(q => separation(b, q) <= 44)
    if (i >= 0) {
      const [q] = list.splice(i, 1)
      w.ev.push(['burst', q.x, q.y])
      return true
    }
  }
  return false
}
