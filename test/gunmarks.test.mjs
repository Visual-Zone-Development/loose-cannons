// What the ring round the car and the badge over it say.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { healthOf } from '../parts.js'
import { BADGE, BADGES, COLOURS, badgeAt, drawBadge, drawRing, drawWind, barAt, growthAt, healthMark, ringOf } from '../gunmarks.js'
import { AMMO, GUNS, giveGun } from '../guns.js'

globalThis.Path2D ??= class {}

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
  for (const kind of ['blaster', 'long', 'scatter', 'rocket', 'mines', 'boomerang', 'burst', 'charge']) {
    const ring = ringOf(car(kind))
    assert.deepEqual([ring.size, ring.full, ring.colour], [GUNS[kind].shots, GUNS[kind].shots, COLOURS[kind]], kind)
  }
  const c = car()
  c.gun.n = 2
  assert.equal(ringOf(c).full, 2)
  for (const ammo in AMMO) assert.equal(ringOf(car('blaster', { parts: { ammo } })).colour, COLOURS[ammo], ammo)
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
test('the wind arrow shows beside the car only from the warning on, pointing the way it blows', () => {
  let drawn = 0, turned = null
  const g = new Proxy({}, { get: (_, k) => (k === 'fill' ? () => drawn++ : k === 'rotate' ? (a) => (turned = a) : () => {}), set: () => true })
  const at = { x: 100, y: 100, k: 50 }
  drawWind(g, { warn: 0, gust: 0, wind: 0, amt: 1 }, 0, at)
  drawWind(g, { warn: 0.5, gust: 0, wind: 0, amt: 0.1 }, 0, at)
  assert.equal(drawn, 0)
  drawWind(g, { warn: 0.5, gust: 0, wind: Math.PI, amt: 1 }, 0, at)
  assert.equal(drawn, 1)
  assert.ok(Math.abs(Math.abs(turned) - Math.PI) < 1e-6)
})
test('your health shows above the ring, clear of it, all of the time, and a burning car says so', () => {
  const at = { x: 400, y: 300, k: 60 }, b = barAt(at)
  // The ring is 1.12 k round, seen at a slant, and its line is 0.29 k thick.
  assert.ok(b.y + b.h < at.y - (1.12 + 0.145) * 0.8 * at.k)
  // The weapon's bar lies over it, and doesn't touch it.
  const g = growthAt(at)
  assert.ok(g.y + g.h < b.y && g.h > 4)
  const car = { health: healthOf(), spin: 0, burn: 0, parts: {} }
  assert.equal(healthMark(car).left, 1)
  assert.equal(healthMark({ ...car, health: healthOf() / 2 }).left, 0.5)
  const calm = healthMark({ ...car, health: 60 }), hot = healthMark({ ...car, health: 60, burn: 1 })
  assert.ok(!calm.burning && hot.burning && hot.colour !== calm.colour)
  assert.equal(healthMark({ ...car, spin: 1 }), null)
})
