// Run with: node --test test/line.test.mjs
// The start line: whole, right across the road, on top of it however the land bends, and just ahead of the cars.
import { test } from 'node:test'
import assert from 'node:assert/strict'

// Enough of a browser for the painted textures.
const pen = () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-1) * a.at(-2) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => pen()), set: (o, k, v) => ((o[k] = v), true) })
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: pen }), fonts: { add() {} } }

const sim = await import('../sim.js'), { TRACKS, setTrack } = sim
const { goodTrack } = await import('../maker.js')
const { MAPS } = await import('../tracks.js')
const { side } = await import('../course.js')
const { hillsHere } = await import('../hills.js')
const { newWorld } = await import('../combat.js')
const { layScene } = await import('../scene.js')

/** Every triangle of the road and of the line near a spot, as the land lifts it: corners [x, height, z]. */
function triangles(scene, x0, z0) {
  const lie = hillsHere()?.height ?? (() => 0), out = { road: [], line: [] }
  scene.updateMatrixWorld(true)
  scene.traverse((m) => {
    const what = m.material?.name === 'start line' ? 'line' : m.material?.userData?.kind === 'road' ? 'road' : null
    if (!what) return
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i += 3) {
      const pts = [0, 1, 2].map((j) => [p.getX(i + j), p.getY(i + j) + lie(p.getX(i + j), p.getZ(i + j)), p.getZ(i + j)])
      if (Math.hypot(pts[0][0] - x0, pts[0][2] - z0) < 400) out[what].push(pts)
    }
  })
  return out
}
/** How high the highest of these triangles is over a spot, or null where there is none. */
function over(list, x, z) {
  let top = null
  for (const [a, b, c] of list) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    if (Math.abs(d) < 1e-6) continue
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
    if (u > -1e-3 && v > -1e-3 && u + v < 1.001) top = Math.max(top ?? -1e9, u * a[1] + v * b[1] + (1 - u - v) * c[1])
  }
  return top
}

for (const id of [...MAPS.map((q) => q.id), goodTrack(13), goodTrack(80), 'switchback', 'short', 'lakeside', 'forest', 'grand']) test(`the start line lies whole across the road on ${TRACKS[id].name}`, () => {
  setTrack(id)
  const steps = layScene()
  let q
  do q = steps.next()
  while (!q.done)
  const [mx, mz] = side(24, 0), { road, line } = triangles(q.value.scene, mx, mz)
  assert.ok(road.length && line.length)
  for (const k of [23.2, 23.8, 24.3, 24.8]) for (let o = -sim.HALF + 6; o <= sim.HALF - 6; o += 4) {
    const i = Math.floor(k), f = k - i, a = side(i, o), b = side(i + 1, o), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f
    const [under, top] = [over(road, x, z), over(line, x, z)]
    assert.ok(top !== null && top > under + 0.5, `${o} from the middle the line is at ${top}, the road at ${under}`)
  }
  q.value.dispose()
  if (!TRACKS[id].race) return
  // Everyone starts behind it, the front car with its nose nearly there.
  const front = newWorld({ mode: 'race', rivals: 3 }).cars.map((c) => (mx - c.s.x) * Math.cos(c.s.h) + (mz - c.s.y) * Math.sin(c.s.h))
  assert.ok(Math.min(...front) > 60 && Math.min(...front) < 130, `${front}`)
})
