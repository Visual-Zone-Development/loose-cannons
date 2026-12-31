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
  assert.ok(q.left > 3)
  const hp = q.hp
  assert.ok(hit(w, throat(q), 'harpoon'))
  assert.equal(hp - q.hp, 216)
  assert.equal(w.ev.at(-1)[0], 'critical')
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
  for (const model of [serpentModel(), wolfModel(false), wolfModel(true)]) {
    for (const state of ['lunge', 'warn', 'stunned', 'breach', 'burrow', 'circle', 'charge']) {
      model.pose({ state, x: 0, y: 0, h: 0.2, height: 10, age: 2, hit: 0.08 }, false)
      model.root.updateMatrixWorld(true)
      model.root.traverse((n) => assert.ok(n.matrixWorld.elements.every(Number.isFinite)))
    }
  }
})
test('Driving and firing Twin alone clears the connected course, including all waves and both splits', () => {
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
  assert.equal(w.kills, 12)
  assert.equal(w.cleared, 2)
  assert.ok(Math.abs(w.time - w.splits.drive - w.splits.swarm - w.splits.boss - w.splits.bonus) < DT)
})
