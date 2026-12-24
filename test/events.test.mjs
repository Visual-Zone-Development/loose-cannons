// Run with: node --test
// The Chaos cup's events: calm at first, always a warning, always a way past, and softer with the right upgrades.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, HALF, KART, N, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { goodTrack } from '../maker.js'
import { SKILL, racer } from '../race.js'
import { EVENT, EVENTS, crackSpan, eventful, moveEvent, roomPast, slabAt } from '../events.js'
import { WAY } from '../ways.js'

const world = (event, n = 13, more = {}) => {
  setTrack(goodTrack(n))
  return newWorld({ guns: true, rivals: 3, event, seed: 77773 + n, ...more })
}
const half = (q) => (q.way ? WAY.half : HALF)
/** A whole race, looking at the world after every step. */
function race(event, n, each, more = {}) {
  const w = world(event, n, more)
  while (w.cars.some((c) => !c.time) && w.t < 240) {
    stepWorld(w, w.cars[0].time ? null : racer(w, w.cars[0], SKILL[0]), 'go', KART)
    each?.(w)
    w.ev.length = 0
  }
  return w
}
const put = (w, car, q, along = 0, off = 0, speed = 0) => {
  const [x, y, h] = side(((q.k + along) % N + N) % N, off)
  Object.assign(car.s, { x, y, h, k: ((q.k + along) % N + N) % N, on: null, vx: Math.cos(h) * speed, vy: Math.sin(h) * speed })
  car.seenK = car.s.k
}
const ready = (kind, more) => {
  const w = world(kind, 13, more)
  w.race.count = 0
  w.event.on = 1
  for (const c of w.cars) c.prog = N * 1.2 + c.id
  return w
}

test('every event: the first lap is just as without it, it is announced once, and everybody finishes', () => {
  const lapOne = (kind) => {
    let t = 0, told = 0
    const w = race(kind, 26, (w) => {
      if (!t && w.cars[0].prog >= N * 0.98) t = w.t
      told += w.ev.filter((e) => e[0] === 'event').length
    })
    assert.ok(w.cars.every((c) => c.time), `${kind} left someone behind`)
    if (kind) assert.equal(told, 1, kind)
    return t
  }
  const calm = lapOne(null)
  for (const kind of Object.keys(EVENTS)) assert.equal(lapOne(kind), calm, kind)
})
test('a race with an event has no storm and drops nothing else on the road', () => {
  for (const kind of Object.keys(EVENTS)) {
    const w = race(kind, 13, (w) => assert.ok(!w.ev.some((e) => e[0] === 'twist')), { storm: true })
    assert.equal(w.storm, null)
  }
})
test('cracks show before they open, never close ahead of anyone, and always leave a wide way past', () => {
  let opened = 0
  for (const n of [0, 13, 39]) {
    const first = new Map()
    race('quake', n, (w) => {
      for (const q of w.event.cracks) {
        if (!first.has(q)) {
          first.set(q, w.t)
          for (const { s } of w.cars) if (!q.way && !s.on) assert.ok((q.k - s.k + N) % N >= EVENT.quake.clear - 2 || (q.k - s.k + N) % N > N / 2)
          const [a, b] = crackSpan(q), left = q.s > 0 ? a + half(q) : half(q) - b
          assert.ok(left > 100, `${left} wide`)
        }
        if (q.age >= 0 && !q.seen) {
          q.seen = true
          opened++
          assert.ok(w.t - first.get(q) >= EVENT.quake.shake - 0.05)
        }
      }
    })
  }
  assert.ok(opened > 20)
})
test('driving into a crack costs speed, the slab carries a car over it, and suspension softens the fall', () => {
  const run = (off, parts = {}) => {
    const w = ready('quake', { rivals: 0, parts: [parts] }), me = w.cars[0], q = { way: null, k: 300, s: 1, age: 5 }
    ;[q.x, q.y, q.h] = side(300, 0)
    w.event.cracks = [q]
    w.event.wait = 99
    put(w, me, q, -14, off ?? slabAt(q), 520)
    const ev = []
    let least = 999
    for (let i = 0; i < 0.6 / DT; i++) {
      stepWorld(w, { ...noIn(), mx: Math.cos(q.h), my: Math.sin(q.h) }, 'go', KART)
      ev.push(...w.ev.splice(0).map((e) => e[0]))
      least = Math.min(least, Math.hypot(me.s.vx, me.s.vy))
    }
    return { ev, least, health: me.health }
  }
  const over = run(null), past = run(-HALF * 0.5), fall = run(HALF * 0.85), soft = run(HALF * 0.85, { susp: 2 })
  assert.ok(over.ev.includes('jump') && !over.ev.includes('fell'))
  assert.ok(!past.ev.includes('fell') && !past.ev.includes('jump'))
  assert.ok(fall.ev.includes('fell') && fall.least < 260 && fall.health < 100)
  assert.ok(soft.ev.includes('fell') && soft.least > fall.least * 1.5 && soft.health > fall.health)
})
test('a meteor shows its shadow long enough, and craters never fill the road', () => {
  let landed = 0
  for (const n of [0, 13, 26]) {
    const first = new Map()
    race('meteor', n, (w) => {
      for (const q of w.event.rocks) if (!first.has(q)) first.set(q, w.t), assert.ok(q.t >= EVENT.meteor.show)
      landed += w.ev.filter((e) => e[0] === 'impact').length
      for (const q of w.event.craters) if (!q.seen) {
        q.seen = true
        assert.ok(roomPast(w.event.craters, q.way, q.i ?? q.k) >= EVENT.meteor.room - 1)
      }
    })
  }
  assert.ok(landed > 60)
})
test('a crater slows a car, and much less with suspension', () => {
  const w = ready('meteor', { rivals: 0 }), car = w.cars[0]
  assert.equal(eventful(w, car, KART), KART)
  car.rough = true
  const plain = eventful(w, car, KART).top
  car.parts = { susp: 2 }
  const soft = eventful(w, car, KART).top
  assert.ok(plain < KART.top * 0.75 && soft > plain * 1.2 && soft < KART.top)
})
test('just ahead of the wave a car is carried, in it a car is washed aside, and ballast holds it better', () => {
  const aside = (weight) => {
    const w = ready('wave', { rivals: 0, parts: [{ weight }] }), car = w.cars[0]
    put(w, car, { k: 300 }, 0, 0, 400)
    w.event.wave = { p: car.prog - 8, t: 1, v: 40 }
    assert.ok(eventful(w, car, KART).top > KART.top * 1.1)
    w.event.wave.p = car.prog + 6
    const { x, y, h } = car.s
    for (let i = 0; i < 20; i++) moveEvent(w)
    assert.ok(car.wash && eventful(w, car, KART).grip < KART.grip)
    const across = Math.abs(-(car.s.vx) * Math.sin(h) + car.s.vy * Math.cos(h))
    assert.ok(Number.isFinite(x + y))
    return across
  }
  assert.ok(aside(0) > 60 && aside(2) < aside(0) * 0.5)
})
test('the saucer hovers before its light can take anyone, then sets them down a little further back', () => {
  const lift = (weight) => {
    const w = ready('ufo', { rivals: 0, parts: [{ weight }] }), car = w.cars[0], q = { k: 300 }
    put(w, car, q, 0, 0, 0)
    const [x, y, h] = side(300, 0)
    w.event.saucer = { way: null, k: 300, j: 300, off: 0, x, y, h, t: 0, turn: 0 }
    let t = 0
    while (!(car.held > 0) && t < 6) {
      Object.assign(w.event.saucer, { j: 300 })
      moveEvent(w)
      Object.assign(car.s, { x: w.event.saucer?.x ?? x, y: w.event.saucer?.y ?? y })
      t += DT
    }
    assert.ok(t >= EVENT.ufo.arrives - 0.05, `${t}`)
    w.event.saucer = null
    w.event.wait = 99
    const from = car.prog, held = car.held
    for (let i = 0; i < 2.2 / DT && (car.held > 0 || i < 5); i++) stepWorld(w, noIn(), 'go', KART)
    assert.ok(!(car.held > 0) && car.safe > 0 && Math.hypot(car.s.vx, car.s.vy) > 200)
    return [from - car.prog, held]
  }
  const [back, held] = lift(0), [less, shorter] = lift(2)
  assert.ok(back > 15 && back < 30 && held > 1.3)
  assert.ok(less > 3 && less < back * 0.6 && shorter < held * 0.6)
})
test('the last lap has more of it than the second', () => {
  for (const kind of Object.keys(EVENTS)) assert.ok(EVENT[kind].again[1] < EVENT[kind].again[0], kind)
})
