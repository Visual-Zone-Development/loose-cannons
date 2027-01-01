// Boss Challenge side by side: the computer's runs, what is told of a run, and everyone else's ghosts. Run: node --test test/bossrun.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOSSES, beaten, createGhosts, createRunner, newRun, ranked, read, runnersFor, stage, tell } from '../bossrun.js'
import { FINISH, runLoadout } from '../claw.js'

const COURSES = Object.keys(BOSSES), SEEDS = [1, 2, 3, 4, 5, 6]
const finish = (runner) => {
  for (let i = 0; i < 600 && !runner.done; i++) runner.go(120)
  return runner.world.time
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length

for (const course of COURSES) test(`the computer finishes every run at ${BOSSES[course].place}, and a harder one is quicker`, () => {
  const by = ['easy', 'hard', 'brutal'].map((level) => mean(SEEDS.map((seed) => {
    const time = finish(createRunner({ course, draw: seed, level, seed, i: seed % 3 }))
    assert.ok(time > 45 && time < 300, `${level} ${seed}: ${time}`)
    return time
  })))
  assert.ok(by[0] > by[1] && by[1] > by[2], by.join())
})
test('the same start gives the same run, and three drivers give three', () => {
  const all = { course: 'pinewood', draw: 2, level: 'hard', seed: 9 }, times = () => runnersFor([1, 2, 3], all).map(([, r]) => finish(r))
  const first = times()
  assert.deepEqual(times(), first)
  assert.equal(new Set(first).size, 3)
})
test('a run is told whole from the line to the finish, and always reads back', () => {
  for (const course of COURSES) {
    const r = createRunner({ course, draw: 1, level: 'hard', seed: 3 }), legs = new Set()
    while (!r.done) {
      r.go(60)
      const q = read(JSON.parse(JSON.stringify(r.tell())))
      assert.ok(q)
      assert.ok(stage(q, course))
      legs.add(q.leg)
    }
    assert.deepEqual([...legs], [0, 1, 2, 3, 4, 5])
    assert.equal(read(r.tell()).time, Math.round(r.world.time * 100) / 100)
  }
})
test('nonsense is no run, and a wild one is brought back to the road', () => {
  const good = tell(newRun('palm', runLoadout(0)))
  for (const q of [null, undefined, 5, 'x', {}, [], good.slice(1), [...good, 1], good.map(String), good.with(0, NaN), good.with(3, Infinity), good.with(7, null)]) assert.equal(read(q), null)
  const wild = read(good.map(() => 1e12))
  assert.ok(Object.values(wild).every((v) => typeof v === 'boolean' || Number.isFinite(v)))
  assert.ok(wild.x <= FINISH + 900 && wild.leg <= 5 && wild.left <= 1)
})
test('whoever is in comes first by time, then whoever has come furthest, and a boss nearly down is ahead of a fresh one', () => {
  const q = (leg, x, left = 0, time = 0) => ({ leg, x, left, time })
  assert.deepEqual(ranked({ 0: q(2, 15000), 1: q(5, 0, 0, 90), 2: q(3, 25000, 0.9), 3: q(5, 0, 0, 80) }), [3, 1, 2, 0])
  assert.deepEqual(ranked({ 0: q(3, 25000, 0.9), 1: q(3, 25000, 0.2), 2: q(4, 26000), 3: q(0, 500) }), [2, 1, 0, 3])
})
test('the computer goes on from wherever somebody was last seen, on the road and in both fights', () => {
  for (const course of COURSES) {
    const r = createRunner({ course, draw: 1, level: 'hard', seed: 3 }), tried = new Set()
    while (!r.done) {
      r.go(240)
      const from = read(r.tell())
      if (from.time || tried.has(from.leg)) continue
      tried.add(from.leg)
      const next = createRunner({ course, draw: 1, level: 'hard', seed: 8, from })
      assert.equal(read(next.tell()).leg, from.leg)
      assert.ok(finish(next) > from.t, `${course} from ${from.leg}`)
    }
    assert.equal(tried.size, 5)
  }
})
test('a ghost glides between two pieces of news rather than jump', () => {
  const ghosts = createGhosts(), r = createRunner({ course: 'palm', draw: 0, level: 'hard', seed: 2, car: 1 })
  let news, last = null, far = 0
  for (let i = 0; i < 300; i++) {
    r.go(2)
    if (i % 4 === 0) news = { 1: read(r.tell()) }
    const seen = ghosts.update(1 / 60, news, r.world.t), g = Object.values(seen ?? {})[0]?.s ?? Object.values(seen ?? {})[0]
    assert.ok(Number.isFinite(g.x))
    if (last !== null && i > 30) far = Math.max(far, Math.abs(g.x - last))
    last = g.x
  }
  assert.ok(far < 20, `a step of ${far}`)
  assert.ok(Math.abs(last - r.world.cars[0].s.x) < 40)
})

test('each thing a run beats is told once, by its name on that course, also when a word was missed', () => {
  for (const [course, all] of [['palm', ['Crabs cleared', 'King Claw down', 'Finished']], ['pinewood', ['Alpha down', 'Icebreaker down', 'Finished']]]) {
    const r = createRunner({ course, draw: 1, level: 'hard', seed: 3 }), told = []
    let was = read(r.tell())
    while (!r.done) {
      r.go(6)
      const q = read(r.tell()), what = beaten(was, q, course)
      if (what) told.push(what)
      was = q
    }
    assert.deepEqual(told, all)
    assert.equal(beaten({ leg: 1 }, { leg: 3, time: 0 }, course), all[0])
    assert.equal(beaten({ leg: 2 }, { leg: 4, time: 0 }, course), all[1])
    assert.equal(beaten({ leg: 2 }, { leg: 1, time: 0 }, course), null)
    assert.equal(beaten(undefined, { leg: 4, time: 0 }, course), null)
  }
})
