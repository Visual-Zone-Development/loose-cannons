// What the ring round the car and the badge over it say.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BODY } from '../body.js'
import { BADGE, BADGES, badgeAt, barAt, drawBadge, drawRing, healthMark, ringOf } from '../gunmarks.js'
import { GUNS, giveGun } from '../guns.js'

globalThis.Path2D ??= class {}

const car = (more = {}) => {
  const c = { load: 0, spin: 0, still: 0 }
  giveGun(c)
  return Object.assign(c, more)
}
/** A canvas that only takes notes. */
function paper() {
  const did = []
  return new Proxy({ did }, {
    get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (t) => ({ width: t.length * 14 }) : (...a) => void did.push([k, ...a, o.strokeStyle])),
    set: (o, k, v) => ((o[k] = v), true)
  })
}

test('the ring has one piece for each shot, and fills back up while the gun reloads', () => {
  const c = car(), { shots, reload } = GUNS.twin
  assert.deepEqual([ringOf(c).size, ringOf(c).full], [shots, shots])
  c.gun.n = 2
  assert.equal(ringOf(c).full, 2)
  c.gun.n = 0
  const at = (load) => ringOf(Object.assign(c, { load })).full
  assert.equal(at(reload), 0)
  assert.equal(at(reload / 2), shots / 2)
  assert.ok(at(0.01) > shots - 0.1)
})
test('in a battle it is one ring, full again when the next shot is ready', () => {
  const c = car({ steady: true, gap: GUNS.battle.gap / 2 })
  assert.deepEqual([ringOf(c).size, ringOf(c).full], [1, 0.5])
})

test('a wrecked car, or one that has finished, has no ring', () => {
  assert.equal(ringOf(car({ spin: 1 })), null)
  assert.equal(ringOf({ gun: null }), null)
  const g = paper()
  drawRing(g, { gun: null }, { x: 0, y: 0, k: 40 })
  assert.equal(g.did.length, 0)
})

test('every badge says its words, with a symbol of its own', () => {
  for (const [kind, badge] of Object.entries(BADGES)) {
    const g = paper()
    drawBadge(g, badge, 0.5, { x: 600, y: 400, k: 45 }, { font: (px) => `${px}px x`, box: { x: 0, y: 0, w: 1280, h: 800 } })
    assert.ok(g.did.some(([what, said]) => what === 'fillText' && said === badge.text), kind)
  }
})

test('the badge jumps out, stays long enough to read, then drops into the ring', () => {
  assert.ok(badgeAt(0.14).size > 1.2)
  assert.equal(badgeAt(0.05, true).size, 1, 'no bounce for anyone who asked for calm')
  assert.deepEqual(badgeAt(1), { size: 1, dropped: 0 })
  assert.ok(badgeAt(BADGE.stay + BADGE.drop - 0.01).dropped > 0.9)
  assert.equal(badgeAt(BADGE.stay + BADGE.drop + 0.01), null)
})

test('the badge stays on the screen when the car is at its edge', () => {
  for (const [x, y] of [[5, 10], [1275, 10]]) {
    const g = paper()
    drawBadge(g, BADGES.leader, 1, { x, y, k: 45 }, { font: (px) => `${px}px x`, box: { x: 0, y: 0, w: 1280, h: 800 } })
    const [, left, top] = g.did.find(([what]) => what === 'translate'), half = ((BADGES.leader.text.length * 14 + 68) / 2) * 1.2
    assert.ok(left - half >= -0.01 && left + half <= 1280.01 && top >= 26, `${left}, ${top}`)
  }
})
test('your health shows above the ring, clear of it, all of the time', () => {
  const at = { x: 400, y: 300, k: 60 }, b = barAt(at)
  // The ring is 1.12 k round, seen at a slant, and its line is 0.29 k thick.
  assert.ok(b.y + b.h < at.y - (1.12 + 0.145) * 0.8 * at.k)
  const car = { health: BODY.health, spin: 0 }
  assert.equal(healthMark(car).left, 1)
  assert.equal(healthMark({ ...car, health: BODY.health / 2 }).left, 0.5)
  assert.notEqual(healthMark({ ...car, health: 10 }).colour, healthMark(car).colour)
  assert.equal(healthMark({ ...car, spin: 1 }), null)
})
