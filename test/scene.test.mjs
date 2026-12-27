// Run with: node --test test/scene.test.mjs
// Every place there is can be built, the arenas and practice tracks too, and has what view.js asks of a place on every picture.
import { test } from 'node:test'
import assert from 'node:assert/strict'

// Enough of a browser for the painted textures.
const pen = () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-1) * a.at(-2) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => pen()), set: (o, k, v) => ((o[k] = v), true) })
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: pen }), fonts: { add() {} } }

const { TRACKS, setTrack } = await import('../sim.js')
const { goodTrack } = await import('../maker.js')
const { ARENAS } = await import('../arenas.js')
const { MAPS } = await import('../tracks.js')
const { layScene } = await import('../scene.js')

const places = [...ARENAS.map((q) => q.id), ...MAPS.map((q) => q.id), 'switchback', 'short', 'lakeside', 'forest', 'grand', goodTrack(13), goodTrack(80)]
for (const id of places) test(`${TRACKS[id].name} can be built and drawn`, () => {
  setTrack(id)
  const steps = layScene()
  let q
  do q = steps.next()
  while (!q.done)
  const place = q.value
  assert.ok(place.scene.children.length > 5)
  // view.js calls these where a place has them: there, or not at all.
  for (const f of ['animate', 'crossing']) assert.ok(place[f] == null || typeof place[f] === 'function', `${f} is ${place[f]}`)
  const cam = { x: 900, y: 900, z: 1 }, car = { s: { x: 900, y: 900, vx: 0, vy: 0, h: 0, k: 0 } }
  for (const calm of [true, false]) place.animate?.(cam, car, 1, calm)
  place.dispose()
})
