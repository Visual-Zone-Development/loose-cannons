// The weapon for a cup and the garage before each race: three parts, one to pick, and a weapon that grows by hitting people.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KART, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { AMMO, GUNS, giveGun, growth, harm, loadTime } from '../guns.js'
import '../maker.js'
import { AMMO_IDS, CAR_IDS, GUN_IDS, OWN, TUNE, WARES, lineOf, powerOf } from '../parts.js'
import { OFFER, dealParts, openShop, rivalPick, startCars, take } from '../shop.js'

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

const ids = (shop) => shop.offers.map(([id]) => id)
test('there are three parts to pick from: one for speed, one for the weapon and a wild card, none that is already on', () => {
  assert.equal(OFFER, 3)
  const seen = new Set(), wild = new Set()
  for (const has of [{}, { nitro: 1 }, { sling: 1 }, { twin: 1 }, { jets: 1, last: 1 }]) for (let i = 1; i < 40; i++) {
    const shop = openShop({ parts: { gun: 'rocket', ...has }, dice: dice(i * 71) }), [speed, weapon] = ids(shop)
    assert.equal(new Set(ids(shop)).size, 3)
    assert.ok(lineOf('speed').includes(speed) && lineOf('weapon').includes(weapon) && ids(shop).every((id) => !has[id]))
    assert.deepEqual(shop.offers.map(([, kind]) => kind), ['speed', 'weapon', 'wild'])
    ids(shop).forEach((id) => seen.add(id))
    wild.add(WARES[ids(shop)[2]].line)
  }
  assert.deepEqual([...seen].sort(), [...CAR_IDS].sort())
  assert.equal(wild.size, 2)
})
test('there are always three, however the first picks went, and what would take a part away comes last', () => {
  for (const a of CAR_IDS) for (const b of CAR_IDS) for (let i = 1; i < 12; i++) {
    const parts = { [a]: 1, [b]: 1 }
    if (parts.nitro && parts.jets) continue
    assert.equal(openShop({ parts, dice: dice(i * 91) }).offers.length, 3, `${a} ${b}`)
  }
  for (let i = 1; i < 30; i++) assert.equal(ids(openShop({ parts: { nitro: 1 }, dice: dice(i * 7) }))[0], 'sling')
})
test('what was offered a moment ago comes up last', () => {
  for (let i = 1; i < 40; i++) {
    const first = ids(openShop({ parts: {}, dice: dice(i * 31) })), then = ids(openShop({ parts: {}, seen: first, dice: dice(i * 37) }))
    assert.ok(CAR_IDS.filter((id) => !first.includes(id)).every((id) => then.includes(id)))
  }
})
test('picking puts one part on, leaves the old build alone, and takes nothing that is not on offer', () => {
  const parts = { gun: 'rocket', nitro: 1 }, shop = openShop({ parts, dice: dice(5) }), [id] = ids(shop)
  assert.deepEqual(take(shop, id), { ...parts, [id]: 1 })
  assert.deepEqual(parts, { gun: 'rocket', nitro: 1 })
  assert.equal(take(shop, 'nitro'), null)
  assert.equal(take(shop, 'scatter'), null)
})
test('a cup starts everyone with a weapon of their own and a bare car', () => {
  const cars = startCars('mines', dice(9))
  assert.equal(cars[0].gun, 'mines')
  assert.equal(new Set(cars.map((q) => q.gun)).size, 4)
  assert.ok(cars.every((q) => GUN_IDS.includes(q.gun) && Object.keys(q).length === 1))
})
test('rivals pick one part a visit, keep their weapon, and build different cars', () => {
  const builds = new Set()
  for (let i = 1; i <= 20; i++) for (const who of [1, 2, 3]) {
    let parts = { gun: 'long' }
    for (let visit = 0; visit < 3; visit++) {
      const d = dice(i * 997 + who * 13 + visit)
      parts = rivalPick(openShop({ parts, dice: d }), who, d)
    }
    assert.equal(parts.gun, 'long')
    assert.equal(CAR_IDS.filter((id) => parts[id]).length, 3)
    builds.add(CAR_IDS.filter((id) => parts[id]).join())
  }
  // There are seven sets of three that go together.
  assert.ok(builds.size >= 5, [...builds].join(' '))
})
const duel = (parts) => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 1, parts: [parts, {}], seed: 9 })
  w.race.count = 0
  return w
}
test('hitting people makes a weapon grow in the middle of a race: harder, quicker to load, and with ammo of its own at last', () => {
  const w = duel({ gun: 'long' }), [me, foe] = w.cars, hurt = (n) => {
    Object.assign(foe, { health: 1e4, safe: 0, spin: 0 })
    harm(w, foe, n, me)
  }
  giveGun(me, 'long')
  const slow = loadTime(me)
  assert.equal(powerOf(me), 1)
  hurt(TUNE.power.need[0] - 1)
  assert.equal(powerOf(me), 1)
  assert.ok(growth(me) > 0.9)
  hurt(1)
  assert.equal(powerOf(me), 2)
  assert.equal(me.parts.ammo, undefined)
  assert.ok(loadTime(me) < slow * 0.85 && growth(me) < 0.05)
  hurt(TUNE.power.need[1])
  assert.equal(powerOf(me), 3)
  assert.equal(me.parts.ammo, OWN.long)
  assert.equal(growth(me), 1)
  hurt(5000)
  assert.equal(powerOf(me), 3)
  assert.deepEqual(w.ev.filter((e) => e[0] === 'power').map((e) => e[2]), [2, 3])
})
test('nothing grows from what it does to itself, from more than the health there was, or from the road', () => {
  const w = duel({ gun: 'long' }), [me, foe] = w.cars
  harm(w, me, 50, me)
  harm(w, me, 20, null)
  assert.equal(me.xp, 0)
  foe.health = 10
  harm(w, foe, 999, me)
  assert.equal(me.xp, 10)
})
test('a weapon goes into the next race as it came out of the last', () => {
  const w = duel({ gun: 'burst', power: 2, xp: 40 }), [me] = w.cars
  assert.equal(powerOf(me), 2)
  assert.equal(me.xp, 40)
})
test('every weapon has ammo of its own for the end', () => {
  assert.deepEqual(Object.keys(OWN).sort(), [...GUN_IDS].sort())
  assert.ok(Object.values(OWN).every((id) => AMMO_IDS.includes(id) && AMMO[id]) && GUN_IDS.every((id) => GUNS[id]))
})
test('in a race on its own each rival gets as much as you', () => {
  const mine = { gun: 'rocket', power: 3, ammo: 'blast', jets: 1, twin: 1 }, all = dealParts(mine, 3, dice(3))
  for (const q of all) {
    assert.ok(GUN_IDS.includes(q.gun) && q.power === 3 && q.ammo === OWN[q.gun])
    assert.equal(CAR_IDS.filter((id) => q[id]).length, 2)
  }
  assert.deepEqual(dealParts({}, 3), [{}, {}, {}, {}])
})
test('wrecking someone is told to whoever did it, and the leader counts as more', () => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, seed: 9 }), [me, a, b] = w.cars
  w.race.count = 0
  Object.assign(me, { prog: 100 })
  Object.assign(a, { prog: 900 })
  Object.assign(b, { prog: 50 })
  harm(w, a, 999, me)
  harm(w, b, 999, me)
  assert.deepEqual(w.ev.filter((e) => e[0] === 'credit').map((e) => [e[1] === me, e[2]]), [[true, 'leader'], [true, 'wreck']])
  stepWorld(w, null, 'go', KART)
})
