// Run with: node --test
// The hook: swinging round posts, pulling up to rivals, and not getting in the way of the driving.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, TRACKS, dirAt, near, noIn, setTrack } from '../sim.js'
import { side } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { HOOK, hookPosts, hookTarget } from '../hook.js'
import { makeTrack } from '../maker.js'
import { SKILL, racer } from '../race.js'

setTrack('switchback')
const HOLD = { ...noIn(), mx: 1, fire: true }
/** The player alone at full speed at track point k. */
function at(k, { rivals = 0, hook = true, speed = 620, off = 0 } = {}) {
  const w = newWorld({ hook, rivals }), me = w.cars[0], [x, y, h] = side(k, off)
  w.race.count = 0
  Object.assign(me.s, { x, y, h, vx: Math.cos(h) * speed, vy: Math.sin(h) * speed, k: (k + N) % N, aim: h, aiming: false })
  return { w, me }
}
function go(w, seconds, I) {
  const ev = []
  for (let i = 0; i < seconds / DT; i++) {
    stepWorld(w, typeof I === 'function' ? I() : I, 'go', KART)
    ev.push(...w.ev.splice(0))
  }
  return ev
}
const kinds = (ev, kind) => ev.filter((e) => e[0] === kind)

test('every race track has posts, off the road and spread out', () => {
  for (const id of ['switchback', ...[3, 40, 77, 1200].map(makeTrack)]) {
    setTrack(id)
    const posts = hookPosts()
    assert.ok(posts.length >= 3 && posts.length <= HOOK.posts.most, `${TRACKS[id].name}: ${posts.length}`)
    for (const q of posts) assert.ok(near(q.x, q.y)[1] > 110)
  }
  setTrack('switchback')
})
test('a post swings the car round the bend at full speed and slings it on', () => {
  const [post] = hookPosts(), { w, me } = at(post.k - 16), from = me.s.h
  const steer = () => ({ ...noIn(), mx: Math.cos(me.s.h), my: Math.sin(me.s.h), fire: !(me.hook?.swung > 1) })
  const ev = []
  while (w.t < 1.5 && !kinds(ev, 'unhook').length) ev.push(...go(w, DT, steer))
  const out = kinds(ev, 'unhook')[0]
  assert.equal(kinds(ev, 'hook').length, 1)
  assert.ok(out && out[2] >= 2, 'a boost for going a good way round')
  assert.ok(Math.abs(me.s.h - from) > 0.8)
  assert.ok(Math.hypot(me.s.vx, me.s.vy) > 560)
  assert.ok(near(me.s.x, me.s.y)[1] < 130, 'still on the road')
})
test('letting go at once gives nothing, and the hook then has to come back', () => {
  const [post] = hookPosts(), { w, me } = at(post.k - 16)
  go(w, 0.15, HOLD)
  assert.equal(kinds(go(w, DT * 2, noIn()), 'unhook')[0][2], 0)
  assert.equal(kinds(go(w, 1, () => ({ ...HOLD, fire: Math.floor(w.t * 20) % 2 > 0 })), 'hook').length, 0)
  assert.ok(me.hookWait > 0)
})
test('nobody hangs on for ever', () => {
  const [post] = hookPosts(), { w } = at(post.k - 16)
  assert.equal(kinds(go(w, HOOK.most + 0.3, HOLD), 'unhook').length, 1)
})
test('hooking a rival pulls you up to it and slings you past; it can tear loose with a boost', () => {
  const chase = (boost) => {
    const { w, me } = at(40, { rivals: 1 }), foe = w.cars[1], [x, y, h] = side(66, 0)
    Object.assign(foe.s, { x, y, h, vx: Math.cos(h) * 500, vy: Math.sin(h) * 500, k: 66 })
    assert.equal(hookTarget(w, me).car, foe)
    const ev = go(w, 0.2, HOLD)
    assert.equal(kinds(ev, 'hook')[0][2], foe)
    if (boost) foe.s.boost = 1
    return kinds(go(w, 1.6, HOLD), 'unhook')[0]
  }
  assert.ok(chase(false)[2] >= 1)
  assert.equal(chase(true)[2], 0)
})
test('without aiming the post of a bend comes before a car in front; aiming at the car picks the car', () => {
  const [post] = hookPosts(), { w, me } = at(post.k - 17, { rivals: 1 }), foe = w.cars[1], [x, y] = side(post.k - 4, 0)
  Object.assign(foe.s, { x, y })
  assert.equal(hookTarget(w, me).post, w.posts[0])
  Object.assign(me.s, { aiming: true, aim: Math.atan2(y - me.s.y, x - me.s.x) })
  assert.equal(hookTarget(w, me).car, foe)
})
test('the aim picks the target', () => {
  const [post] = hookPosts(), { w, me } = at(post.k - 16)
  assert.equal(hookTarget(w, me).post, w.posts[0])
  Object.assign(me.s, { aiming: true, aim: Math.atan2(me.s.y - post.y, me.s.x - post.x) })
  assert.equal(hookTarget(w, me), null)
})
test('without the hook the race is exactly as it was, and unused it changes nothing', () => {
  const drive = (hook) => {
    const { w, me } = at(20, { hook })
    go(w, 12, () => ({ ...racer(w, me, SKILL[0]), fire: false }))
    return [me.s.x, me.s.y, me.s.h, me.prog]
  }
  assert.deepEqual(drive(true), drive(false))
})
test('a well-timed hook is quicker over many tracks, but no replacement for drifting', () => {
  const race = (skill, how, always) => {
    const w = newWorld({ hook: true }), me = w.cars[0]
    Object.assign(w.race, { count: 0, laps: 2, twists: ['strips'] })
    while (!me.time && w.t < 90) {
      const I = racer(w, me, skill, how)
      if (always) I.fire = racer(w, me, skill, 'drift').fire
      stepWorld(w, I, 'go', KART)
      w.ev.length = 0
    }
    return me.time || 90
  }
  let plain = 0, hooked = 0, only = 0
  for (const n of [0, 1, 2, 3, 4, 40, 42, 44]) {
    setTrack(makeTrack(n))
    plain += race(SKILL[0], 'drift')
    hooked += race({ ...SKILL[0], eager: 1 }, 'drift')
    only += race({ ...SKILL[0], eager: 1 }, 'hold', true)
  }
  assert.ok(hooked < plain * 0.99, `${hooked} against ${plain}`)
  assert.ok(only > plain * 1.08, `${only} against ${plain}`)
  setTrack('switchback')
})
