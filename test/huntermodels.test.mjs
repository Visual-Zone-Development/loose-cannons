import { test } from 'node:test'
import assert from 'node:assert/strict'
import { THREE } from '../models.js'
import { createHunter, createRound } from '../huntermodels.js'
import { createPursuitView } from '../pursuitview.js'
import { FLEET } from '../pursuit.js'

test('every pursuit vehicle and round has complete geometry and enamel paint', () => {
  for (const kind of Object.keys(FLEET)) {
    for (const group of [createHunter(kind).model, createRound(kind)]) {
      let enamel = false
      group.traverse(m => {
        if (!m.isMesh) return
        const { position, normal, color } = m.geometry.attributes
        assert.ok(position.count > 0, kind)
        for (const attr of [position, normal, color]) {
          assert.equal(attr.count, position.count, kind)
          assert.ok(attr.array.every(Number.isFinite), kind)
        }
        if (m.material.userData.kind === 'enamel') enamel = true
      })
      assert.ok(enamel, kind)
    }
  }
})

test('only the firing cannon recoils and only the damaged hunter flashes', () => {
  const moving = new THREE.Group()
  const pool = (scene, make) => {
    const objects = []
    return (count, place) => {
      for (let i = 0; i < count; i++) {
        if (!objects[i]) scene.add(objects[i] = make())
        place(objects[i], i)
      }
    }
  }
  const draw = createPursuitView(moving, pool, () => false)
  const foes = [0, 1].map(slot => ({ kind: 'buggy', slot, x: slot * 100, y: 0, h: 0, age: 0,
    wait: 1.75 + slot * .95, hp: 48, hit: 0 }))
  const world = { hunt: { target: 0, foes, fire: [] }, cars: [{ s: {} }] }
  draw(world, false)
  const [a, b] = moving.children.map(g => g.userData)
  const rest = a.gun.position.x
  assert.equal(b.gun.position.x, rest)
  foes[0].hit = .1
  world.hunt.fire.push({ ...foes[1], age: .04 })
  draw(world, false)
  assert.ok(a.enamel.emissive.r > 0)
  assert.equal(b.enamel.emissive.r, 0)
  assert.equal(a.gun.position.x, rest)
  assert.ok(b.gun.position.x > rest)
  draw(world, true)
  assert.equal(a.enamel.emissive.r, 0)
  assert.equal(b.gun.position.x, rest)
})
