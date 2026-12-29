import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newWorld } from '../combat.js'
import { side } from '../course.js'
import { DT, setTrack } from '../sim.js'
import { GUNS, moveArms, moveGun } from '../guns.js'
import { FLEET, warningMarks } from '../pursuit.js'
import { writeWorld, readWorld } from '../wire.js'
import { palmIsland } from '../island.js'

function race(map = 'picnic', opts = {}) {
  setTrack(map)
  const w = newWorld({ guns: true, rivals: 1, ...opts })
  const car = w.cars[0]
  w.race.count = 0
  car.prog = 467
  place(car, 0)
  return w
}
function place(car, off) {
  const [x, y, h] = side(487, off)
  Object.assign(car.s, { x, y, h, k: 487, px: x, py: y, ph: h, vx: 0, vy: 0, aim: h })
}
function tick(w, seconds) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.t += DT
    moveArms(w)
  }
}
function wave(map, rank = 2) {
  const w = race(map)
  tick(w, 3.1)
  if (rank === 1) return w
  const h = w.hunt
  w.cars[0].s.laps = w.race.laps - 1
  Object.assign(h, { age: 7 * (rank - 1), wave: rank - 1, foes: [], next: 0 })
  tick(w, DT)
  return w
}

test('first must open a time gap, and the pack, a pass or the finish clears the pursuit', () => {
  for (const stop of ['close', 'pass', 'finish']) {
    const w = race()
    tick(w, 2.9)
    assert.ok(!w.hunt)
    tick(w, 2)
    assert.equal(w.hunt.rank, 1)
    assert.equal(w.hunt.fire.length, 1)
    if (stop === 'finish') w.race.order.push(0)
    else w.cars[1].prog = stop === 'close' ? 445 : 480
    tick(w, DT)
    assert.ok(!w.hunt)
  }
  const w = race()
  for (let i = 0; i < 500; i++) {
    w.cars[0].prog += .5
    w.cars[1].prog = w.cars[0].prog - 110
    tick(w, DT)
  }
  assert.ok(!w.hunt, '110 points at this speed is less than three seconds')
})

test('no hunt in a battle, a solo time trial, or a race without guns', () => {
  for (const w of [race('picnic', { rivals: 0 }), race('picnic', { guns: false }), race('ring')]) {
    tick(w, 8)
    assert.ok(!w.hunt)
  }
})

for (const kind of Object.keys(FLEET)) test(kind + ' can be wrecked and its ammunition can be shot down', () => {
  const newWave = () => wave(kind === 'buggy' || kind === 'boss' ? 'picnic' : kind, kind === 'boss' ? 4 : kind === 'buggy' ? 1 : 2)
  const w = newWave(), car = w.cars[0], h = w.hunt
  const q = h.foes[0]
  assert.equal(q.kind, kind)
  if (kind === 'palm') assert.ok(palmIsland(w.ways).distance(q.x, q.y) < -220)
  tick(w, 1.1)
  assert.ok(warningMarks(q, car.s).length > 0)
  const health = car.health
  tick(w, .74)
  assert.ok(h.fire.length)
  for (const b of h.fire) w.shots.push({ by: car, x: b.x, y: b.y, vx: 0, vy: 0, t: .4 })
  tick(w, DT)
  assert.equal(h.fire.length, 0)
  tick(w, 1)
  assert.equal(car.health, health)
  for (let i = 0; i < FLEET[kind].hp / GUNS.twin.harm; i++) w.shots.push({ by: car, x: q.x, y: q.y, vx: 0, vy: 0, t: .4 })
  tick(w, DT)
  assert.equal(h.foes.length, 0)
  assert.equal(w.ev.filter(e => e[0] === 'takedown').length, 1)
  assert.ok(car.s.boost > 0)
  const ignored = newWave()
  tick(ignored, 2.8)
  assert.ok(ignored.cars[0].health < health, 'ignoring the warning should cost health')
})

test('a real burst from the twin blasters can stop the first attack before it fires', () => {
  const w = wave('picnic', 1), c = w.cars[0]
  for (let i = 0; i < 190 && w.hunt.foes.length; i++) {
    const q = w.hunt.foes[0]
    c.s.aim = Math.atan2(q.y - c.s.y, q.x - c.s.x)
    moveGun(w, c, { fire: true })
    tick(w, DT)
  }
  assert.ok(w.ev.some(e => e[0] === 'takedown'))
  assert.ok(!w.ev.some(e => e[0] === 'volley'))
})

test('the lock stays where it was aimed, and an evasive change of lane works', () => {
  const w = wave('timber'), c = w.cars[0], before = c.health
  tick(w, 1.2)
  place(c, 96)
  tick(w, 1.5)
  assert.equal(c.health, before)
})

test('time in the lead brings waves, pairs and a single final-lap boss', () => {
  const w = race('lantern')
  w.cars[0].s.laps = w.race.laps - 1
  for (let i = 0; i < 68; i++) {
    w.cars[0].health = 120
    tick(w, 1)
  }
  const ranks = w.ev.filter(e => e[0] === 'wanted').map(e => e[3])
  assert.deepEqual(ranks.slice(0, 4), [1, 2, 3, 4])
  assert.equal(ranks.filter(n => n === 4).length, 1)
})

test('online snapshots resume a two-enemy wave with shots in flight, then clear it', () => {
  const w = wave('pinewood', 3), copy = race('pinewood'), state = {}
  copy.guest = true
  tick(w, 1.9)
  writeWorld(w, Math.round(w.t / DT), state)
  readWorld(copy, state)
  assert.deepEqual(copy.hunt.foes.map(q => q.kind), ['pinewood', 'buggy'])
  assert.ok(copy.hunt.fire.length)
  assert.ok(warningMarks(copy.hunt.foes[1], copy.cars[0].s).length > 0)
  for (const world of [w, copy]) tick(world, .21)
  for (const key of ['foes', 'fire']) w.hunt[key].forEach((q, i) => {
    const p = copy.hunt[key][i]
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < .02)
  })
  w.cars[1].prog = w.cars[0].prog
  tick(w, DT)
  writeWorld(w, Math.round(w.t / DT), state)
  readWorld(copy, state)
  assert.equal(copy.hunt, null)
})

test('a bolt through a saucer beam or meteor shadow removes it', () => {
  for (const [event, key] of [['ufo','saucers'], ['meteor','rocks']]) {
    const w = race('timber', {event})
    const q = { x: 400, y: 400 }
    w.event[key].push(q)
    w.shots.push({ ...q, by: w.cars[0], vx: 0, vy: 0, t: .2 })
    tick(w, DT)
    assert.equal(w.event[key].length, 0)
  }
})

test('a client in any seat can be first, and a real shot in flight cancels an incoming round', () => {
  const w = race('lantern', { people: 2, rivals: 0 })
  const [behind, leader] = w.cars
  place(leader, 0)
  place(behind, 105)
  leader.prog = behind.prog + 200
  tick(w, 4.84)
  assert.equal(w.hunt.target, 1)
  const b = w.hunt.fire[0]
  assert.ok(b)
  leader.s.aim = Math.atan2(b.y - leader.s.y, b.x - leader.s.x)
  moveGun(w, leader, { fire: true })
  tick(w, .4)
  assert.equal(w.hunt.fire.length, 0)
  assert.ok(w.ev.some(e => e[0] === 'burst'))
  assert.equal(leader.health, behind.health)
})

test('shooting a hunter cancels its live rounds without removing its partner', () => {
  const w = wave('driftwood', 3)
  tick(w, 1.92)
  assert.equal(w.hunt.fire.length, 3)
  const [ship, partner] = w.hunt.foes
  for (let i = 0; i < 7; i++) w.shots.push({ by: w.cars[0], x: ship.x, y: ship.y, vx: 0, vy: 0, t: .2 })
  tick(w, DT)
  assert.equal(w.hunt.fire.length, 0)
  assert.deepEqual(w.hunt.foes, [partner])
  tick(w, .82)
  assert.equal(w.hunt.fire[0].slot, partner.slot)
})
