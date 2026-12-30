// Palm Bay sprint. The road, the gates and the combat floor share one outline.
// x always increases towards the finish. Steering and shooting are the race's.
import { DT, KART, TRACKS, clamp, newSim, noIn, setLocate, setTrack, setDetour, step, wrap } from './sim.js'
import { giveGun, harm, moveArms, moveGun } from './guns.js'
import { BODY } from './body.js'

export const COVE = 6250,
  LAGOON = 14400,
  FINISH = 18300,
  JUMP = 10000
export const AREAS = [COVE, LAGOON]
export const ROCKS = AREAS.flatMap((x) => [-1, 1].map((d) => ({ x: x + d * 395, y: -d * 265, r: 60 })))
const { sin, cos, atan2, PI, hypot } = Math
const distance = (a, b) => hypot(a.x - b.x, a.y - b.y)
const point = (p, h, d) => ({ x: p.x + cos(h) * d, y: p.y + sin(h) * d })
const angle = (a, b) => atan2(b.y - a.y, b.x - a.x)
const smooth = (v) => v * v * (3 - 2 * v)
const bends = [
  [350, 4820, 430],
  [7490, 9700, -330],
  [10640, 13000, 410],
  [15500, 18050, -240]
]
export function middle(x) {
  for (const [a, b, r] of bends)
    if (x > a && x < b) {
      const t = (x - a) / (b - a)
      return r * sin(t * PI * 2) * sin(t * PI) ** 2
    }
  return 0
}
export function widthAt(x) {
  const d = Math.min(Math.abs(x - COVE), Math.abs(x - LAGOON))
  if (d < 1000) return 215 + 390 * smooth(clamp((1000 - d) / 500, 0, 1))
  return 215 * hypot(1, (middle(x + 2) - middle(x - 2)) / 4)
}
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

const types = {
  snap: { hp: 32, r: 33, speed: 166 },
  lob: { hp: 48, r: 38, speed: 94 },
  shell: { hp: 64, r: 43, speed: 112 },
  king: { hp: 640, r: 94, speed: 75 }
}
const waves = [
  ['snap', 'snap', 'snap', 'snap'],
  ['snap', 'lob', 'snap', 'lob'],
  ['shell', 'snap', 'shell', 'snap']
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
      parts: boss ? [96, 96] : [],
      key: 0,
      stagger: 0
    }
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
        S: Array.from({ length: 1901 }, (_, i) => [10 * i, middle(i * 10)])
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
    challenge: { hit: shootTarget, aim: assist },
    race: { count: 0, strips: [] }
  }
  const x = mode === 'run' ? 200 : AREAS[w.cleared] - 518
  Object.assign(s, { x, px: x, h: 0, ph: 0, y: 0, py: 0 })
  if (mode !== 'run') enterArea(w)
  return w
}

function enterArea(w) {
  w.area = AREAS[w.cleared]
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
  if (w.area && ROCKS.some((r) => distance(shot, r) < r.r)) {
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
      if ((q.state === 'warn' && q.attack === 'slam' && q.side === side && (q.stagger += power) >= 32) || (!q.parts[i] && q.state !== 'stunned'))
        stumble(w, q, 1.75)
      return true
    }
    const key = q.boss && distance(shot, partAt(q, 0)) < 40
    if (!key && distance(shot, q) > q.r + 6) continue
    const armour = (q.kind === 'shell' || q.boss) && cos(angle(q, shot) - q.h) > -0.15 && q.state !== 'stunned'
    const damage = key ? power * 2 : armour ? power / 2 : power
    q.hp = Math.max(0, q.hp - damage)
    q.hit = 0.1
    q.ping = 0
    if (key) q.key = 0.22
    w.ev.push([key ? 'critical' : armour ? 'armour' : 'ping', x, y])
    if (q.hp <= 0) {
      if (!q.boss) w.kills++
      w.ev.push([q.boss ? 'collapse' : 'pop', q.x, q.y, q])
      for (const b of w.fire) if (b.source === q) b.live = false
    } else {
      if (!q.boss) Object.assign(q, point(q, shot.a, 6))
      if (q.boss && q.hp <= 160 && !q.frenzy) {
        q.frenzy = true
        w.ev.push(['frenzy', q.x, q.y])
      }
      if (q.state === 'warn' && q.attack !== 'slam' && (q.stagger += damage) >= (q.boss ? 64 : 32)) stumble(w, q, q.boss ? 1.35 : 0.7)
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
  }
}
function warn(w, q, car) {
  const attacks = ['slam', 'charge', 'barrage', 'slam', 'barrage', 'charge']
  let attack = q.boss ? attacks[q.turn % attacks.length] : q.kind === 'lob' ? 'barrage' : 'charge'
  if (attack === 'slam') {
    const i = q.turn % 2
    q.side = q.parts[i] ? (i ? 1 : -1) : q.parts[0] ? -1 : 1
    if ((!q.parts[0] && !q.parts[1]) || distance(q, car) > 445) attack = 'charge'
  }
  q.turn++
  q.attack = attack
  q.h = angle(q, car)
  q.target = point(q, q.h, Math.min(distance(q, car), attack === 'slam' ? 365 : 720))
  q.range = q.boss ? 850 : q.kind === 'shell' ? 595 : 335
  q.radius = q.boss ? 146 : 62
  state(q, 'warn', q.boss ? (q.frenzy ? 0.78 : 1.02) : 0.76)
  w.ev.push(['windup', q.x, q.y, attack])
}
function launch(w, q) {
  const car = w.cars[0].s
  if (q.attack === 'barrage') {
    const span = q.boss ? 1.03 : 1.14
    for (const i of q.boss ? [-1, 0, 1] : [0]) {
      const dest = point(q.target, q.h + PI / 2, i * 132)
      w.fire.push({ x: q.x, y: q.y, dest, source: q, live: true, t: 0, span, vx: (dest.x - q.x) / span, vy: (dest.y - q.y) / span })
    }
    w.ev.push(['volley', q.x, q.y])
    state(q, 'rest', 0.85)
  } else if (q.attack === 'slam') {
    w.ev.push(['slam', q.target.x, q.target.y])
    if (distance(car, q.target) < q.radius) hurt(w, 30)
    else if (distance(car, q.target) < q.radius + 80) w.ev.push(['dodge', car.x, car.y])
    state(q, 'embedded', 1.65)
  } else {
    q.travel = 0
    state(q, 'dash', q.range / (q.boss ? 950 : 735))
    w.ev.push(['volley', q.x, q.y])
  }
}
function updateEnemy(w, q) {
  const car = w.cars[0].s
  q.hit = Math.max(0, q.hit - DT)
  q.key = Math.max(0, q.key - DT)
  q.age += DT
  if (q.age < 0) return
  q.left -= DT
  const d = distance(q, car),
    h = angle(q, car)
  if (q.state === 'rise') {
    if (q.left <= 0) {
      state(q, 'walk', 0.55 + q.i * 0.32)
      w.ev.push(['emerge', q.x, q.y, q.boss])
    }
    return
  }
  const speed = q.speed * (q.frenzy ? 1.55 : 1)
  if (q.state === 'walk') {
    const turn = (q.boss ? 1.5 : 4) * DT
    q.h += clamp(wrap(h - q.h), -turn, turn)
    const gap = q.kind === 'lob' ? 350 : q.boss ? 205 : 95
    const march = clamp((d - gap) / 70, -0.45, 1)
    const a = h + (q.i % 2 ? 1 : -1) * 0.4
    Object.assign(q, point(q, a, march * speed * DT))
    if (q.left <= 0 && (d < (q.kind === 'snap' ? 322 : 675) || q.boss)) warn(w, q, car)
  } else if (q.state === 'dash') {
    const travel = Math.min(q.range - q.travel, (DT * q.range) / q.duration)
    q.travel += travel
    Object.assign(q, point(q, q.h, travel))
    if (d < q.r + 24 && !q.struck) {
      q.struck = true
      hurt(w, q.boss ? 32 : 18)
    }
    if (q.left <= 0) {
      if (!q.struck && d < 190) w.ev.push(['dodge', car.x, car.y])
      state(q, 'rest', 0.72)
    }
  } else if (q.left <= 0) {
    if (q.state === 'warn') launch(w, q)
    else {
      q.struck = false
      state(q, 'walk', q.frenzy ? 0.42 : q.boss ? 0.88 : 0.9 + q.i * 0.18)
    }
  }
  const r = q.r + 10
  let hit = bound(q, r, w.area - 790, w.area + 790)
  for (const rock of ROCKS) if (separate(q, rock, r + rock.r)) hit = true
  if (hit && q.state === 'dash') stumble(w, q, q.boss ? 2.05 : 0.88)
  if (!q.boss && q.state === 'walk')
    for (const other of w.enemies) {
      if (q !== other && other.age > 0) separate(q, other, q.r + other.r)
    }
  if (q.boss) separate(car, q, q.r + 18)
}

function fight(w) {
  for (const q of w.enemies) if (q.hp) updateEnemy(w, q)
  for (const b of w.fire) {
    if (!b.live) continue
    b.x += b.vx * DT
    b.y += b.vy * DT
    b.t += DT
    if (b.t >= b.span) {
      if (distance(b, w.cars[0].s) < 72) hurt(w, 20)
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
  for (const rock of ROCKS) separate(s, rock, rock.r + 22)
  const dx = x - s.x,
    dy = y - s.y,
    d = hypot(dx, dy)
  if (!d) return
  let nx = dx / d,
    ny = dy / d
  if (dy && !dx && Math.abs(s.y - edge(s.x, ny)) < 25) {
    const slope = (edge(s.x + 1, ny) - edge(s.x - 1, ny)) / 2
    ny /= hypot(1, slope)
    nx = -ny * slope
  }
  const v = nx * s.vx + ny * s.vy
  if (v <= 0) return
  s.vx -= v * nx * 1.12
  s.vy -= v * ny * 1.12
  if (v > 150) w.ev.push(['wall', v, s.x, s.y])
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
  }
  moveArms(w)
  if (!w.area && s.x >= AREAS[w.cleared] - 680) enterArea(w)
  if (w.area) fight(w)
  rail(w, s)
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
