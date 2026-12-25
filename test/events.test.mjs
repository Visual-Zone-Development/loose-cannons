// Run with: node --test
// The Chaos cup's events: calm at first, always a warning, always a way past, and a little softer for what every car has built in.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TUNE, healthOf } from '../parts.js'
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

/** What f gives without one of the things every car has built in. */
function bare(id, f) {
  const was = TUNE.ease[id]
  TUNE.ease[id] = 0
  try {
    return f()
  } finally {
    TUNE.ease[id] = was
  }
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
          assert.ok(left > 90, `${left} wide`)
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
test('driving into a crack costs speed, the slab carries a car over it, and the springs of every car soften the fall a little', () => {
  const run = (off) => {
    const w = ready('quake', { rivals: 0 }), me = w.cars[0], q = { way: null, k: 300, s: 1, age: 5 }
    ;[q.x, q.y, q.h] = side(300, 0)
    w.event.cracks = [q]
    w.event.wait = 99
    put(w, me, q, -14, off ?? slabAt(q), 520)
    const ev = []
    let least = 999, stunned = 0
    for (let i = 0; i < 0.6 / DT; i++) {
      stepWorld(w, { ...noIn(), mx: Math.cos(q.h), my: Math.sin(q.h) }, 'go', KART)
      ev.push(...w.ev.splice(0).map((e) => e[0]))
      least = Math.min(least, Math.hypot(me.s.vx, me.s.vy))
      stunned = Math.max(stunned, me.stun)
    }
    return { ev, least, stunned, health: me.health }
  }
  const over = run(null), past = run(-HALF * 0.5), fall = run(HALF * 0.85), hard = bare('susp', () => run(HALF * 0.85))
  assert.ok(over.ev.includes('jump') && !over.ev.includes('fell'))
  assert.ok(!past.ev.includes('fell') && !past.ev.includes('jump'))
  assert.ok(fall.ev.includes('fell') && fall.least < 100 && fall.health < healthOf())
  assert.ok(hard.ev.includes('fell') && fall.stunned < hard.stunned * 0.95 && fall.stunned > hard.stunned * 0.6 && fall.health > hard.health)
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
test('a crater slows a car, a little less than it would without its springs', () => {
  const w = ready('meteor', { rivals: 0 }), car = w.cars[0]
  assert.equal(eventful(w, car, KART), KART)
  car.rough = true
  const slow = eventful(w, car, KART).top, bad = bare('susp', () => eventful(w, car, KART).top)
  assert.ok(slow < KART.top * 0.8 && slow > bad)
})
test('the saucer hovers before its light can take anyone, then sets them down a little further back', () => {
  const lift = () => {
    const w = ready('ufo', { rivals: 0 }), car = w.cars[0], q = { k: 300 }
    put(w, car, q, 0, 0, 0)
    const [x, y, h] = side(300, 0)
    w.event.saucers = [{ way: null, k: 300, j: 300, off: 0, x, y, h, t: 0, turn: 0 }]
    w.event.wait = 99
    const [saucer] = w.event.saucers
    let t = 0
    while (!(car.held > 0) && t < 6) {
      saucer.j = 300
      moveEvent(w)
      Object.assign(car.s, { x: saucer.x, y: saucer.y })
      t += DT
    }
    assert.ok(t >= EVENT.ufo.arrives - 0.05, `${t}`)
    w.event.saucers = []
    w.event.wait = 99
    const from = car.prog, held = car.held
    for (let i = 0; i < 2.2 / DT && (car.held > 0 || i < 5); i++) stepWorld(w, noIn(), 'go', KART)
    assert.ok(!(car.held > 0) && car.safe > 0 && Math.hypot(car.s.vx, car.s.vy) > 200)
    return [from - car.prog, held]
  }
  const [back, held] = bare('weight', lift), [less, shorter] = lift()
  assert.ok(back > 30 && back < 50 && held > 1.3)
  assert.ok(less > 20 && less < back && shorter < held)
})
test('the last lap has more of it than the second', () => {
  for (const kind of Object.keys(EVENTS)) assert.ok(EVENT[kind].again[1] < EVENT[kind].again[0], kind)
})
test('there is more than one saucer on the last lap, and no wave any more', () => {
  let most = 0
  race('ufo', 13, (w) => (most = Math.max(most, w.event.saucers.length)))
  assert.equal(most, 2)
  assert.ok(!EVENTS.wave)
})
test('in a cup every race has the same event, a little of it in the first and a lot in the last', () => {
  const blows = { quake: (w) => w.ev.filter((e) => e[0] === 'quake').length * w.event.cracks.length, meteor: (w) => w.ev.filter((e) => e[0] === 'impact').length, ufo: (w) => w.ev.filter((e) => e[0] === 'saucer').length }
  for (const kind of Object.keys(EVENTS)) {
    const [few, some, many] = [0, 1, 2].map((stage) => {
      let n = 0
      const w = race(kind, 13, (w) => (n += blows[kind](w)), { stage })
      assert.ok(w.cars.every((c) => c.time), kind)
      return n / w.t
    })
    assert.ok(few > 0 && some > few * 1.5 && many > some * 1.2, `${kind}: ${[few, some, many].map((n) => n.toFixed(2))}`)
  }
})
