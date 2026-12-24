// What the shop sells: a car without any of it is untouched, and each thing does what the shop says it does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, near, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { AMMO, GUNS, giveGun, harm, loadTime } from '../guns.js'
import { PART_ICONS } from '../icons.js'
import { AMMO_IDS, CAR_IDS, GROUPS, GUN_IDS, LEVEL_IDS, TUNE, WARES, has, healthOf, inStorm, mostOf, tuned } from '../parts.js'
import { SKILL, racer } from '../race.js'
import { goodTrack } from '../maker.js'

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

test('everything on sale has a price, short words and a symbol, and every full car upgrade a bonus', () => {
  assert.equal(GUN_IDS.length, 9)
  assert.equal(CAR_IDS.length, 4)
  for (const [id, q] of Object.entries(WARES)) {
    assert.ok(GROUPS[q.group], id)
    for (const n of [q.price].flat()) assert.ok(n % 5 === 0 && n >= 20 && n <= 60, id)
    assert.ok(q.good.length <= 30 && q.name.length <= 15, id)
    assert.ok(PART_ICONS[id], `${id}: symbol`)
    if (q.group === 'gun') assert.ok(GUNS[id], id)
    if (q.ammo) assert.ok(AMMO[id], id)
    if (q.group === 'car') assert.ok(PART_ICONS[q.bonus] && has({ parts: { [id]: 4 } }, q.bonus) && !has({ parts: { [id]: 3 } }, q.bonus), id)
  }
  for (const id of LEVEL_IDS) assert.ok(WARES[id].price.every((n, i, all) => !i || n > all[i - 1]), `${id}: each level costs more`)
})
test('with nothing bought the handling is the very same object, and guns and armour never touch it', () => {
  assert.equal(tuned({ parts: {} }, KART), KART)
  assert.equal(tuned({}, KART), KART)
  assert.equal(tuned({ parts: { gun: 'rocket', ammo: 'ice', damage: 3, reload: 3, armour: 4 } }, KART), KART)
  const before = JSON.stringify(KART), full = tuned({ parts: { speed: 4, boost: 4, grip: 4 } }, KART)
  assert.equal(JSON.stringify(KART), before, 'the tuning itself is left alone')
  assert.ok(full.top > KART.top && full.grip > KART.grip && full.feel.stages[0] < KART.feel.stages[0])
})
test('every car upgrade is worth having, and none makes a car more than a tenth faster round a track', () => {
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
  for (const id of ['speed', 'boost', 'grip']) {
    const f = lap({ [id]: mostOf(id) }) / plain
    assert.ok(f > 0.9 && f < 0.995, `${id}: ${f.toFixed(3)}`)
  }
  setTrack('switchback')
})
test('grip takes away part of what a storm costs', () => {
  const wet = { ...KART, grip: 3, driftGrip: 2, accel: 400, top: 500, feel: { ...KART.feel, carry: 0.5 } }
  assert.ok(inStorm({ parts: { grip: 4 } }, KART, wet).grip > 4)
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
  for (const gun of ['blaster', ...GUN_IDS]) for (const ammo of AMMO_IDS) {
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
test('a mortar goes for whoever is roughly the way it points, or the nearest car with the stick let go, and follows them', () => {
  for (const off of [0, 0.5, -0.5, null]) {
    const { w, me, foe } = world({ gun: 'mortar' })
    put(me, 200, 0, 400)
    const a = me.s.h, stay = { ...me.s }, side_ = a + (off === null ? 2 : 0)
    let i = 0
    // The other car drives along a bend of its own, 350 off.
    const hold = () => {
      const t = i++ * DT, turn = side_ + t * 0.4
      Object.assign(me.s, { x: stay.x, y: stay.y, vx: 0, vy: 0, h: a })
      Object.assign(foe.s, { x: stay.x + Math.cos(turn) * 350, y: stay.y + Math.sin(turn) * 350, vx: -Math.sin(turn) * 140, vy: Math.cos(turn) * 140 })
    }
    hold()
    go(w, DT, off === null ? { ...noIn(), fire: true } : aim(me, a + off, { fire: true }), hold)
    assert.equal(w.bombs.length, 1)
    go(w, 0.6, noIn(), hold)
    assert.equal(foe.health, 100, 'still in the air')
    go(w, 0.3, noIn(), hold)
    assert.ok(foe.health <= 85, `pointing ${off} off`)
  }
})
test('a mortar bomb can be got away from at the last moment, and with nobody there lands on the road ahead', () => {
  const { w, me, foe } = world({ gun: 'mortar' })
  put(me, 200)
  put(foe, 230)
  go(w, DT, aim(me, me.s.h, { fire: true }))
  go(w, GUNS.mortar.life * GUNS.mortar.follow + 0.05)
  Object.assign(foe.s, { x: foe.s.x + 200, y: foe.s.y + 60 })
  go(w, 0.4)
  assert.equal(foe.health, 100)
  put(me, 400)
  const alone = kinds(go(w, 5), 'shot').length
  assert.equal(alone, 0)
  go(w, DT, aim(me, me.s.h, { fire: true, far: 300 }))
  const [b] = w.bombs
  assert.ok(Math.abs(Math.hypot(b.x - me.s.x, b.y - me.s.y) - 300) < 40)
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
test('full grip keeps a car its speed along a barrier', () => {
  const scrape = (grip) => {
    const { w, me } = world({ grip })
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
  assert.ok(scrape(4) > scrape(0) * 1.1)
})
test('full speed gives one nitro a lap, at the press of a button', () => {
  const { w, me } = world({ speed: 4 })
  put(me, 200, 0, 300)
  assert.ok(me.nitro)
  assert.equal(kinds(go(w, 0.1, { ...noIn(), extra: true }), 'nitro').length, 1)
  assert.ok(me.s.boost > 1.5 && !me.nitro)
  go(w, 0.1)
  assert.equal(kinds(go(w, 0.1, { ...noIn(), extra: true }), 'nitro').length, 0)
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
test('full armour has spikes, which hurt a car that drives into you, once a touch', () => {
  assert.equal(meet({}, {}).me.health, 100)
  assert.equal(meet({}, { armour: 3 }).me.health, 100)
  assert.equal(meet({}, { armour: 4 }).me.health, 100 - TUNE.spikes.harm)
})
test('armour adds health, damage adds harm and reload takes time off, level by level', () => {
  assert.deepEqual([0, 1, 4].map((armour) => healthOf({ parts: { armour } })), [100, 120, 180])
  const hit = (damage) => {
    const { w, me, foe } = world({ damage })
    shotAt(w, me, foe)
    go(w, DT)
    return 100 - foe.health
  }
  assert.ok(Math.abs(hit(3) / hit(0) - 1.45) < 1e-6)
  const wait = (level) => {
    const { me } = world({ reload: level })
    giveGun(me, 'blaster')
    return loadTime(me)
  }
  assert.ok(wait(3) < wait(0) * 0.65 && wait(1) < wait(0))
})
test('full boost leaves flames behind, never for the car that left them', () => {
  const { w, me, foe } = world({ boost: 4 })
  put(me, 200, 0, 500)
  Object.assign(me.s, { boost: 1, boostN: 2 })
  go(w, 0.4, { ...noIn(), mx: Math.cos(me.s.h), my: Math.sin(me.s.h) })
  const left = w.hazards.filter((z) => z.kind === 'fire'), z = left.at(-1)
  assert.ok(left.length && near(left[0].x, left[0].y)[1] < 60)
  Object.assign(foe.s, { x: z.x, y: z.y, vx: 60, vy: 0, on: null })
  go(w, DT)
  assert.ok(foe.burn > 0 && !(me.burn > 0))
})
test('races with everything on every car all finish, with every gun', () => {
  for (const n of [0, 1, 2, 3]) {
    setTrack(goodTrack(n * 14))
    const levels = Object.fromEntries(LEVEL_IDS.map((id) => [id, mostOf(id)])), parts = [0, 1, 2, 3].map((c) => ({ ...levels, gun: GUN_IDS[(c + n * 4) % 9], ammo: AMMO_IDS[(c * 3 + n) % 8] }))
    const w = newWorld({ guns: true, rivals: 3, storm: true, seed: 31 + n, parts })
    while (w.cars.some((c) => !c.time) && w.t < 170) stepWorld(w, null, 'go', KART), (w.ev.length = 0)
    assert.ok(w.cars.every((c) => c.time > 0), JSON.stringify(parts))
    assert.ok(N && w.cars.every((c) => Number.isFinite(c.s.x) && Number.isFinite(c.purse)))
  }
  setTrack('switchback')
})
