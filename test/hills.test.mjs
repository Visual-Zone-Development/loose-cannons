// Run with: node --test
// Hills: roads on ledges with cliffs between, never one hidden behind another, and only a little to the driving.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { H, HALF, KART, N, at, dirAt, setTrack } from '../sim.js'
import { course } from '../course.js'
import { WAY, waySide } from '../ways.js'
import { goodTrack } from '../maker.js'
import { MAPS } from '../tracks.js'
import { HILLS, climbing, hillsHere } from '../hills.js'

/** The camera looks down 52 degrees: ground hides what is behind it when it rises faster than this towards the camera. */
const SIGHT = Math.tan((52 * Math.PI) / 180)
/** The track's roads, middle and both edges. */
function* road() {
  for (let k = 0; k < N; k += 3) for (const o of [-HALF, 0, HALF]) yield [at(k)[0] - Math.sin(dirAt(k)) * o, at(k)[1] + Math.cos(dirAt(k)) * o]
  for (const w of course().ways) for (let i = 0; i < w.pts.length; i += 3) for (const o of [-WAY.half, 0, WAY.half]) yield waySide(w, i, o)
}
const TRACKS = [...MAPS.map((q) => q.id), 3, 99, 200]

test('no road is hidden behind the land, on the set maps or the Surprise cup', () => {
  for (const id of TRACKS) {
    setTrack(typeof id === 'string' ? id : goodTrack(id))
    const q = hillsHere()
    for (const [x, z] of road()) for (let d = 10; d < 460; d += 15) assert.ok(q.height(x, z + d) - q.height(x, z) < d * SIGHT, `${id} at ${x | 0},${z | 0}`)
  }
})
test('there are real climbs and real cliffs, but no cliff on a road', () => {
  for (const { id, name } of MAPS) {
    setTrack(id)
    const q = hillsHere(), all = [...road()].map(([x, z]) => q.height(x, z))
    assert.ok(Math.max(...all) - Math.min(...all) > 400, name)
    for (const [x, z] of road()) assert.ok(q.steep(x, z) < HILLS.steep + 0.12, `${name}: ${q.steep(x, z).toFixed(2)} at ${x | 0},${z | 0}`)
    let rock = 0
    for (let x = 0; x < 3800; x += 60) for (let z = 0; z < H; z += 60) rock += q.steep(x, z) > HILLS.steep
    assert.ok(rock > 60, name)
  }
})
test('a landmark stands on level ground', () => {
  for (const { id, name, landmark: m } of MAPS) {
    setTrack(id)
    const q = hillsHere(), all = [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]].map(([a, b]) => q.height(m.x + a, m.z + b))
    assert.ok(Math.max(...all) - Math.min(...all) < 30, `${name}: ${all.map(Math.round)}`)
  }
})
test('up is a little slower and down a little quicker, never by more than a tenth', () => {
  for (const { id } of MAPS) {
    setTrack(id)
    let up = 0, down = 0
    for (let k = 0; k < N; k += 4) {
      const [x, y] = at(k), h = dirAt(k), C = climbing({ x, y, vx: Math.cos(h) * 400, vy: Math.sin(h) * 400 }, KART), f = C.top / KART.top, s = hillsHere().slope(x, y, h)
      assert.ok(f > 0.9 && f < 1.1)
      if (s > 0.1 && f < 1) up++
      if (s < -0.1 && f > 1) down++
      assert.equal(C.grip, KART.grip)
    }
    assert.ok(up > 20 && down > 20, id)
  }
})
test('Switchback and the fighting tracks are flat, and drive as they always did', () => {
  for (const id of ['switchback', 'lakeside', 'short']) {
    setTrack(id)
    assert.equal(hillsHere(), null)
    assert.equal(climbing({ x: 0, y: 0, vx: 1, vy: 0 }, KART), KART)
  }
})
