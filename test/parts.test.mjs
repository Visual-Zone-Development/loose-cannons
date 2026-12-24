// The parts: a car without any is untouched, and each one does what the shop says it does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, near, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { AMMO, GUNS, giveGun, harm } from '../guns.js'
import { PART_ICONS } from '../icons.js'
import { PARTS, SLOTS, TUNE, healthOf, inStorm, interest, partsIn, tuned } from '../parts.js'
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
const shotAt = (w, by, car, kind = 'blaster') => w.shots.push({ kind, ammo: by.parts.ammo, by, x: car.s.x, y: car.s.y, vx: 0, vy: 0, a: 0, t: 0.5, life: 0.5 })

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
    const lies = { kind: gun, ammo, by: me, x: foe.s.x, y: foe.s.y, fx: 0, fy: 0, age: 5, k: 200, off: 0, n: 1, a: 0 }
    if (gun === 'mortar') w.bombs.push(lies)
    else if (gun === 'mines') w.mines.push(lies)
    else shotAt(w, me, foe, gun)
    go(w, 0.1)
    assert.ok(foe.health < 100, `${gun} with ${ammo}`)
  }
})
const aim = (car, a, more = {}) => ({ ...noIn(), ax: Math.cos(a), ay: Math.sin(a), ...more })
test('bouncers and tail guns are gone, and there are forty-six parts', () => {
  assert.equal(Object.keys(PARTS).length, 46)
  assert.ok(!PARTS.bouncer && !PARTS.tail && !GUNS.bouncer && !GUNS.tail)
})
test('a mortar lands where it is pointed, a moment later, over whatever is between', () => {
  const w = newWorld({ guns: true, rivals: 2, parts: [{ gun: 'mortar' }] }), [me, near_, far] = w.cars
  w.race.count = 0
  for (const c of w.cars) c.safe = 0
  put(me, 200)
  const a = me.s.h, at = (c, d) => Object.assign(c.s, { x: me.s.x + Math.cos(a) * d, y: me.s.y + Math.sin(a) * d, vx: 0, vy: 0 })
  const hold = () => {
    at(near_, 120)
    at(far, 500)
  }
  hold()
  assert.equal(kinds(go(w, DT, aim(me, a, { fire: true, far: 480 }), hold), 'shot').length, 1)
  go(w, 0.5, noIn(), hold)
  assert.equal(far.health, 100, 'still in the air')
  go(w, 0.4, noIn(), hold)
  assert.ok(far.health < 100 && near_.health === 100)
})
test('a mine waits behind the car that dropped it, for anyone else', () => {
  const { w, me, foe } = world({ gun: 'mines' })
  put(foe, 400)
  put(me, 200)
  go(w, DT, { ...noIn(), fire: true })
  assert.equal(w.mines.length, 3)
  const m = w.mines[1], spot = { x: m.x, y: m.y, vx: 0, vy: 0 }
  assert.ok((m.x - me.s.x) * Math.cos(me.s.h) + (m.y - me.s.y) * Math.sin(me.s.h) < -40)
  go(w, 1)
  Object.assign(me.s, spot)
  go(w, 0.1)
  assert.equal(w.mines.length, 3, 'not for its owner')
  put(me, 300)
  Object.assign(foe.s, spot)
  go(w, 0.1)
  assert.ok(foe.health < 80 && w.mines.length < 3)
})
test('a boomerang can hit on the way out and on the way back, and is caught ready to throw', () => {
  const { w, me, foe } = world({ gun: 'boomerang' })
  put(me, 200)
  const a = me.s.h, stay = { ...me.s }
  const hold = () => {
    Object.assign(me.s, { x: stay.x, y: stay.y, vx: 0, vy: 0 })
    Object.assign(foe.s, { x: stay.x + Math.cos(a) * 200, y: stay.y + Math.sin(a) * 200, vx: 0, vy: 0, h: a })
  }
  hold()
  let ev = go(w, DT, aim(me, a, { fire: true }), hold)
  ev = [...ev, ...go(w, GUNS.boomerang.life, noIn(), hold)]
  assert.equal(kinds(ev, 'hurt').filter((e) => e[1] === foe).length, 2)
  assert.equal(kinds(ev, 'caught').length, 1)
  assert.equal(me.gun.n, 1)
})
test('a burst is three shots from one pull', () => {
  const { w, me } = world({ gun: 'burst' })
  put(me, 200)
  const ev = [...go(w, DT, aim(me, 0, { fire: true })), ...go(w, 0.4)]
  assert.equal(kinds(ev, 'shot').length, 3)
  assert.equal(me.gun.n, GUNS.burst.shots - 1)
})
test('a charge cannon fires when it is let go, harder the longer it was held, and a tap keeps the shot', () => {
  const hit = (held) => {
    const { w, me, foe } = world({ gun: 'charge' })
    put(me, 200)
    const a = me.s.h, stay = { ...me.s }, hold = () => {
      Object.assign(me.s, { x: stay.x, y: stay.y, vx: 0, vy: 0 })
      Object.assign(foe.s, { x: stay.x + Math.cos(a) * 200, y: stay.y + Math.sin(a) * 200, vx: 0, vy: 0, h: a })
    }
    hold()
    const early = go(w, held, aim(me, a, { fire: true }), hold)
    assert.equal(kinds(early, 'shot').length, 0)
    go(w, 0.4, aim(me, a), hold)
    return [100 - foe.health, me.gun.n]
  }
  const [half] = hit(0.45), [full, left] = hit(1.2), [none, kept] = hit(0.1)
  assert.ok(full > 35 && half > 12 && half < full * 0.75)
  assert.equal(left, GUNS.charge.shots - 1)
  assert.deepEqual([none, kept], [0, GUNS.charge.shots])
})
test('piercing shots go through cars and shields; heavy slugs knock a car aside', () => {
  const w = newWorld({ guns: true, rivals: 2, parts: [{ ammo: 'pierce' }] }), [me, a, b] = w.cars
  w.race.count = 0
  put(me, 200)
  const h = me.s.h, stay = { ...me.s }, hold = () => [a, b].forEach((c, i) => Object.assign(c.s, { x: stay.x + Math.cos(h) * (150 + i * 110), y: stay.y + Math.sin(h) * (150 + i * 110), vx: 0, vy: 0, h }))
  hold()
  a.shield = 1
  go(w, DT, aim(me, h, { fire: true }), hold)
  go(w, 0.4, noIn(), hold)
  assert.ok(a.health < 100 && b.health < 100)
  assert.equal(a.shield, 1)
  const other = world({ ammo: 'slug' })
  put(other.foe, 200)
  other.w.shots.push({ kind: 'blaster', ammo: 'slug', by: other.me, x: other.foe.s.x, y: other.foe.s.y, vx: 0, vy: 0, a: other.foe.s.h + Math.PI / 2, t: 0.5, life: 0.5 })
  go(other.w, DT)
  assert.ok(Math.hypot(other.foe.s.vx, other.foe.s.vy) > 60)
})
test('wall riders keep their speed along a barrier, slicks are quick in the dry and poor in a storm', () => {
  const scrape = (tyres) => {
    const { w, me } = world(tyres ? { tyres } : {})
    put(me, 620, 0, 0)
    const out = me.s.h + 0.75
    Object.assign(me.s, { h: out, vx: Math.cos(out) * 650, vy: Math.sin(out) * 650 })
    let ev = [], v = 0
    for (let i = 0; i < 90 && !ev.length; i++) {
      ev = kinds(go(w, DT, { ...noIn(), mx: Math.cos(out), my: Math.sin(out) }), 'wall')
      v = Math.hypot(me.s.vx, me.s.vy)
    }
    assert.ok(ev.length)
    return v
  }
  assert.ok(scrape('wall') > scrape() * 1.1)
  assert.ok(tuned({ parts: { tyres: 'slicks' } }, KART).top > KART.top)
  const wet = { ...KART, grip: 4 }
  assert.ok(inStorm({ parts: { tyres: 'slicks' } }, KART, wet).grip < 3)
})
test('a nitro tank gives one boost a lap, at the press of a button; an overheater costs health but never the last of it', () => {
  const { w, me } = world({ engine: 'tank' })
  put(me, 200, 0, 300)
  assert.ok(me.nitro)
  assert.equal(kinds(go(w, 0.1, { ...noIn(), extra: true }), 'nitro').length, 1)
  assert.ok(me.s.boost > 1.5 && !me.nitro)
  go(w, 0.1)
  assert.equal(kinds(go(w, 0.1, { ...noIn(), extra: true }), 'nitro').length, 0)
  const hot = world({ engine: 'over' })
  hot.me.s.ev.push(['boost', 3])
  go(hot.w, DT)
  assert.equal(hot.me.health, 100 - TUNE.over.harm * 3)
  hot.me.health = 3
  hot.me.s.ev.push(['boost', 3])
  go(hot.w, DT)
  assert.equal(hot.me.health, 1)
})
test('a ghost drive goes through cars while it boosts, and only then', () => {
  const touch = (boost) => {
    const { w, me, foe } = world({ engine: 'ghost' })
    put(foe, 200)
    put(me, 200)
    Object.assign(me.s, { boost, boostN: 2 })
    go(w, DT)
    return Math.hypot(me.s.x - foe.s.x, me.s.y - foe.s.y)
  }
  assert.ok(touch(1) < 12)
  assert.ok(touch(0) > 20)
})
test('a bomb trunk takes others with it, a shock field stops boosts beside it, flame jets burn who is alongside a slide', () => {
  let { w, me, foe } = world({ body: 'trunk' })
  put(me, 200)
  put(foe, 200, 70)
  harm(w, me, 999, foe)
  assert.ok(foe.health < 80)
  ;({ w, me, foe } = world({ body: 'field' }))
  put(me, 200)
  put(foe, 200, 60)
  Object.assign(foe.s, { boost: 1, boostN: 2 })
  go(w, DT * 2)
  assert.equal(foe.s.boost, 0)
  ;({ w, me, foe } = world({ body: 'jets' }))
  put(me, 200, 0, 500)
  put(foe, 200, 60, 500)
  const slide = { ...noIn(), mx: Math.cos(me.s.h), my: Math.sin(me.s.h), drift: true }
  go(w, 0.2, slide)
  assert.ok(foe.burn > 0)
})
test('unspent coins grow by half with a piggy bank, up to a limit', () => {
  assert.equal(interest(0), 0)
  assert.equal(interest(30), 15)
  assert.equal(interest(500), TUNE.piggy.most)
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
  for (const n of [0, 1, 2, 3]) {
    setTrack(goodTrack(n * 14))
    const parts = [0, 1, 2, 3].map((c) => Object.fromEntries(Object.keys(SLOTS).map((s, j) => [s, ids[j][(c + n * 4 + j) % ids[j].length]])))
    const w = newWorld({ guns: true, rivals: 3, storm: true, seed: 31 + n, parts })
    while (w.cars.some((c) => !c.time) && w.t < 170) stepWorld(w, null, 'go', KART), (w.ev.length = 0)
    assert.ok(w.cars.every((c) => c.time > 0), JSON.stringify(parts))
    assert.ok(N && w.cars.every((c) => Number.isFinite(c.s.x) && Number.isFinite(c.purse)))
  }
  setTrack('switchback')
})
