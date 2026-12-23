// Run with: node --test
// New tracks for every race, and what changes on them from lap to lap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, LIMIT, N, S, TRACKS, at, near, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { clockwise, goodTrack, makeTrack } from '../maker.js'
import { MAPS } from '../tracks.js'
import { RACE, racer } from '../race.js'

const NUMBERS = Array.from({ length: 24 }, (_, i) => 1000 + i * 37)
function solo(how, laps = 2) {
  const w = newWorld(), me = w.cars[0]
  Object.assign(w.race, { count: 0, laps })
  while (!me.time && w.t < 120) {
    stepWorld(w, racer(w, me, undefined, how), 'go', KART)
    w.ev.length = 0
  }
  return me.time ? me.best : Infinity
}

test('a number always makes the same track, and different numbers different ones', () => {
  const road = (n) => (setTrack(makeTrack(n)), JSON.stringify(S.slice(0, 40)))
  const first = road(5)
  assert.notEqual(road(6), first)
  assert.equal(road(5), first)
  assert.ok(!Object.keys(TRACKS).some((id) => id.startsWith('made')), 'made tracks stay off the list to pick from')
})
test('made tracks close, stay clear of themselves, and keep a straight for the start and the ramp', () => {
  for (const n of NUMBERS) {
    setTrack(makeTrack(n))
    assert.ok(N > 1100 && N < 2100, `${n}: ${N} long`)
    for (let i = 0; i < N; i += 6) {
      assert.ok(Math.hypot(at(i)[0] - at(i + 1)[0], at(i)[1] - at(i + 1)[1]) < 14, `${n}: a gap at ${i}`)
      for (let j = i + 92; j < N - Math.max(0, 92 - i); j += 6) assert.ok(Math.hypot(at(i)[0] - at(j)[0], at(i)[1] - at(j)[1]) > LIMIT * 2 + 10, `${n}: ${i} and ${j}`)
    }
    const w = newWorld({ rivals: 3 })
    for (const c of w.cars) assert.ok(near(c.s.x, c.s.y)[1] < 60)
  }
})
test('drifting beats full stick on made tracks too', () => {
  for (const n of [0, 20, 40, 60, 80, 100]) {
    setTrack(goodTrack(n))
    const drift = solo('drift'), hold = solo('hold')
    assert.ok(drift < 40 && hold > drift * 1.05, `${n}: ${drift} against ${hold}`)
  }
})

test('something new lands as laps two and three start, two different things, never on top of a car', () => {
  const seen = new Set()
  for (const n of NUMBERS.slice(0, 5)) {
    setTrack(makeTrack(n))
    const w = newWorld({ rivals: 3, seed: n }), kinds = []
    while (!w.cars[0].time && w.t < 150) {
      stepWorld(w, racer(w, w.cars[0]), 'go', KART)
      for (const e of w.ev.splice(0)) {
        if (e[0] !== 'twist') continue
        kinds.push(e[1])
        seen.add(e[1])
        const fresh = [...w.hazards.filter((z) => z.age === 0), ...(e[1] === 'strips' ? w.race.strips : [])]
        assert.ok(fresh.length > 0, `${n}: ${e[1]} left nothing`)
        for (const z of fresh) for (const c of w.cars) assert.ok((z.k - c.s.k + N) % N >= RACE.twist.clear - 1)
      }
    }
    assert.equal(kinds.length, 2)
    assert.notEqual(kinds[0], kinds[1])
  }
  assert.equal(seen.size, 3)
})
test('tyres cost speed and roll away, oil takes the grip, a strip gives a boost, and a jump clears them all', () => {
  setTrack('switchback')
  const meet = (put, height = 0) => {
    const w = newWorld(), me = w.cars[0], [x, y] = at(60)
    w.race.count = 0
    Object.assign(me.s, { x, y, vx: 500, vy: 0, h: 0 })
    if (height) Object.assign(me, { air: 0.3, height })
    put(w, { x, y, h: 0, k: 60, off: 0, age: 9, life: Infinity })
    stepWorld(w, { ...noIn(), mx: 0.8 }, 'go', KART)
    return { w, me }
  }
  const tyre = (w, q) => w.hazards.push({ ...q, kind: 'tyre' }), oil = (w, q) => w.hazards.push({ ...q, kind: 'oil' }), strip = (w, q) => w.race.strips.push(q)
  assert.ok(meet(tyre).me.s.vx < 350)
  assert.ok(meet(oil).me.slick > 0)
  assert.ok(meet(strip).me.s.boost > 0.5)
  for (const put of [tyre, oil, strip]) {
    const { me } = meet(put, 50)
    assert.ok(me.s.vx > 450 && !(me.slick > 0) && !(me.s.boost > 0))
  }
})
test('rivals change form: the same one does not win every time', () => {
  setTrack(makeTrack(77))
  const best = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const w = newWorld({ rivals: 3, seed: seed * 991 })
    return w.cars.slice(1).sort((a, b) => b.skill.top - a.skill.top)[0].id
  })
  assert.equal(new Set(best).size, 3)
})
test('every race goes round clockwise, on the set maps, Switchback and the Surprise cup', () => {
  for (const id of [...MAPS.map((q) => q.id), 'switchback', ...Array.from({ length: 40 }, (_, i) => goodTrack(i * 7))]) {
    setTrack(id)
    assert.ok(clockwise(S), id)
  }
  setTrack('switchback')
})
