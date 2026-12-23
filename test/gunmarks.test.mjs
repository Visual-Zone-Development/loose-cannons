// What the ring round the car and the badge over it say.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BADGE, COLOURS, badgeAt, drawBadge, drawRing, ringOf } from '../gunmarks.js'
import { GUNS, KINDS, UPGRADES, giveGun } from '../guns.js'

const car = (kind = 'blaster', more = {}) => {
  const c = { load: 0, quick: 0, spin: 0, still: 0 }
  giveGun(c, kind)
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

test('the ring has one piece for each shot of the gun, in that gun\'s colour', () => {
  for (const kind of ['blaster', 'scatter', 'rocket', 'bouncer']) {
    const ring = ringOf(car(kind))
    assert.deepEqual([ring.size, ring.full, ring.colour], [GUNS[kind].shots, GUNS[kind].shots, COLOURS[kind]], kind)
  }
  const c = car()
  c.gun.n = 2
  assert.equal(ringOf(c).full, 2)
  assert.equal(ringOf(car('blaster', { quick: 5 })).colour, COLOURS.quick)
})

test('the ring fills back up while the blaster reloads', () => {
  const c = car()
  c.gun.n = 0
  const at = (load) => ringOf(Object.assign(c, { load }))
  assert.equal(at(GUNS.blaster.reload).full, 0)
  assert.equal(at(GUNS.blaster.reload / 2).full, 3)
  assert.ok(at(0.01).full > 5.9 && at(0.01).loading)
})

test('a wrecked car, or one that has finished, has no ring', () => {
  assert.equal(ringOf(car('blaster', { spin: 1 })), null)
  assert.equal(ringOf({ gun: null }), null)
  const g = paper()
  drawRing(g, { gun: null }, { x: 0, y: 0, k: 40 })
  assert.equal(g.did.length, 0)
})

test('everything a crate can hold has a badge with its name and a colour no other has', () => {
  assert.equal(new Set(KINDS.map((k) => COLOURS[k])).size, KINDS.length)
  for (const kind of KINDS) {
    const g = paper()
    drawBadge(g, kind, 0.5, { x: 600, y: 400, k: 45 }, { font: (px) => `${px}px x`, box: { x: 0, y: 0, w: 1280, h: 800 } })
    assert.ok(g.did.some(([what, said]) => what === 'fillText' && said === UPGRADES[kind]), kind)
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
    drawBadge(g, 'quick', 1, { x, y, k: 45 }, { font: (px) => `${px}px x`, box: { x: 0, y: 0, w: 1280, h: 800 } })
    const [, left, top] = g.did.find(([what]) => what === 'translate'), half = ((UPGRADES.quick.length * 14 + 68) / 2) * 1.35
    assert.ok(left - half >= -0.01 && left + half <= 1280.01 && top >= 26, `${left}, ${top}`)
  }
})
