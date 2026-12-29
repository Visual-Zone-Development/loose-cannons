import test from 'node:test'
import assert from 'node:assert/strict'
import { dressedCar, createGarage } from '../carparts.js'
import { GUN_IDS } from '../parts.js'
import { GUNS } from '../guns.js'
import { SCENERY } from '../models.js'

const equipped = model => {
  const active = model.gun.children.filter(c => c.isMesh && c.visible)
  assert.equal(active.length,1)
  return active[0]
}

test('eight distinct guns keep their identity through upgrades, recoil and re-equipping', () => {
  const model = dressedCar(0), car = { parts: {} }, first = new Map()
  assert.equal(GUN_IDS.length,8)
  for (const kind of GUN_IDS) {
    assert.ok(GUNS[kind])
    car.gun = {kind}
    for (let power = 1; power <= 3; power++) {
      car.parts = {gun:kind,power,twin:1,last:1}
      model.dress.wear(car)
      const gun = equipped(model)
      if (power === 1) first.set(kind,gun)
      assert.equal(gun.name,kind)
      model.dress.animate(1,0,0)
      assert.notEqual(gun.position.x,0)
      model.dress.animate(0,1,0)
      assert.ok(gun.rotation.z > 0)
      model.dress.animate(0,0,0)
      assert.ok(gun.position.x === 0)
      assert.equal(gun.rotation.z,0)
    }
  }
  assert.equal(new Set(Array.from(first.values(),g=>g.geometry.attributes.position.array.join(','))).size,8)
  for (const [kind,mesh] of first) {
    model.dress.wear({parts:{gun:kind}})
    assert.equal(equipped(model),mesh)
  }
})

test('cars, garage and roadside models have finite geometry and transforms', () => {
  for (let i = 0; i < 4; i++) {
    const model = dressedCar(i)
    model.dress.wear({parts:{gun:'rocket',sling:1,nitro:1}})
    model.group.updateMatrixWorld()
    model.group.traverse(m => {
      assert.ok(m.matrixWorld.elements.every(Number.isFinite))
      if (!m.isMesh) return
      const {position,normal,color} = m.geometry.attributes
      assert.equal(position.count,normal.count)
      assert.equal(position.count,color.count)
      for (const attr of [position,normal,color]) assert.ok(attr.array.every(Number.isFinite))
    })
  }
  for (const tree of [SCENERY.palm(), SCENERY.pine('pinewood')]) assert.ok(tree.position.every(Number.isFinite))
  const garage = createGarage()
  garage.show({gun:'long'},'gun')
  assert.equal(garage.step(.016,1.6,true),true)
  assert.equal(garage.step(.016,1.6,true),false)
})
