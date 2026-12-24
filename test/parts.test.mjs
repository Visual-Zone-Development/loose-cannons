// The parts: a car without any is untouched, and each one does what the shop says it does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, near, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { AMMO, GUNS, giveGun, harm } from '../guns.js'
import { PART_ICONS } from '../icons.js'
import { PARTS, SLOTS, TUNE, healthOf, inStorm, partsIn, tuned } from '../parts.js'
import { SKILL, racer } from '../race.js'
import { goodTrack } from '../maker.js'
import { STOCK } from '../shop.js'

setTrack('switchback')
function world(mine = {}, theirs = {}, seed = 7) {
  const w = newWorld({ guns: true, rivals: 1, parts: [mine, theirs], seed }), [me, foe] = w.cars
  w.race.count = 0
  foe.ai.rest = 999
  return { w, me, foe }
}
function go(w, seconds, I = noIn(), each) {
  const ev = []
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each?.()
    stepWorld(w, I, 'go', KART)
    ev.push(...w.ev.splice(0))
  }
  return ev
}
const kinds = (ev, kind) => ev.filter((e) => e[0] === kind)
const put = (car, k, off = 0, speed = 0) => {
  const [x, y, h] = side(k, off)
  Object.assign(car.s, { x, y, h, vx: Math.cos(h) * speed, vy: Math.sin(h) * speed, k, yaw: 0, on: null })
}
const shotAt = (w, by, car, kind = 'blaster') => w.shots.push({ kind, ammo: by.parts.ammo, by, x: car.s.x, y: car.s.y, vx: 0, vy: 0, t: 0.5, life: 0.5 })

test('every slot has plenty to choose from, and every part a price, words and a symbol', () => {
  for (const slot in SLOTS) assert.ok(partsIn(slot).length >= 6, slot)
  for (const [id, p] of Object.entries(PARTS)) {
    assert.ok(p.price % 5 === 0 && p.price >= 25 && p.price <= 90, id)
    assert.ok(p.good && p.bad && p.good.length < 46 && p.bad.length < 40, id)
    assert.ok(PART_ICONS[id], `${id}: symbol`)
    if (p.slot === 'gun') assert.ok(GUNS[id], id)
    if (p.slot === 'ammo') assert.ok(AMMO[id], id)
  }
  for (const cup in STOCK) for (const slot in STOCK[cup]) assert.ok(STOCK[cup][slot] <= 4)
})
test('without parts the handling is the very same object, and guns, ammo and most of the body never touch it', () => {
  assert.equal(tuned({ parts: {} }, KART), KART)
  assert.equal(tuned({}, KART), KART)
  assert.equal(tuned({ parts: { gun: 'rocket', ammo: 'ice' } }, KART), KART)
  const before = JSON.stringify(KART)
  for (const slot of ['tyres', 'engine', 'body']) for (const id of partsIn(slot)) tuned({ parts: { [slot]: id } }, KART)
  assert.equal(JSON.stringify(KART), before, 'the tuning itself is left alone')
})
test('no part makes a car more than a tenth faster round a track, or slower by more than a twentieth', () => {
  const lap = (parts) => {
    let t = 0
    for (const n of [0, 28]) {
      setTrack(goodTrack(n))
      const w = newWorld({ guns: true, rivals: 0, parts: [parts], seed: 3 }), me = w.cars[0]
      while (!me.time && w.t < 150) stepWorld(w, racer(w, me, SKILL[0]), 'go', KART), (w.ev.length = 0)
      assert.ok(me.time, `${JSON.stringify(parts)} never finished`)
      t += me.time
    }
    return t
  }
  const plain = lap({})
  for (const id of [...partsIn('tyres'), ...partsIn('engine'), 'armour']) {
    const f = lap({ [PARTS[id].slot]: id }) / plain
    assert.ok(f > 0.9 && f < 1.05, `${id}: ${f.toFixed(3)}`)
  }
  setTrack('switchback')
})
test('storm tyres shrug off part of a storm, drift tyres mind it more', () => {
  const wet = { ...KART, grip: 3, driftGrip: 2, accel: 400, top: 500, feel: { ...KART.feel, carry: 0.5 } }
  assert.ok(inStorm({ parts: { tyres: 'storm' } }, KART, wet).grip > 4)
  assert.ok(inStorm({ parts: { tyres: 'drift' } }, KART, wet).grip < 3)
  assert.equal(inStorm({ parts: {} }, KART, wet), wet)
})

test('ice slows a car right down, for a moment, and then leaves it alone for a while', () => {
  const { w, me, foe } = world({ ammo: 'ice' }), ahead = () => ({ ...noIn(), mx: 1 }), speed = (c) => Math.hypot(c.s.vx, c.s.vy)
  // Two cars at full speed on open ground, one of them hit.
  const run = (hit) => {
    let least = 1e9
    put(foe, 60, 0, 700)
    for (const k of ['cold', 'chill', 'thaw']) foe[k] = 0
    if (hit) for (let i = 0; i < 3; i++) shotAt(w, me, foe)
    go(w, 1.4, ahead(), () => { least = Math.min(least, speed(foe)) })
    return least
  }
  const free = run(false)
  assert.ok(run(true) < free * 0.8, 'at least a fifth slower than it would have been')
  go(w, AMMO.ice.most)
  assert.equal(foe.cold, 0)
  assert.ok(foe.thaw > 0)
  shotAt(w, me, foe)
  go(w, DT)
  assert.equal(foe.cold, 0, 'not again straight away')
  go(w, AMMO.ice.thaw)
  let longest = 0
  for (let i = 0; i < 40; i++) {
    shotAt(w, me, foe)
    foe.health = 100
    go(w, 0.1)
    longest = foe.cold > 0 ? longest + 0.1 : 0
    assert.ok(longest <= AMMO.ice.most + 0.2, 'however many hits')
  }
})
test('ice hits show, shock kills their boost, and leech gives health back', () => {
  let { w, me, foe } = world({ ammo: 'ice' })
  shotAt(w, me, foe)
  assert.equal(kinds(go(w, DT), 'frozen').length, 1)
  assert.ok(foe.cold > 0.3 && foe.cold <= AMMO.ice.most)
  go(w, AMMO.ice.most)
  assert.equal(foe.cold, 0)
  ;({ w, me, foe } = world({ ammo: 'shock' }))
  Object.assign(foe.s, { boost: 1.5, boostN: 3 })
  shotAt(w, me, foe)
  go(w, DT)
  assert.equal(foe.s.boost, 0)
  ;({ w, me, foe } = world({ ammo: 'leech' }))
  me.health = 40
  shotAt(w, me, foe)
  go(w, DT)
  assert.ok(me.health > 42)
})
test('fire burns on after the hit, can finish a car off, and a puddle puts it out', () => {
  const { w, me, foe } = world({ ammo: 'fire' })
  shotAt(w, me, foe)
  go(w, DT)
  const hit = foe.health
  go(w, 1.2)
  assert.ok(foe.health < hit)
  foe.health = 1
  shotAt(w, me, foe)
  foe.shield = 0
  const wrecks = kinds(go(w, 1), 'out')
  assert.equal(wrecks[0][2], me)
  const other = world({ ammo: 'fire' })
  shotAt(other.w, other.me, other.foe)
  go(other.w, DT)
  other.foe.wet = true
  go(other.w, DT)
  assert.equal(other.foe.burn, 0)
})
test('an explosive shell hurts whoever is beside the car it hits, but never who fired it', () => {
  const w = newWorld({ guns: true, rivals: 2, parts: [{ ammo: 'blast' }] }), [me, a, b] = w.cars
  w.race.count = 0
  put(a, 200, 0)
  put(b, 200, 50)
  put(me, 196, -30)
  shotAt(w, me, a)
  assert.equal(kinds(go(w, DT), 'pop').length, 1)
  assert.ok(a.health < 100 && b.health < 100 && a.health < b.health)
  assert.equal(me.health, 100)
})
test('any ammo goes with any gun', () => {
  for (const gun of ['blaster', ...partsIn('gun')]) for (const ammo of partsIn('ammo')) {
    const { w, me, foe } = world({ ammo, ...(gun === 'blaster' ? {} : { gun }) })
    put(foe, 200)
    put(me, 180)
    shotAt(w, me, foe, gun)
    go(w, 0.1)
    assert.ok(foe.health < 100, `${gun} with ${ammo}`)
  }
})
test('the tail gun fires both ways, and is still one shot of the clip', () => {
  const { w, me } = world({ gun: 'tail' })
  put(me, 200)
  go(w, DT, { ...noIn(), ax: 1, ay: 0, fire: true })
  assert.equal(w.shots.length, 2)
  assert.ok(w.shots[0].vx > 0 && w.shots[1].vx < 0)
  assert.equal(me.gun.n, GUNS.tail.shots - 1)
})

const meet = (mine, theirs, v = 300) => {
  const { w, me, foe } = world(mine, theirs)
  put(foe, 200, 0)
  put(me, 200, 0)
  me.s.x -= Math.cos(me.s.h) * 38
  me.s.y -= Math.sin(me.s.h) * 38
  me.s.vx = Math.cos(me.s.h) * v
  me.s.vy = Math.sin(me.s.h) * v
  go(w, 0.05)
  return { me, foe, thrown: Math.hypot(foe.s.vx, foe.s.vy) }
}
test('spikes hurt a car that drives into you, once a touch, and a ram throws one aside', () => {
  const plain = meet({}, {})
  assert.equal(plain.me.health, 100)
  assert.equal(meet({}, { body: 'spikes' }).me.health, 100 - TUNE.spikes.harm)
  const ram = meet({ body: 'ram' }, {})
  assert.ok(ram.thrown > plain.thrown * 1.4)
  assert.ok(ram.foe.health < 100)
  assert.equal(meet({}, { body: 'ram' }).me.health, 100, 'only when it does the driving into')
})
test('armour, the repair kit, the lap shield and the mirror plates', () => {
  let { w, me, foe } = world({ body: 'armour' })
  assert.equal(me.health, 150)
  assert.equal(healthOf(me), 150)
  ;({ w, me, foe } = world({ body: 'repair' }))
  harm(w, me, 50, foe)
  go(w, 2)
  assert.equal(me.health, 50)
  go(w, 5)
  assert.ok(me.health > 65 && me.health < 100)
  ;({ w, me, foe } = world({ body: 'lap' }))
  assert.equal(me.shield, 1)
  assert.equal(harm(w, me, 30, foe), false)
  assert.equal(me.shield, 0)
  ;({ w, me, foe } = world({ body: 'mirror' }))
  put(me, 200)
  put(foe, 240)
  for (let i = 0; i < TUNE.mirror.every; i++) {
    shotAt(w, foe, me)
    go(w, DT)
  }
  assert.ok(Math.abs(me.health - (100 - GUNS.blaster.harm * 3)) < 1e-6, 'the fourth did nothing')
  assert.ok(w.shots.some((b) => b.by === me), 'and is on its way back')
})
test('big boosts leave oil with an oil tank and flames with a fire trail, neither for the car that left them', () => {
  for (const [parts, kind] of [[{ body: 'oil' }, 'oil'], [{ tyres: 'blaze' }, 'fire']]) {
    const { w, me, foe } = world(parts)
    put(me, 200, 0, 500)
    Object.assign(me.s, { boost: 1, boostN: 2 })
    me.s.ev.push(['boost', 2])
    go(w, 0.4, { ...noIn(), mx: Math.cos(me.s.h), my: Math.sin(me.s.h) })
    const left = w.hazards.filter((z) => z.kind === kind)
    assert.ok(left.length, kind)
    assert.ok(near(left[0].x, left[0].y)[1] < 60)
    const z = left.at(-1)
    z.age = Math.min(1.6, z.life - 0.3)
    Object.assign(foe.s, { x: z.x, y: z.y, vx: 60, vy: 0, on: null })
    go(w, DT)
    assert.ok(kind === 'oil' ? foe.slick > 0 : foe.burn > 0, kind)
    assert.ok(!(me.slick > 0) && !(me.burn > 0))
  }
})
test('big wheels roll over hay; a second wind is back sooner and boosting; a launcher is off the line at once', () => {
  let { w, me } = world({ tyres: 'big' })
  put(me, 300, 0, 400)
  w.hazards.push({ kind: 'bale', k: 300, off: 0, x: me.s.x, y: me.s.y, h: 0, fx: 0, fy: 0, age: 1, life: 9 })
  go(w, DT)
  assert.ok(Math.hypot(me.s.vx, me.s.vy) > 380)
  ;({ w, me } = world({ engine: 'wind' }))
  harm(w, me, 999, null)
  assert.ok(me.spin < GUNS.wreck * 0.7)
  go(w, me.spin + DT * 2)
  assert.ok(me.s.boost > 1)
  const start = newWorld({ guns: true, parts: [{ engine: 'launch' }] })
  while (start.race.count > 0) stepWorld(start, noIn(), 'go', KART)
  assert.ok(start.cars[0].s.boost > 0.5)
})
test('races with a full set of parts on every car all finish', () => {
  const ids = Object.keys(SLOTS).map((s) => partsIn(s))
  for (const n of [0, 1, 2]) {
    setTrack(goodTrack(n * 14))
    const parts = [0, 1, 2, 3].map((c) => Object.fromEntries(Object.keys(SLOTS).map((s, j) => [s, ids[j][(c + n * 4 + j) % ids[j].length]])))
    const w = newWorld({ guns: true, rivals: 3, storm: true, seed: 31 + n, parts })
    while (w.cars.some((c) => !c.time) && w.t < 170) stepWorld(w, null, 'go', KART), (w.ev.length = 0)
    assert.ok(w.cars.every((c) => c.time > 0), JSON.stringify(parts))
    assert.ok(N && w.cars.every((c) => Number.isFinite(c.s.x) && Number.isFinite(c.purse)))
  }
  setTrack('switchback')
})
