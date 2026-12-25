// Run with: node --test
// Guns in a race: always one to hand, soon empty, many hits to a wreck, and a road full of things to shoot.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, LIMIT, N, TRACKS, at, near, noIn, setTrack, targets } from '../sim.js'
import { along, course, inCut, side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { healthOf } from '../parts.js'
import { GUNS, giveGun, harm } from '../guns.js'
import { goodTrack } from '../maker.js'
import { SKILL, racer } from '../race.js'

setTrack('switchback')
const MADE = [0, 14, 28, 42, 56, 70, 84, 98]
function world(rivals = 0, guns = true) {
  const w = newWorld({ guns, rivals }), [me] = w.cars
  w.race.count = 0
  for (const c of w.cars.slice(1)) c.ai.rest = 999
  return { w, me, foe: w.cars[1] }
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
  Object.assign(car.s, { x, y, h, vx: Math.cos(h) * speed, vy: Math.sin(h) * speed, k, yaw: 0 })
}
const firing = (h) => ({ ...noIn(), ax: Math.cos(h), ay: Math.sin(h), fire: true })

test('every car always has its blaster: six shots, a reload by itself, and six more', () => {
  const { w, me, foe } = world(1)
  const ev = go(w, 1.5, firing(0))
  assert.equal(foe.gun.kind, 'blaster')
  assert.equal(kinds(ev, 'shot').filter((e) => e[1] === me).length, GUNS.blaster.shots)
  assert.ok(me.gun && me.load > 0)
  assert.equal(kinds(go(w, GUNS.blaster.reload, firing(0)), 'loaded').length, 1)
  assert.ok(kinds(go(w, 1, firing(0)), 'shot').length >= 3)
})
test('a half-used clip fills when left alone, and holding the trigger never beats the reload', () => {
  const { w, me } = world()
  go(w, 0.45, firing(0))
  assert.ok(me.gun.n < GUNS.blaster.shots && me.gun.n > 0)
  go(w, GUNS.blaster.idle + 0.1)
  assert.equal(me.gun.n, GUNS.blaster.shots)
  const cycle = (GUNS.blaster.shots - 1) * GUNS.blaster.gap + GUNS.blaster.reload
  assert.ok(kinds(go(w, cycle * 3 - 0.1, firing(0)), 'shot').length <= GUNS.blaster.shots * 3 + 1)
})
test('a gun that was bought is kept all race, and reloads by itself like the blaster', () => {
  for (const kind of ['scatter', 'rocket', 'long', 'mines']) {
    const { w, me } = world()
    me.parts = { gun: kind }
    const X = GUNS[kind], ev = go(w, X.shots * X.gap + X.reload + 0.3, firing(0)), mine = kinds(ev, 'shot')
    assert.ok(mine.length > X.shots && mine.every((e) => e[2] === kind), kind)
    assert.equal(kinds(ev, 'loaded').length, 1, kind)
  }
})
test('a hit costs health and nothing else; it takes many to wreck a car, which then comes back whole', () => {
  const { w, foe, me } = world(1)
  put(foe, 200, 0, 500)
  const speed = Math.hypot(foe.s.vx, foe.s.vy)
  harm(w, foe, GUNS.blaster.harm, me)
  assert.equal(Math.hypot(foe.s.vx, foe.s.vy), speed)
  assert.equal(foe.spin, 0)
  let hits = 1
  while (!(foe.spin > 0)) {
    harm(w, foe, GUNS.blaster.harm, me)
    hits++
  }
  assert.ok(hits >= 10)
  const wrecks = kinds(w.ev, 'out').length
  assert.equal(wrecks, 1)
  go(w, GUNS.wreck + 0.1)
  assert.equal(foe.health, healthOf())
  assert.ok(foe.safe > 1)
  assert.equal(harm(w, foe, 50, me), false)
})
test('pointing at a car that drives along with you hits it, with every gun', () => {
  for (const kind of ['blaster', 'scatter', 'rocket', 'burst', 'boomerang']) {
    const { w, me, foe } = world(1)
      let i = 0
    const hold = () => {
      const x = 700 + i++ * 500 * DT
      Object.assign(me.s, { x, y: 2760, vx: 500, vy: 0, h: 0 })
      Object.assign(foe.s, { x: x + 190, y: 2700, vx: 500, vy: 0, h: 0 })
      if (i === 1) giveGun(me, kind)
    }
    go(w, 1.1, firing(Math.atan2(-60, 190)), hold)
    assert.ok(foe.health < healthOf(), kind)
  }
})

test('the gate takes three hits, or one rocket, and then opens the shortcut', () => {
  for (const [kind, hits] of [['blaster', 3], ['rocket', 1]]) {
    const { w, me } = world(), q = w.traps.find((t) => t.kind === 'gate')
    put(me, (q.k + 300) % N)
    let shots = 0
    while (!(w.gate > 0) && shots < 9) {
      shots++
      w.shots.push({ kind, by: me, x: q.x, y: q.y, vx: 0, vy: 0, t: 0.5, life: 0.5 })
      const ev = go(w, DT)
      if (shots < hits) assert.equal(kinds(ev, 'dent')[0][4], hits - shots)
    }
    assert.equal(shots, hits, kind)
  }
})
test('made tracks fork twice, and most have a shortcut that saves real time', () => {
  let some = 0, forks = 0
  for (const n of MADE) {
    setTrack(goodTrack(n))
    const { cut, traps, ways } = course()
    forks += ways.length
    assert.ok(traps.every((q) => q.kind === 'gate'))
    assert.equal(targets.length, 0)
    if (!cut) continue
    some++
    assert.ok((cut.kb - cut.ka) * 10.6 - cut.long > 400)
    for (const { pts } of ways) for (const [x, y] of pts) assert.ok(!inCut(cut, x, y, 60))
  }
  assert.ok(some >= 4, `${some} of ${MADE.length}`)
  assert.equal(forks, MADE.length * 2, 'two forks a track')
  setTrack('switchback')
})
test('an open shortcut can be driven and the lap still counts; shut, it is a wall', () => {
  let driven = 0
  for (const n of MADE) {
    setTrack(goodTrack(n))
    for (const open of [true, false]) {
      const { w, me } = world(), { cut } = w
      if (!cut) continue
      let through = false
      w.traps = []
      w.race.twists = ['strips']
      w.ways = []
      while (me.s.laps < 1 && w.t < 45) {
        w.gate = open ? 3 : 0
        const I = racer(w, me, SKILL[0]), ahead = (cut.ka - me.s.k + N) % N
        if (open && ahead < 27) me.ai.cut = true
        if (!open && ahead < 8) {
          const [x, y] = [cut.x + cut.ux * 300, cut.y + cut.uy * 300], a = Math.atan2(y - me.s.y, x - me.s.x)
          if (w.t < 40) Object.assign(I, { mx: Math.cos(a), my: Math.sin(a), drift: false })
        }
        stepWorld(w, I, 'go', KART)
        w.ev.length = 0
        const [t, off] = along(cut, me.s.x, me.s.y)
        if (near(me.s.x, me.s.y)[1] > LIMIT + 10 && t > 0 && t < cut.long) {
          through = true
          assert.ok(Math.abs(off) < 115)
        }
      }
      if (open && through) driven++
      if (!open) assert.equal(through, false, `${n} shut`)
      else assert.equal(me.s.laps, 1, `${n}: the lap did not count`)
    }
  }
  // A driver may miss the turning now and then, but then drives on.
  assert.ok(driven >= 3, `${driven} got through`)
  setTrack('switchback')
})
test('races with guns finish, rivals shoot and hit, and nobody is wrecked over and over', () => {
  const seen = new Set()
  let wrecks = 0
  for (const n of MADE.slice(0, 4)) {
    setTrack(goodTrack(n))
    const w = newWorld({ guns: true, rivals: 3, seed: n }), me = w.cars[0]
    while (!me.time && w.t < 150) {
      stepWorld(w, racer(w, me), 'go', KART)
      for (const e of w.ev.splice(0)) {
        seen.add(e[0])
        if (e[0] === 'out' && e[1] === me) wrecks++
      }
    }
    assert.ok(me.time > 0, `${n} never finished`)
  }
  for (const kind of ['credit', 'shot', 'hurt']) assert.ok(seen.has(kind), kind)
  assert.ok(wrecks <= 9, `${wrecks} wrecks in four races`)
  setTrack('switchback')
})
test('without guns the race is as it was: nothing to pick up or shoot', () => {
  const { w } = world(3, false)
  assert.ok(!w.traps.length && !w.pickups.length)
  const ev = go(w, 20)
  assert.ok(!['credit', 'shot', 'hurt', 'trap', 'perk', 'hit'].some((k) => kinds(ev, k).length))
  assert.ok(TRACKS.switchback.race && at(0))
})
