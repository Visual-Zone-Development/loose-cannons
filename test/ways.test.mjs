// Run with: node --test
// Forks: two roads that part and join, both open, both worth taking, and neither upsets the lap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, LIMIT, at, near, setTrack } from '../sim.js'
import { course } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { WAY, onWay } from '../ways.js'
import { makeTrack } from '../maker.js'
import { SKILL, racer } from '../race.js'

const MADE = [700, 703, 706, 709, 712, 715]
const each = (f) => {
  for (const n of MADE) {
    setTrack(makeTrack(n))
    f(n, course().ways)
  }
  setTrack('switchback')
}
/** From before a fork to after it, by the way or by the road: seconds, or Infinity. */
function past(f, take) {
  const w = newWorld({ guns: true }), me = w.cars[0], way = w.ways[f]
  let from = 0, on = 0, jump = 0
  w.race.count = 0
  w.traps = []
  while (w.t < 60) {
    for (const q of w.ways) {
      const to = q.ka - me.s.k
      if (to > 24 || to < 0 || me.ai.asked === q) continue
      me.ai.asked = q
      me.ai.way = q === way && take ? q : null
    }
    const before = me.prog
    stepWorld(w, racer(w, me, SKILL[0]), 'go', KART)
    w.ev.length = 0
    jump = Math.max(jump, Math.abs(me.prog - before))
    if (me.s.on === way) on++
    if (!from && me.prog + 20 >= way.ka - 10) from = w.t
    if (from && me.prog + 20 >= way.kb + 30) return { time: w.t - from, on, jump }
  }
  return { time: Infinity, on, jump }
}

test('every track forks twice: one way for speed, one for guns and repairs', () => {
  setTrack('switchback')
  assert.equal(course().ways.length, 2)
  each((n, ways) => assert.deepEqual(ways.map((w) => w.kind), ['boost', 'supply'], String(n)))
})
test('a way leaves the road and joins it again, clear of every other piece of road', () => {
  each((n, ways) => {
    for (const { pts, ka, kb } of ways) {
      assert.ok(Math.hypot(pts[0][0] - at(ka)[0], pts[0][1] - at(ka)[1]) < 15 && Math.hypot(pts.at(-1)[0] - at(kb)[0], pts.at(-1)[1] - at(kb)[1]) < 25, `${n}`)
      const [x, y] = pts[pts.length >> 1]
      assert.ok(near(x, y)[1] > LIMIT + WAY.half + WAY.verge, `${n}: no island`)
    }
  })
})
test('both roads are quick: the choice is what lies on them', () => {
  const lost = { boost: [], supply: [] }
  each((n, ways) => ways.forEach((way, f) => {
    const road = past(f, false), round = past(f, true)
    assert.equal(road.on, 0)
    assert.ok(round.on > 60, `${n}/${f}: never went that way`)
    // Progress never leaps: the car counts as being beside the way it is on.
    assert.ok(round.jump < 40, `${n}/${f}: leapt ${round.jump}`)
    lost[way.kind].push(round.time - road.time)
  }))
  const mean = (a) => a.reduce((p, q) => p + q) / a.length
  assert.ok(Math.abs(mean(lost.boost)) < 0.5, `boost ${lost.boost}`)
  assert.ok(mean(lost.supply) > 0 && mean(lost.supply) < 1.1, `supply ${lost.supply}`)
})
test('hay can shut a way, for a while', () => {
  setTrack('switchback')
  const w = newWorld({ guns: true }), me = w.cars[0], q = w.traps.find((t) => t.way)
  w.race.count = 0
  w.shots.push({ kind: 'blaster', by: me, x: q.x, y: q.y, vx: 0, vy: 0, t: 0.5, life: 0.5 })
  for (let i = 0; i < 0.6 / DT; i++) stepWorld(w, null, 'go', KART)
  const wall = w.hazards.filter((z) => z.kind === 'bale'), offs = wall.map((z) => onWay(q.way, z.x, z.y)[1]).sort((a, b) => a - b)
  assert.equal(wall.length, 5)
  assert.ok(offs[0] < -60 && offs[4] > 60 && offs.every((o, i) => !i || o - offs[i - 1] < 60), 'no gap to slip through')
})
test('whole races with rivals all finish, with every road in use', () => {
  let used = 0
  each((n) => {
    const w = newWorld({ guns: true, rivals: 3, seed: n * 31 + 5 })
    while (w.race.order.length < 4 && w.t < 120) {
      stepWorld(w, null, 'go', KART)
      w.ev.length = 0
      used += w.cars.filter((c) => c.s.on).length
    }
    assert.equal(w.race.order.length, 4, `${n}: someone never finished`)
  })
  assert.ok(used > 5000)
})
