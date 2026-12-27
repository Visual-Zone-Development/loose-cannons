// Run with: node --test test/body.test.mjs
// What every car has built in, and that every car looks the same but for its paint.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inStorm } from '../body.js'
import { createCar } from '../models.js'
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
