import test from 'node:test'
import assert from 'node:assert/strict'
import '../maker.js'
import { at, setTrack } from '../sim.js'
import { course, side } from '../course.js'
import { hillsHere } from '../hills.js'
import { palmIsland } from '../island.js'
import { newCrossing, tideEdge, incident } from '../crossings.js'
import { MOMENTS, BOARD_LENGTH, BOARD_HEIGHT, boardHeight } from '../moments.js'

setTrack('palm')
const { ways } = course(), coast = palmIsland(ways), hills = hillsHere()

test('both outside forks meet the beach while the inland routes climb', () => {
  assert.equal(ways.length, 2)
  for (const w of ways) {
    for (const p of w.pts) {
      assert.ok(Math.abs(coast.distance(...p)) < 10)
      assert.ok(hills.height(...p) < 4)
    }
    assert.ok(hills.height(...at(Math.round((w.ka + w.kb) / 2))) > 250)
  }
})

test('the tide runs continuously from open sea to the left side of the bend', () => {
  const q = newCrossing()
  for (q.lap = 0; q.lap < 3; q.lap++) {
    for (let k = q.k - q.reach; k <= q.k + q.reach; k += 3) {
      const edge = tideEdge(q, k)
      for (const offset of [-320, edge - 12, edge + 12, 130]) {
        const [x, y] = side(k, offset)
        assert.equal(incident(q, { x, y, k }), offset < edge)
        const i = Math.floor((x + coast.margin) * coast.nx / coast.wide)
        const j = Math.floor((y + coast.margin) * coast.nz / coast.deep)
        const water = -200 + (tideEdge(q) + 200) * coast.surge[j * coast.nx + i]
        assert.ok(Math.abs(water - coast.distance(x, y) - (edge - offset)) < 25)
      }
    }
  }
})

test('cars climb the wooden launch and can bypass it on either side', () => {
  for (let d = 0; d <= BOARD_LENGTH; d++) {
    const k = MOMENTS.palm.k - d
    for (const off of [-125, 0, 125]) {
      const [x, y] = side(k, off)
      assert.equal(boardHeight({ x, y, k }), off ? 0 : BOARD_HEIGHT * (1 - d / BOARD_LENGTH))
    }
  }
})
