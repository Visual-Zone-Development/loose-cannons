// Run with: node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, LIMIT, PRESETS, TRACKS, at, near, noIn, setTrack } from '../sim.js'
import { FIGHT, MODES, newWorld, stepWorld } from '../combat.js'
import { CUT_HALF, along, course, inCut } from '../course.js'
import { TOOLS } from '../tools.js'

const CAR = PRESETS.Balanced
function run(w, seconds, I = noIn()) {
  const ev = []
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepWorld(w, I, 'go', CAR)
    ev.push(...w.ev.splice(0))
  }
  return ev
}
const kinds = (ev, kind) => ev.filter((e) => e[0] === kind)
/** The player, and a rival `gap` ahead who does nothing at all: it is put back every step. */
function duel(mode, gap = 300) {
  const w = newWorld({ mode, rivals: 1 }), [me, foe] = w.cars
  w.traps = []
  me.safe = foe.safe = 0
  FIGHT.dodge.notice = 0
  foe.has = false
  foe.shoveWait = foe.blockWait = foe.ai.earn = 999
  const still = (seconds, I) => {
    const ev = []
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      if (foe.s.vx || foe.s.x !== me.s.x + gap) Object.assign(foe.s, { x: me.s.x + gap, y: me.s.y, vx: 0, vy: 0, h: 0 })
      foe.ai.answer = 1
      ev.push(...run(w, DT, I))
    }
    return ev
  }
  return { w, me, foe, still }
}
const ahead = { ...noIn(), ax: 1 }
const fire = { ...ahead, fire: true }

test('a power shot takes a second to charge, warns as it locks, and there is only one', () => {
  const w = newWorld({ mode: 'duel' })
  const ev = run(w, 3, fire)
  assert.deepEqual(ev.filter((e) => ['charge', 'lock', 'shot'].includes(e[0])).map((e) => e[0]), ['charge', 'lock', 'shot'])
  assert.equal(w.cars[0].has, false)
})
test('letting go early keeps the shot; once locked it fires', () => {
  const w = newWorld({ mode: 'duel' }), me = w.cars[0]
  run(w, 0.4, fire)
  assert.equal(kinds(run(w, 1.5, ahead), 'shot').length, 0)
  assert.equal(me.has, true)
  run(w, TOOLS.duel.lock + 0.05, fire)
  assert.equal(kinds(run(w, 1, ahead), 'shot').length, 1)
})
test('the shot goes where it locked, not where the stick is moved to afterwards', () => {
  const w = newWorld({ mode: 'duel' })
  run(w, TOOLS.duel.lock + 0.05, fire)
  run(w, 0.3, { ...noIn(), ay: 1, fire: true })
  const b = w.shots[0]
  assert.ok(b.vx > 0 && Math.abs(b.vy) < 1)
})
test('a power shot takes two shields, but passes over a car close beside', () => {
  for (const [gap, left] of [[300, 1], [90, 3]]) {
    const { foe, still } = duel('duel', gap)
    still(1.8, fire)
    assert.equal(foe.shield, left, `${gap} away`)
  }
})
test('a drift boost earns a shot, and so does an ammo sign', () => {
  for (const mode of ['duel', 'traps', 'lob']) {
    const w = newWorld({ mode }), me = w.cars[0]
    me.has = false
    me.s.ev.push(['boost', 1])
    assert.equal(kinds(run(w, DT), 'ready').length, 1)
    assert.equal(me.has, true)
  }
})

test('trap shots never hurt a car', () => {
  const { foe, still } = duel('traps', 200)
  still(1, fire)
  assert.equal(foe.shield, 3)
})
test('hitting a tyre stack spills tyres that cost a shield, and it takes a while to come back', () => {
  const w = newWorld({ mode: 'traps', rivals: 1 }), [me, foe] = w.cars, trap = w.traps.find((q) => q.kind === 'tyres')
  w.shots.push({ kind: 'trap', by: me, x: trap.x, y: trap.y, vx: 1, vy: 0, t: 0.5, life: 0.5 })
  run(w, 0.8)
  assert.equal(w.hazards.length, TOOLS.traps.tyres)
  assert.ok(trap.down > 5)
  const z = w.hazards[0]
  Object.assign(foe, { safe: 0, grace: 0, block: 0, blockWait: 9 })
  Object.assign(foe.s, { x: z.x, y: z.y, vx: 0, vy: 0 })
  run(w, DT)
  assert.equal(foe.shield, 2)
  assert.equal(w.hazards.length, TOOLS.traps.tyres - 1)
})
test('oil takes the grip away without costing a shield', () => {
  const w = newWorld({ mode: 'traps' }), me = w.cars[0], trap = w.traps.find((q) => q.kind === 'oil')
  me.safe = 0
  w.shots.push({ kind: 'trap', by: me, x: trap.x, y: trap.y, vx: 1, vy: 0, t: 0.5, life: 0.5 })
  run(w, 0.6)
  Object.assign(me.s, { x: w.hazards[0].x, y: w.hazards[0].y })
  assert.equal(kinds(run(w, DT * 2), 'slip').length, 1)
  assert.ok(me.slick > 0)
  assert.equal(me.shield, 3)
})

test('a lob lands where the stick says, further the harder it is pushed, after a second', () => {
  const spots = [0.4, 1].map((push) => {
    const w = newWorld({ mode: 'lob' })
    run(w, DT * 2, { ...noIn(), ax: push })
    const x = w.cars[0].s.x
    run(w, DT, { ...noIn(), ax: push, fire: true })
    assert.equal(kinds(run(w, TOOLS.lob.flight - 0.05), 'boom').length, 0)
    assert.equal(kinds(run(w, 0.1), 'boom').length, 1)
    return w.blasts[0].x - x
  })
  assert.ok(spots[0] < 260 && spots[1] > 600, spots.join())
})
test('a lob hurts a car it lands on, unless the bumper is out', () => {
  for (const [block, left] of [[false, 1], [true, 3]]) {
    const { w, me, foe, still } = duel('lob', 300)
    w.bombs.push({ by: me, fx: 0, fy: 0, x: me.s.x + 300, y: me.s.y, age: TOOLS.lob.flight - 0.1 })
    if (block) foe.block = 0.4
    still(0.2)
    assert.equal(foe.shield, left)
  }
})
test('a shove pushes the car beside you, breaks its charge, and has to recharge', () => {
  const { me, foe, still } = duel('duel', 60)
  foe.has = true
  foe.charge = 0.5
  assert.equal(kinds(still(DT, { ...ahead, extra: true }), 'shove')[0][2], foe)
  assert.ok(foe.s.vx > 200)
  assert.equal(foe.charge, 0)
  assert.ok(me.shoveWait > 1)
})

test('every track has all three traps, clear of the road, the signs and the shortcut', () => {
  for (const id in TRACKS) {
    setTrack(id)
    const { traps, signs, cut } = course()
    assert.deepEqual(new Set(traps.map((q) => q.kind)), new Set(['tyres', 'oil', 'gate']), id)
    for (const q of traps) if (q.kind !== 'gate') assert.ok(near(q.x, q.y)[1] > LIMIT + 20 && !inCut(cut, q.x, q.y))
    for (const q of signs) assert.ok(!inCut(cut, q.x, q.y, 20), `${id}: a sign on the shortcut`)
  }
  setTrack('short')
})
test('the shortcut is shut until its gate is hit, then leads through and still counts the lap', () => {
  for (const id in TRACKS) {
    setTrack(id)
    for (const open of [false, true]) {
      const w = newWorld({ mode: 'traps' }), s = w.cars[0].s, { cut } = w
      let through = false
      for (let i = 0; i < 120 * 130 && !s.laps; i++) {
        const [t] = along(cut, s.x, s.y), k = s.k ?? 20, beyond = near(s.x, s.y)[1] > LIMIT
        if (open && k > cut.ka - 60 && k < cut.kb) w.gate = 1
        const turning = t > -60 && t < cut.long - 60 && k >= cut.ka - 8 && (k < cut.ka + 40 || beyond)
        const I = noIn(), look = turning ? null : k + 14 + Math.round(Math.hypot(s.vx, s.vy) * 0.013)
        const [px, py] = turning ? [cut.x + cut.ux * (Math.max(0, t) + 150), cut.y + cut.uy * (Math.max(0, t) + 150)] : at(look)
        const a = Math.atan2(py - s.y, px - s.x)
        I.mx = Math.cos(a) * 0.8
        I.my = Math.sin(a) * 0.8
        stepWorld(w, I, 'go', CAR)
        w.ev.length = 0
        if (beyond) {
          through = true
          assert.ok(Math.abs(along(cut, s.x, s.y)[1]) < CUT_HALF, `${id}: left the shortcut sideways`)
        }
        if (!open && turning && k > cut.ka + 20) break
      }
      assert.equal(through, open, `${id} ${open ? 'open' : 'shut'}`)
      if (open) assert.equal(s.laps, 1, `${id}: the lap did not count`)
    }
  }
  setTrack('short')
})
test('rivals lap every track in every mode without getting stuck', () => {
  setTrack('lakeside')
  for (const mode in MODES) {
    const w = newWorld({ mode, rivals: 3, seed: 4 })
    for (let i = 0; i < 70 / DT; i++) {
      stepWorld(w, null)
      w.ev.length = 0
    }
    assert.ok(w.cars.every((c) => c.s.laps >= 1), `${mode}: ${w.cars.map((c) => c.s.laps)}`)
  }
  setTrack('short')
})
