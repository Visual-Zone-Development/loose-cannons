// Run with: node --test test/battle.test.mjs
// Battles: who has the crown and how it changes hands, the walls and the river, and that every arena works by day and night under every sky.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { DT, KART, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { ARENAS, JUMP, arenaOf, chart, clear, room, wallsOf, wet } from '../arenas.js'
import { BATTLE, arm, battler, heatOf } from '../battle.js'
import { GUNS, harm } from '../guns.js'
import { ringOf } from '../gunmarks.js'
import { GUN_IDS, healthOf } from '../parts.js'
import { MAPS } from '../tracks.js'
import { standings } from '../race.js'
import { SKIES, battlePictures, mendedBattle, nextPictures, pictureOf, surpriseBattle, weatherOf } from '../single.js'

const world = (id = 'ring', more = {}) => {
  setTrack(id)
  return newWorld({ guns: true, rivals: 3, storm: false, seed: 77773, ...more })
}
/** Past the lights, with everyone parked in corners of their own. */
function ready(id, more) {
  const w = world(id, more), A = w.arena
  w.race.count = 0
  w.cars.forEach((c, i) => put(c, A.cx + [-1, 1, 1, -1][i] * 700, A.cy + [-1, -1, 1, 1][i] * 640))
  return w
}
const put = (c, x, y, vx = 0, vy = 0) => Object.assign(c.s, { x, y, px: x, py: y, vx, vy, h: Math.atan2(vy, vx) })
const go = (w, seconds, each = () => {}, I = noIn()) => {
  const ev = []
  for (let i = 0; i < seconds / DT; i++) {
    stepWorld(w, I, 'go', KART)
    ev.push(...w.ev.splice(0))
    each()
  }
  return ev
}
const hand = (w, car) => Object.assign(w.crown, { by: car, t: 1 })
const kinds = (ev) => ev.map((e) => e[0])

test('the crown goes to whoever reaches it, and is worth a point a second', () => {
  const w = ready(), me = w.cars[0]
  put(me, ...w.arena.crown)
  assert.ok(go(w, DT).some((e) => e[0] === 'crown' && e[1] === me))
  assert.equal(w.crown.by, me)
  me.safe = 99
  go(w, 5)
  assert.ok(Math.abs(me.points - 5) < 0.1, `${me.points}`)
  assert.ok(Math.abs(me.kept - 5) < 0.1)
})
test('wreck the carrier and the crown is yours; a hit that wrecks nobody takes nothing', () => {
  const w = ready(), [me, blue] = w.cars
  hand(w, blue)
  harm(w, blue, 30, me)
  assert.equal(w.crown.by, blue)
  harm(w, blue, 500, me)
  assert.equal(w.crown.by, me)
  assert.equal(me.wrecked, 1)
  assert.ok(w.ev.some((e) => e[0] === 'crown' && e[1] === me && e[2] === blue))
})
test('a carrier that wrecks itself gives the crown to whoever hit it a moment ago, or back to where it began', () => {
  const w = ready(), [me, blue] = w.cars
  hand(w, blue)
  harm(w, blue, 30, me)
  harm(w, blue, 500, null, true)
  assert.equal(w.crown.by, me)
  w.t += BATTLE.owed + 1
  me.hurtAt = -9
  harm(w, me, 500, null, true)
  assert.equal(w.crown.by, null)
  assert.deepEqual([w.crown.x, w.crown.y], w.arena.crown)
  assert.ok(w.ev.some((e) => e[0] === 'home'))
})
test('a wrecked car is back within seconds, whole and well away from the crown', () => {
  const w = ready(), [me, blue] = w.cars
  hand(w, me)
  put(blue, me.s.x + 150, me.s.y)
  harm(w, blue, 500, me)
  for (let i = 0; i < (GUNS.wreck + 1) / DT && blue.spin > 0; i++) go(w, DT, () => w.cars.forEach((c) => c !== blue && (c.safe = 1)))
  assert.equal(blue.spin, 0)
  assert.ok(blue.health > 60)
  assert.ok(Math.hypot(blue.s.x - me.s.x, blue.s.y - me.s.y) > BATTLE.away * 0.95)
})
test('the longer someone keeps the crown, the harder the others come for it, and never the other way round', () => {
  const w = ready(), [me, blue] = w.cars, at = (now) => ((me.now = now), heatOf(w, blue))
  assert.equal(at(30), 0, 'nobody has it')
  hand(w, me)
  assert.deepEqual([0, BATTLE.heat[0], BATTLE.heat[1], 59].map(at), [0, 0, 1, 1])
  assert.ok(at(15) > 0 && at(15) < at(20))
  assert.equal(heatOf(w, me), 0)
})
test('no gun runs out or stops to reload in a battle, and each wrecks a car in a few hits', () => {
  for (const kind of GUN_IDS) {
    const w = ready(), [me] = w.cars, X = GUNS[kind], ev = [], twin = kind === 'blaster' ? 2 : 1
    w.lying = []
    arm(me, twin > 1 ? undefined : kind)
    // A charge has to be let go of; the others fire for as long as the trigger is held.
    for (let i = 0; i < 12 / DT; i++) ev.push(...go(w, DT, () => {}, { ...noIn(), ax: 1, ay: 0, fire: kind !== 'charge' || !(me.charge >= 1) }))
    const shots = ev.filter((e) => e[0] === 'shot' && e[1] === me).length / (X.quick?.[0] ?? 1)
    assert.ok(shots >= Math.floor(12 / (X.battle[0] + (X.time ?? 0) + 0.05)) - 1, `${kind}: ${shots} shots`)
    assert.ok(!kinds(ev).includes('empty') && !kinds(ev).includes('loaded'), kind)
    assert.equal(ringOf(me).size, 1)
    const hits = healthOf() / (X.harm * X.battle[1] * (X.spray?.[0] ?? X.quick?.[0] ?? twin))
    assert.ok(hits > 1 && hits <= 5.5, `${kind}: ${hits.toFixed(1)} hits to a wreck`)
  }
})
test('weapons do not grow in a battle, and are the same as ever in a race', () => {
  const w = ready(), [me, blue] = w.cars
  for (let i = 0; i < 5; i++) {
    blue.health = 120
    harm(w, blue, 100, me)
  }
  assert.equal(me.parts.power ?? 1, 1)
  setTrack(MAPS[0].id)
  assert.ok(newWorld({ guns: true, rivals: 3 }).cars.every((c) => !c.steady))
})
test('the river takes the crown back to where it began, and the car is out of it soon', () => {
  const w = ready('river'), [me] = w.cars, [x, y] = w.arena.water[0]
  hand(w, me)
  put(me, x, y)
  assert.ok(kinds(go(w, DT)).includes('sunk'))
  assert.equal(w.crown.by, null)
  go(w, BATTLE.sunk + 0.5)
  assert.equal(me.spin, 0)
  assert.ok(!wet(w.arena, me.s.x, me.s.y))
})
test('the jumps carry a quick car over the river and drop a slow one in it', () => {
  for (const [v, over] of [[JUMP.fast + 60, true], [JUMP.fast * 0.6, false]]) {
    const w = ready('river'), [me] = w.cars, [x, y] = w.arena.jumps[0]
    put(me, x - JUMP.from - 60, y, v, 0)
    const ev = kinds(go(w, 1.4, () => {}, { ...noIn(), mx: over ? 1 : 0.4 }))
    assert.equal(ev.includes('jump'), over, `${v}`)
    assert.equal(ev.includes('sunk'), !over, `${v}`)
  }
})
test('carrying the crown changes nothing about a car', () => {
  const run = (crowned) => {
    const w = ready('ring', { rivals: 0 }), [me] = w.cars
    if (crowned) hand(w, me)
    else Object.assign(w.crown, { x: -9999, y: -9999 })
    put(me, w.arena.cx - 300, w.arena.cy - 700)
    go(w, 3, () => {}, { ...noIn(), mx: 1, my: 0.2, drift: true })
    return [me.s.x, me.s.y, me.s.vx, me.s.vy, me.health]
  }
  assert.deepEqual(run(true), run(false))
})
test('the first to the points wins, and everyone is placed by theirs', () => {
  const w = ready(), points = [12, BATTLE.win - 0.02, 40, 3]
  w.cars.forEach((c, i) => (c.points = points[i]))
  hand(w, w.cars[1])
  const ev = go(w, 0.1)
  assert.equal(w.over, w.cars[1])
  assert.deepEqual(standings(w).map((c) => c.id), [1, 2, 0, 3])
  assert.deepEqual(ev.filter((e) => e[0] === 'finish').map((e) => [e[1].id, e[2]]), [[1, 1], [2, 2], [0, 3], [3, 4]])
  go(w, 1)
  assert.equal(w.cars[1].points, BATTLE.win)
})
test('walls stop cars and shots, and a rival behind one is not shot at', () => {
  const w = ready(), A = w.arena, [me, blue] = w.cars
  // Both sides of the wall above the middle.
  put(me, A.cx, A.cy - 620)
  put(blue, A.cx, A.cy - 470)
  assert.ok(!clear(A, me.s.x, me.s.y, blue.s.x, blue.s.y))
  const full = blue.health
  go(w, 2, () => (blue.safe = 0, put(me, A.cx, A.cy - 620), put(blue, A.cx, A.cy - 470)), { ...noIn(), ax: 0, ay: 1, fire: true })
  assert.equal(blue.health, full)
  assert.ok(w.shots.every((b) => b.by !== me || b.y < A.cy - 510))
  put(me, A.cx, A.cy - 700)
  go(w, 1.5, () => assert.ok(room(A, me.s.x, me.s.y) > 10), { ...noIn(), my: 1 })
})
test('in the open every arena can be driven from end to end, whichever way, and starts fair', () => {
  for (const A of ARENAS) {
    const map = chart(A), d = map.field(...A.crown)
    assert.ok(map.open.length > 100 && map.open.every((i) => d[i] < 1e8), A.id)
    assert.equal(wallsOf(A).length, 1 + A.blocks.length)
    const w = world(A.id), far = w.cars.map((c) => Math.hypot(c.s.x - A.crown[0], c.s.y - A.crown[1]))
    assert.ok(Math.max(...far) < Math.min(...far) * 1.15, `${A.id}: ${far}`)
    assert.ok(w.cars.every((c) => room(A, c.s.x, c.s.y) > 100 && w.race.strips.every((q) => Math.hypot(q.x - c.s.x, q.y - c.s.y) > 80)), A.id)
  }
})
for (const { id } of ARENAS) test(`${id}: a battle ends by day and night under every sky, with the crown going round and nobody lost`, () => {
  for (const [i, { id: sky }] of SKIES.entries()) for (const hour of ['day', 'night']) {
    const { weather, event } = weatherOf({ hour, sky }), w = world(id, { storm: weather ?? false, event, hour, seed: 11 + i * 7919 }), name = `${id} ${hour} ${sky}`
    let taken = 0, lost = 0, n = 0
    while (!w.over && w.t < 360) {
      stepWorld(w, null, 'go', KART)
      for (const e of w.ev.splice(0)) if (e[0] === 'crown') taken++
      if (n++ % 30 === 0) for (const c of w.cars) if (!Number.isFinite(c.s.x + c.s.y) || (!(c.spin > 0) && room(w.arena, c.s.x, c.s.y) < 10)) lost++
    }
    assert.ok(w.over, `${name}: not over after ${w.t | 0} s`)
    assert.ok(taken >= 3, `${name}: taken ${taken} times`)
    assert.equal(lost, 0, name)
  }
})
test('a storm builds up as someone nears the win', () => {
  const w = ready('ring', { storm: 'rain' }), at = (points) => {
    w.cars[0].points = points
    go(w, 0.2)
    return w.storm.amt
  }
  const amts = [0, 20, 40, 58].map(at)
  assert.equal(amts[0], 0)
  assert.ok(amts[1] < amts[2] && amts[2] < amts[3] && amts[3] > 0.9, `${amts}`)
})
test('no laps in a battle, and the player drives as in a race', () => {
  const w = world(), ev = go(w, 20, () => {}, null)
  assert.ok(!kinds(ev).includes('lap'))
  assert.ok(Object.keys(battler(w, w.cars[0])).every((k) => k in noIn() || ['extra', 'far'].includes(k)))
})
test('everyone starts with twin blasters, and finds other weapons lying in the arena, each a different one', () => {
  for (const A of ARENAS) {
    const w = world(A.id, { parts: [{ gun: 'rocket', nitro: 1 }, {}, {}, {}] })
    for (const c of w.cars) assert.deepEqual(c.parts, { gun: 'blaster', twin: 1 })
    assert.equal(w.lying.length, A.guns.length)
    assert.equal(new Set(w.lying.map((q) => q.kind)).size, w.lying.length)
    assert.ok(w.lying.every((q) => q.kind !== 'blaster' && room(A, q.x, q.y) > 90 && !wet(A, q.x, q.y, -60)), A.id)
  }
})
test('a weapon is picked up by driving over it, stays until you are wrecked, and another lies there after a while', () => {
  const w = ready(), [me, blue] = w.cars, q = w.lying[0], { kind } = q
  put(me, q.x, q.y)
  assert.ok(go(w, 2 * DT).some((e) => e[0] === 'armed' && e[1] === me && e[2] === kind))
  assert.deepEqual(me.parts, { gun: kind })
  assert.equal(me.gun.kind, kind)
  assert.ok(q.wait > 0 && q.kind !== kind)
  put(me, w.arena.cx - 700, w.arena.cy - 640)
  go(w, 1)
  assert.equal(me.parts.gun, kind)
  harm(w, me, 500, blue)
  assert.deepEqual(me.parts, { gun: 'blaster', twin: 1 })
  w.lying.forEach((o) => o !== q && (o.wait = 99))
  go(w, BATTLE.again)
  assert.ok(q.wait <= 0)
})
test('a battle keeps its arena, hour and sky, and a surprise is always another arena and sky', () => {
  const q = { map: 'river', hour: 'night', sky: 'ufo' }
  assert.deepEqual(mendedBattle(q), q)
  for (const old of [{ map: 'gone', hour: 'noon', sky: 'frogs' }, { map: 'both', hour: 'day', sky: 'dry' }, null]) assert.deepEqual(mendedBattle(old), { map: ARENAS[0].id, hour: 'day', sky: 'dry' })
  for (let i = 1; i < 50; i++) {
    const s = surpriseBattle(q, () => (i * 0.0197) % 1)
    assert.deepEqual(mendedBattle(s), s)
    assert.ok(s.sky !== q.sky && s.map !== q.map)
  }
})
test('every arena has its pictures, and no map shares its name', () => {
  assert.equal(battlePictures().length, ARENAS.length * 2 * SKIES.length)
  for (const name of battlePictures()) assert.ok(existsSync(new URL(`../pictures/${name}.webp`, import.meta.url)), `${name}: run test/take-pictures.cjs with skies:<arena>`)
  assert.ok(MAPS.every((q) => !arenaOf(q.id)))
  const q = { map: 'ring', hour: 'day', sky: 'dry' }
  assert.ok(nextPictures(q).includes(pictureOf({ ...q, map: 'river' })))
})
