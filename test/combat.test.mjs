// Run with: node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, LIMIT, PRESETS, near, newSim, noIn, step, targets } from '../sim.js'
import { EXTRAS, FIGHT, cycleExtra, giveExtra, hurt, newWorld, stepWorld } from '../combat.js'

const CAR = PRESETS.Balanced
/** Run the world for some seconds with the player holding I, and return what happened. */
function run(w, seconds, I = noIn()) {
  const ev = []
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepWorld(w, I, 'go', CAR)
    ev.push(...w.ev.splice(0))
  }
  return ev
}
const shots = (ev) => ev.filter((e) => e[0] === 'shot').length
/** The player and one parked rival straight ahead, neither protected. */
function duel(reload) {
  const w = newWorld({ rivals: 1, reload })
  const [me, foe] = w.cars
  me.safe = foe.safe = 0
  Object.assign(foe.s, { x: me.s.x + 200, y: me.s.y, px: me.s.x + 200, py: me.s.y, h: me.s.h })
  return { w, me, foe }
}
const ahead = { ...noIn(), ax: 1 }

test('without rivals the car drives exactly as it does on its own', () => {
  const w = newWorld(), s = newSim(), I = { ...noIn(), mx: 0.9, my: -0.1, drift: true }
  for (let i = 0; i < 900; i++) {
    stepWorld(w, I, 'go', CAR)
    step(s, I, 'go', CAR)
  }
  const me = w.cars[0].s
  assert.deepEqual([me.x, me.y, me.h, me.vx, me.vy], [s.x, s.y, s.h, s.vx, s.vy])
})

test('the blaster fires a clip, stops, and is full again after its reload', () => {
  const w = newWorld(), me = w.cars[0]
  assert.equal(shots(run(w, FIGHT.blaster.gap * FIGHT.blaster.clip + 0.3, { ...ahead, fire: true })), FIGHT.blaster.clip)
  assert.equal(me.ammo, 0)
  run(w, FIGHT.blaster.reload)
  assert.equal(me.ammo, FIGHT.blaster.clip)
})
test('a part-used clip tops itself up when you stop firing', () => {
  const w = newWorld(), me = w.cars[0]
  run(w, 0.1, { ...ahead, fire: true })
  assert.equal(me.ammo, FIGHT.blaster.clip - 1)
  run(w, FIGHT.blaster.topUpAfter + FIGHT.blaster.reload + 0.1)
  assert.equal(me.ammo, FIGHT.blaster.clip)
})
test('slow recharge gives shots back one at a time', () => {
  const w = newWorld({ reload: 'recharge' }), me = w.cars[0]
  me.ammo = 0
  run(w, FIGHT.blaster.rechargeAfter + FIGHT.blaster.rechargeEvery * 2 + 0.1)
  assert.equal(me.ammo, 2)
})
test('drift to refill gives nothing back until a boost', () => {
  const w = newWorld({ reload: 'drift' }), me = w.cars[0]
  me.ammo = 0
  run(w, 4)
  assert.equal(me.ammo, 0)
  me.s.ev.push(['boost', 2])
  run(w, DT)
  assert.equal(me.ammo, 2 * FIGHT.blaster.perBoost)
})

test('three hits take the shields, the fourth spins the car out, then it is whole and safe', () => {
  const { w, me, foe } = duel()
  for (let i = 1; i <= 3; i++) {
    assert.ok(hurt(w, foe, 1, me))
    assert.equal(foe.shield, 3 - i)
    assert.equal(foe.spin, 0)
    foe.grace = 0
  }
  hurt(w, foe, 1, me)
  assert.ok(foe.spin > 0)
  run(w, FIGHT.spin + 0.05)
  assert.equal(foe.shield, 3)
  assert.equal(hurt(w, foe, 1, me), false)
})
test('one burst cannot take two shields at once', () => {
  const { w, me, foe } = duel()
  hurt(w, foe, 1, me)
  assert.equal(hurt(w, foe, 1, me), false)
})
test('shields come back when nothing hits you for a while', () => {
  const w = newWorld(), me = w.cars[0]
  me.safe = 0
  hurt(w, me, 1, null)
  run(w, FIGHT.regenAfter - 0.2)
  assert.equal(me.shield, 2)
  run(w, 0.4)
  assert.equal(me.shield, 3)
})

test('a blaster shot takes one shield and a rocket two', () => {
  for (const [use, left] of [['fire', 2], ['extra', 1]]) {
    const { w, me, foe } = duel()
    if (use === 'extra') giveExtra(me, 'rocket')
    foe.s.vx = foe.s.vy = 0
    stepWorld(w, { ...ahead, [use]: true }, 'go', CAR)
    for (let i = 0; i < 90 && foe.shield === 3; i++) stepWorld(w, ahead, 'go', CAR)
    assert.equal(foe.shield, left, use)
    assert.equal(me.hits, 1)
  }
})
test('a scatter blast takes two shields point blank, one from further off, none past its range', () => {
  const left = [80, 215, 420].map((gap) => {
    const { w, me, foe } = duel()
    giveExtra(me, 'scatter')
    foe.s.x = me.s.x + gap
    stepWorld(w, { ...ahead, extra: true }, 'go', CAR)
    for (let i = 0; i < 40; i++) stepWorld(w, ahead, 'go', CAR)
    return foe.shield
  })
  assert.deepEqual(left, [1, 2, 3])
})
test('a bouncer stays inside the barrier', () => {
  const w = newWorld(), me = w.cars[0]
  giveExtra(me, 'bouncer')
  const I = { ...noIn(), ax: 0.3, ay: -0.95 }
  stepWorld(w, { ...I, extra: true }, 'go', CAR)
  let pings = 0
  for (let i = 0; i < 230; i++) {
    stepWorld(w, I, 'go', CAR)
    pings += w.ev.splice(0).filter((e) => e[0] === 'ping').length
    for (const b of w.shots) assert.ok(near(b.x, b.y)[1] <= LIMIT)
  }
  assert.ok(pings >= 2)
})
test('a mine drops behind when not aiming and goes off under a car', () => {
  const { w, me, foe } = duel()
  giveExtra(me, 'mine')
  stepWorld(w, { ...noIn(), extra: true }, 'go', CAR)
  assert.ok(w.mines[0].x < me.s.x)
  for (let i = 0; i < 120; i++) stepWorld(w, noIn(), 'go', CAR)
  Object.assign(foe, { safe: 0, grace: 0, shield: 3 })
  Object.assign(foe.s, { x: w.mines[0].x, y: w.mines[0].y })
  stepWorld(w, noIn(), 'go', CAR)
  assert.equal(w.mines.length, 0)
  assert.equal(foe.shield, 1)
})
test('an extra weapon runs out, and the d-pad steps through all four', () => {
  const w = newWorld(), me = w.cars[0], seen = []
  for (let i = 0; i < 4; i++) {
    cycleExtra(me)
    seen.push(me.extra.kind)
  }
  assert.deepEqual(seen, Object.keys(EXTRAS))
  giveExtra(me, 'rocket')
  run(w, FIGHT.rocket.gap * 3 + 0.2, { ...ahead, extra: true })
  assert.equal(me.extra, null)
})
test('driving over a crate gives an extra weapon', () => {
  const w = newWorld(), me = w.cars[0], c = w.crates[0]
  Object.assign(me.s, { x: c.x, y: c.y })
  stepWorld(w, noIn(), 'go', CAR)
  assert.ok(me.extra)
  assert.ok(c.down > 0)
})
test('targets come back after the same time however many cars drive', () => {
  for (const rivals of [0, 3]) {
    const w = newWorld({ rivals })
    w.crates = []
    let up = 0
    // Nobody may fire, so nothing else knocks it down.
    for (const c of w.cars) c.ai.wait = Infinity
    const I = noIn()
    targets[0].down = 1
    while (targets[0].down > 0) {
      stepWorld(w, I, 'go', CAR)
      up += DT
    }
    assert.ok(Math.abs(up - 1) < 0.02, `${rivals} rivals: ${up}`)
  }
})
test('three rivals lap the track and nobody gets stuck', () => {
  const w = newWorld({ rivals: 3, seed: 5 })
  for (let i = 0; i < 90 / DT; i++) {
    stepWorld(w, null)
    w.ev.length = 0
  }
  for (const c of w.cars) assert.ok(c.s.laps >= 4, `car ${c.id}: ${c.s.laps} laps`)
})
