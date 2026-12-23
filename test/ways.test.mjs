// Run with: node --test
// Forks: two roads that part and join, both open, both worth taking, and neither upsets the lap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, LIMIT, N, TRACKS, at, near, setTrack } from '../sim.js'
import { course } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { WAY, onWay } from '../ways.js'
import { goodTrack } from '../maker.js'
import { CUPS, GOOD, MAPS } from '../tracks.js'
import { SKILL, racer } from '../race.js'

/** The set maps, and a few of the tracks the Surprise cup draws from. */
const MADE = [...MAPS.map((q) => q.id), 0, 31, 62]
const each = (f) => {
  for (const n of MADE) {
    setTrack(typeof n === 'string' ? n : goodTrack(n))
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
  each((n, ways) => {
    assert.deepEqual(ways.map((w) => w.kind).sort(), ['boost', 'supply'], String(n))
    // Long ones: a real part of the lap, not a passing lane.
    assert.ok(ways.reduce((sum, w) => sum + (w.kb - w.ka) / N, 0) > 0.4, String(n))
  })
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
    assert.ok(round.jump < 60, `${n}/${f}: leapt ${round.jump}`)
    lost[way.kind].push(round.time - road.time)
  }))
  const mean = (a) => a.reduce((p, q) => p + q) / a.length
  assert.ok(Math.abs(mean(lost.boost)) < 0.7, `boost ${lost.boost}`)
  assert.ok(mean(lost.supply) > 0 && mean(lost.supply) < 1.3, `supply ${lost.supply}`)
})
test('hay can shut a way, for a while', () => {
  setTrack('switchback')
  const w = newWorld({ guns: true }), me = w.cars[0], q = w.traps.find((t) => t.way)
  w.race.count = 0
  w.shots.push({ kind: 'blaster', by: me, x: q.x, y: q.y, vx: 0, vy: 0, t: 0.5, life: 0.5 })
  for (let i = 0; i < 0.6 / DT; i++) stepWorld(w, null, 'go', KART)
  const wall = w.hazards.filter((z) => z.kind === 'bale'), offs = wall.map((z) => onWay(q.way, z.x, z.y)[1]).sort((a, b) => a - b)
  assert.equal(wall.length, 7)
  assert.ok(offs[0] < -85 && offs[6] > 85 && offs.every((o, i) => !i || o - offs[i - 1] < 60), 'no gap to slip through')
})
test('whole races with rivals all finish, with every road in use', () => {
  let used = 0
  each((n) => {
    const w = newWorld({ guns: true, rivals: 3, seed: 31 * (MADE.indexOf(n) + 1) })
    while (w.race.order.length < 4 && w.t < 120) {
      stepWorld(w, null, 'go', KART)
      w.ev.length = 0
      used += w.cars.filter((c) => c.s.on).length
    }
    assert.equal(w.race.order.length, 4, `${n}: someone never finished`)
  })
  assert.ok(used > 5000)
})
test('there are six set maps, on the list, in two cups, and plenty of tracks for surprises', () => {
  assert.equal(MAPS.length, 6)
  for (const { id, name } of MAPS) assert.ok(Object.keys(TRACKS).includes(id) && TRACKS[id].name === name)
  assert.deepEqual([...CUPS.sunny.maps, ...CUPS.sunset.maps].sort(), MAPS.map((q) => q.id).sort())
  assert.ok(GOOD.length >= 100)
  assert.ok(!GOOD.some(([n]) => MAPS.some((q) => q.number === n)))
})
test('the roads join at a row of crates right across, with hay beside it; the forks themselves are quiet', () => {
  for (const { id } of MAPS) {
    setTrack(id)
    const { ways, crates, traps } = course()
    for (const way of ways) {
      const row = crates.filter(([k]) => (k - way.kb + N) % N < 40)
      assert.equal(row.length, 4, id)
      assert.ok(traps.some((q) => q.kind === 'bales' && !q.way && (q.k - way.kb + N) % N < 130), `${id}: hay where they join`)
      assert.ok(!crates.some(([k]) => k > way.ka + 10 && k < way.kb - 10), `${id}: crates on the road in a fork`)
    }
  }
  setTrack('switchback')
})
test('a driver on a way passes an open shortcut by: it leaves the other road', () => {
  for (const { id } of MAPS) {
    setTrack(id)
    const w = newWorld({ guns: true }), me = w.cars[0], way = w.cut && w.ways.find((q) => w.cut.ka > q.ka + 40 && w.cut.ka < q.kb - 40)
    if (!way) continue
    w.race.count = 0
    let still = 0
    while (me.s.laps < 1 && w.t < 60) {
      w.gate = 5
      if (me.s.k > way.ka - 30 && me.s.k < way.ka) Object.assign(me.ai, { asked: way, way })
      stepWorld(w, racer(w, me, SKILL[0]), 'go', KART)
      w.ev.length = 0
      still = w.t > 2 && !me.spin && Math.hypot(me.s.vx, me.s.vy) < 60 ? still + DT : 0
      assert.ok(still < 1, `${id}: stood still at ${me.s.k}`)
    }
    assert.equal(me.s.laps, 1, id)
  }
  setTrack('switchback')
})
