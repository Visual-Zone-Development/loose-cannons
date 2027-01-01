// Run with: node --test test/view.test.mjs
// What is in the picture: every car, its twin blasters and its shots, in a race and a battle, under every sky.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Enough of a browser for the painted textures.
const pen = () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-1) * a.at(-2) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => pen()), set: (o, k, v) => ((o[k] = v), true) })
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: pen }), fonts: { add() {} } }

const { DT, KART, noIn, setTrack } = await import('../sim.js')
const { newWorld, stepWorld } = await import('../combat.js')
const { createView, onTrack } = await import('../view.js')
const { U } = await import('../land.js')
const { GUNS } = await import('../guns.js')
const { PITCH } = await import('../scene.js')

/** Draws a world and gives back what the camera was shown. */
function shown(world) {
  let scene
  const renderer = new Proxy({ shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 }, render: (s) => (scene = s) }, { get: (o, k) => o[k] ?? (() => {}) })
  const view = createView({}, { renderer })
  view.draw(1280, 800, { x: 0, y: 0, w: 1280, h: 800 }, world.cars[0].s, DT, 1, { world })
  const seen = []
  scene.traverseVisible((m) => seen.push(m))
  return seen
}
const named = (seen, name) => seen.filter((m) => m.name === name)

for (const [what, map, more] of [
  ['a race', 'picnic', {}],
  ['a race in the rain', 'palm', { storm: 'rain' }],
  ['a race in the fog', 'timber', { storm: 'fog' }],
  ['a race in a blizzard', 'pinewood', { storm: 'snow' }],
  ['a race at night', 'lantern', { hour: 'night' }],
  ['a battle', 'ring', {}]
]) test(`every car and its twin blasters are in the picture from the start line on in ${what}`, () => {
  setTrack(map)
  const w = newWorld({ guns: true, rivals: 3, storm: false, seed: 5, ...more })
  // Cars far off the screen are left out, and a battle starts in the corners.
  if (w.arena) w.cars.forEach((c, i) => { c.s.x = c.s.px = w.arena.cx + i * 90; c.s.y = c.s.py = w.arena.cy + 300 })
  const cars = named(shown(w), 'car')
  assert.equal(cars.length, 4)
  for (const c of w.cars) assert.ok(cars.some((g) => Math.hypot(g.position.x - c.s.x, g.position.z - c.s.y) < 1), `car ${c.id} is not where it should be`)
  assert.equal(named(shown(w), 'gun').length, 4)
})

test('without a graphics chip a new place is made ready a little in each picture, and then it is all there', () => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, storm: false, seed: 5 }), seen = []
  let ready = 0
  const renderer = new Proxy({ shadowMap: {}, render: (scene) => {
    const now = new Set()
    scene.traverseVisible((m) => m.material?.visible && now.add(m.material))
    seen.push(now)
  } }, { get: (o, k) => o[k] ?? (() => {}) })
  const view = createView({}, { renderer, quality: 'bare' })
  const draw = () => view.draw(1280, 800, { x: 0, y: 0, w: 1280, h: 800 }, w.cars[0].s, DT, 1, { world: w, quality: 'bare' })
  do draw()
  while (view.settling() && ++ready < 200)
  // The sweep waits for 60 pictures at most.
  assert.ok(ready > 4 && ready < 58, `${ready} pictures`)
  seen.forEach((now, i) => assert.ok([...now].filter((m) => !seen[i - 1]?.has(m)).length <= 2))
  // As much as with everything shown at once.
  const whole = seen.at(-1).size
  view.place.scene.traverse((o) => o.material && [o.material].flat().forEach((m) => assert.ok(m.visible)))
  draw()
  assert.equal(seen.at(-1).size, whole)
})

test('both shots of a pull are in the picture', () => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, storm: false, seed: 5 })
  const before = shown(w).length
  w.race.count = 0
  stepWorld(w, { ...noIn(), fire: true, ax: 1, ay: 0 }, 'go', KART)
  assert.equal(w.shots.filter((b) => b.by.id === 0).length, 2)
  assert.ok(shown(w).length >= before + 2)
})

test('recoil and light follow firing, with a steady alternative and visible reload progress', () => {
  setTrack('picnic')
  const world = newWorld({ guns: true, seed: 5 }), car = world.cars[0]
  const renderer = new Proxy({ shadowMap: {} }, { get: (o, k) => o[k] ?? (() => {}) })
  const view = createView({}, { renderer })
  const draw = (calm = false) => view.draw(1280, 800, { x: 0, y: 0, w: 1280, h: 800 }, car.s, DT, 1, { world, calm })
  view.reset(car.s)
  world.race.count = 0
  stepWorld(world, { ...noIn(), fire: true, ax: 1, ay: 0 }, 'go', KART)
  world.ev.forEach(view.event)
  draw()
  const scene = view.place.scene, gun = scene.getObjectByName('gun')
  const flash = gun.getObjectByName('muzzle'), barrels = gun.getObjectByName('barrels')
  const lights = gun.getObjectByName('clip').geometry
  assert.ok(flash.visible && barrels.position.x < 0)
  assert.ok(U.uMuzzle.value[0].z > 0)
  assert.equal(scene.getObjectByName('tracers').count, 2)
  draw(true)
  assert.ok(!flash.visible && barrels.position.x === 0)
  assert.equal(U.uMuzzle.value[0].z, 0)
  car.load = GUNS.twin.reload
  draw()
  assert.equal(lights.drawRange.count, 0)
  car.load *= 0.5
  draw()
  assert.ok(lights.drawRange.count > 0 && lights.drawRange.count < lights.attributes.position.count)
  view.reset(car.s)
  draw()
  assert.equal(flash.visible, false)
  assert.equal(U.uMuzzle.value[0].z, 0)
})

test('a stick points where it points on the tilted screen, as hard as it is pushed', () => {
  const [x, y] = onTrack(0.6, -0.6)
  assert.ok(Math.abs(Math.hypot(x, y) - Math.hypot(0.6, 0.6)) < 1e-9)
  // Up and down looks shorter by the sine of the camera's angle; seen that way it is 45 degrees again.
  assert.ok(Math.abs((-y * Math.sin(PITCH)) / x - 1) < 1e-9)
  assert.deepEqual(onTrack(0, 0), [0, 0])
})

test('the library pictures still find everything they take from the game', async () => {
  const { BEND, scene } = await import('../art/scene.js'), { TRACKS } = await import('../sim.js')
  assert.equal(typeof scene, 'function')
  assert.ok(TRACKS[BEND.map], BEND.map)
  assert.equal(BEND.cars.length, 4)
  for (const name of ['cover', 'hero']) assert.match(readFileSync(new URL(`../art/${name}.js`, import.meta.url), 'utf8'), /\.\.\.BEND/)
})

test('the others in a boss challenge are glass in their own colours, in the way of nothing, and your car is as solid as ever', async () => {
  const { createRunner, createGhosts, newRun, read } = await import('../bossrun.js'), { runLoadout } = await import('../claw.js')
  let scene
  const renderer = new Proxy({ shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 }, render: (s) => (scene = s) }, { get: (o, k) => o[k] ?? (() => {}) })
  const view = createView({}, { renderer }), w = newRun('palm', runLoadout(0)), r = createRunner({ course: 'palm', level: 'hard', seed: 1, car: 1 })
  w.skin = [2, 1, 0, 3]
  const ghosts = Object.values(createGhosts().update(1 / 60, { 1: read(r.tell()) }, 0)).map((q) => ({ ...q, id: 1, gun: { n: 14 } }))
  const draw = (more) => {
    view.draw(1280, 800, { x: 0, y: 0, w: 1280, h: 800 }, w.cars[0].s, DT, 1, { world: w, ...more })
    const cars = []
    scene.traverseVisible((m) => m.name === 'car' && cars.push(m))
    return cars.map((c) => {
      let glass = false
      c.traverseVisible((m) => (glass ||= Boolean(m.material?.transparent && m.renderOrder === 5)))
      return glass
    })
  }
  assert.deepEqual(draw({ ghosts }).sort(), [false, true])
  assert.deepEqual(draw({}), [false])
})
