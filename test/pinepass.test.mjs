import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, noIn, TRACKS } from '../sim.js'
import { COVE, LAGOON, FINISH, GATE_RADIUS, WEAPONS, newChallenge, runLoadout, tickChallenge } from '../claw.js'
import { pineRoute, lakes, handling, frostTypes, throat, lakeSize } from '../pinepass.js'
import { serpentModel, wolfModel } from '../frostmodels.js'

const pine = (mode = 'run') => newChallenge(mode, runLoadout(0), 'pinewood')
const wait = (w, t) => {
  for (let i = 0; i < Math.round(t / DT); i++) tickChallenge(w, noIn())
}
function hit(w, p, id = 'twin') {
  const weapon = WEAPONS.find((g) => g.id === id)
  return w.challenge.hit(w, { x: p.x, y: p.y, weapon, pull: {} }, weapon.harm)
}
test('All three Pinewood legs have five reachable gates aligned with the road and a slippery inside line', () => {
  const w = pine()
  assert.equal(w.track, 'icebreaker')
  assert.ok(!Object.keys(TRACKS).includes(w.track))
  assert.deepEqual(
    w.challenge.loadout.map((g) => g.id),
    runLoadout(0).map((g) => g.id)
  )
  for (let leg = 0; leg < 3; leg++) {
    const gates = w.targets.filter((g) => g.leg === leg)
    assert.equal(gates.length, 5)
    const [a, b] = lakes[leg],
      x = (a + b) / 2
    assert.ok(handling({ x, y: 0 }).grip < KART.grip * 0.5)
    assert.equal(handling({ x, y: pineRoute.middle(x) * 1.86 }).grip, KART.grip)
    for (const g of gates) {
      const slope = (pineRoute.middle(g.roadX + 1) - pineRoute.middle(g.roadX - 1)) / 2
      assert.ok(Math.abs(Math.tan(g.h) - slope) < 0.005)
      for (const d of [-1, 1]) {
        const x = g.x - d * Math.sin(g.h) * GATE_RADIUS,
          y = g.y + d * Math.cos(g.h) * GATE_RADIUS
        assert.ok(Math.abs(y - pineRoute.middle(x)) < pineRoute.widthAt(x))
      }
    }
  }
})
test('Both encounters punish a parked car and reset safely without changing its weapons', () => {
  for (const mode of ['boss', 'swarm']) {
    const w = pine(mode),
      guns = w.challenge.loadout
    while (!w.wrecks && w.t < 24) tickChallenge(w, { ...noIn(), ax: 1, fire: true })
    assert.equal(w.wrecks, 1)
    wait(w, 2.05)
    assert.equal(w.cars[0].health, 120)
    assert.equal(w.fracture, 0)
    assert.equal(w.pillars.length, mode === 'boss' ? 4 : 0)
    assert.equal(w.challenge.loadout, guns)
    assert.ok(w.enemies.every((q) => q.hp === frostTypes[q.kind].hp))
  }
})
test('Wolves warn before lunging and can be staggered or shot out of a charge', () => {
  const w = pine('swarm')
  while (w.t < 4 && !w.enemies.some((q) => q.state === 'warn')) tickChallenge(w, noIn())
  const wolf = w.enemies.find((q) => q.state === 'warn')
  assert.ok(wolf)
  for (let i = 0; i < 3; i++) hit(w, wolf, 'scatter')
  assert.equal(wolf.state, 'stunned')
  for (let i = 0; i < 5; i++) hit(w, wolf, 'scatter')
  assert.equal(w.kills, 1)
})
test('A real charge destroys a crystal and exposes the gold throat. Harpoon earns the precision bonus', () => {
  const w = pine('boss'),
    q = w.enemies[0],
    s = w.cars[0].s
  Object.assign(q, { x: LAGOON + 50, y: 257, h: Math.PI, state: 'charge', left: 1 })
  Object.assign(s, { x: LAGOON - 560, y: 257 })
  wait(w, 0.33)
  assert.equal(w.pillars.length, 3)
  assert.equal(q.state, 'stunned')
  assert.equal(q.duration, 2.2)
  assert.ok(q.left > 2 && q.left <= 2.2)
  const hp = q.hp
  assert.ok(hit(w, throat(q), 'harpoon'))
  assert.equal(hp - q.hp, 108)
  assert.equal(w.ev.at(-1)[0], 'critical')
  hit(w, throat(q))
  assert.equal(hp - q.hp, 108 + 14)
})
test('The fin can be shot to cancel the breach and Flak clears several orbiting shards', () => {
  const w = pine('boss'),
    q = w.enemies[0]
  Object.assign(q, { x: LAGOON, state: 'howl', left: DT, hp: 950 })
  wait(w, DT)
  assert.equal(q.state, 'burrow')
  assert.ok(w.enemies.some((q) => q.kind === 'wolf'))
  const shards = w.fire.filter((b) => b.orbit !== undefined)
  assert.ok(shards.length > 6)
  hit(w, shards[0], 'flak')
  assert.ok(shards.filter((b) => !b.live).length > 1)
  wait(w, 0.5)
  for (let i = 0; i < 10; i++) hit(w, q, 'vulcan')
  assert.equal(q.state, 'stunned')
  assert.equal(q.duration, 2.9)
  assert.ok(!w.ev.some((e) => e[0] === 'breach'))
})
test('The last phase telegraphs two contractions. Defeating the serpent releases the lake and removes its escorts', () => {
  const w = pine('boss'),
    q = w.enemies[0],
    car = w.cars[0]
  car.safe = 15
  Object.assign(q, { hp: 500, state: 'stunned', left: 8, duration: 8, x: LAGOON })
  wait(w, 0.6)
  assert.equal(w.fracture, 0)
  assert.ok(w.crackAt > w.t)
  wait(w, 1)
  assert.equal(w.fracture, 1)
  wait(w, 3.5)
  assert.equal(w.fracture, 2)
  Object.assign(car.s, { x: LAGOON - 625, y: 430 })
  tickChallenge(w, noIn())
  const limits = lakeSize(w)
  assert.ok(Math.abs(car.s.y) <= limits.y - 24 && Math.abs(car.s.x - LAGOON) <= limits.x - 24)
  assert.ok(w.enemies.length > 1)
  for (let i = 0; i < 10 && q.hp; i++) hit(w, throat(q), 'harpoon')
  tickChallenge(w, noIn())
  assert.equal(w.time, w.splits.boss)
  assert.equal(w.enemies.length + w.fire.length + w.fracture, 0)
})
test('Every enemy pose has finite transforms, including the exposed belly, diving fin and pack leader', () => {
  for (const model of [serpentModel(), wolfModel(false), wolfModel(true), wolfModel(false, true)]) {
    for (const state of ['run', 'howl', 'lunge', 'warn', 'stunned', 'breach', 'burrow', 'circle', 'charge', 'feint', 'glance', 'walk']) {
      model.pose({ state, x: 0, y: 0, h: 0.2, height: 10, age: 2, hit: 0.08 }, false)
      model.root.updateMatrixWorld(true)
      model.root.traverse((n) => assert.ok(n.matrixWorld.elements.every(Number.isFinite)))
    }
  }
})
test('Driving and firing Twin alone clears the connected course, including the hunt and both splits', () => {
  const w = pine(),
    s = w.cars[0].s,
    seen = new Set()
  while (!w.time && w.t < 220) {
    const i = noIn()
    let dx = 180,
      dy = w.route.middle(s.x + 180) - s.y
    if (w.area) {
      const a = (w.t - w.entered) * 1.2 + Math.PI
      dx = w.area + 390 * Math.cos(a) - s.x
      dy = 350 * Math.sin(a) - s.y
      const dist = (q) => Math.hypot(q.x - s.x, q.y - s.y)
      const q = w.enemies.slice().sort((a, b) => dist(a) - dist(b))[0]
      const aim = q.state === 'stunned' && q.boss ? throat(q) : q
      i.ax = aim.x - s.x
      i.ay = aim.y - s.y
      i.fire = true
      seen.add(w.area)
    }
    const d = Math.hypot(dx, dy) || 1
    i.mx = dx / d
    i.my = dy / d
    tickChallenge(w, i)
    for (const [k] of w.ev.splice(0)) seen.add(k)
  }
  for (const k of [COVE, 'jump', 'land', LAGOON, 'critical', 'frenzy', 'iceShield', 'collapse']) assert.ok(seen.has(k), String(k))
  assert.ok(w.time > 0 && s.x >= FINISH)
  assert.ok(w.kills >= 1 && w.kills <= 3)
  assert.equal(w.wave, 0)
  assert.equal(w.cleared, 2)
  assert.ok(Math.abs(w.time - w.splits.drive - w.splits.swarm - w.splits.boss - w.splits.bonus) < DT)
})

test('Slalom flags score without firing, and only the shot block opens a gap on the ice', () => {
  const w = pine(),
    s = w.cars[0].s
  const g = w.targets[0]
  Object.assign(s, { x: g.x - 1, y: g.y, vx: 390 })
  tickChallenge(w, noIn())
  assert.equal(w.scores[0], 1)
  assert.equal(w.shots.length, 0)
  const block = w.blocks[2]
  for (let i = 0; i < 3; i++) assert.ok(hit(w, block))
  assert.equal(block.hp, 0)
  assert.equal(w.blocks.filter((p) => !p.hp).length, 1)
  Object.assign(s, { x: block.x - 15, y: block.y, vx: 520 })
  tickChallenge(w, noIn())
  assert.ok(s.vx > 500)
  wait(w, 0.05)
  assert.equal(w.cutTime, 1)
  Object.assign(s, { x: block.x - 15, y: w.blocks[1].y, vx: 520 })
  tickChallenge(w, noIn())
  assert.ok(s.vx < 150)
  assert.equal(w.blocks[1].hp, 0)
  wait(w, 0.3)
  assert.equal(w.cutTime, 1)
  assert.ok(pine().blocks.every((p) => p.hp > 0))
})
test('Intercept the Alpha for double damage, stop its howl and clear with both guards alive', () => {
  const w = pine('swarm'),
    q = w.enemies[0],
    car = w.cars[0]
  assert.equal(q.kind, 'leader')
  car.safe = 10
  hit(w, q)
  assert.equal(frostTypes.leader.hp - q.hp, 8)
  wait(w, 3.32)
  assert.equal(q.state, 'howl')
  Object.assign(car.s, { x: q.x - 160, y: q.y })
  const hp = q.hp
  hit(w, q)
  assert.equal(hp - q.hp, 16)
  for (let i = 0; i < 5; i++) hit(w, q)
  assert.equal(q.state, 'stunned')
  wait(w, 1.1)
  assert.equal(w.fire.length, 0)
  for (let i = 0; i < 12 && q.hp; i++) hit(w, q, 'harpoon')
  assert.equal(w.kills, 1)
  tickChallenge(w, noIn())
  assert.equal(w.enemies.length, 0)
  assert.equal(w.time, w.splits.swarm)
})
test('An uninterrupted howl releases a shootable fan in the locked direction', () => {
  const w = pine('swarm'),
    q = w.enemies[0]
  w.cars[0].safe = 10
  wait(w, 3.4)
  const h = q.h
  wait(w, 0.94)
  assert.equal(w.fire.length, 7)
  const mid = w.fire[3]
  assert.ok(Math.abs(Math.atan2(mid.vy, mid.vx) - h) < 1e-6)
  hit(w, mid, 'flak')
  assert.ok(w.fire.every((b) => !b.live))
})

test('Each lake awards a clean cut only once, and ramming earns no time credit', () => {
  for (const shoot of [true, false]) {
    const w = pine(),
      s = w.cars[0].s
    for (let leg = 0; leg < 3; leg++) {
      w.cleared = leg
      const block = w.blocks[leg * 5 + 2]
      if (shoot) hit(w, block, 'harpoon')
      for (let repeat = 0; repeat < 2; repeat++) {
        Object.assign(s, { x: block.x - 0.1, y: 0, vx: 450 })
        tickChallenge(w, noIn())
      }
      assert.equal(w.cutTime, shoot ? leg + 1 : 0)
    }
    Object.assign(w, { t: 90, splits: { swarm: 10, boss: 19 } })
    Object.assign(s, { x: FINISH - 1, y: 0, vx: 400 })
    tickChallenge(w, noIn())
    assert.equal(w.time, w.t - (shoot ? 3 : 0))
  }
})

test('Both routes can collect every flag on each leg, including a clean shortcut', () => {
  for (const cut of [false, true])
    for (let leg = 0; leg < 3; leg++) {
      const w = pine(),
        s = w.cars[0].s
      Object.assign(w, { cleared: leg, splits: { swarm: 0, boss: 0 } })
      s.x = [200, COVE + 800, LAGOON + 800][leg]
      const [a, b] = lakes[leg]
      const flags = w.targets.filter((g) => g.leg === leg)
      assert.ok(flags.every((g) => g.roadX <= a || g.roadX >= b))
      while (!w.area && !w.time && w.t < 40) {
        const x = s.x + 210
        let y = w.route.middle(x)
        for (const g of flags) {
          const weight = Math.max(0, 1 - Math.abs(g.x - x) / 440)
          y += weight * (g.y - w.route.middle(g.x))
        }
        const controls = noIn()
        if (x >= a && x < b) {
          if (cut) {
            y = 0
            controls.fire = true
            controls.ax = 1
            controls.ay = -s.y / Math.max(60, a + 820 - s.x)
          } else y = (leg === 1 ? -1 : 1) * 510 * Math.sin((Math.PI * (x - a)) / (b - a)) ** 2
        }
        const d = Math.hypot(x - s.x, y - s.y)
        tickChallenge(w, { ...controls, mx: (x - s.x) / d, my: (y - s.y) / d })
      }
      assert.equal(w.scores[leg], 5)
      assert.ok(w.blocks.every((p) => !p.rammed))
      assert.equal(w.cutTime, cut ? 1 : 0)
      if (leg < 2) assert.equal(w.overdrive, 7.5)
      else assert.equal(w.splits.bonus, cut ? -8.5 : -7.5)
    }
})

test('Glancing crystal impact shatters the pillar without exposing the weak point', () => {
  const w = pine('boss'),
    q = w.enemies[0]
  Object.assign(q, { x: LAGOON + 50, y: 175, h: Math.PI, state: 'charge', left: 1 })
  wait(w, 0.32)
  assert.equal(q.state, 'glance')
  assert.equal(w.pillars.length, 3)
})
test('Breaches shorten by phase. The final pair re-aims between dives', () => {
  for (const [phase, t] of [
    [1, 1.25],
    [2, 1.05],
    [3, 0.85]
  ]) {
    const w = pine('boss'),
      q = w.enemies[0]
    w.cars[0].safe = 10
    Object.assign(q, { hp: [0, 1500, 900, 500][phase], state: 'howl', left: DT })
    wait(w, DT)
    assert.equal(q.duration, t)
    const first = q.to
    w.cars[0].s.y = 200
    wait(w, t + 0.69)
    assert.equal(q.state, phase === 3 ? 'burrow' : 'track')
    if (phase === 3) {
      assert.notEqual(q.to.y, first.y)
      wait(w, 1.55)
      assert.equal(w.ev.filter((e) => e[0] === 'breach').length, 2)
    }
  }
})
test('Alpha contact knocks back, respects a one-second cooldown and cannot hurt during a stun', () => {
  const w = pine('swarm'),
    q = w.enemies[0],
    s = w.cars[0].s
  w.enemies = [q]
  Object.assign(q, { state: 'howl', left: 3, duration: 3 })
  const touch = () => {
    Object.assign(s, { x: q.x - 50, y: q.y, vx: 0, vy: 0 })
    wait(w, DT)
  }
  touch()
  assert.equal(w.cars[0].health, 108)
  assert.ok(s.vx < 0 && q.snap > 0)
  wait(w, 0.7)
  touch()
  assert.equal(w.cars[0].health, 108)
  wait(w, 0.35)
  touch()
  assert.equal(w.cars[0].health, 96)
  Object.assign(q, { state: 'stunned', left: 2 })
  wait(w, 1.1)
  touch()
  assert.equal(w.cars[0].health, 96)
})

test('A feint re-aims once, then the red charge stays locked through a dodge', () => {
  const w = pine('boss'),
    q = w.enemies[0],
    s = w.cars[0].s
  Object.assign(q, { hp: 880, left: DT })
  tickChallenge(w, noIn())
  assert.equal(q.state, 'feint')
  const fake = q.h
  s.y = 230
  wait(w, 0.39)
  assert.equal(q.state, 'warn')
  const locked = q.h
  assert.ok(Math.abs(locked - fake) > 0.2)
  s.y = -230
  wait(w, 0.64)
  assert.equal(q.state, 'charge')
  assert.equal(q.h, locked)
})

test('Breaking the fin cancels both dives and returns Icebreaker to tracking', () => {
  const w = pine('boss'),
    q = w.enemies[0]
  w.cars[0].safe = 10
  Object.assign(q, { hp: 540, state: 'howl', left: DT })
  tickChallenge(w, noIn())
  assert.ok(q.doubleDive)
  wait(w, 0.48)
  for (let i = 0; i < 6; i++) hit(w, q, 'vulcan')
  assert.equal(q.state, 'stunned')
  wait(w, 3)
  assert.equal(q.state, 'track')
  assert.ok(!w.ev.some(([k]) => k === 'breach'))
})
