import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, TRACKS, noIn, setTrack } from '../sim.js'
import { BODY } from '../body.js'
import {
  COVE,
  LAGOON,
  FINISH,
  types,
  WEAPONS,
  runLoadout,
  STUN,
  TARGETS,
  REEFS,
  widthAt,
  GATE_BONUS,
  GATE_RADIUS,
  CLAW_HP,
  middle,
  partAt,
  newChallenge,
  tickChallenge,
  coastFinish
} from '../claw.js'
import { createCrab } from '../crabmodels.js'
import { newWorld, stepWorld } from '../combat.js'

function wait(w, seconds) {
  for (let i = 0; i < Math.round(seconds / DT); i++) tickChallenge(w, noIn())
}
const hit = (w, p) => w.challenge.hit(w, { x: p.x, y: p.y, a: 0 }, 8)

test('The run cannot skip a gate or add a course to classic races', () => {
  const w = newChallenge(),
    s = w.cars[0].s
  s.x = COVE - 678
  tickChallenge(w, noIn())
  assert.equal(w.area, COVE)
  s.x = FINISH
  tickChallenge(w, noIn())
  assert.ok(s.x < COVE + 850)
  assert.ok(!w.time)
  assert.ok(!Object.keys(TRACKS).includes('claw'))
  setTrack('picnic')
  const race = newWorld({ guns: true, rivals: 0 })
  stepWorld(race, [noIn()])
  assert.ok(!race.challenge)
  assert.ok(Number.isFinite(race.cars[0].s.x))
})

test('All three waves must be cleared and the clock stops on the last crab in practice', () => {
  const w = newChallenge('swarm')
  for (let wave = 0; wave < 3; wave++) {
    assert.equal(w.wave, wave)
    wait(w, 1)
    for (const q of w.enemies) for (let i = 0; i < 40 && q.hp; i++) hit(w, q)
    tickChallenge(w, noIn())
    assert.equal(w.kills, (wave + 1) * 4)
  }
  assert.equal(w.splits.swarm, w.time)
  wait(w, 0.1)
  assert.equal(w.t, w.time)
  assert.equal(newChallenge('swarm').kills, 0)
})

test('King Claw can be interrupted and disarmed. Stuns last long enough to flank and deal quadruple damage', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  assert.equal(hit(w, q), false)
  w.cars[0].s.x = LAGOON - 240
  q.turn = 2
  wait(w, 2.6)
  assert.equal(q.attack, 'slam')
  for (let i = 0; i < 10; i++) hit(w, partAt(q, q.side))
  assert.equal(q.state, 'stunned')
  for (let i = 0; i < CLAW_HP / 8 - 10; i++) hit(w, partAt(q, q.side))
  assert.deepEqual(q.parts, [0, CLAW_HP])
  assert.ok(w.ev.some((e) => e[0] === 'breakClaw'))
  assert.equal(q.hp, types.king.hp - CLAW_HP / 2)
  assert.equal(q.left, STUN)
  wait(w, 3)
  assert.equal(q.state, 'stunned')
  const hp = q.hp
  hit(w, q)
  const normal = hp - q.hp
  hit(w, partAt(q, 0))
  assert.equal(hp - q.hp, normal * 5)
  assert.equal(w.ev.at(-1)[3].multiplier, 4)
  wait(w, 0.45)
  assert.notEqual(q.state, 'stunned')
  assert.deepEqual(newChallenge('boss').enemies[0].parts, [CLAW_HP, CLAW_HP])
})

test('A missed charge into a rock stuns the boss. Each incoming pearl can be shot.', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  Object.assign(q, { x: LAGOON + 210, y: -265, h: 0, state: 'dash', duration: 1, left: 1, range: 850, travel: 0 })
  wait(w, 0.1)
  assert.equal(q.state, 'stunned')
  Object.assign(q, { state: 'warn', attack: 'barrage', rays: [-0.25, 0, 0.25], target: { x: LAGOON, y: 0 }, left: DT })
  tickChallenge(w, noIn())
  assert.equal(w.fire.length, 3)
  for (const b of w.fire) assert.ok(hit(w, b))
  wait(w, 1.2)
  assert.equal(w.fire.length, 0)
  assert.equal(w.cars[0].health, BODY.health)
})

test('Wrecking resets the boss after two seconds without resetting the clock', () => {
  const w = newChallenge('boss'),
    car = w.cars[0],
    q = w.enemies[0]
  car.health = 1
  q.hp = 224
  Object.assign(q, { state: 'warn', attack: 'slam', radius: 146, target: { x: car.s.x, y: 0 }, left: DT })
  tickChallenge(w, noIn())
  assert.equal(car.spin, 2)
  wait(w, 1.95)
  assert.ok(car.spin > 0)
  wait(w, 0.1)
  assert.equal(car.health, BODY.health)
  assert.equal(w.enemies[0].hp, types.king.hp)
  assert.ok(w.t > 2)
  assert.equal(w.fire.length, 0)
  assert.equal(w.wrecks, 1)
})

test('All four crabs pose with finite transforms including a fully extended claw', () => {
  for (const kind of ['king', 'lob', 'shell', 'snap']) {
    const model = createCrab(kind),
      w = newChallenge(kind === 'king' ? 'boss' : 'swarm')
    const q = w.enemies[0]
    for (const state of ['rise', 'walk', 'warn', 'embedded', 'stunned']) {
      model.pose({ ...q, state, side: 1, attack: 'slam', target: { x: q.x - 220, y: q.y }, age: 1, left: 0.1 }, false)
      model.root.updateMatrixWorld()
      model.root.traverse((m) => assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
    }
  }
})
test('Challenge fire reaches across an arena and never reloads, even on a long burst', () => {
  const w = newChallenge()
  const input = { ...noIn(), fire: true, ax: 1 }
  let last = 0,
    fired = 0
  for (let i = 0; i < 960; i++) {
    tickChallenge(w, input)
    for (const [event] of w.ev.splice(0)) {
      assert.notEqual(event, 'empty')
      if (event === 'shot') {
        assert.ok(w.t - last < 0.18)
        last = w.t
        fired++
      }
    }
  }
  assert.ok(fired > 48)
  assert.ok(w.shots.some((b) => b.x - w.cars[0].s.x > 1600))
  assert.equal(w.cars[0].load, 0)
})

test('Grinding the rail cannot keep up with turning into the first reef slalom', () => {
  const w = newChallenge(),
    held = { ...noIn(), mx: 1 }
  for (let i = 0; i < 1200; i++) tickChallenge(w, held)
  const driven = newChallenge()
  for (let i = 0; i < 1200; i++) tickChallenge(driven, driver(driven))
  assert.ok(driven.cars[0].s.x > w.cars[0].s.x + 600)
})

test('The second phase telegraphs a staggered ring. Destroying a pearl opens a gap.', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  Object.assign(q, { state: 'walk', left: 0, hp: types.king.hp * 0.68 })
  hit(w, partAt(q, 0))
  tickChallenge(w, noIn())
  assert.equal(q.phase, 2)
  assert.equal(q.attack, 'burst')
  assert.equal(w.fire.length, 0)
  wait(w, q.duration + 0.03)
  assert.equal(w.fire.length, q.rays.length)
  const pearl = w.fire[0]
  assert.ok(hit(w, pearl))
  tickChallenge(w, noIn())
  assert.ok(!w.fire.includes(pearl))
  wait(w, 0.43)
  assert.ok(w.fire.length > q.rays.length)
})

test('A parked car gets wrecked even when firing directly ahead', () => {
  for (const mode of ['swarm', 'boss']) {
    const w = newChallenge(mode)
    while (!w.time && !w.wrecks && w.t < 30) tickChallenge(w, { ...noIn(), fire: true, ax: 1 })
    assert.ok(w.wrecks, mode)
  }
})

function driver(w) {
  const s = w.cars[0].s,
    I = noIn(),
    t = w.t - w.entered
  let dx = 180,
    dy = middle(s.x + 180) - s.y
  if (w.area) {
    const phi = t * 1.68 + Math.PI
    dx = w.area + 348 * Math.cos(phi) - s.x
    dy = 348 * 0.965 * Math.sin(phi) - s.y
    const dist = (q) => Math.hypot(q.x - s.x, q.y - s.y)
    const q = w.enemies.filter((q) => q.state !== 'rise').sort((a, b) => dist(a) - dist(b))[0]
    if (q) {
      let goal = q
      if (q.boss) {
        if (Math.cos(Math.atan2(s.y - q.y, s.x - q.x) - q.h) < -0.35) goal = partAt(q, 0)
        else if (q.state === 'warn' && q.attack === 'slam') goal = partAt(q, q.side)
        else if (q.parts[0] || q.parts[1])
          goal = [-1, 1]
            .filter((d) => q.parts[d > 0 ? 1 : 0])
            .map((d) => partAt(q, d))
            .sort((a, b) => dist(a) - dist(b))[0]
      }
      I.ax = goal.x - s.x
      I.ay = goal.y - s.y
      I.fire = true
    }
  }
  const m = Math.hypot(dx, dy) || 1
  I.mx = dx / m
  I.my = dy / m
  return I
}
test('A continuous lap with only driving and twin blaster input produces all splits', () => {
  const w = newChallenge()
  const events = new Set()
  while (!w.time && w.t < 260) {
    tickChallenge(w, driver(w))
    for (const [kind, subject] of w.ev.splice(0)) {
      if (kind === 'jump' || kind === 'land') assert.equal(subject, w.cars[0])
      events.add(kind)
    }
  }
  for (const k of ['jump', 'land', 'stagger', 'critical', 'breakClaw', 'frenzy', 'collapse']) assert.ok(events.has(k), k)
  assert.equal(w.cleared, 2)
  assert.equal(w.kills, 12)
  assert.ok(w.time > 0 && w.cars[0].s.x >= FINISH)
  assert.ok(Math.abs(w.time - w.splits.boss - w.splits.swarm - w.splits.drive - w.splits.bonus) < DT)
})

test('Every driver gets the same balanced picks per run, cycling all four before a repeat', () => {
  let previous
  for (let block = 0; block < 64; block++) {
    const seen = new Set()
    for (let turn = 0; turn < 4; turn++) {
      const n = block * 4 + turn
      const guns = runLoadout(n)
      assert.equal(guns[0], WEAPONS[0])
      assert.ok(['scatter', 'flak'].includes(guns[1].id))
      assert.ok(['harpoon', 'vulcan'].includes(guns[2].id))
      assert.deepEqual(guns, runLoadout(n))
      const key = guns.map((g) => g.id).join(',')
      assert.notEqual(key, previous)
      previous = key
      seen.add(key)
    }
    assert.equal(seen.size, 4)
  }
})

test('Flak destroys adjacent shots only when it intercepts a projectile', () => {
  const w = newChallenge('boss')
  w.fire = [0, 90, 180].map((y) => ({ x: LAGOON, y, live: true }))
  const gun = WEAPONS.find((g) => g.id === 'flak')
  const shoot = (x) => w.challenge.hit(w, { x, y: 0, weapon: gun }, gun.harm)
  assert.equal(shoot(LAGOON - 60), false)
  assert.ok(w.fire.every((b) => b.live))
  assert.equal(shoot(LAGOON), true)
  assert.deepEqual(
    w.fire.map((b) => b.live),
    [false, false, true]
  )
})

test('Switching preserves active shots and fire delay for every weapon in the pool', () => {
  for (const mode of ['run', 'swarm', 'boss']) {
    for (const [i, gun] of WEAPONS.entries()) {
      const w = newChallenge(mode),
        I = { ...noIn(), ax: 1, fire: true }
      assert.equal(w.challenge.gun, WEAPONS[0])
      w.challenge.gun = gun
      tickChallenge(w, I)
      assert.equal(w.shots.length, gun.spread?.length ?? 2)
      w.challenge.gun = WEAPONS[(i + 1) % WEAPONS.length]
      tickChallenge(w, I)
      assert.ok(w.shots.every((b) => b.weapon === gun))
      assert.equal(w.cars[0].gap, gun.gap - DT)
    }
  }
})
test('A breach commits to its landing. The spiral has destructible rounds and can be interrupted', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  q.turn = 4
  wait(w, 2.5)
  assert.equal(q.attack, 'breach')
  const target = { ...q.target }
  w.cars[0].s.y = 310
  wait(w, q.left + 0.35)
  assert.equal(q.state, 'leap')
  assert.ok(q.height > 140)
  wait(w, 0.4)
  assert.equal(q.height, 0)
  assert.equal(q.x, target.x)
  assert.equal(q.y, target.y)
  assert.equal(w.cars[0].health, BODY.health)
  w.fire = []
  Object.assign(q, { state: 'walk', turn: 5, left: 0 })
  wait(w, 0.92)
  assert.equal(q.state, 'spin')
  assert.equal(w.fire.length, 2)
  const pearl = w.fire[0]
  assert.equal(w.challenge.hit(w, { x: pearl.x, y: pearl.y, weapon: WEAPONS[2] }, 48), false)
  assert.equal(pearl.live, false)
  for (let i = 0; i < 35 && q.state !== 'stunned'; i++) hit(w, q)
  assert.equal(q.state, 'stunned')
})

function driveAcross(w, g, offset, bearing = 0) {
  const h = g.h ?? 0
  const vx = 800 * Math.cos(h + bearing)
  const vy = 800 * Math.sin(h + bearing)
  Object.assign(w.cars[0].s, {
    x: g.x - Math.sin(h) * offset - vx * DT * 0.5,
    y: g.y + Math.cos(h) * offset - vy * DT * 0.5,
    vx,
    vy,
    h: h + bearing
  })
  tickChallenge(w, noIn())
}

test('Gates vary their line while staying perpendicular to the road and clear of obstacles', () => {
  assert.equal(TARGETS.length, 15)
  for (const leg of [0, 1, 2]) {
    const gates = TARGETS.filter((g) => g.leg === leg)
    for (const side of [-1, 1]) {
      assert.ok(gates.some((g) => side * (g.y - middle(g.roadX)) > GATE_RADIUS * Math.cos(g.h)))
    }
  }
  for (const g of TARGETS) {
    const slope = (middle(g.roadX + 0.01) - middle(g.roadX - 0.01)) / 0.02
    assert.ok(Math.abs(g.x - g.roadX + slope * (g.y - middle(g.roadX))) < 1e-6)
    assert.ok(Math.abs(-Math.sin(g.h) + slope * Math.cos(g.h)) < 1e-8)
    for (const offset of [-GATE_RADIUS, 0, GATE_RADIUS]) {
      const x = g.x - Math.sin(g.h) * offset,
        y = g.y + Math.cos(g.h) * offset
      assert.ok(Math.abs(y - middle(x)) + 24 < widthAt(x))
      for (const rock of REEFS) assert.ok(Math.hypot(x - rock.x, y - rock.y) > rock.r + 45)
    }
  }
})

test('The crossing point between ticks decides hits on either side of all 15 angled gates', () => {
  for (const [index, gate] of TARGETS.entries()) {
    for (const side of [-1, 1]) {
      for (const delta of [-1, 1]) {
        const w = newChallenge()
        w.cleared = gate.leg
        const g = w.targets[index]
        assert.ok(hit(w, g))
        driveAcross(w, g, side * (GATE_RADIUS + delta), -side * delta * 0.7)
        assert.equal(g.done, true, String(g.x))
        assert.equal(g.won, delta < 0, String(g.x))
        assert.equal(w.scores[g.leg], Number(delta < 0))
      }
    }
  }
})

test('Passing on the far side of the road resolves a missed gate once', () => {
  const w = newChallenge()
  const g = w.targets[0]
  assert.ok(hit(w, g))
  driveAcross(w, g, -260)
  assert.equal(g.done, true)
  assert.equal(g.won, false)
  driveAcross(w, g, 0)
  assert.equal(w.scores[0], 0)
})

test('Crossing in reverse or on a nearby switchback does not consume a gate', () => {
  const w = newChallenge()
  w.cleared = 1
  const g = w.targets.find((g) => g.roadX === 21680)
  driveAcross(w, g, 1300)
  assert.equal(g.done, false)
  driveAcross(w, g, 0, Math.PI)
  assert.equal(g.done, false)
  assert.ok(hit(w, g))
  driveAcross(w, g, 0)
  assert.equal(g.won, true)
})

test('A target needs both a shot and a clean crossing. Each gate pays once and the last leg subtracts time', () => {
  for (const leg of [0, 1, 2]) {
    const w = newChallenge(),
      s = w.cars[0].s
    w.cleared = leg
    const gates = w.targets.filter((g) => g.leg === leg)
    assert.equal(gates.length, 5)
    const cross = (g, offset = 0) => driveAcross(w, g, offset)
    cross(gates[0])
    assert.equal(w.scores[leg], 0)
    assert.ok(hit(w, gates[1]))
    cross(gates[1], -GATE_RADIUS - 10)
    assert.equal(gates[1].done, true)
    assert.equal(w.scores[leg], 0)
    assert.ok(hit(w, gates[2]))
    cross(gates[2])
    cross(gates[2])
    assert.equal(w.scores[leg], 1)
    if (leg < 2) {
      Object.assign(s, { x: [COVE, LAGOON][leg] - 678, y: 0 })
      tickChallenge(w, noIn())
      assert.equal(w.overdrive, GATE_BONUS)
      wait(w, 0.35)
      assert.equal(w.overdrive, GATE_BONUS)
      wait(w, leg ? 1.8 : 0.3)
      tickChallenge(w, { ...noIn(), fire: true, ax: 1 })
      assert.ok(w.cars[0].gap < WEAPONS[0].gap)
    } else {
      w.t = 100
      w.splits = { boss: 22, swarm: 20 }
      cross({ x: FINISH, y: 0 })
      assert.equal(w.time, w.t - GATE_BONUS)
      assert.equal(w.splits.bonus, -GATE_BONUS)
    }
  }
})

test('The opening grab catches a distant car. Every weapon can free it even when steering and aiming away', () => {
  for (const gun of WEAPONS) {
    const w = newChallenge('boss'),
      q = w.enemies[0],
      car = w.cars[0]
    w.challenge.gun = gun
    wait(w, 2.5)
    assert.equal(q.attack, 'grab')
    assert.ok(Math.hypot(q.x - car.s.x, q.y - car.s.y) > 455)
    wait(w, 1.35)
    assert.equal(q.state, 'grip')
    const x = car.s.x
    for (let i = 0; i < 30; i++) tickChallenge(w, { ...noIn(), mx: -1 })
    assert.equal(car.s.x, x)
    for (let i = 0; i < 120 && q.state === 'grip'; i++) tickChallenge(w, { ...noIn(), mx: -1, ax: -1, fire: true })
    assert.equal(q.state, 'rest', gun.id)
    assert.ok(q.parts[0] <= CLAW_HP - 64)
    assert.ok(w.ev.some((e) => e[0] === 'escapeGrip'))
    assert.equal(car.health, BODY.health)
  }
})
test('An unanswered grip throws the car, but dodging the lane prevents capture', () => {
  for (const dodge of [false, true]) {
    const w = newChallenge('boss'),
      car = w.cars[0]
    wait(w, 2.5)
    if (dodge) car.s.y = 280
    wait(w, 2.95)
    assert.equal(
      w.ev.some((e) => e[0] === 'grip'),
      !dodge
    )
    assert.equal(
      w.ev.some((e) => e[0] === 'fling'),
      !dodge
    )
    assert.equal(car.health, BODY.health - (dodge ? 0 : 50))
    if (!dodge) assert.ok(car.height > 0 && car.s.vx > 0 && car.s.x > LAGOON - 150)
  }
})
test('A sweep hits only as the arm passes over the car and can be dodged by flanking', () => {
  for (const dodge of [false, true]) {
    const w = newChallenge('boss'),
      q = w.enemies[0],
      car = w.cars[0]
    q.turn = 1
    car.s.x = LAGOON - 180
    wait(w, 2.55)
    assert.equal(q.attack, 'sweep')
    if (dodge) car.s.x = q.x + 240
    wait(w, 0.8)
    assert.equal(q.state, 'sweep')
    assert.equal(car.health, BODY.health)
    wait(w, 0.64)
    assert.equal(car.health, BODY.health - (dodge ? 0 : 43))
  }
})
test('The pound produces shootable wave crests beyond melee range', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  q.turn = 2
  wait(w, 3.29)
  assert.equal(q.state, 'embedded')
  assert.ok(w.fire.length > 16 && w.fire.every((b) => b.wave))
  const crest = w.fire[0]
  assert.ok(hit(w, crest))
  assert.ok(!crest.live)
  const before = Math.hypot(crest.x - q.target.x, crest.y - q.target.y)
  wait(w, 0.16)
  assert.ok(w.fire.some((b) => Math.hypot(b.x - q.target.x, b.y - q.target.y) > before + 55))
})
test('Guard redirects frontal impacts into a claw, leaves the rear open and breaks permanently with either claw', () => {
  for (const side of [-1, 1]) {
    const w = newChallenge('boss'),
      q = w.enemies[0]
    q.turn = 3
    wait(w, 3.4)
    assert.equal(q.state, 'guard')
    const front = { x: q.x + Math.cos(q.h + side * 0.7) * 93, y: q.y + Math.sin(q.h + side * 0.7) * 93 }
    hit(w, front)
    assert.equal(q.parts[side < 0 ? 0 : 1], CLAW_HP - 8)
    hit(w, partAt(q, 0))
    assert.equal(w.ev.at(-1)[3].multiplier, 2)
    for (let n = 1; n < CLAW_HP / 8; n++) hit(w, partAt(q, side))
    assert.equal(q.state, 'stunned')
    hit(w, front)
    assert.equal(w.ev.at(-1)[3].multiplier, 1.5)
    const seen = new Set()
    for (const phase of [1, 2, 3])
      for (let turn = 0; turn < 7; turn++) {
        Object.assign(q, { state: 'walk', left: 0, turn, phase })
        tickChallenge(w, noIn())
        seen.add(q.attack)
        if (q.attack === 'slam') assert.equal(q.side, -side)
      }
    assert.equal(seen.has('guard'), false)
    assert.equal(seen.has('sweep'), side < 0)
    assert.equal(seen.has('grab'), side > 0)
  }
})
test('Losing both claws at high health forces the last stand and exposes all sides', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  wait(w, 2.2)
  for (const side of [-1, 1]) for (let n = 0; n < CLAW_HP / 8; n++) hit(w, partAt(q, side))
  assert.equal(q.phase, 3)
  assert.ok(q.frenzy)
  assert.deepEqual(q.parts, [0, 0])
  assert.ok(q.hp > types.king.hp * 0.7)
  wait(w, STUN + 0.5)
  const attacks = new Set()
  for (let i = 0; i < 7; i++) {
    Object.assign(q, { state: 'walk', left: 0 })
    tickChallenge(w, noIn())
    attacks.add(q.attack)
  }
  assert.deepEqual(attacks, new Set(['breach', 'charge', 'burst', 'spin']))
  hit(w, q)
  assert.equal(w.ev.at(-1)[3].multiplier, 2)
  hit(w, partAt(q, 0))
  assert.equal(w.ev.at(-1)[3].multiplier, 3)
})

test('King calls two snappers and a lobber once. They are shootable and cannot keep the gate closed', () => {
  const w = newChallenge('boss')
  const king = w.enemies[0]
  const car = w.cars[0]
  Object.assign(king, { state: 'rest', left: 30 })
  car.safe = 30
  const calls = []
  for (let n = 0; n < 9.5 / DT; n++) {
    tickChallenge(w, noIn())
    for (const [kind, x, y, enemy] of w.ev.splice(0)) {
      if (kind !== 'reinforce') continue
      calls.push(enemy)
      assert.ok(Math.hypot(car.s.x - x, car.s.y - y) >= 310)
      assert.equal(w.enemies.at(-1).state, 'rise')
    }
  }
  assert.deepEqual(calls, ['snap', 'snap', 'lob'])
  assert.equal(w.enemies.length, 4)
  assert.ok(w.enemies.slice(1).every((q) => q.turn > 0))
  const snap = w.enemies[1]
  Object.assign(snap, { x: LAGOON - 200, y: 350 })
  w.fire = []
  for (let i = 0; i < 15 && snap.hp; i++) hit(w, snap)
  tickChallenge(w, noIn())
  assert.equal(w.kills, 0)
  assert.equal(w.enemies.length, 3)
  w.fire = []
  king.hp = 1
  hit(w, partAt(king, 0))
  tickChallenge(w, noIn())
  assert.ok(w.time)
  assert.equal(w.enemies.length, 0)
  assert.equal(w.fire.length, 0)
})

test('A wreck resets the entire backup roster, including its spawn timers', () => {
  const w = newChallenge('boss')
  const king = w.enemies[0]
  Object.assign(king, { state: 'rest', left: 30 })
  wait(w, 4.1)
  assert.equal(w.enemies.length, 2)
  const car = w.cars[0]
  car.health = 1
  Object.assign(king, { state: 'warn', attack: 'slam', radius: 146, target: { ...car.s }, left: DT })
  wait(w, 2.1)
  assert.equal(w.wrecks, 1)
  assert.equal(w.enemies.length, 1)
  assert.equal(w.enemies[0].called, 0)
  wait(w, 3.4)
  assert.equal(w.enemies.length, 2)
})

test('Bonuses follow the fired weapon even after switching back to Twin', () => {
  function damage(kind, target) {
    const w = newChallenge(target === 'snap' ? 'swarm' : 'boss')
    const gun = WEAPONS.find((g) => g.id === kind)
    const q = w.enemies[0]
    q.state = 'rest'
    const p = target === 'snap' ? q : partAt(q, target === 'hand' ? 1 : 0)
    const before = target === 'hand' ? q.parts[1] : q.hp
    assert.ok(w.challenge.hit(w, { x: p.x, y: p.y, a: 0, weapon: gun }, 10))
    return before - (target === 'hand' ? q.parts[1] : q.hp)
  }
  assert.equal(damage('scatter', 'snap'), 2 * damage('twin', 'snap'))
  assert.equal(damage('harpoon', 'rear'), 1.5 * damage('twin', 'rear'))
  assert.equal(damage('vulcan', 'hand'), 1.6 * damage('twin', 'hand'))
  assert.equal(damage('scatter', 'hand'), damage('twin', 'hand'))
  assert.equal(damage('vulcan', 'rear'), damage('twin', 'rear'))
})

test('Both sprints carry the car beyond the stripe at any frame rate with frozen times and bonuses', () => {
  for (const course of ['palm', 'pinewood']) {
    for (const speed of [60, 840]) {
      const distances = []
      for (const fps of [30, 120]) {
        const w = newChallenge('run', runLoadout(0), course),
          s = w.cars[0].s
        Object.assign(w, { t: 115, cleared: 2, splits: { swarm: 10, boss: 21 } })
        w.scores[2] = 3
        Object.assign(s, { x: FINISH - 0.1, y: 10, vx: speed, vy: 110, h: 0.4 })
        tickChallenge(w, noIn())
        const time = w.time
        assert.equal(time, w.t - GATE_BONUS * 3)
        for (let i = 0; i < fps; i++) {
          tickChallenge(w, { ...noIn(), fire: true, mx: 1 })
          coastFinish(w, 1 / fps)
        }
        assert.equal(w.time, time)
        assert.equal(w.t, 115 + DT)
        assert.equal(w.shots.length, 0)
        assert.ok(s.x > FINISH + 120 && s.x < FINISH + 400)
        assert.ok(Math.abs(s.h) < 0.02)
        distances.push(s.x)
      }
      assert.ok(Math.abs(distances[0] - distances[1]) < 1e-6)
    }
  }
})
