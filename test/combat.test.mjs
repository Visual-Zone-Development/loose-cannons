// Run with: node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, LIMIT, PRESETS, near, newSim, noIn, S, setTrack, step, targets, TRACKS } from '../sim.js'
import { EXTRAS, FIGHT, PERKS, cycleExtra, giveExtra, hurt, newWorld, stepWorld } from '../combat.js'
import { onTrack } from '../view.js'
import { PITCH } from '../scene.js'

/** The tracks with fighting on them; the race track has a test file of its own. */
const ARENAS = Object.keys(TRACKS).filter((id) => !TRACKS[id].race)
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
/** The player and one rival straight ahead, neither protected. The rival has just blocked, and doesn't swerve. */
function duel(aim = 'full') {
  const w = newWorld({ rivals: 1, aim })
  const [me, foe] = w.cars
  foe.blockWait = foe.ai.wait = 99
  foe.ai.dodge = -99
  FIGHT.dodge.notice = 0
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
/** One shot of a kind, flying at the player from straight ahead, that will arrive in t seconds. */
function incoming(w, me, foe, t, kind = 'blaster', more = {}) {
  const v = 1000, x = me.s.x + 60 + v * t
  w.shots.push({ kind, by: foe, x, y: me.s.y, vx: -v, vy: 0, a: Math.PI, t: 0.7, life: 0.8, ...more })
}
test('a block stops a shot, and one timed late sends it back at whoever fired', () => {
  for (const [t, perfect] of [[0.3, false], [0.08, true]]) {
    const { w, me, foe } = duel()
    incoming(w, me, foe, t)
    const ev = run(w, t + 0.05, { ...ahead, block: true })
    const met = ev.find((e) => e[0] === 'block')
    assert.ok(met, `met at ${t}`)
    assert.equal(met[4], perfect)
    assert.equal(me.shield, 3)
    assert.equal(w.shots.filter((b) => b.by === me && b.vx > 0).length, perfect ? 1 : 0)
  }
})
test('a block only covers the way it faces', () => {
  const { w, me, foe } = duel()
  incoming(w, me, foe, 0.08)
  run(w, 0.2, { ...noIn(), ax: -1, block: true })
  assert.equal(me.shield, 2)
})
test('holding the button blocks once, and it has to recharge before the next', () => {
  const w = newWorld()
  const held = run(w, FIGHT.block.time + FIGHT.block.again + 1, { ...ahead, block: true })
  assert.equal(held.filter((e) => e[0] === 'guard').length, 1)
  run(w, DT)
  run(w, DT, { ...ahead, block: true })
  assert.ok(w.cars[0].block > 0)
  run(w, FIGHT.block.time)
  assert.equal(run(w, 1, { ...ahead, block: true }).filter((e) => e[0] === 'guard').length, 0)
})
test('you cannot shoot while blocking', () => {
  const w = newWorld()
  assert.equal(shots(run(w, FIGHT.block.time - 0.05, { ...ahead, block: true, fire: true })), 0)
})
test('scatter from close up gets through a block, from further off it does not', () => {
  for (const [t, left] of [[0.79, 2], [0.62, 3]]) {
    const { w, me, foe } = duel()
    incoming(w, me, foe, 0.02, 'scatter', { t, volley: 5 })
    run(w, 0.15, { ...ahead, block: true })
    assert.equal(me.shield, left)
  }
})
test('a blocked rocket hurts nobody', () => {
  const { w, me, foe } = duel()
  incoming(w, me, foe, 0.3, 'rocket')
  run(w, 0.5, { ...ahead, block: true })
  assert.equal(me.shield, 3)
})

test('shooting a sign gives its perk', () => {
  for (const perk of Object.keys(PERKS)) {
    const w = newWorld(), me = w.cars[0], q = targets.find((c) => c.perk === perk)
    Object.assign(me, { shield: 1, ammo: 0 })
    w.shots.push({ kind: 'blaster', by: me, x: q.x, y: q.y, vx: 1, vy: 0, a: 0, t: 0.5, life: 0.8 })
    run(w, DT)
    assert.ok(q.down > 0)
    if (perk === 'speed') assert.ok(me.s.boost > 0)
    assert.equal(me.shield, perk === 'shield' ? 2 : 1)
    assert.equal(me.ammo, perk === 'ammo' ? FIGHT.blaster.clip : 0)
  }
})
test('sliding signs stay outside the barrier', () => {
  const w = newWorld()
  for (let i = 0; i < 900; i++) {
    stepWorld(w, noIn(), 'go', CAR)
    for (const q of targets) assert.ok(near(q.x, q.y)[1] > LIMIT + 20)
  }
})
test('aim help bends a near miss onto a car only when it is on', () => {
  const left = ['off', 'full'].map((aim) => {
    const { w, foe } = duel(aim)
    const I = { ...noIn(), ax: Math.cos(0.12), ay: Math.sin(0.12) }
    stepWorld(w, { ...I, fire: true }, 'go', CAR)
    for (let i = 0; i < 60; i++) stepWorld(w, I, 'go', CAR)
    return foe.shield
  })
  assert.deepEqual(left, [3, 2])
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
test('every track has all three kinds of sign and crates, and rivals can lap it', () => {
  for (const id of ARENAS) {
    setTrack(id)
    const w = newWorld({ rivals: 3, seed: 3 })
    assert.deepEqual(new Set(targets.map((q) => q.perk)), new Set(Object.keys(PERKS)), id)
    assert.ok(w.crates.length >= 4)
    for (const q of targets) assert.ok(near(q.x, q.y)[1] > LIMIT + 20, `${id}: a sign on the road`)
    for (let i = 0; i < 220 / DT && w.cars.some((c) => !c.s.laps); i++) {
      stepWorld(w, null)
      w.ev.length = 0
    }
    assert.ok(w.cars.every((c) => c.s.laps), `${id}: ${w.cars.map((c) => c.s.laps)}`)
  }
  setTrack('short')
})
test('the long tracks never come close enough to themselves to touch', () => {
  for (const id of ARENAS) {
    setTrack(id)
    const n = S.length
    for (let i = 0; i < n; i += 3) for (let k = i + 75; k < n; k += 3) if (n - k + i > 75) assert.ok(Math.hypot(S[k][0] - S[i][0], S[k][1] - S[i][1]) > LIMIT * 2 + 60, id)
  }
  setTrack('short')
})
test('a stick points where it points on the tilted screen, as hard as it is pushed', () => {
  const [x, y] = onTrack(0.6, -0.6)
  assert.ok(Math.abs(Math.hypot(x, y) - Math.hypot(0.6, 0.6)) < 1e-9)
  // Up and down looks shorter by the sine of the camera's angle; seen that way it is 45 degrees again.
  assert.ok(Math.abs((-y * Math.sin(PITCH)) / x - 1) < 1e-9)
  assert.deepEqual(onTrack(0, 0), [0, 0])
})
