// Run with: node --test
// Landmarks: every set map has its own, beside a road where it is seen, on no road and hiding none.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HALF, LIMIT, N, at, near, setTrack, targets } from '../sim.js'
import { course, inCut } from '../course.js'
import { WAY, inWays } from '../ways.js'
import '../maker.js'
import { MAPS } from '../tracks.js'
import { landmark, trimmings } from '../landmarks.js'

/** The camera leans 52 degrees from flat, so a thing hides ground behind it by its height times this. */
const HIDES = 1 / Math.tan((52 * Math.PI) / 180)
const corners = (m, f) => {
  for (const s of [m.body, m.light]) if (s) for (let i = 0; i < s.position.length; i += 3) f(s.position[i], s.position[i + 1], s.position[i + 2])
}

test('every set map has a landmark of its own and things to match along the road', () => {
  assert.equal(new Set(MAPS.map((q) => q.landmark.name)).size, MAPS.length)
  for (const q of MAPS) assert.ok(trimmings(q.id).length >= 3, q.name)
})

for (const map of MAPS)
  test(`${map.name}: the landmark stands clear of every road, hides none, and is seen from one`, () => {
    setTrack(map.id)
    const { ways, cut } = course(), { name, x, z } = map.landmark, m = landmark(name), seen = new Set()
    const check = (px, pz, road, way, what) => {
      const key = `${Math.round(px / 8)},${Math.round(pz / 8)},${what}`
      if (seen.has(key)) return
      seen.add(key)
      assert.ok(near(px, pz)[1] > road, `${name} ${what} the road at ${px | 0},${pz | 0}`)
      assert.ok(!inWays(ways, px, pz, way), `${name} ${what} a way at ${px | 0},${pz | 0}`)
      assert.ok(!inCut(cut, px, pz, 0), `${name} ${what} the shortcut at ${px | 0},${pz | 0}`)
    }
    corners(m, (a, b, c) => {
      check(x + a, z + c, LIMIT + 8, 8, 'stands on')
      check(x + a, z + c - b * HIDES, HALF, -WAY.verge, 'hides')
      for (const q of targets) assert.ok(Math.hypot(q.x - x - a, q.y - z - c) > 20)
    })
    for (const [, a, b, , dx, dz] of m.ground ?? [])
      for (let i = 0; i < 24; i++) check(x + dx + Math.cos((i / 24) * 6.283) * a, z + dz + Math.sin((i / 24) * 6.283) * b, LIMIT, 0, 'spreads onto')
    let closest = 1e9
    for (let k = 0; k < N; k++) closest = Math.min(closest, Math.hypot(at(k)[0] - x, at(k)[1] - z))
    assert.ok(closest < 480, `${name} is ${closest | 0} from the road`)
  })
