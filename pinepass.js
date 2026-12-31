// Pinewood Pass. Road, minimap and physics read the same cross sections.
// The three lakes offer a direct icy chord inside a snow-covered hairpin.
import { DT, KART, clamp, wrap } from './sim.js'

const { sin, cos, atan2, hypot, PI, abs } = Math
const range = (a, b) => hypot(a.x - b.x, a.y - b.y)
const angle = (a, b) => atan2(b.y - a.y, b.x - a.x)
const smooth = (t) => t * t * (3 - 2 * t)
const bends = [
  [0, 0],
  [590, 0],
  [1410, 115],
  [2270, -170],
  [3130, 155],
  [4010, -205],
  [5050, 0],
  [5950, 0],
  [7100, 490],
  [8180, 0],
  [8920, -480],
  [10060, 0],
  [12600, 0],
  [13400, -515],
  [14120, -515],
  [15180, 490],
  [15760, 490],
  [16430, 0],
  [18340, 0],
  [19240, 440],
  [20200, 0],
  [21320, -510],
  [22440, 0],
  [23230, 480],
  [24200, 0],
  [26600, 0],
  [27560, 520],
  [28600, 0],
  [29600, 0],
  [30640, 505],
  [31680, 0],
  [32590, -440],
  [33270, -440],
  [34380, 0],
  [34600, 0]
]
export const lakes = [
  [5950, 8180],
  [20200, 22440],
  [29600, 31680]
]
export const bridges = [
  [5070, 5890],
  [16450, 17430],
  [28620, 29580]
]
export const sections = [
  [4430, 'SUMMIT SLALOM'],
  [5950, 'TRESTLE BRIDGE'],
  [8180, 'MIRROR LAKE'],
  [11400, 'WOLF HOLLOW'],
  [16430, 'THE NEEDLES'],
  [18340, 'GLACIER LEAP'],
  [22440, 'BLUE ICE CUT'],
  [25400, 'ICEBREAKER'],
  [29600, 'LAST BRIDGE'],
  [31680, 'ICE SHORTCUT'],
  [34600, 'LOWER PASS']
]
function line(x) {
  const i = bends.findIndex(([b]) => b >= x)
  if (i <= 0) return 0
  const [a, y] = bends[i - 1],
    [b, z] = bends[i]
  return y + (z - y) * smooth((x - a) / (b - a))
}
const heading = (x) => atan2(line(x + 1) - line(x - 1), 2)
const onLake = (x) => lakes.some(([a, b]) => x >= a && x <= b)
function half(x) {
  const d = Math.min(abs(x - 11400), abs(x - 25400))
  if (d < 1000) return 215 + 390 * smooth(clamp((1000 - d) / 500, 0, 1))
  const narrow = bridges.reduce((v, [a, b]) => Math.max(v, clamp(Math.min(x - a, b - x) / 190, 0, 1)), 0)
  return (214 - 86 * smooth(narrow)) / cos(heading(x))
}
function edge(x, d) {
  const y = line(x),
    outer = y + d * half(x)
  return onLake(x) ? (d < 0 ? Math.min(-214, outer) : Math.max(214, outer)) : outer
}
const middle = (x) => (edge(x, -1) + edge(x, 1)) * 0.5
const widthAt = (x) => (edge(x, 1) - edge(x, -1)) * 0.5
export const iceAt = (x, y) => (onLake(x) && abs(y - line(x)) > 145) || (abs(x - 25400) < 845 && abs(y) < 410)
const slide = { ...KART, grip: 3.35, driftGrip: 2.85 }
// The two steep runs feed speed into the hairpins. Braking and coasting
// still use normal controls, so drivers can slow down before the turn.
const descent = { ...KART, top: KART.top * 1.12, accel: KART.accel * 1.18 }
export const handling = (s) => (iceAt(s.x, s.y) ? slide : (s.x > 540 && s.x < 4320) || (s.x > 12700 && s.x < 16200) ? descent : KART)
function marker([roadX, offset = 0]) {
  const h = heading(roadX)
  return { x: roadX - sin(h) * offset, y: line(roadX) + cos(h) * offset, h, roadX }
}
const targets = [
  [[1410, 76], [2270, -72], [3130, 84], [4010, -72], [lakes[0][1]]],
  [[13620, -84], [14080, 77], [15460, -88], [19100, 76], [lakes[1][1]]],
  [[27560, 70], [29040], [lakes[2][1]], [32600, -72], [33240, 82]]
].flatMap((list, leg) => list.map((p, i) => ({ ...marker(p), leg, colour: i % 2 ? '#2461ff' : '#ff344c' })))
const pads = [[1850, 62], [3620, -77], [7880], [9520, -67], [13990, -70], [16460], [19720], [22800, -55], [28000, 70], [31400], [33000, 78]].map(
  marker
)
const rocks = [
  [4650, 80],
  [8590, -90],
  [15860, -88],
  [18720, 100],
  [23470, 90],
  [27810, -94],
  [32010, -98]
].map((p) => ({ ...marker(p), r: 54 }))
// Every block has its own collision and damage. A single opening fits a car.
export const blockHP = 24
export const cutBonus = 1
const wallPositions = lakes.map(([a]) => a + 820)
export const walls = wallPositions.flatMap((x) => [-2, -1, 0, 1, 2].map((i) => ({ x, y: i * 92, r: 46 })))
export function breakIce(w, block, power) {
  block.hp = Math.max(0, block.hp - power)
  w.ev.push([block.hp ? 'dent' : 'shatter', block.x, block.y])
}
// A clean pass requires a shot opening and the car crossing through it.
// Count the first crossing of each wall, even if the driver turns back.
export function crossIce(w, s) {
  for (const p of w.blocks) {
    if (p.hp && range(s, p) < p.r + 22) {
      breakIce(w, p, p.hp)
      p.rammed = true
      s.boost = 0
      s.vx *= 0.26
      s.vy *= 0.26
      w.ev.push(['wall', 260, s.x, s.y])
    }
  }
  const wallX = wallPositions[w.cleared]
  if (s.px >= wallX || s.x < wallX || w.used.has(wallX)) return
  w.used.add(wallX)
  const y = s.py + ((s.y - s.py) * (wallX - s.px)) / (s.x - s.px)
  const wall = w.blocks.filter((p) => p.x === wallX)
  if (wall.some((p) => p.rammed) || !wall.some((p) => !p.hp && abs(y - p.y) <= p.r)) return
  w.cutTime += cutBonus
  w.ev.push(['cut', s.x, s.y])
}
for (const [a] of lakes) pads.push({ x: a + 1070, y: 0, h: 0 })
export const pineRoute = { middle, widthAt, edge, targets, pads, rocks, sections }
export const huntRadius = 306
export const huntPath = (a) => ({ x: 601 * sin(a), y: 337 * sin(2 * a) })
export const inRing = (s, q) => range(s, q) <= huntRadius
const fanStep = 0.24
export const fan = [-3, -2, -1, 0, 1, 2, 3].map((i) => i * fanStep)
export const frostTypes = { leader: { hp: 980, r: 67 }, wolf: { hp: 120, r: 39 }, alpha: { hp: 165, r: 46 }, serpent: { hp: 1560, r: 93 } }
export const throatMultiplier = (gun) => (gun === 'harpoon' ? 2.25 : 1.75)
export const finThreshold = 80
const roles = {
  scatter: ['Wolves ×2', 'Double damage against wolves at close range.'],
  harpoon: ['Throat ×2.25', 'Pierce ice shards. Hit the exposed gold throat for ×2.25.'],
  vulcan: ['Fin hits ×2', 'Fire at the moving fin to interrupt a breach.']
}
export function frostLoadout(guns) {
  return guns.map((g) => (roles[g.id] ? { ...g, role: roles[g.id][0], detail: g.label + ' • ' + roles[g.id][1] } : g))
}
export const throat = (q) => ({ x: q.x + cos(q.h) * 24, y: q.y + sin(q.h) * 24 })
// Leave a car-width around the back of the surviving crystals at minimum size.
export const lakeSize = (w, ahead = 0) => ({ x: 850 - (w.fracture + ahead) * 150, y: 605 - (w.fracture + ahead) * 110 })
export function pillars(w) {
  return [-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: w.area + i * 335, y: j * 257, r: 57 })))
}
function enemy(kind, i, x, y) {
  return { kind, i, x, y, h: PI, ...frostTypes[kind], age: 0, hit: 0, height: 0, phase: 1, turn: 0, stagger: 0, boss: kind === 'serpent' }
}
function act(q, state, duration) {
  Object.assign(q, { state, left: duration, duration, stagger: 0 })
  return q
}
export function spawnFrost(w) {
  w.crackAt = Infinity
  w.fracture = 0
  w.pillars = []
  if (w.cleared) {
    w.pillars = pillars(w)
    w.enemies = [act(enemy('serpent', 0, w.area + 320, 0), 'track', 1.55)]
  } else {
    const leader = act(enemy('leader', 0, w.area, 0), 'run', 3.2)
    leader.path = 0
    w.enemies = [leader, act(enemy('wolf', 1, w.area + 260, -295), 'circle', 0.9), act(enemy('wolf', 2, w.area + 260, 295), 'circle', 1.6)]
  }
  w.ev.push(['surface', w.area, 0])
}
function stun(w, q, t) {
  act(q, 'stunned', t)
  q.height = 0
  w.ev.push(['stagger', q.x, q.y])
}
export function frostHit(w, b, power) {
  const gun = b.weapon?.id
  for (const q of w.enemies) {
    if (!q.hp) continue
    const weak = q.boss && q.state === 'stunned' && range(b, throat(q)) < 63
    if (!weak && q.boss && q.state === 'stunned') continue
    if (!weak && range(q, b) > (q.state === 'burrow' ? 50 : q.r) + 8) continue
    let multiplier = 1
    if (weak) multiplier = throatMultiplier(gun)
    else if (q.state === 'burrow') multiplier = gun === 'vulcan' ? 2 : 1
    else if (q.boss) multiplier = 0.48
    else if (gun === 'scatter') multiplier = 2
    const close = q.kind === 'leader' && inRing(w.cars[0].s, q)
    if (close) multiplier *= 2
    const damage = Math.min(q.hp, Math.round(power * multiplier))
    q.hp -= damage
    q.hit = 0.1
    const info = { damage, multiplier, pull: b.pull, side: b.x < q.x ? -1 : 1 }
    w.ev.push([weak || close ? 'critical' : multiplier < 1 ? 'armour' : 'ping', b.x, b.y, info])
    if (!q.hp) {
      if (!w.cleared) w.kills++
      w.ev.push([q.boss ? 'collapse' : 'pop', q.x, q.y, q])
      for (const f of w.fire) if (f.source === q) f.live = false
    } else if (q.kind === 'leader' && q.state === 'howl' && (q.stagger += damage) >= 85) stun(w, q, 1.45)
    else if (q.state === 'burrow' && (q.stagger += damage) >= finThreshold) {
      q.finBroken = true
      stun(w, q, 2.9)
    } else if (!q.boss && q.state === 'warn' && (q.stagger += damage) >= 52) stun(w, q, 0.72)
    return true
  }
  return false
}
function spray(w, q, n, speed, arc) {
  for (let i = 0; i < n; i++) {
    const a = q.h + arc * (i - (n - 1) / 2)
    w.fire.push({ x: q.x, y: q.y, vx: cos(a) * speed, vy: sin(a) * speed, live: true, source: q, t: 0, span: 3 })
  }
  w.ev.push(['volley', q.x, q.y])
}
function rush(w, q, speed, hurt) {
  q.x += cos(q.h) * DT * speed
  q.y += sin(q.h) * DT * speed
  if (range(q, w.cars[0].s) < q.r + 20 && !q.bit) {
    q.bit = true
    hurt(w, q.boss ? 48 : 31)
  }
}
// The Alpha crosses the centre twice per circuit. Cut across a loop to
// intercept it, or chase inside its ring to interrupt the next volley.
function hunt(w, q, s, hurt) {
  q.snap = Math.max(0, (q.snap ?? 0) - DT)
  if (q.state !== 'stunned' && range(q, s) < q.r + 20 && w.t >= (q.nextBite ?? 0) && hurt(w, 12)) {
    q.nextBite = w.t + 1
    q.snap = 0.3
    const a = angle(q, s)
    s.vx += cos(a) * 210
    s.vy += sin(a) * 210
    w.ev.push(['bite', s.x, s.y])
  }
  if (q.state === 'run') {
    const speed = q.hp < frostTypes.leader.hp / 2 ? 475 : 399
    const tangent = hypot(601 * cos(q.path), 674 * cos(2 * q.path))
    q.path += (DT * speed) / tangent
    const pos = huntPath(q.path),
      x = w.area + pos.x,
      y = pos.y
    q.vx = (x - q.x) / DT
    q.vy = (y - q.y) / DT
    q.h = atan2(q.vy, q.vx)
    q.x = x
    q.y = y
    if (q.left <= 0) {
      q.vx = q.vy = 0
      q.h = angle(q, s)
      act(q, 'howl', 1.08)
      w.ev.push(['windup', q.x, q.y])
    }
  } else if (q.left <= 0) {
    if (q.state === 'howl') spray(w, q, fan.length, 535, fanStep)
    act(q, 'run', 2.8)
  }
}
function wolf(w, q, s, hurt) {
  const alpha = q.kind === 'alpha'
  if (q.state === 'circle') {
    // Alternate which shoulder the pack cuts across and stagger the lunges.
    const a = (q.i * PI) / 2 + (q.i % 2 ? 1 : -1) * q.age * 0.78
    const aim = angle(q, { x: s.x + cos(a) * 280 + s.vx * 0.24, y: s.y + sin(a) * 240 + s.vy * 0.24 })
    q.h += clamp(wrap(aim - q.h), -7 * DT, 7 * DT)
    const speed = (alpha ? 390 : 328) + w.wave * 34
    q.x += cos(q.h) * speed * DT
    q.y += sin(q.h) * speed * DT
    if (q.left <= 0 && (range(q, s) < 520 || alpha)) {
      q.h = angle(q, { x: s.x + s.vx * 0.19, y: s.y + s.vy * 0.19 })
      q.spit = alpha && q.turn++ % 2 === 0
      act(q, 'warn', q.spit ? 0.86 : 0.67 - w.wave * 0.055)
      w.ev.push(['windup', q.x, q.y])
    }
  } else if (q.state === 'warn' && q.left <= 0) {
    if (q.spit) {
      spray(w, q, 5, 495, 0.2)
      act(q, 'rest', 0.55)
    } else {
      q.bit = false
      act(q, 'lunge', 0.5)
    }
  } else if (q.state === 'lunge') {
    rush(w, q, 1040, hurt)
    q.height = 39 * sin((PI * Math.max(0, q.left)) / q.duration)
    if (q.left <= 0) act(q, 'rest', 0.4)
  } else if (q.left <= 0) act(q, 'circle', 0.75 + q.i * 0.11)
}
// The same projectiles can be destroyed both in orbit and after release.
// No invisible damage volume. Any hole the player opens stays open.
function shield(w, q) {
  const count = q.phase === 2 ? 14 : 18
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * PI) / count
    w.fire.push({ x: q.x + 180 * cos(a), y: q.y + 180 * sin(a), vx: 0, vy: 0, orbit: a, live: true, source: q, t: 0, span: 6 })
  }
  w.ev.push(['iceShield', q.x, q.y])
}
export function spinShard(b) {
  const a = b.orbit + b.t * 1.62
  const r = 180 + 15 * sin(b.t * 6)
  b.x = b.source.x + r * cos(a)
  b.y = b.source.y + r * sin(a)
  if (b.t >= 2.35) {
    b.vx = cos(a) * 486
    b.vy = sin(a) * 486
    delete b.orbit
  }
}
// Commit to a visible landing point at the start of each dive.
function dive(w, q, s) {
  q.height = 0
  q.from = { x: q.x, y: q.y }
  q.to = { x: s.x + s.vx * 0.32, y: s.y + s.vy * 0.32, r: q.r }
  keepInside(w, q.to)
  q.h = angle(q, q.to)
  act(q, 'burrow', [0, 1.25, 1.05, 0.85][q.phase])
  w.ev.push(['tunnel', q.x, q.y])
}
function serpent(w, q, s, hurt) {
  const ratio = q.hp / frostTypes.serpent.hp
  const phase = ratio < 0.42 ? 3 : ratio < 0.69 ? 2 : 1
  if (phase > q.phase) {
    q.phase = phase
    w.ev.push(['frenzy', q.x, q.y, phase])
    shield(w, q)
    // One escort per phase, with enough warning to turn on the new arrival.
    const flank = s.x > w.area ? -1 : 1
    const guard = enemy(phase === 2 ? 'wolf' : 'alpha', phase, w.area + flank * 505, phase === 2 ? -140 : 140)
    w.enemies.push(act(guard, 'circle', 1.1))
    w.ev.push(['emerge', guard.x, guard.y, false])
    if (phase === 3) w.crackAt = w.t + 1.25
  }
  if (q.phase === 3 && w.fracture < 2 && w.t >= w.crackAt) {
    w.fracture++
    w.crackAt = w.t + 3.45
    w.ev.push(['slam', w.area, 0])
  }
  if (q.state === 'track') {
    if (!w.pillars.length) w.pillars = pillars(w).filter((p) => range(p, s) > 135 && range(p, q) > 180)
    const lead = q.phase === 1 ? 0.15 : 0.26
    const aim = angle(q, { x: s.x + s.vx * lead, y: s.y + s.vy * lead })
    q.h += clamp(wrap(aim - q.h), -DT * 5, DT * 5)
    if (q.left <= 0) {
      q.bit = false
      q.finBroken = false
      const feint = q.phase > 1 && q.turn++ % 2 === 0
      if (feint) {
        q.h += (s.y < q.y ? 1 : -1) * 0.55
        act(q, 'feint', 0.36)
      } else act(q, 'warn', [0, 0.95, 0.65, 0.5][q.phase])
      w.ev.push(['windup', q.x, q.y])
    }
  } else if (q.state === 'feint') {
    if (q.left <= 0) {
      q.h = angle(q, { x: s.x + s.vx * 0.17, y: s.y + s.vy * 0.17 })
      act(q, 'warn', q.phase === 2 ? 0.64 : 0.5)
      w.ev.push(['windup', q.x, q.y])
    }
  } else if (q.state === 'warn' && q.left <= 0) act(q, 'charge', 1.37)
  else if (q.state === 'charge') {
    rush(w, q, 1030 + q.phase * 100, hurt)
    if (w.cars[0].spin) return
    const p = w.pillars.find((p) => range(p, q) < p.r + q.r * 0.8 && (p.x - q.x) * cos(q.h) + (p.y - q.y) * sin(q.h) > 0)
    if (p) {
      w.pillars.splice(w.pillars.indexOf(p), 1)
      w.ev.push(['slam', p.x, p.y])
      // Only a centred hit through the nose exposes the throat.
      const offset = abs((p.x - q.x) * sin(q.h) - (p.y - q.y) * cos(q.h))
      if (offset <= 44) stun(w, q, 2.2)
      else act(q, 'glance', 0.42)
    } else if (q.left <= 0 || abs(q.x - w.area) > lakeSize(w).x - 95 || abs(q.y) > lakeSize(w).y - 95) act(q, 'howl', 0.78)
  } else if (q.state === 'glance' && q.left <= 0) act(q, 'howl', 0.62)
  else if (q.state === 'stunned' && q.left <= 0) {
    if (q.finBroken) act(q, 'track', 0.94)
    else act(q, 'howl', 0.7)
  } else if (q.state === 'howl') {
    q.h = angle(q, s)
    if (q.left <= 0) {
      spray(w, q, 7 + q.phase * 3, 380 + q.phase * 37, (PI * 2) / (7 + q.phase * 3))
      q.doubleDive = q.phase === 3
      dive(w, q, s)
    }
  } else if (q.state === 'burrow') {
    const t = smooth(clamp((1 - q.left / q.duration) * 1.42, 0, 1))
    for (const k of ['x', 'y']) q[k] = q.from[k] + (q.to[k] - q.from[k]) * t
    // Resolve the breach at the *visible* warning ring, even if the
    // original lead point is now beyond a fractured bank.
    keepInside(w, q.to)
    keepInside(w, q)
    if (q.left <= 0) {
      if (range(s, q) < 183) hurt(w, 46)
      if (w.cars[0].spin) return
      w.ev.push(['breach', q.x, q.y])
      if (q.phase > 1 && !q.doubleDive) spray(w, q, 12, 430, PI / 6)
      act(q, 'breach', 0.62)
    }
  } else if (q.state === 'breach') {
    q.height = 82 * sin(PI * clamp(q.left / q.duration, 0, 1))
    if (q.left <= 0) {
      q.height = 0
      if (q.doubleDive) {
        q.doubleDive = false
        dive(w, q, s)
      } else act(q, 'track', 1.18 - q.phase * 0.15)
    }
  }
}
function keepInside(w, q) {
  const size = lakeSize(w)
  q.x = clamp(q.x, w.area - size.x + q.r, w.area + size.x - q.r)
  const limit = Math.min(widthAt(q.x), size.y) - q.r
  q.y = clamp(q.y, -limit, limit)
}
export function frostStep(w, q, hurt) {
  q.age += DT
  q.left -= DT
  q.hit = Math.max(0, q.hit - DT)
  if (q.kind === 'leader') return hunt(w, q, w.cars[0].s, hurt)
  if (q.boss) serpent(w, q, w.cars[0].s, hurt)
  else wolf(w, q, w.cars[0].s, hurt)
  keepInside(w, q)
  if (q.boss) return
  for (const p of w.pillars) {
    if (range(p, q) >= p.r + q.r) continue
    const a = angle(p, q)
    q.x = p.x + cos(a) * (q.r + p.r)
    q.y = p.y + sin(a) * (q.r + p.r)
  }
  for (const other of w.enemies) {
    if (q === other || !other.hp) continue
    const d = range(q, other)
    if (d < q.r + other.r) {
      const a = angle(other, q),
        push = (q.r + other.r - d) / 2
      q.x += cos(a) * push
      q.y += sin(a) * push
    }
  }
  keepInside(w, q)
}
