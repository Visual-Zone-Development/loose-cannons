// Run with: node --test
// Storms: dry at first, then tougher for everyone, the same for the eye and the car, and never a stuck race.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, at, dirAt, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { goodTrack } from '../maker.js'
import { MAPS } from '../tracks.js'
import { SKILL, racer } from '../race.js'
import { HOURS, LANES, STAGES, STORMS, WEATHER, blind, clearLane, fogAt, hidden, moveStorm, stormHere, stormy, under, waterline } from '../storm.js'
import { GUNS, giveGun } from '../guns.js'
import { noIn } from '../sim.js'

const world = (id, seed = 77773, more = {}) => {
  setTrack(id)
  return newWorld({ guns: true, rivals: 3, storm: true, seed, ...more })
}
/** Put the player at road point k, off to one side, with the storm at amt. */
function put(w, k, off, amt = 1) {
  const s = w.cars[0].s, [x, y] = at(k), h = dirAt(k)
  Object.assign(s, { x: x - Math.sin(h) * off, y: y + Math.cos(h) * off, h, k, on: null, vx: Math.cos(h) * 400, vy: Math.sin(h) * 400 })
  w.storm.amt = amt
  return w.cars[0]
}
function race(id, { storm = true, seed = 77773, how = 'drift' } = {}) {
  const w = world(id, seed, { storm }), me = w.cars[0], ev = [], laps = []
  while (w.cars.some((c) => !c.time) && w.t < 200) {
    stepWorld(w, me.time ? null : racer(w, me, SKILL[0], how), 'go', KART)
    for (const e of w.ev.splice(0)) {
      if (e[0] === 'lap' && e.at(-1) === me) laps.push({ time: e[1], amt: w.storm?.amt ?? 0 })
      ev.push([w.t, ...e])
    }
  }
  return { w, me, ev, laps }
}
const raced = Object.fromEntries(MAPS.map((q) => [q.id, race(q.id)]))

test('each set map brings a storm, no storm is left without a map, and a race without storms has none', () => {
  assert.deepEqual([...new Set(MAPS.map((q) => q.storm))].sort(), Object.keys(STORMS).sort())
  for (const q of MAPS) {
    assert.equal(world(q.id).storm.kind, q.storm)
    assert.equal(world(q.id, 7, { storm: false }).storm, null)
  }
})
test('tracks in the Surprise cup have a storm about half the time, and Switchback never', () => {
  setTrack(goodTrack(3))
  const n = Array.from({ length: 200 }, (_, i) => stormHere(1 + i * 7919)).filter(Boolean).length
  assert.ok(n > 60 && n < 140, `${n} of 200`)
  assert.equal(world('switchback').storm, null)
})
test('lap one is dry, the storm is announced before it comes, and the last lap has all of it', () => {
  for (const [id, { ev, laps, w }] of Object.entries(raced)) {
    const told = ev.filter((e) => e[1] === 'storm')
    assert.deepEqual(told.map((e) => e[2]), [1, 2], id)
    assert.ok(laps[0].amt < 0.12, `${id}: ${laps[0].amt} as lap one ends`)
    assert.ok(laps[1].amt >= 0.5 && w.storm.amt === 1, id)
  }
})
test('everyone finishes on every map, storm or not', () => {
  for (const [id, { w }] of Object.entries(raced)) assert.ok(w.cars.every((c) => c.time), id)
})
test('the first lap is driven exactly as it would be without a storm', () => {
  const dry = race('picnic', { storm: false }), wet = raced.picnic
  assert.equal(dry.laps[0].time.toFixed(4), wet.laps[0].time.toFixed(4))
})
test('a storm costs a good driver time over the six maps', () => {
  let more = 0
  for (const { id } of MAPS) more += raced[id].me.time - race(id, { storm: false }).me.time
  assert.ok(more > 4, `${more.toFixed(1)} s over six races`)
})
test('at full strength every storm leaves clearly less grip, and the handling itself is untouched', () => {
  const before = JSON.stringify(KART)
  for (const { id, name } of MAPS) {
    const w = world(id), car = put(w, 60, 0), C = stormy(w, car, KART)
    assert.ok(C.grip < KART.grip * 0.75 && C.driftGrip < KART.driftGrip * 0.85, name)
    w.storm.amt = 0
    assert.equal(stormy(w, car, KART), KART)
  }
  assert.equal(JSON.stringify(KART), before)
})
test('a puddle slows a car, never covers the whole road, and is felt just where the mask shows it', () => {
  const w = world('picnic'), q = w.storm.puddles.find((p) => !p.way), car = put(w, q.k, q.off)
  assert.ok(under(w, car).wet)
  const { data, w: wide } = w.storm.mask
  for (let k = 0; k < N; k++) {
    let dry = 0
    for (let j = 0; j < LANES; j++) dry += data[(j * wide + k) * 2 + 1] / 255 <= waterline(1)
    assert.ok(dry * (400 / LANES) > 150, `only ${dry} dry lanes at ${k}`)
  }
  assert.ok(!under(w, put(w, q.k, -Math.sign(q.off) * 100)).wet)
})
test('in snow, grip is better where cars have been, and the snow comes back', () => {
  const w = world('pinewood'), car = put(w, 200, 0), fresh = stormy(w, car, KART).grip
  w.race.count = 0
  for (let i = 0; i < 12; i++) moveStorm(w)
  const cleared = stormy(w, car, KART).grip
  assert.ok(cleared > fresh * 1.6, `${cleared} after ${fresh}`)
  Object.assign(car.s, { k: 700, x: at(700)[0], y: at(700)[1] })
  for (let i = 0; i < 120 * (WEATHER.cleared.fades + 5); i++) moveStorm(w)
  put(w, 200, 0)
  assert.ok(stormy(w, car, KART).grip < fresh * 1.1)
})
test('a gust pushes a car, but not off its line faster than it can be steered back', () => {
  const w = world('palm'), car = put(w, 200, 0)
  w.race.count = 0
  Object.assign(car.s, { vx: 0, vy: 0 })
  let most = 0
  for (let t = 0; t < WEATHER.gust.every; t += DT) {
    moveStorm(w)
    most = Math.max(most, Math.hypot(car.s.vx, car.s.vy))
    car.s.vx *= Math.exp(-KART.grip * 0.6 * DT)
    car.s.vy *= Math.exp(-KART.grip * 0.6 * DT)
  }
  assert.ok(most > 50 && most < 170, `${most}`)
})
test('lightning marks its spot first, for long enough to go round, and hurts only who is there', () => {
  const w = world('lantern'), car = put(w, 200, 0)
  w.race.count = 0
  w.storm.next = 0
  moveStorm(w)
  const [q] = w.storm.strikes
  assert.ok(q && q.t > 1.4)
  const far = w.cars[1], was = car.health
  Object.assign(car.s, { x: q.x, y: q.y, vx: 300, vy: 0 })
  Object.assign(far.s, { x: q.x + 200, y: q.y })
  const health = far.health
  for (let i = 0; i < 1.6 / DT; i++) moveStorm(w)
  assert.ok(car.health < was && car.s.vx < 200)
  assert.equal(far.health, health)
  assert.ok(w.ev.some((e) => e[0] === 'struck' && e[1] === car))
})
test('good drifting still beats full stick in a storm', () => {
  for (const { id } of MAPS) assert.ok(race(id, { how: 'hold' }).me.time > raced[id].me.time * 1.08, id)
})
test('an arrow shows a gust a second before it blows, and it blows the way the arrow said', () => {
  const w = world('palm')
  put(w, 200, 0)
  w.race.count = 0
  let warned = 0, dir = null, gusts = 0
  for (let t = 0; t < 30; t += DT) {
    moveStorm(w)
    const { warn, gust, wind } = w.storm
    if (warn > 0 && !(gust > 0)) {
      dir ??= wind
      warned += DT
      assert.equal(wind, dir)
    } else if (gust > 0) {
      assert.equal(wind, dir)
      if (w.ev.splice(0).some((e) => e[0] === 'gust')) {
        gusts++
        assert.ok(Math.abs(warned - WEATHER.gust.warn) < 0.05, `${warned}`)
      }
      warned = 0
    } else dir = null
  }
  assert.ok(gusts >= 5)
})
test('wind from behind makes a car faster, and wind ahead slower', () => {
  const w = world('palm'), car = put(w, 200, 0), st = w.storm, h = car.s.h
  const top = (wind, gust = 1) => (Object.assign(st, { wind, gust }), stormy(w, car, KART).top)
  assert.ok(top(h) > top(h, 0) * 1.1 && top(h + Math.PI) < top(h, 0) * 0.9)
  assert.ok(top(h) > KART.top, 'worth more than the storm takes')
})
test('a computer driver heads for the cleared line in snow, unless there is none', () => {
  const w = world('pinewood'), car = put(w, 200, 60)
  assert.equal(clearLane(w, null, 185, -20, 1), -20)
  w.race.count = 0
  for (let k = 190; k < 215; k++) {
    put(w, k, 60)
    for (let i = 0; i < 12; i++) moveStorm(w)
  }
  assert.ok(clearLane(w, null, 185, -20, 1) > 30)
  assert.ok(car)
})
test('sea fog lies in banks, with clear road between them', () => {
  const w = world('driftwood')
  w.storm.amt = 1
  w.storm.lamp = null
  const thick = Array.from({ length: N }, (_, k) => fogAt(w.storm, ...at(k)))
  const share = thick.filter((f) => f > WEATHER.bank.deep).length / N, clear = thick.filter((f) => f < 0.1).length / N
  assert.ok(share > 0.2 && share < 0.6, `${share} thick`)
  assert.ok(clear > 0.2, `${clear} clear`)
  w.storm.amt = 0
  assert.equal(fogAt(w.storm, ...at(thick.indexOf(Math.max(...thick)))), 0)
})
test('no gun bends towards a car in a bank of fog, until the lighthouse finds it', () => {
  const w = world('driftwood', 77773, { rivals: 1, parts: [{ gun: 'long' }] }), [me, foe] = w.cars, { lamp } = w.storm
  w.storm.lamp = null
  w.storm.amt = 1
  w.race.count = 0
  const k = Array.from({ length: N }, (_, i) => i).find((i) => i > 100 && fogAt(w.storm, ...at(i)) > 0.9), [x, y] = at(k), back = at(k - 25)
  giveGun(me, 'long')
  const seen = () => {
    Object.assign(me.s, { x: back[0], y: back[1], vx: 0, vy: 0, k: k - 25, on: null })
    Object.assign(foe.s, { x, y, vx: 0, vy: 0, k, on: null })
    Object.assign(me, { gap: 0, load: 0 })
    me.gun.n = GUNS.long.shots
    w.shots.length = 0
    // A little beside it: near enough for the gun to help.
    const a = Math.atan2(y - back[1], x - back[0]) + GUNS.assist * 0.7
    me.s.aim = a
    stepWorld(w, { ...noIn(), ax: Math.cos(a), ay: Math.sin(a), fire: true }, 'go', KART)
    return Math.abs(w.shots.find((b) => b.by === me).a - a) > 0.01
  }
  assert.ok(!seen() && hidden(w, foe))
  w.storm.lamp = { ...lamp, a: Math.atan2(y - lamp.y, x - lamp.x) }
  assert.ok(seen() && !hidden(w, foe))
})
test('rivals see less in fog and darkness, and it costs them time that it does not cost a driver who sees', () => {
  const w = world('lantern')
  assert.equal(w.hour, 'night')
  assert.ok(blind(w, w.cars[1]) > 0.35)
  assert.equal(blind(world('lantern', 77773, { hour: 'day' }), w.cars[1]), 0)
  const last = (dim) => {
    const was = HOURS.night.dim
    HOURS.night.dim = dim
    let sum = 0
    for (const seed of [77773, 1234567]) sum += race('lantern', { seed }).w.cars.slice(1).reduce((a, c) => a + c.time, 0) / 6
    HOURS.night.dim = was
    return sum
  }
  const seeing = last(0), dim = last(HOURS.night.dim)
  assert.ok(dim > seeing + 0.4 && dim < seeing + 6, `${dim.toFixed(1)} against ${seeing.toFixed(1)}`)
})
test('in a cup the same storm is there all race long, gentle in the first race and at its worst in the last', () => {
  const amts = [0, 1, 2].map((stage) => {
    setTrack('picnic')
    // Any storm goes with any map, so that a whole cup can have one.
    const w = newWorld({ guns: true, rivals: 3, storm: 'snow', stage, seed: 5 })
    assert.equal(w.storm.kind, 'snow')
    const at = []
    let told = 0
    while (!w.cars[0].time && w.t < 200) {
      stepWorld(w, racer(w, w.cars[0], SKILL[0]), 'go', KART)
      told += w.ev.splice(0).filter((e) => e[0] === 'storm').length
      if (w.race.t > 6) at.push(w.storm.amt)
    }
    assert.equal(told, 1)
    assert.ok(at.every((a) => a === at[0]), 'it never changes once it is there')
    return at[0]
  })
  assert.deepEqual(amts, STAGES)
  assert.ok(amts[0] < 0.35 && amts[1] > amts[0] * 1.8 && amts[2] === 1)
})
