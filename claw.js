// Palm Bay sprint. The road, the gates and the combat floor share one outline.
// x always increases towards the finish. Steering and shooting are the race's.
import { DT, KART, TRACKS, clamp, newSim, noIn, setLocate, setTrack, setDetour, step, wrap } from './sim.js'
import { GUNS, giveGun, harm, moveArms, moveGun } from './guns.js'
import { roll } from './race.js'
import {
  walls,
  breakIce,
  crossIce,
  blockHP,
  pineRoute,
  frostLoadout,
  spawnFrost,
  frostHit,
  frostStep,
  spinShard,
  handling,
  lakeSize,
  throat
} from './pinepass.js'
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
function centerline(x, derivative) {
  const i = bends.findIndex(([end]) => end >= x)
  if (i <= 0) return 0
  const [a, from] = bends[i - 1],
    [b, to] = bends[i]
  const t = (x - a) / (b - a)
  if (derivative) return ((to - from) * 6 * t * (1 - t)) / (b - a)
  return from + (to - from) * smooth(t)
}
export function middle(x) {
  return centerline(x, false)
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
// Each shot keeps its original profile until impact, even after switching.
const base = { ...GUNS.twin, continuous: true, carry: 0 }
export const GUN = {
  ...base,
  id: 'twin',
  label: 'Twin',
  role: 'Long-range pairs',
  detail: 'Twin Blaster • Fast, accurate fire across the entire arena.',
  speed: 1850,
  life: 1.1,
  tint: '#ff8c18',
  sizeScale: 1.3
}
export const WEAPONS = [
  GUN,
  {
    ...base,
    id: 'scatter',
    label: 'Scatter',
    role: 'Small crabs ×2',
    detail: 'Scatter • Double damage to small crabs. Get close.',
    speed: 1640,
    life: 0.46,
    gap: 0.34,
    harm: 9,
    spread: [-0.24, -0.12, 0, 0.12, 0.24],
    tint: '#ff4081',
    sizeScale: 1.2
  },
  {
    ...base,
    id: 'harpoon',
    label: 'Harpoon',
    role: 'Rear hits +50%',
    detail: 'Harpoon • Pierces shots. +50% on the gold spot.',
    speed: 2160,
    life: 1,
    gap: 0.43,
    harm: 48,
    spread: [0],
    tint: '#11deff',
    sizeScale: 1.9
  },
  {
    ...base,
    id: 'vulcan',
    label: 'Vulcan',
    role: 'Claws +60%',
    detail: 'Vulcan • +60% to claws. Interrupt a raised claw.',
    speed: 1700,
    life: 0.68,
    gap: 0.064,
    harm: 7,
    spread: [0],
    tint: '#9bff46',
    sizeScale: 0.98
  },
  {
    ...base,
    id: 'flak',
    label: 'Flak',
    role: 'Blasts volleys',
    detail: 'Flak • Impacts clear clusters of incoming shots.',
    speed: 1490,
    life: 0.92,
    gap: 0.32,
    harm: 33,
    spread: [0],
    tint: '#c589ff',
    sizeScale: 1.7
  }
]

// Generate one shared draw per run, never per driver. Each block deals every
// pairing of a crowd weapon with a precision weapon once. The run number
// is saved so reopening the game doesn't restart the sequence.
const pairs = ['scatter', 'flak'].flatMap((crowd) =>
  ['harpoon', 'vulcan'].map((boss) => [GUN, ...[crowd, boss].map((id) => WEAPONS.find((g) => g.id === id))])
)
function shuffledPairs(block) {
  const draw = { seed: (((block + 1) * 48271) % 2147483646) + 1 }
  const deck = [...pairs]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(roll(draw) * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
export function runLoadout(run) {
  const block = Math.floor(run / pairs.length)
  const deck = shuffledPairs(block)
  // Only swap the first two so the last card of the previous block is stable.
  if (block && deck[0] === shuffledPairs(block - 1).at(-1)) [deck[0], deck[1]] = [deck[1], deck[0]]
  return deck[run % pairs.length]
}

export const CLAW_HP = 280
export const STUN = 3.4
export const GATE_RADIUS = 76
export const GATE_BONUS = 1.5
// Each approach has five precision gates. Shoot the target, then drive
// through its posts. Crossings resolve once, including on a miss.
// Each pair gives a centerline anchor and a signed distance across the road.
// Slide both posts along the normal, keeping the heading at the anchor.
export const TARGETS = [
  [
    [960, 86],
    [3130, -94],
    [4510, 82],
    [5590, -58],
    [8260, 82]
  ],
  [
    [13040, -88],
    [15050, 82],
    [16890, 0],
    [19030, 94],
    [21680, -90]
  ],
  [
    [27100, 90],
    [28420, -86],
    [29900, 0],
    [31980, 92],
    [33050, -88]
  ]
].flatMap((gates, leg) =>
  gates.map(([roadX, offset]) => {
    const h = atan2(centerline(roadX, true), 1)
    return { x: roadX - sin(h) * offset, y: middle(roadX) + cos(h) * offset, h, roadX, leg }
  })
)

export function gateProgress(g, x, y) {
  return (x - g.x) * cos(g.h) + (y - g.y) * sin(g.h)
}

function crossGates(w, s) {
  const { middle, widthAt } = w.route
  for (const g of w.targets) {
    if (g.done || g.leg !== w.cleared) continue
    const before = gateProgress(g, s.px, s.py)
    const after = gateProgress(g, s.x, s.y)
    if (before >= 0 || after < 0) continue

    // Intersect the swept movement with the gate, including diagonal drifts.
    // A different bend can cross the same infinite line farther up the track.
    const t = before / (before - after)
    const x = s.px + (s.x - s.px) * t
    const y = s.py + (s.y - s.py) * t
    if (hypot(x - g.roadX, y - middle(g.roadX)) > widthAt(g.roadX)) continue
    g.done = true
    g.won = g.lit && hypot(x - g.x, y - g.y) <= GATE_RADIUS + 1e-9
    if (g.won) {
      w.scores[g.leg]++
      s.boost = Math.max(s.boost, 0.48)
      s.boostN = 2
      w.ev.push(['scoreGate', g.x, g.y, g.leg])
    } else w.ev.push(['missGate', g.x, g.y, g.lit])
  }
}
export const edge = (x, sign) => middle(x) + sign * widthAt(x)
function bound(p, r, lo, hi, boundary = edge) {
  const x = clamp(p.x, lo + r, hi - r)
  const y = clamp(p.y, boundary(x, -1) + r, boundary(x, 1) - r)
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
  king: { hp: 1480, r: 94, speed: 155 }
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
export const ESCAPE_DAMAGE = 64
export const SWEEP_ARC = 1.38
export const SWEEP_REACH = 330
export const GRAB_REACH = 250
const TOSS_TIME = 0.55
export const GRAB_WIDTH = 76

// Local coordinates in the shell's frame. The model, aim assist and damage
// tests use the same joint positions, including the moving end of a sweep.
export function clawPose(q, side) {
  const wind = q.state === 'warn'
  const t = clamp(1 - q.left / (q.duration || 1), 0, 1)
  let f = 0,
    x = 76,
    z = 92 * side,
    yaw = -0.38 * side
  if (q.attack === 'guard' && (wind || q.state === 'guard')) {
    f = wind ? smooth(t) : 1
    x = 110
    z = side * 43
    yaw = -side * 1.15
  } else if (q.side === side) {
    if (q.attack === 'slam' && (wind || q.state === 'embedded')) {
      f = wind ? smooth(clamp((0.22 - q.left) / 0.2, 0, 1)) : 1
      x = distance(q, q.target)
      z = yaw = 0
    } else if (q.attack === 'grab' && (wind || q.state === 'reach' || q.state === 'grip')) {
      f = wind ? smooth(t) * 0.42 : 1
      x = wind ? 160 : q.state === 'grip' ? q.hold.x : 145 + (GRAB_REACH - 145) * clamp(t * 3, 0, 1)
      z = q.state === 'grip' ? q.hold.z : 0
      yaw = 0
    } else if (q.attack === 'sweep' && (wind || q.state === 'sweep')) {
      f = wind ? smooth(t) : 1
      yaw = SWEEP_ARC * (wind ? 1 : 1 - 2 * smooth(t))
      x = cos(yaw) * (SWEEP_REACH - 43)
      z = sin(yaw) * (SWEEP_REACH - 43)
    }
  }
  return { x: 76 + (x - 76) * f, z: 92 * side + (z - 92 * side) * f, yaw: -0.38 * side * (1 - f) + yaw * f, extension: f }
}
export function partAt(q, side) {
  if (!side) return point(q, q.h, -92)
  const { x, z } = clawPose(q, side)
  return { x: q.x + cos(q.h) * x - sin(q.h) * z, y: q.y + sin(q.h) * x + cos(q.h) * z }
}
export const disarmed = (q) => !q.parts[0] && !q.parts[1]
function makeCrab(w, kind, i, x, y) {
  const boss = kind === 'king'
  const q = {
    ...types[kind],
    kind,
    boss,
    x: w.area + x,
    y,
    i,
    turn: 0,
    age: 0,
    state: 'rise',
    left: boss ? 2 : 0.52,
    hit: 0,
    parts: boss ? [CLAW_HP, CLAW_HP] : [],
    phase: 1,
    weak: 0,
    stagger: 0
  }
  q.h = angle(q, w.cars[0].s)
  return q
}

function spawn(w) {
  if (!w.wave) w.overdrive = w.scores[w.cleared] * GATE_BONUS
  if (w.ice) return spawnFrost(w)
  if (w.area === LAGOON) {
    const king = makeCrab(w, 'king', 0, 86, 0)
    king.called = 0
    king.nextCall = 3.35
    w.enemies = [king]
  } else {
    w.enemies = waves[w.wave].map((kind, i) => {
      const [x, y] = spawns[(i + w.wave) % 4]
      const q = makeCrab(w, kind, i, x, y)
      q.age = -i * 0.14
      if (distance(q, w.cars[0].s) < 180) {
        q.y = -q.y
        q.h = angle(q, w.cars[0].s)
      }
      return q
    })
  }
  w.ev.push(['surface', w.area, 0])
}

// Stagger the calls even when a single burst skips a phase. Each reinforcement
// can be killed permanently for this attempt. Keep the arena exit tied to King.
const reinforcements = ['snap', 'snap', 'lob']
const shores = [
  [-170, -415],
  [170, 415],
  [555, -165],
  [-555, 165],
  [0, -435],
  [0, 435]
]
function callBackup(w, king) {
  const i = king.called
  if (i >= reinforcements.length || king.age < king.nextCall || king.state === 'grip') return
  if (i === 1 && king.parts.every(Boolean) && king.hp > types.king.hp * 0.76 && king.age < 5.1) return
  if (i === 2 && !disarmed(king) && king.hp > types.king.hp * 0.54 && king.age < 6.7) return
  for (let n = 0; n < shores.length; n++) {
    const [x, y] = shores[(i + n) % shores.length]
    const q = makeCrab(w, reinforcements[i], i + 1, x, y)
    if (distance(q, w.cars[0].s) < 310 || w.enemies.some((other) => distance(q, other) < other.r + 105)) continue
    w.enemies.push(q)
    king.called++
    king.nextCall = king.age + 1.45
    w.ev.push(['reinforce', q.x, q.y, q.kind])
    return
  }
}

/** Put a run's own course in hand. Only a server, with other games going on beside it, needs to ask again once the run is made. */
export function enterRun(w) {
  setTrack(w.track)
  setLocate(alongX)
  setDetour(null)
}
const alongX = (s) => [Math.round(s.x / 10), 0]
const palmRoute = { middle, widthAt, edge, targets: TARGETS, pads: PADS, rocks: REEFS, sections: SECTIONS }
export function newChallenge(mode = 'run', loadout = runLoadout(0), course = 'palm') {
  const ice = course === 'pinewood'
  const route = ice ? pineRoute : palmRoute,
    track = ice ? 'icebreaker' : 'claw'
  if (ice) loadout = frostLoadout(loadout)
  if (!Object.hasOwn(TRACKS, track))
    Object.defineProperty(TRACKS, track, {
      value: {
        name: ice ? 'Pinewood Pass' : 'Palm Bay',
        setting: ice ? 'forest' : 'seaside',
        W: FINISH + 1200,
        H: 3000,
        ponds: [],
        S: Array.from({ length: FINISH / 10 + 100 }, (_, i) => [10 * i, route.middle(i * 10)])
      }
    })
  enterRun({ track })
  const s = newSim(),
    car = { id: 0, s, health: BODY.health, spin: 0, safe: 0, turn: 0, calm: 9, height: 0, air: 0, gap: 0 }
  giveGun(car)
  const w = {
    track,
    route,
    ice,
    pillars: ice ? [] : ROCKS,
    fracture: 0,
    cutTime: 0,
    blocks: ice ? walls.map((p) => ({ ...p, hp: blockHP })) : [],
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
    challenge: { hit: shootTarget, aim: assist, gun: loadout[0], loadout },
    targets: route.targets.map((g) => ({ ...g, lit: ice, done: false })),
    scores: [0, 0, 0],
    overdrive: 0,
    used: new Set(),
    race: { count: 0, strips: [] }
  }
  const x = mode === 'run' ? 200 : AREAS[w.cleared] - 518
  Object.assign(s, { x, px: x, h: 0, ph: 0, y: 0, py: 0 })
  if (mode !== 'run') enterArea(w)
  return w
}

/**
 * A run taken up where somebody left it: at: { x, y, h, leg, left, part, t } as bossrun.js reads it from their last word. What they had earned on the
 * stretch in hand is not known, so its flags start again from where the car is.
 */
export function resumeChallenge(at, loadout, course) {
  const w = newChallenge('run', loadout, course), s = w.cars[0].s
  w.t = at.t
  w.cleared = Math.min(2, at.leg >> 1)
  for (let i = 0; i < w.cleared; i++) w.splits[i ? 'boss' : 'swarm'] = 0
  Object.assign(s, { x: at.x, px: at.x, y: at.y, py: at.y, h: at.h, ph: at.h })
  for (const g of w.targets) if (g.leg < w.cleared || g.x < at.x) g.done = true
  if (!(at.leg & 1) || at.leg > 3) return w
  enterArea(w)
  if (w.cleared || w.ice) {
    const q = w.enemies[0]
    q.hp = Math.max(1, q.hp * at.left)
  } else {
    w.wave = clamp(at.part - 1, 0, 2)
    w.kills = w.wave * 4
    spawn(w)
  }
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
  w.overdrive = 0
  if (w.ice) {
    w.pillars = []
    w.fracture = 0
  }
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
  if (q.state === 'stunned') return
  q.height = 0
  q.echo = false
  state(q, 'stunned', q.boss ? STUN : seconds)
  w.ev.push(['stagger', q.x, q.y])
}
function assist(w, look) {
  if (!w.area) for (const g of w.targets) if (!g.done && !g.lit && g.leg === w.cleared) look(g.x, g.y, 0, 0, 0.17)
  if (!w.area) for (const p of w.blocks) if (p.hp) look(p.x, p.y, 0, 0, 0.095)
  for (const b of w.fire) look(b.x, b.y, b.vx, b.vy, 0.13)
  for (const q of w.enemies) {
    if (q.state === 'rise' || !q.hp) continue
    if (w.ice && q.boss && q.state === 'stunned') {
      const p = throat(q)
      look(p.x, p.y, 0, 0, 0.22)
      continue
    }
    look(q.x, q.y, q.vx ?? 0, q.vy ?? 0, q.kind === 'leader' ? 0.24 : 0.13)
    if (w.ice) continue
    if (q.boss)
      for (const d of [-1, 0, 1]) {
        if (d && !q.parts[d < 0 ? 0 : 1]) continue
        const p = partAt(q, d)
        look(p.x, p.y, 0, 0, !d && q.state === 'stunned' ? 0.22 : 0.085)
      }
  }
}
function clearVolley(w, origin) {
  for (const b of w.fire) {
    if (!b.live || distance(origin, b) > 150) continue
    b.live = false
    w.ev.push(['burst', b.x, b.y])
  }
}
function shootTarget(w, shot, power) {
  const { x, y } = shot
  const gun = shot.weapon?.id
  for (const b of w.fire)
    if (b.live && distance(shot, b) < 33) {
      if (gun === 'flak') {
        clearVolley(w, b)
        return true
      }
      b.live = false
      w.ev.push(['burst', x, y])
      if (gun === 'harpoon') continue
      return true
    }
  if (!w.area) {
    const block = w.blocks.find((p) => p.hp && distance(shot, p) < p.r + 5)
    if (block) {
      breakIce(w, block, power)
      return true
    }
  }
  if ((w.area ? w.pillars : w.route.rocks).some((r) => distance(shot, r) < r.r)) {
    w.ev.push(['dent', x, y])
    return true
  }
  if (!w.area)
    for (const g of w.targets) {
      if (!g.done && !g.lit && g.leg === w.cleared && distance(shot, g) < 46) {
        g.lit = true
        w.ev.push(['lightGate', g.x, g.y])
        return true
      }
    }
  if (w.ice) {
    const hit = frostHit(w, shot, power)
    if (hit && gun === 'flak') clearVolley(w, shot)
    return hit
  }
  for (const q of w.enemies) {
    if (!q.hp || q.state === 'rise') continue
    let damage,
      multiplier = 1,
      impact = 'ping'
    const bearing = wrap(angle(q, shot) - q.h)
    const flank = sin(bearing) < 0 ? 0 : 1
    let hand = q.parts.findIndex((hp, i) => hp && distance(shot, partAt(q, i ? 1 : -1)) <= 50)
    if (q.state === 'guard' && distance(shot, q) <= 138 && cos(bearing) > 0.12) hand = flank
    if (hand >= 0) {
      const side = hand ? 1 : -1
      const claw = partAt(q, side)
      const dealt = Math.min(q.parts[hand], gun === 'vulcan' ? power * 1.6 : power)
      q.parts[hand] -= dealt
      damage = dealt * 0.5
      impact = 'armour'
      q.ping = side
      if (!q.parts[hand]) w.ev.push(['breakClaw', claw.x, claw.y, q.h, side])
      const interrupt = q.state === 'warn' && q.attack === 'slam' && q.side === side && (q.stagger += dealt) >= 80
      if (interrupt || !q.parts[hand]) stumble(w, q)
      else if (q.state === 'grip' && side === q.side && (q.stagger += dealt) >= ESCAPE_DAMAGE) {
        state(q, 'rest', 0.68)
        w.ev.push(['escapeGrip', claw.x, claw.y])
      }
    } else {
      const stunned = q.state === 'stunned'
      const weak = q.boss && distance(shot, partAt(q, 0)) < (stunned ? 66 : 50)
      if (!weak && distance(shot, q) > q.r + 6) continue
      const open = q.boss && !q.parts[flank] && (disarmed(q) || Math.abs(sin(bearing)) > 0.32)
      const armour = (q.kind === 'shell' || q.boss) && cos(bearing) > -0.15 && !stunned && !open
      if (weak) {
        multiplier = stunned ? 4 : disarmed(q) ? 3 : 2
        if (gun === 'harpoon') power *= 1.5
        q.weak = 0.22
      } else if (open) multiplier = disarmed(q) ? 2 : 1.5
      // The boss's frontal shell absorbs 20% of a body hit. Ordinary
      // shell crabs retain their original armour.
      if (!q.boss && gun === 'scatter') power *= 2
      damage = q.boss ? power * (armour ? 1 : 1.25 * multiplier) : power * (armour ? 0.5 : 1)
      impact = weak ? 'critical' : open ? 'exposed' : armour ? 'armour' : 'ping'
      q.ping = 0
      if (q.state === 'spin' && (q.stagger += damage) >= 240) stumble(w, q)
    }
    if (gun === 'flak') clearVolley(w, shot)
    q.hp = Math.max(0, q.hp - damage)
    q.hit = 0.12
    w.ev.push([impact, x, y, q.boss ? { damage, multiplier, pull: shot.pull, side: x < q.x ? -1 : 1 } : null])
    if (q.hp <= 0) {
      if (w.area === COVE) w.kills++
      w.ev.push([q.boss ? 'collapse' : 'pop', q.x, q.y, q])
      for (const b of w.fire) if (b.source === q) b.live = false
    } else {
      if (!q.boss) Object.assign(q, point(q, shot.a, 6))
      if (q.boss && q.phase < 3 && (disarmed(q) || q.hp <= types.king.hp * (q.phase === 1 ? 0.69 : 0.34))) {
        q.phase = disarmed(q) ? 3 : q.phase + 1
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
    car.toss = 0
    w.wrecks++
    w.respawn = w.area - 550
    w.fire = []
    w.shots = []
  }
  return true
}
// Aim ahead once, then lock the lane. Changing direction during the wind-up
// evades a charge. The shot patterns leave gaps and every round is destructible.
const patterns = [
  ['grab', 'sweep', 'slam', 'guard', 'breach', 'spin', 'charge'],
  ['burst', 'guard', 'sweep', 'grab', 'slam', 'breach', 'charge'],
  ['spin', 'grab', 'sweep', 'breach', 'slam', 'charge', 'burst']
]
const desperate = ['breach', 'charge', 'burst', 'spin', 'charge']
function nextAttack(q) {
  if (!q.boss) return q.kind === 'lob' ? 'barrage' : q.kind === 'shell' && q.turn % 2 === 0 ? 'burst' : 'charge'
  if (disarmed(q)) return desperate[q.turn % desperate.length]
  // Skip missing moves without spending a turn. A single claw can still pound.
  const list = patterns[q.phase - 1]
  for (; ; q.turn++) {
    const attack = list[q.turn % list.length]
    if (attack === 'guard' && (!q.parts[0] || !q.parts[1])) continue
    if ((attack === 'grab' && !q.parts[0]) || (attack === 'sweep' && !q.parts[1])) continue
    q.side = attack === 'grab' ? -1 : attack === 'sweep' ? 1 : q.parts[1] && (!q.parts[0] || q.turn % 2) ? 1 : -1
    return attack
  }
}
function warn(w, q, car) {
  const attack = nextAttack(q)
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
  if (attack === 'grab') q.range = clamp(distance(q, predicted) - 155, 115, 775)
  q.radius = attack === 'breach' ? 205 : 165
  if (attack === 'breach') {
    // Commit to a visible, legal landing point before takeoff.
    bound(q.target, q.r + 10, w.area - 790, w.area + 790)
    for (const rock of ROCKS) separate(q.target, rock, q.r + 10 + rock.r)
  }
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
// Separate wave crests spread out from the impact. Each can be shot away
// independently, and the rocks break the wave before it reaches the car.
function shockwave(w, q) {
  for (let i = 0; i < 24; i++) {
    const a = q.h + (2 * PI * i) / 24
    w.fire.push({ ...point(q.target, a, q.radius - 8), source: q, live: true, t: 0, span: 1.65, wave: true, vx: cos(a) * 465, vy: sin(a) * 465 })
  }
}
function launch(w, q) {
  const car = w.cars[0].s
  if (q.attack === 'grab') {
    state(q, 'reach', 0.23 + q.range / 1420)
    w.ev.push(['snatch', q.x, q.y])
  } else if (q.attack === 'sweep') {
    state(q, 'sweep', 0.58)
    w.ev.push(['sweep', q.x, q.y])
  } else if (q.attack === 'guard') {
    state(q, 'guard', 1.36)
    w.ev.push(['guard', q.x, q.y])
  } else if (q.attack === 'breach') {
    q.origin = { x: q.x, y: q.y }
    state(q, 'leap', 0.72)
    w.ev.push(['breach', q.x, q.y])
  } else if (q.attack === 'spin') {
    q.next = 0
    state(q, 'spin', 2.25)
  } else if (q.attack === 'barrage' || q.attack === 'burst') {
    volley(w, q, q.rays)
    q.echo = q.boss && q.phase >= 2 && q.attack === 'burst'
    state(q, 'rest', q.echo ? 0.66 : 0.35)
  } else if (q.attack === 'slam') {
    w.ev.push(['slam', q.target.x, q.target.y])
    if (distance(car, q.target) < q.radius) hurt(w, 48)
    if (!w.cars[0].spin) shockwave(w, q)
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
  } else if (q.state === 'warn' && q.attack === 'sweep' && q.left > 0) {
    // Step into range during the wind-up, never track the car after aiming.
    const advance = clamp(distance(q, q.target) - 230, 0, 480 * DT)
    Object.assign(q, point(q, q.h, advance))
  } else if (q.state === 'reach') {
    const step = (q.range * DT) / q.duration
    Object.assign(q, point(q, q.h, step))
    const hand = partAt(q, q.side)
    if (ROCKS.some((r) => distance(hand, r) < r.r + 30)) state(q, 'rest', 0.54)
    else if (distance(hand, car) < GRAB_WIDTH) {
      // The car sits between the fingers. Fire automatically points into
      // the palm while caught, so even a single stick can break the grip.
      const a = angle(q, car) - q.h
      const radius = Math.max(70, distance(q, car) - 42)
      q.hold = { x: cos(a) * radius, z: sin(a) * radius }
      car.vx = car.vy = car.boost = 0
      state(q, 'grip', 1.55)
      w.ev.push(['grip', car.x, car.y])
    } else if (q.left <= 0) state(q, 'rest', 0.45)
  } else if (q.state === 'grip') {
    if (q.left <= 0) {
      hurt(w, 50)
      if (!w.cars[0].spin) {
        // Throw toward open water when the car is pinned against a rail.
        const a = distance(car, { x: w.area, y: 0 }) > 355 ? angle(car, { x: w.area, y: 0 }) : angle(q, car)
        car.vx = cos(a) * 1450
        car.vy = sin(a) * 1450
        car.h = a
        w.cars[0].toss = TOSS_TIME
        w.ev.push(['fling', car.x, car.y])
      }
      state(q, 'rest', 0.6)
    }
  } else if (q.state === 'sweep') {
    const a = clawPose(q, q.side).yaw
    const delta = wrap(h - q.h - a)
    if (!q.struck && d < SWEEP_REACH + 20 && cos(delta) > 0 && Math.abs(d * sin(delta)) < 60) {
      q.struck = true
      hurt(w, 43)
      car.vx -= sin(h) * 460
      car.vy += cos(h) * 460
    }
    if (q.left <= 0) state(q, 'rest', 0.53)
  } else if (q.state === 'leap') {
    const t = clamp(1 - q.left / q.duration, 0, 1)
    q.height = 660 * t * (1 - t)
    for (const axis of ['x', 'y']) q[axis] = q.origin[axis] + (q.target[axis] - q.origin[axis]) * t
    if (q.left > 0) return
    w.ev.push(['slam', q.x, q.y])
    if (distance(q, car) < q.radius) hurt(w, 51)
    else w.ev.push(['dodge', car.x, car.y])
    if (!w.cars[0].spin)
      volley(
        w,
        q,
        Array.from({ length: 8 }, (_, i) => q.h + (i * PI) / 4)
      )
    state(q, 'rest', 0.8)
  } else if (q.state === 'spin') {
    q.h += DT * (2.3 + q.phase * 0.4)
    q.next -= DT
    if (q.next <= 0) {
      const arms = q.phase === 3 ? 3 : 2
      volley(
        w,
        q,
        Array.from({ length: arms }, (_, i) => q.h + (i * 2 * PI) / arms)
      )
      q.next += 0.17
    }
    if (q.left <= 0) state(q, 'rest', 0.5)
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
  if ((hit || wall) && q.state === 'reach') state(q, 'rest', 0.54)
  if ((hit || wall) && q.state === 'dash') {
    if (hit) stumble(w, q, 0.74)
    else state(q, 'rest', 0.31)
  }
  if (!q.boss && q.state === 'walk')
    for (const other of w.enemies) {
      if (q !== other && other.age > 0) separate(q, other, q.r + other.r)
    }
  if (q.boss) {
    if (!w.cars[0].toss) separate(car, q, q.r + 18)
  } else if (q.state === 'walk' && distance(q, car) < q.r + 17) {
    hurt(w, 26)
    if (!car.spin) state(q, 'rest', 0.52)
  }
}

function fight(w) {
  const car = w.cars[0]
  if (car.spin) return
  if (w.enemies[0]?.kind === 'leader' && !w.enemies[0].hp) return clear(w)
  if (w.area === LAGOON) {
    const king = w.enemies[0]
    if (!king.hp) return clear(w)
    if (!w.ice) callBackup(w, king)
  }
  for (const q of w.enemies) {
    // Let the driver shoot free before the other crabs resume their attacks.
    if (w.ice && q.hp) frostStep(w, q, hurt)
    else if (q.hp && (q.boss || q.state === 'rise' || w.enemies[0].state !== 'grip')) updateEnemy(w, q)
    if (car.spin) return
  }
  for (const b of w.fire) {
    if (!b.live) continue
    if (b.orbit !== undefined) spinShard(b)
    else {
      b.x += b.vx * DT
      b.y += b.vy * DT
    }
    b.t += DT
    const blocked = w.pillars.some((r) => distance(b, r) < r.r + 10) || bound(b, 8, w.area - 850, w.area + 850, w.route.edge)
    const impact = !blocked && (b.orbit === undefined || b.t > 0.45) && distance(b, car.s) < 40
    if (impact || blocked || b.t >= b.span) {
      if (impact && (b.source.boss || w.enemies[0]?.state !== 'grip')) hurt(w, b.source.boss ? 35 : 32)
      if (car.spin) return
      b.live = false
      w.ev.push(['burst', b.x, b.y])
    }
  }
  w.fire = w.fire.filter((b) => b.live)
  w.enemies = w.enemies.filter((q) => q.hp)
  if (!w.enemies.length) {
    if (w.wave === 2) clear(w)
    else {
      w.wave++
      spawn(w)
    }
  }
}

function rail(w, s) {
  const { edge } = w.route
  const lo = w.area ? w.area - 850 : w.cleared ? AREAS[w.cleared - 1] - 850 : 0
  const hi = w.area ? w.area + 850 : FINISH + 400
  const x = s.x,
    y = s.y
  bound(s, 24, lo, hi, edge)
  if (w.fracture) {
    const limits = lakeSize(w)
    s.x = clamp(s.x, w.area - limits.x + 24, w.area + limits.x - 24)
    s.y = clamp(s.y, -limits.y + 24, limits.y - 24)
  }
  for (const rock of w.area ? w.pillars : w.route.rocks) separate(s, rock, rock.r + 22)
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

// After the clock stops, carry the car through the stripe. Exponential
// drag gives the same run-out distance at different display rates.
export function coastFinish(w, dt) {
  const s = w.cars[0].s
  const drag = Math.exp(-2.6 * dt)
  const turn = Math.exp(-4 * dt)
  s.px = s.x
  s.py = s.y
  s.ph = s.h
  s.x += (s.vx * (1 - drag)) / 2.6
  s.y = clamp(s.y + (s.vy * (1 - turn)) / 4, w.route.edge(s.x, -1) + 24, w.route.edge(s.x, 1) - 24)
  s.h -= wrap(s.h) * (1 - turn)
  s.vx *= drag
  s.vy *= turn
  s.boost = Math.max(0, s.boost - dt)
  s.drift = false
  s.charge = 0
}

export function tickChallenge(w, input, style = 'go') {
  if (w.time) return
  const car = w.cars[0],
    s = car.s,
    wrecked = car.spin > 0
  w.t += DT
  if (car.compression > 0) car.compression = Math.max(0, car.compression - DT)
  if (!wrecked) {
    const launchSpeed = s.vx
    const king = w.enemies[0]
    if (king?.state === 'grip') {
      s.px = s.x
      s.py = s.y
      s.ph = s.h
      s.aim = angle(s, partAt(king, king.side))
      s.drift = false
      s.charge = 0
    } else if (car.toss > 0) {
      s.px = s.x
      s.py = s.y
      s.ph = s.h
      s.x += s.vx * DT
      s.y += s.vy * DT
      if (hypot(input.ax, input.ay) > 0.3) s.aim = atan2(input.ay, input.ax)
    } else step(s, input, style, w.ice ? handling(s) : KART)
    if (car.air) {
      s.vx = launchSpeed
      s.x = s.px + s.vx * DT
    }
    w.ev.push(...s.ev.splice(0).filter((e) => e[0] !== 'lap'))
  }
  if (w.overdrive > 0 && !wrecked && w.enemies.some((q) => q.state !== 'rise')) w.overdrive = Math.max(0, w.overdrive - DT)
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
  if (!w.area) {
    if (w.ice) crossIce(w, s)
    crossGates(w, s)
  }
  for (const pad of w.route.pads)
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
  if (car.toss > 0) {
    car.toss = Math.max(0, car.toss - DT)
    car.height = 140 * sin((PI * car.toss) / TOSS_TIME)
    if (!car.toss) {
      s.vx *= 0.28
      s.vy *= 0.28
      w.ev.push(['land', car])
    }
  } else if (car.air > 0) {
    car.air = Math.max(0, car.air - DT)
    car.height = 86 * sin((PI * car.air) / car.airFor)
    if (!car.air) {
      car.compression = 0.22
      w.ev.push(['land', car])
    }
  } else car.height = clamp(1 - (JUMP - s.x) / 170, 0, 1) * (s.x < JUMP ? 17 : 0)
  for (const center of AREAS)
    if (s.px < center + 900 && s.x >= center + 900) {
      s.boost = 1
      s.boostN = 2
      w.ev.push(['boost', 2])
    }
  if (s.x >= FINISH && w.cleared === 2) {
    w.splits.drive = w.t - w.splits.swarm - w.splits.boss
    w.splits.bonus = -w.scores[2] * GATE_BONUS - w.cutTime
    w.time = w.t + w.splits.bonus
    s.vx = clamp(s.vx, 380, 930)
    w.shots = []
  }
}
