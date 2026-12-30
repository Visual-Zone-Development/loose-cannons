// Palm Bay sprint. The road, the gates and the combat floor share one outline.
// x always increases towards the finish. Steering and shooting are the race's.
import { DT, KART, TRACKS, clamp, newSim, noIn, setLocate, setTrack, setDetour, step, wrap } from './sim.js'
import { GUNS, giveGun, harm, moveArms, moveGun } from './guns.js'
import { BODY } from './body.js'

export const COVE = 11400,
  LAGOON = 25400,
  FINISH = 34600,
  JUMP = 17600
export const AREAS = [COVE, LAGOON]
export const ROCKS = AREAS.flatMap((x) => [-1, 1].map((d) => ({ x: x + d * 395, y: -d * 265, r: 60 })))
const { sin, cos, atan2, PI, hypot } = Math
const distance = (a, b) => hypot(a.x - b.x, a.y - b.y)
const point = (p, h, d) => ({ x: p.x + cos(h) * d, y: p.y + sin(h) * d })
const angle = (a, b) => atan2(b.y - a.y, b.x - a.x)
const smooth = (v) => v * v * (3 - 2 * v)
// Crests, apexes and landing zones. A tangent is horizontal at each anchor.
const bends = [
  [0, 0],
  [650, 0],
  [1600, -475],
  [2620, 460],
  [3500, -390],
  [4600, 235],
  [5450, 235],
  [6650, -540],
  [7640, 515],
  [8650, -360],
  [9590, 170],
  [10300, 0],
  [12600, 0],
  [13500, 470],
  [14620, -470],
  [15540, 350],
  [16600, 0],
  [18400, 0],
  [19350, -450],
  [20380, 550],
  [21420, -540],
  [22300, 200],
  [22900, 200],
  [24100, 0],
  [26600, 0],
  [27750, -520],
  [28900, 495],
  [29700, -175],
  [30500, -175],
  [31550, 530],
  [32500, -500],
  [33600, 0],
  [FINISH, 0]
]
export function middle(x) {
  const i = bends.findIndex(([end]) => end >= x)
  if (i <= 0) return 0
  const [a, from] = bends[i - 1],
    [b, to] = bends[i]
  return from + (to - from) * smooth((x - a) / (b - a))
}
export const BRIDGES = [
  [4840, 5580],
  [15900, 17430],
  [22200, 23200],
  [29750, 30500]
]
export function widthAt(x) {
  const d = Math.min(Math.abs(x - COVE), Math.abs(x - LAGOON))
  if (d < 1000) return 215 + 390 * smooth(clamp((1000 - d) / 500, 0, 1))
  const slope = (middle(x + 2) - middle(x - 2)) / 4
  const narrow = BRIDGES.reduce((v, [a, b]) => Math.max(v, clamp(Math.min(x - a, b - x) / 200, 0, 1)), 0)
  return (210 - 87 * smooth(narrow)) * hypot(1, slope)
}

// Reef slalom and split lines. Orange strips reward the tighter gap.
export const REEFS = [
  [1520, -125],
  [2660, 125],
  [3560, -115],
  [6070, 0],
  [6690, -130],
  [7600, 130],
  [8660, -125],
  [9540, 100],
  [13450, 125],
  [14650, -110],
  [15540, 90],
  [18550, 0],
  [19400, -130],
  [20400, 128],
  [21400, -122],
  [23750, 0],
  [27750, -122],
  [28900, 130],
  [29590, -120],
  [30900, 0],
  [31550, 110],
  [32500, -105],
  [33900, 0]
].map(([x, o]) => ({ x, y: middle(x) + o, r: o ? 77 : 58 }))
export const PADS = [
  [2010, 0],
  [5020, 0],
  [6070, -139],
  [9710, -54],
  [13630, -30],
  [17100, 0],
  [18550, 144],
  [22600, 0],
  [23750, -141],
  [28200, 0],
  [30100, 0],
  [30900, 142],
  [33900, -140]
].map(([x, o]) => ({ x, y: middle(x) + o, h: atan2(middle(x + 5) - middle(x - 5), 10) }))
export const SECTIONS = [
  [3890, 'REEF SLALOM'],
  [5900, 'PIER RUN'],
  [COVE, 'CRAB COVE'],
  [15700, 'PALM CUTS'],
  [18400, 'BOARDWALK JUMP'],
  [22100, 'RIPTIDE BENDS'],
  [LAGOON, 'KING CLAW'],
  [30700, 'NEEDLE POINT'],
  [FINISH, 'HOME STRETCH']
]
export const GUN = { ...GUNS.twin, continuous: true, carry: 0, speed: 1720, life: 1.1 }
export const CLAW_HP = 192
export const edge = (x, sign) => middle(x) + sign * widthAt(x)
function bound(p, r, lo, hi) {
  const x = clamp(p.x, lo + r, hi - r)
  const y = clamp(p.y, edge(x, -1) + r, edge(x, 1) - r)
  const hit = x !== p.x || y !== p.y
  p.x = x
  p.y = y
  return hit
}
function separate(a, b, radius) {
  const d = distance(a, b)
  if (d >= radius) return false
  Object.assign(a, point(b, angle(b, a), radius))
  return true
}

export const types = {
  snap: { hp: 88, r: 35, speed: 264 },
  lob: { hp: 120, r: 40, speed: 155 },
  shell: { hp: 128, r: 45, speed: 191 },
  king: { hp: 1664, r: 94, speed: 155 }
}
const waves = [
  ['snap', 'lob', 'snap', 'snap'],
  ['snap', 'lob', 'snap', 'lob'],
  ['shell', 'lob', 'shell', 'lob']
]
const spawns = [
  [-185, -252],
  [292, 126],
  [115, -370],
  [-108, 290]
]
export function partAt(q, side) {
  if (!side) return point(q, q.h, -92)
  const hand = point(q, q.h + side * 0.88, 120)
  const reach = extension(q, side)
  if (!reach) return hand
  const end = point(q, q.h, distance(q, q.target))
  return { x: hand.x + (end.x - hand.x) * reach, y: hand.y + (end.y - hand.y) * reach }
}
export function extension(q, side) {
  if (q.attack !== 'slam' || q.side !== side) return 0
  return q.state === 'warn' ? clamp((0.22 - q.left) / 0.2, 0, 1) : q.state === 'embedded' ? 1 : 0
}
function spawn(w) {
  const boss = w.area === LAGOON
  w.enemies = (boss ? ['king'] : waves[w.wave]).map((kind, i) => {
    const [x, y] = boss ? [86, 0] : spawns[(i + w.wave) % 4]
    const q = {
      ...types[kind],
      kind,
      boss,
      x: w.area + x,
      y,
      h: PI,
      i,
      turn: 0,
      age: -i * 0.14,
      state: 'rise',
      left: boss ? 2 : 0.52,
      hit: 0,
      parts: boss ? [CLAW_HP, CLAW_HP] : [],
      phase: 1,
      weak: 0,
      stagger: 0
    }
    if (!boss && distance(q, w.cars[0].s) < 180) q.y = -q.y
    q.h = angle(q, w.cars[0].s)
    return q
  })
  w.ev.push(['surface', w.area, 0])
}

export function newChallenge(mode = 'run') {
  if (!Object.hasOwn(TRACKS, 'claw'))
    Object.defineProperty(TRACKS, 'claw', {
      value: {
        name: 'Palm Bay',
        setting: 'seaside',
        W: FINISH + 1200,
        H: 3000,
        ponds: [],
        S: Array.from({ length: FINISH / 10 + 100 }, (_, i) => [10 * i, middle(i * 10)])
      }
    })
  setTrack('claw')
  setLocate((s) => [Math.round(s.x / 10), 0])
  setDetour(null)
  const s = newSim(),
    car = { id: 0, s, health: BODY.health, spin: 0, safe: 0, turn: 0, calm: 9, height: 0, air: 0, gap: 0 }
  giveGun(car)
  const w = {
    track: 'claw',
    mode,
    guns: true,
    t: 0,
    ev: [],
    cars: [car],
    level: { wreck: 2 },
    gate: 0,
    traps: [],
    hazards: [],
    shots: [],
    fire: [],
    enemies: [],
    area: 0,
    wave: 0,
    kills: 0,
    splits: {},
    cleared: mode === 'boss' ? 1 : 0,
    entered: 0,
    wrecks: 0,
    challenge: { hit: shootTarget, aim: assist, gun: GUN },
    used: new Set(),
    race: { count: 0, strips: [] }
  }
  const x = mode === 'run' ? 200 : AREAS[w.cleared] - 518
  Object.assign(s, { x, px: x, h: 0, ph: 0, y: 0, py: 0 })
  if (mode !== 'run') enterArea(w)
  return w
}

function enterArea(w) {
  w.area = AREAS[w.cleared]
  w.cars[0].health = BODY.health
  w.entered = w.t
  w.wave = 0
  w.fire = []
  spawn(w)
}
function clear(w) {
  w.splits[w.area === COVE ? 'swarm' : 'boss'] = w.t - w.entered
  w.ev.push(['unlocked', w.area + 845, 0])
  w.cleared++
  w.area = 0
  w.fire = []
  w.enemies = []
  if (w.mode !== 'run') w.time = w.t
}
function state(q, name, secs) {
  q.state = name
  q.left = q.duration = secs
  q.stagger = 0
}
function stumble(w, q, seconds) {
  state(q, 'stunned', seconds)
  w.ev.push(['stagger', q.x, q.y])
}
function assist(w, look) {
  for (const b of w.fire) look(b.x, b.y, b.vx, b.vy, 0.13)
  for (const q of w.enemies) {
    if (q.state === 'rise' || !q.hp) continue
    look(q.x, q.y, 0, 0, 0.13)
    if (q.boss)
      for (const d of [-1, 0, 1]) {
        if (d && !q.parts[d < 0 ? 0 : 1]) continue
        const p = partAt(q, d)
        look(p.x, p.y, 0, 0, 0.085)
      }
  }
}
function shootTarget(w, shot, power) {
  const { x, y } = shot
  for (const b of w.fire)
    if (b.live && distance(shot, b) < 33) {
      b.live = false
      w.ev.push(['burst', x, y])
      return true
    }
  if ((w.area ? ROCKS : REEFS).some((r) => distance(shot, r) < r.r)) {
    w.ev.push(['dent', x, y])
    return true
  }
  for (const q of w.enemies) {
    if (!q.hp || q.state === 'rise') continue
    for (let i = 0; i < q.parts.length; i++) {
      const side = i ? 1 : -1
      const claw = partAt(q, side)
      if (!q.parts[i] || distance(shot, claw) > 50) continue
      q.parts[i] = Math.max(0, q.parts[i] - power)
      q.ping = side
      q.hit = 0.12
      w.ev.push(['armour', x, y])
      if (!q.parts[i]) w.ev.push(['breakClaw', claw.x, claw.y, q.h, side])
      if ((q.state === 'warn' && q.attack === 'slam' && q.side === side && (q.stagger += power) >= 48) || (!q.parts[i] && q.state !== 'stunned'))
        stumble(w, q, 1.05)
      return true
    }
    const weak = q.boss && distance(shot, partAt(q, 0)) < 46
    if (!weak && distance(shot, q) > q.r + 6) continue
    const armour = (q.kind === 'shell' || q.boss) && cos(angle(q, shot) - q.h) > -0.15 && q.state !== 'stunned'
    const damage = weak ? power * 2 : armour ? power / 2 : power
    q.hp = Math.max(0, q.hp - damage)
    q.hit = 0.1
    q.ping = 0
    if (weak) q.weak = 0.22
    w.ev.push([weak ? 'critical' : armour ? 'armour' : 'ping', x, y])
    if (q.hp <= 0) {
      if (!q.boss) w.kills++
      w.ev.push([q.boss ? 'collapse' : 'pop', q.x, q.y, q])
      for (const b of w.fire) if (b.source === q) b.live = false
    } else {
      if (!q.boss) Object.assign(q, point(q, shot.a, 6))
      if (q.boss && q.hp <= types.king.hp * (q.phase === 1 ? 0.69 : 0.34) && q.phase < 3) {
        q.phase++
        q.frenzy = q.phase === 3
        w.ev.push(['frenzy', q.x, q.y, q.phase])
        q.turn = 0
        if (q.state === 'walk' || q.state === 'rest') q.left = Math.min(q.left, 0.25)
      }
      if (q.kind === 'snap' && q.state === 'warn' && (q.stagger += damage) >= 48) stumble(w, q, 0.55)
    }
    return true
  }
  return false
}

function hurt(w, n) {
  const car = w.cars[0]
  if (w.t < (w.immune ?? 0) || !harm(w, car, n, null)) return
  w.immune = w.t + 0.6
  if (car.spin) {
    w.wrecks++
    w.respawn = w.area - 550
    w.fire = []
    w.shots = []
  }
}
// Aim ahead once, then lock the lane. Changing direction during the wind-up
// evades a charge. The shot patterns leave gaps and every round is destructible.
const patterns = [
  ['slam', 'charge', 'barrage', 'charge', 'slam', 'burst'],
  ['burst', 'charge', 'slam', 'barrage', 'charge'],
  ['burst', 'charge', 'barrage', 'slam', 'burst', 'charge']
]
function warn(w, q, car) {
  let attack = q.boss
    ? patterns[q.phase - 1][q.turn % patterns[q.phase - 1].length]
    : q.kind === 'lob'
      ? 'barrage'
      : q.kind === 'shell' && q.turn % 2 === 0
        ? 'burst'
        : 'charge'
  if (attack === 'slam') {
    const i = q.turn % 2
    q.side = q.parts[i] ? (i ? 1 : -1) : q.parts[0] ? -1 : 1
    if ((!q.parts[0] && !q.parts[1]) || distance(q, car) > 455) attack = 'charge'
  }
  q.turn++
  q.struck = false
  q.attack = attack
  const wind = q.boss ? [0, 0.84, 0.71, 0.6][q.phase] : q.kind === 'shell' ? 0.55 : 0.48
  const lead = wind * (q.turn % 3 === 0 ? 0.34 : 0.82) + (attack === 'charge' ? Math.min(0.32, distance(q, car) / 1800) : 0)
  const predicted = { x: car.x + car.vx * lead, y: car.y + car.vy * lead }
  bound(predicted, 22, w.area - 850, w.area + 850)
  q.h = angle(q, predicted)
  q.target = point(q, q.h, Math.min(distance(q, predicted), attack === 'slam' ? 310 : 1600))
  q.range = q.boss ? 1180 : q.kind === 'shell' ? 840 : 590
  q.radius = 165
  state(q, 'warn', wind)
  if (attack === 'burst' || attack === 'barrage') {
    const ring = attack === 'burst',
      n = ring ? 10 + q.phase * 3 : q.boss ? 3 + 2 * (q.phase - 1) : 5
    q.rays = Array.from({ length: n }, (_, i) => q.h + (ring ? (i * 2 * PI) / n : (i - (n - 1) / 2) * (q.boss ? 0.25 : 0.32)))
  }
  w.ev.push(['windup', q.x, q.y, attack])
}
function volley(w, q, rays) {
  const speed = q.boss ? 365 + 56 * q.phase : 437
  for (const h of rays) {
    const p = point(q, h, q.r * 0.85)
    w.fire.push({ ...p, source: q, live: true, t: 0, span: 3.8, vx: cos(h) * speed, vy: sin(h) * speed })
  }
  w.ev.push(['volley', q.x, q.y])
}
function launch(w, q) {
  const car = w.cars[0].s
  if (q.attack === 'barrage' || q.attack === 'burst') {
    volley(w, q, q.rays)
    q.echo = q.boss && q.phase >= 2 && q.attack === 'burst'
    state(q, 'rest', q.echo ? 0.66 : 0.35)
  } else if (q.attack === 'slam') {
    w.ev.push(['slam', q.target.x, q.target.y])
    if (distance(car, q.target) < q.radius) hurt(w, 48)
    else if (distance(car, q.target) < q.radius + 80) w.ev.push(['dodge', car.x, car.y])
    state(q, 'embedded', 0.82)
  } else {
    q.travel = 0
    state(q, 'dash', q.range / (q.boss ? 1250 + q.phase * 65 : 985))
    w.ev.push(['volley', q.x, q.y])
  }
}
function updateEnemy(w, q) {
  const car = w.cars[0].s
  q.hit = Math.max(0, q.hit - DT)
  q.weak = Math.max(0, q.weak - DT)
  q.age += DT
  if (q.age < 0) return
  q.left -= DT
  const d = distance(q, car),
    h = angle(q, car)
  if (q.state === 'rise') {
    if (q.left <= 0) {
      state(q, 'walk', 0.4 + q.i * 0.22)
      w.ev.push(['emerge', q.x, q.y, q.boss])
    }
    return
  }
  const speed = q.speed * (q.frenzy ? 1.55 : 1)
  if (q.state === 'rest' && q.echo && q.left < 0.26) {
    q.echo = false
    volley(
      w,
      q,
      q.rays.map((a) => a + PI / q.rays.length)
    )
  }
  if (q.state === 'walk') {
    const turn = (q.boss ? 1.5 : 4) * DT
    q.h += clamp(wrap(h - q.h), -turn, turn)
    const gap = q.kind === 'lob' ? 350 : q.boss ? 205 : 95
    const march = clamp((d - gap) / 70, -0.45, 1)
    const a = h + (q.i % 2 ? 1 : -1) * 0.4
    Object.assign(q, point(q, a, march * speed * DT))
    if (q.left <= 0 && (d < (q.kind === 'snap' ? 513 : 1250) || q.boss)) warn(w, q, car)
  } else if (q.state === 'dash') {
    const travel = Math.min(q.range - q.travel, (DT * q.range) / q.duration)
    q.travel += travel
    Object.assign(q, point(q, q.h, travel))
    if (d < q.r + 24 && !q.struck) {
      q.struck = true
      hurt(w, q.boss ? 46 : q.kind === 'shell' ? 40 : 31)
    }
    if (q.left <= 0) {
      if (!q.struck && d < 190) w.ev.push(['dodge', car.x, car.y])
      state(q, 'rest', 0.32)
    }
  } else if (q.left <= 0) {
    if (q.state === 'warn') launch(w, q)
    else {
      q.struck = false
      state(q, 'walk', q.boss ? 0.6 - 0.12 * q.phase : 0.39 + q.i * 0.09)
    }
  }
  const r = q.r + 10
  const wall = bound(q, r, w.area - 790, w.area + 790)
  let hit = false
  for (const rock of ROCKS) if (separate(q, rock, r + rock.r)) hit = true
  if ((hit || wall) && q.state === 'dash') {
    if (hit) stumble(w, q, q.boss ? 1.26 : 0.74)
    else state(q, 'rest', 0.31)
  }
  if (!q.boss && q.state === 'walk')
    for (const other of w.enemies) {
      if (q !== other && other.age > 0) separate(q, other, q.r + other.r)
    }
  if (q.boss) separate(car, q, q.r + 18)
  else if (q.state === 'walk' && distance(q, car) < q.r + 17) {
    hurt(w, 26)
    if (!car.spin) state(q, 'rest', 0.52)
  }
}

function fight(w) {
  const car = w.cars[0]
  if (car.spin) return
  for (const q of w.enemies) {
    if (q.hp) updateEnemy(w, q)
    if (car.spin) return
  }
  for (const b of w.fire) {
    if (!b.live) continue
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t += DT
    const blocked = ROCKS.some((r) => distance(b, r) < r.r + 10) || bound(b, 8, w.area - 850, w.area + 850)
    const impact = !blocked && distance(b, car.s) < 40
    if (impact || blocked || b.t >= b.span) {
      if (impact) hurt(w, b.source.boss ? 35 : 32)
      if (car.spin) return
      b.live = false
      w.ev.push(['burst', b.x, b.y])
    }
  }
  w.fire = w.fire.filter((b) => b.live)
  w.enemies = w.enemies.filter((q) => q.hp)
  if (!w.enemies.length) {
    if (w.area === LAGOON || w.wave === 2) clear(w)
    else {
      w.wave++
      spawn(w)
    }
  }
}

function rail(w, s) {
  const lo = w.area ? w.area - 850 : w.cleared ? AREAS[w.cleared - 1] - 850 : 0
  const hi = w.area ? w.area + 850 : FINISH + 400
  const x = s.x,
    y = s.y
  bound(s, 24, lo, hi)
  for (const rock of w.area ? ROCKS : REEFS) separate(s, rock, rock.r + 22)
  const dx = x - s.x,
    dy = y - s.y,
    d = hypot(dx, dy)
  if (!d) return
  let nx = dx / d,
    ny = dy / d
  if (dy && !dx && Math.abs(s.y - edge(s.x, ny)) < 25) {
    const slope = (edge(s.x + 1, ny) - edge(s.x - 1, ny)) / 2
    // Resolve along the normal. A vertical clamp alone carries the car around
    // corners for free when the driver holds right against the rail.
    if (!w.area) {
      const correction = (dy * slope) / (1 + slope * slope)
      s.x += correction
      s.y = edge(s.x, ny) - ny * 24
    }
    ny /= hypot(1, slope)
    nx = -ny * slope
  }
  const v = nx * s.vx + ny * s.vy
  if (v <= 0) return
  if (!w.area && cos(s.h) * nx + sin(s.h) * ny > 0.34) {
    s.boost = 0
    s.vx *= 0.88
    s.vy *= 0.88
  }
  s.vx -= v * nx * 1.12
  s.vy -= v * ny * 1.12
  if (v > 150) {
    w.ev.push(['wall', v, s.x, s.y])
    if (!w.area) {
      s.boost = 0
      s.vx *= 0.57
      s.vy *= 0.57
    }
  }
}

export function tickChallenge(w, input, style = 'go') {
  if (w.time) return
  const car = w.cars[0],
    s = car.s,
    wrecked = car.spin > 0
  w.t += DT
  if (!wrecked) {
    const launchSpeed = s.vx
    step(s, input, style, KART)
    if (car.air) {
      s.vx = launchSpeed
      s.x = s.px + s.vx * DT
    }
    w.ev.push(...s.ev.splice(0).filter((e) => e[0] !== 'lap'))
  }
  moveGun(w, car, wrecked ? noIn() : input)
  if (wrecked && !car.spin) {
    const x = w.respawn
    Object.assign(s, { x, px: x, y: 0, py: 0, vx: 0, vy: 0, h: 0, ph: 0, yaw: 0, drift: false, charge: 0 })
    giveGun(car)
    car.safe = 0.6
    car.gap = 0
    if (w.area === COVE) w.kills = w.wave * 4
    spawn(w)
  }
  moveArms(w)
  if (!w.area && s.x >= AREAS[w.cleared] - 680) enterArea(w)
  if (w.area) fight(w)
  rail(w, s)
  for (const pad of PADS)
    if (!w.used.has(pad) && !car.air && distance(pad, s) < 54) {
      w.used.add(pad)
      s.boost = 0.72
      s.boostN = 2
      w.ev.push(['strip', car], ['boost', 2])
    }
  if (s.x >= JUMP && s.px < JUMP && !car.air) {
    s.vx = Math.max(s.vx, 560)
    car.air = car.airFor = 0.72
    w.ev.push(['jump', car])
  }
  if (car.air > 0) {
    car.air = Math.max(0, car.air - DT)
    car.height = 86 * sin((PI * car.air) / car.airFor)
    if (!car.air) w.ev.push(['land', car])
  } else car.height = clamp(1 - (JUMP - s.x) / 170, 0, 1) * (s.x < JUMP ? 17 : 0)
  for (const center of AREAS)
    if (s.px < center + 900 && s.x >= center + 900) {
      s.boost = 1
      s.boostN = 2
      w.ev.push(['boost', 2])
    }
  if (s.x >= FINISH && w.cleared === 2) {
    w.time = w.t
    w.splits.drive = w.time - w.splits.swarm - w.splits.boss
  }
}
