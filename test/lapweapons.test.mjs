import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newWorld, stepWorld } from '../combat.js'
import { setTrack, noIn } from '../sim.js'
import { GUNS, moveGun, moveArms, raceWeapons, unlocked, gunplay } from '../guns.js'
import { writeWorld, readWorld, packInput, unpackInput } from '../wire.js'

function race(seed = 1, stage = null) {
  setTrack('picnic')
  const w = newWorld({ people: 2, rivals: 1, guns: true, seed, stage })
  w.race.count = 0
  return w
}
test('Cup and single races share one draw per grid and each car unlocks on its own lap', () => {
  const orders = new Set()
  for (let seed = 1; seed <= 6; seed++) {
    const guns = raceWeapons(seed).map((g) => g.label)
    assert.equal(guns[0], 'Twin')
    assert.equal(new Set(guns).size, 4)
    orders.add(guns.join())
  }
  assert.equal(orders.size, 6)
  for (const stage of [null, 0, 1, 2]) {
    const w = race(4, stage),
      [a, b, bot] = w.cars
    assert.deepEqual(w.weapons, race(4, stage).weapons)
    for (const c of w.cars) assert.equal(unlocked(w, c), 2)
    for (const slot of [-1, 2, 3, 63, 1.1, '1', NaN]) {
      moveGun(w, b, { slot })
      assert.equal(b.slot, 0)
    }
    for (let lap = 0; lap < 3; lap++) {
      a.s.laps = lap
      stepWorld(w, () => ({ I: { ...noIn(), slot: lap + 1 }, style: 'go' }))
      assert.equal(a.slot, lap + 1)
      assert.equal(b.slot, 1)
      assert.equal(unlocked(w, bot), 2)
    }
    b.s.laps = 2
    moveGun(w, b, { slot: 3 })
    assert.equal(b.slot, a.slot)
  }
})
test('Switching keeps the clip, cooldown, reload and damage of shots in flight', () => {
  const w = race(),
    [a, b] = w.cars
  const gun = w.weapons[1]
  assert.equal(gun.id, 'harpoon')
  Object.assign(a.s, { aim: 0, x: 0, y: 0 })
  Object.assign(b.s, { x: 160, y: 0 })
  b.safe = 0
  const hp = b.health
  moveGun(w, a, { fire: true, slot: 1 })
  assert.equal(w.shots.length, 1)
  moveGun(w, a, { fire: true, slot: 0 })
  assert.equal(a.gun.n, GUNS.twin.shots - 1)
  assert.ok(a.gap > 0)
  assert.equal(w.shots.length, 1)
  for (let i = 0; i < 15; i++) moveArms(w)
  assert.equal(b.health, hp - gun.harm * w.level.hurt)
  a.gun.n = 1
  a.gap = 0
  moveGun(w, a, { fire: true, slot: 1 })
  moveGun(w, a, { fire: true, slot: 0 })
  assert.ok(a.load > 0)
  assert.equal(a.gun.n, 0)
})
test('Shared inputs and snapshots retain the active gun and the previous volley', () => {
  const w = race(3),
    copy = race(3),
    a = w.cars[0]
  for (let slot = 0; slot <= 3; slot++) assert.equal(unpackInput(packInput({ ...noIn(), slot })).I.slot, slot)
  moveGun(w, a, { slot: 1, fire: true })
  a.s.laps = 1
  moveGun(w, a, { slot: 2 })
  const snap = {}
  writeWorld(w, 0, snap)
  readWorld(copy, JSON.parse(JSON.stringify(snap)))
  assert.equal(copy.cars[0].slot, 2)
  assert.equal(copy.shots.length, 5)
  for (const b of copy.shots) {
    assert.equal(b.weapon, copy.weapons[1])
    assert.equal(b.life, copy.weapons[1].life)
    assert.equal(b.pull, copy.shots[0].pull)
  }
})
test('Bots can pick only unlocked guns and unarmed races and arenas have no lap weapons', () => {
  const w = race(3),
    [a, , bot] = w.cars
  w.traps = []
  w.cars[1].safe = 5
  Object.assign(a, { calm: 5, safe: 0 })
  const aim = () => {
    Object.assign(bot.ai, { mark: null, rest: 0 })
    return gunplay(w, bot, noIn()).slot
  }
  Object.assign(a.s, { x: bot.s.x + 120, y: bot.s.y })
  assert.equal(aim(), 1)
  a.s.x = bot.s.x + 480
  assert.equal(gunplay(w, bot, noIn()).slot, undefined) // Same burst
  assert.equal(aim(), 0)
  bot.s.laps = 2
  assert.equal(w.weapons[aim()].id, 'harpoon')
  assert.equal(newWorld().weapons, undefined)
  setTrack('ring')
  assert.equal(newWorld({ guns: true, rivals: 1 }).weapons, undefined)
})
