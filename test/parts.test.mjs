// What the shop sells: a car without any of it is untouched, and each thing does what the shop says it does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { AMMO, GUNS, giveGun, harm, loadTime } from '../guns.js'
import { PART_ICONS } from '../icons.js'
import { AMMO_IDS, CAR_IDS, GUN_IDS, TUNE, WARES, fitted, has, healthOf, inStorm, lineOf } from '../parts.js'
import { SKILL, racer } from '../race.js'
import { goodTrack } from '../maker.js'
import { dressedCar } from '../carparts.js'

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
const aim = (car, a, more = {}) => ({ ...noIn(), ax: Math.cos(a), ay: Math.sin(a), ...more })
const shotAt = (w, by, car, kind = 'blaster') => w.shots.push({ kind, ammo: by.parts.ammo, by, x: car.s.x, y: car.s.y, vx: 0, vy: 0, a: 0, t: 0.5, life: 0.5 })

test('everything there is has short words and a symbol, and there are parts for speed and for the weapon', () => {
  assert.equal(GUN_IDS.length, 8)
  assert.deepEqual([lineOf('speed'), lineOf('weapon')], [['nitro', 'sling', 'jets'], ['twin', 'last']])
  assert.deepEqual([...lineOf('speed'), ...lineOf('weapon')], CAR_IDS)
  for (const [id, q] of Object.entries(WARES)) {
    assert.ok(q.good.length <= 36 && q.name.length <= 15, id)
    assert.ok(PART_ICONS[id], `${id}: symbol`)
    if (q.group === 'gun') assert.ok(GUNS[id], id)
    if (q.group === 'ammo') assert.ok(AMMO[id], id)
  }
})
test('no part changes how a car drives until it is used', () => {
  const drive = (parts) => {
    const w = newWorld({ guns: true, rivals: 0, parts: [parts], seed: 3 }), me = w.cars[0]
    for (let i = 0; i < 14 / DT; i++) stepWorld(w, { ...racer(w, me, SKILL[0]), extra: false }, 'go', KART)
    return [me.s.x, me.s.y, me.s.vx, me.prog]
  }
  const plain = drive({})
  for (const id of CAR_IDS) assert.deepEqual(drive({ [id]: 1 }), plain, id)
})
test('the button has room for one part: nitro and jump jets take each other\'s place', () => {
  assert.deepEqual(fitted({ gun: 'long', nitro: 1, twin: 1 }, 'jets'), { gun: 'long', jets: 1, twin: 1 })
  assert.deepEqual(fitted({ jets: 1 }, 'nitro'), { nitro: 1 })
  assert.deepEqual(fitted({ nitro: 1 }, 'sling'), { nitro: 1, sling: 1 })
})
test('nitro makes a car clearly faster for as long as it is held, down to an empty tank, and drifting fills it', () => {
  const run = (parts, seconds) => {
    const { w, me } = world(parts), ev = []
    put(me, 200, 0, 600)
    me.seenK = 200
    const at = me.prog
    let fast = 0
    for (let i = 0; i < seconds / DT; i++) stepWorld(w, { ...racer(w, me, SKILL[0], 'hold'), extra: true }, 'go', KART), ev.push(...w.ev.splice(0)), (fast = Math.max(fast, Math.hypot(me.s.vx, me.s.vy)))
    return { me, w, ev, fast, far: me.prog - at }
  }
  const plain = run({}, 2), fast = run({ nitro: 1 }, 2)
  // Over two seconds with a bend in them.
  assert.ok(fast.far > plain.far * 1.12 && fast.fast > plain.fast * 1.3, `${fast.far} against ${plain.far}, ${fast.fast} against ${plain.fast}`)
  assert.equal(kinds(fast.ev, 'nitro').length, 1)
  assert.ok(run({ nitro: 1 }, TUNE.nitro.lasts + 0.1).me.tank < TUNE.nitro.least)
  // An ordinary drive, drifting through the bends, fills an empty one a few times a lap.
  const { w, me } = world({ nitro: 1 }), full = []
  me.tank = 0
  for (let i = 0; i < 25 / DT; i++) {
    stepWorld(w, { ...racer(w, me, SKILL[0]), extra: false }, 'go', KART)
    if (kinds(w.ev.splice(0), 'primed').length) (full.push(w.t), (me.tank = 0))
  }
  assert.ok(full.length >= 2, `${full}`)
})
test('the slingshot winds up behind a car and flings you past when you pull out, and only then', () => {
  const { w, me, foe } = world({ sling: 1 }), a = 0
  const stay = (side) => () => {
    for (const [c, x, y] of [[me, 1000, 2740 + side], [foe, 1160, 2740]]) Object.assign(c.s, { x, y, h: a, vx: 500, vy: 0, on: null })
  }
  assert.equal(kinds(go(w, 0.5, noIn(), stay(0)), 'wound').length, 0)
  assert.equal(kinds(go(w, TUNE.sling.wind, noIn(), stay(0)), 'wound').length, 1)
  assert.equal(me.slung, 0)
  assert.equal(kinds(go(w, 0.1, noIn(), stay(90)), 'sling').length, 1)
  assert.ok(me.s.boost > 1 && me.slung > 1)
  assert.equal(kinds(go(w, 1, noIn(), stay(90)), 'sling').length, 0)
})
test('jump jets carry a car over everything, once a tank, and the landing shoves and hurts whoever is near', () => {
  const { w, me, foe } = world({ jets: 1 })
  put(me, 200, 0, 400)
  let high = 0
  const ev = go(w, TUNE.jets.time - 0.05, { ...noIn(), mx: Math.cos(me.s.h), my: Math.sin(me.s.h), extra: true }, () => (high = Math.max(high, me.height)))
  assert.ok(high > 90 && kinds(ev, 'jet').length === 1 && !(me.tank > 0.1))
  Object.assign(foe.s, { x: me.s.x + 60, y: me.s.y + 60, vx: 0, vy: 0 })
  assert.equal(foe.health, healthOf())
  assert.equal(kinds(go(w, 0.1), 'slam').length, 1)
  assert.ok(Math.hypot(foe.s.vx, foe.s.vy) > 150 && foe.health < healthOf())
  assert.equal(kinds(go(w, 0.5, { ...noIn(), extra: true }), 'jet').length, 0, 'the tank is empty')
})
test('twin guns fire two for every one, with any weapon, from the same clip', () => {
  for (const gun of GUN_IDS) {
    const seen = [{}, { twin: 1 }].map((parts) => {
      const { w, me } = world({ gun, ...parts }), all = new Set()
      put(me, 200)
      const look = () => [...w.shots, ...w.mines].forEach((b) => all.add(b))
      go(w, GUNS.charge.time + 0.1, aim(me, 1, { fire: true }), () => (look(), all.size && (me.gap = 9)))
      go(w, 0.3, aim(me, 1), () => (look(), all.size && (me.gap = 9)))
      return [all.size, me.gun.n]
    })
    assert.equal(seen[1][0], seen[0][0] * 2, gun)
    assert.equal(seen[1][1], seen[0][1], gun)
  }
})
test('the last shot of a clip is a big one: it waits for you, throws the car it hits into the air, and not again at once', () => {
  const { w, me, foe } = world({ last: 1 })
  put(me, 200)
  go(w, DT)
  me.gun.n = 1
  go(w, GUNS.blaster.idle + 1)
  assert.equal(me.gun.n, 1, 'not reloaded while it waits')
  const a = me.s.h, stay = { x: me.s.x, y: me.s.y }, hold = () => {
    Object.assign(me.s, { ...stay, vx: 0, vy: 0 })
    if (!(foe.air > 0)) Object.assign(foe.s, { x: stay.x + Math.cos(a) * 200, y: stay.y + Math.sin(a) * 200, vx: 0, vy: 0, h: a })
  }
  let ev = go(w, DT, aim(me, a, { fire: true }), hold), high = 0
  ev = [...ev, ...go(w, 0.7, noIn(), () => (hold(), (high = Math.max(high, foe.height))))]
  assert.equal(kinds(ev, 'big').length, 1)
  assert.equal(kinds(ev, 'bang').length, 1)
  assert.ok(high > 50 && healthOf() - foe.health > GUNS.blaster.harm + 20)
  go(w, 0.8)
  assert.ok(!(foe.air > 0) && !foe.thrown && !(foe.s.boost > 0), 'down again, and no boost for it')
  w.shots.push({ kind: 'blaster', big: true, by: me, x: foe.s.x, y: foe.s.y, vx: 0, vy: 0, a: 0, t: 0.5, life: 0.5 })
  go(w, DT)
  assert.ok(!(foe.air > 0))
})
test('every car makes up for a little of what a storm costs', () => {
  const wet = { ...KART, grip: 3, driftGrip: 2, accel: 400, top: 500, feel: { ...KART.feel, carry: 0.5 } }, got = inStorm(KART, wet)
  assert.ok(got.grip > wet.grip && got.grip < 4 && got.top > wet.top && got.top < 515)
  assert.equal(inStorm(KART, KART), KART, 'and nothing in the dry')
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
    foe.health = healthOf()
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
  assert.ok(a.health < healthOf() && b.health < healthOf() && a.health < b.health)
  assert.equal(me.health, healthOf())
})
test('any ammo goes with any gun', () => {
  for (const gun of GUN_IDS) for (const ammo of AMMO_IDS) {
    const { w, me, foe } = world({ ammo, gun })
    put(foe, 200)
    put(me, 180)
    const lies = { kind: gun, ammo, by: me, x: foe.s.x, y: foe.s.y, fx: 0, fy: 0, age: 5, k: 200, off: 0, n: 1, a: 0 }
    if (gun === 'mines') w.mines.push(lies)
    else shotAt(w, me, foe, gun)
    go(w, 0.1)
    assert.ok(foe.health < healthOf(), `${gun} with ${ammo}`)
  }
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
  assert.ok(foe.health < 100 && w.mines.length < 3)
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
    return [healthOf() - foe.health, me.gun.n]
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
  assert.ok(a.health < healthOf() && b.health < healthOf())
  assert.equal(a.shield, 1)
  const other = world({ ammo: 'slug' })
  put(other.foe, 200)
  other.w.shots.push({ kind: 'blaster', ammo: 'slug', by: other.me, x: other.foe.s.x, y: other.foe.s.y, vx: 0, vy: 0, a: other.foe.s.h + Math.PI / 2, t: 0.5, life: 0.5 })
  go(other.w, DT)
  assert.ok(Math.hypot(other.foe.s.vx, other.foe.s.vy) > 60)
})
test('a grown weapon adds harm and takes loading time off, level by level', () => {
  const hit = (power) => {
    const { w, me, foe } = world({ power })
    shotAt(w, me, foe)
    go(w, DT)
    return healthOf() - foe.health
  }
  assert.ok(Math.abs(hit(3) / hit(1) - 1.44) < 1e-6)
  const wait = (level) => {
    const { me } = world({ power: level })
    giveGun(me, 'blaster')
    return loadTime(me)
  }
  assert.ok(wait(3) < wait(1) * 0.65 && wait(2) < wait(1))
})
test('races with everything on every car all finish, with every gun', () => {
  for (const n of [0, 1, 2, 3]) {
    setTrack(goodTrack(n * 14))
    const parts = [0, 1, 2, 3].map((c) => ({ [c % 2 ? 'jets' : 'nitro']: 1, sling: 1, twin: 1, last: 1, power: 3, gun: GUN_IDS[(c + n * 4) % 8], ammo: AMMO_IDS[(c * 3 + n) % 7] }))
    const w = newWorld({ guns: true, rivals: 3, storm: true, seed: 31 + n, parts })
    while (w.cars.some((c) => !c.time) && w.t < 170) stepWorld(w, null, 'go', KART), (w.ev.length = 0)
    assert.ok(w.cars.every((c) => c.time > 0), JSON.stringify(parts))
    assert.ok(N && w.cars.every((c) => Number.isFinite(c.s.x)))
  }
  setTrack('switchback')
})
test('a car shows its body whatever its weapon is and however far it has grown, and only the gun turns with the aim', () => {
  const shows = (m, top) => { for (; m; m = m.parent) { if (!m.visible) return false; if (m === top) return true } return false }
  const within = (m, up) => { for (; m; m = m.parent) if (m === up) return true; return false }
  for (const parts of [{}, { gun: 'blaster' }, { gun: 'long', power: 2 }, { gun: 'burst', power: 3, nitro: 1, twin: 1 }, { gun: 'charge', power: 2, jets: 1, last: 1, sling: 1 }]) {
    const car = dressedCar(1)
    assert.ok(!within(car.body, car.gun), 'the body is no part of the gun')
    assert.equal(car.gun.parent, car.top)
    // Before the start nobody has a gun out.
    for (const out of [false, true]) {
      car.gun.visible = out
      car.dress.wear({ parts })
      assert.ok(shows(car.body, car.group), JSON.stringify(parts))
      assert.equal(car.gun.children.filter((m) => m.visible && m.isMesh).length, 1, 'one gun at a time')
    }
  }
})
