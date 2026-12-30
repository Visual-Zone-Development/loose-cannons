import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, TRACKS, noIn, setTrack } from '../sim.js'
import { BODY } from '../body.js'
import { COVE, LAGOON, FINISH, types, CLAW_HP, middle, partAt, newChallenge, tickChallenge } from '../claw.js'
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

test('King Claw can be interrupted and disarmed. Hits on the soft rear shell deal double damage', () => {
  const w = newChallenge('boss'),
    q = w.enemies[0]
  assert.equal(hit(w, q), false)
  w.cars[0].s.x = LAGOON - 240
  wait(w, 2.6)
  assert.equal(q.attack, 'slam')
  for (let i = 0; i < 6; i++) hit(w, partAt(q, q.side))
  assert.equal(q.state, 'stunned')
  for (let i = 0; i < CLAW_HP / 8 - 6; i++) hit(w, partAt(q, q.side))
  assert.deepEqual(q.parts, [0, CLAW_HP])
  assert.ok(w.ev.some((e) => e[0] === 'breakClaw'))
  hit(w, partAt(q, 0))
  assert.equal(q.hp, types.king.hp - 16)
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
    while (!w.wrecks && w.t < 30) tickChallenge(w, { ...noIn(), fire: true, ax: 1 })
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
  assert.ok(Math.abs(w.time - w.splits.boss - w.splits.swarm - w.splits.drive) < DT)
})
