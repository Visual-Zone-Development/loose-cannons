// Run with: node --test test/body.test.mjs
// Shared handling, distinct bodywork and the twin blaster on each car.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inStorm } from '../body.js'
import { createCar } from '../models.js'
import { GUNS } from '../guns.js'
import { KART } from '../sim.js'

test('every car makes up for a little of what a storm costs, and nothing in the dry', () => {
  assert.equal(inStorm(KART, KART), KART)
  const wet = { ...KART, grip: KART.grip * 0.4, top: KART.top * 0.8, feel: { ...KART.feel, carry: 0.5 } }, C = inStorm(KART, wet)
  assert.ok(C.grip > wet.grip && C.grip < KART.grip * 0.5)
  assert.ok(C.top > wet.top && C.top < KART.top)
})
test('a car shows its body whether or not the gun is out, and only the gun turns with the aim', () => {
  for (let n = 0; n < 4; n++) {
    const car = createCar(n), within = (m, up) => { for (; m; m = m.parent) if (m === up) return true; return false }
    assert.ok(within(car.body, car.group) && !within(car.body, car.gun))
    assert.equal(car.gun.parent, car.top)
    car.gun.visible = false
    for (let m = car.body; m; m = m.parent) assert.ok(m.visible)
  }
})

test('each casting has valid geometry and two muzzles aligned with the shots', () => {
  for (let n = 0; n < 4; n++) {
    const car = createCar(n)
    assert.equal(car.cannons.parent, car.gun)
    assert.equal(car.flash.parent, car.gun)
    assert.equal(car.flash.visible, false)
    assert.equal(car.chips.visible, false)
    car.group.traverse((m) => {
      if (!m.isMesh) return
      const { position, normal, color } = m.geometry.attributes
      assert.ok(position.count > 0)
      for (const attr of [position, normal, color].filter(Boolean)) {
        assert.equal(attr.count, position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
    })
    const { position } = car.flash.geometry.attributes
    const tips = new Set()
    car.group.updateMatrixWorld()
    const tip = car.flash.position.clone()
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) > 60) tips.add(tip.fromBufferAttribute(position, i).applyMatrix4(car.flash.matrixWorld).z)
    }
    assert.equal(tips.size, 2)
    for (const side of [-1, 1]) assert.ok([...tips].some(z => Math.abs(z - side * GUNS.twin.apart) < 1e-5))
  }
})
