// The library pictures are drawn with the game's own code: a moment of a real race on a real map, seen by the game's own camera from closer up.
import { newWorld, stepWorld } from '../combat.js'
import { placed } from '../events.js'
import { SKILL, racer } from '../race.js'
import { N, setTrack } from '../sim.js'
import { loadFonts } from '../ui.js'
import { createView } from '../view.js'

/** The same dust and sparks every time the picture is built. */
function steadyRandom() {
  let n = 5
  Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
}
/** Frames before the moment, for smoke and tyre marks, and how far a car comes in each. */
const BEFORE = 40, EACH = 7

/**
 * k: how far round the map. cars: [track points ahead of k, side of the road, turn, aim, charge of its drift or 0] each, the player first.
 * camera(player): { x, y, z }, z being the zoom.
 */
export async function scene(canvas, { map, k, cars, camera }) {
  steadyRandom()
  await loadFonts()
  setTrack(map)
  const w = innerWidth, h = innerHeight, world = newWorld({ guns: true, rivals: 3, hour: 'day', seed: 77773 }), me = world.cars[0], view = createView(canvas, { quality: 'high' })
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` })
  // Past the lights and well into the race.
  for (let i = 0; i < 120 * 14; i++) {
    stepWorld(world, racer(world, me, SKILL[0]), 'go')
    world.ev.length = 0
  }
  // Nor the sign over the shortcut's gate.
  Object.assign(world, { shots: [], blasts: [], traps: [] })
  const spots = cars.map(([ahead, off]) => placed(null, (k + ahead + N) % N, off)), hold = camera(spots[0])
  view.reset(me.s)
  for (let left = BEFORE; left >= 0; left--) {
    spots.forEach((q, i) => {
      const [, , turn, aim, charge] = cars[i], x = q.x - Math.cos(q.h) * left * EACH, y = q.y - Math.sin(q.h) * left * EACH, to = q.h + turn * (1 - (left / BEFORE) * 0.7)
      Object.assign(world.cars[i].s, { x, y, px: x, py: y, h: to, ph: to, aim: q.h + aim, vx: Math.cos(q.h) * 420, vy: Math.sin(q.h) * 420, on: null, grass: false, drift: charge > 0, slip: charge ? 0.6 : 0, yaw: 0, boost: 0, charge })
      Object.assign(world.cars[i], { spin: 0, safe: 0, air: 0, height: 0, held: 0, stun: 0, deep: false, burn: 0, turn: 0, wake: 0, health: 120 })
    })
    // Two pairs of shots on their way to the car ahead.
    const { x, y, aim } = me.s, c = Math.cos(aim), n = Math.sin(aim)
    if (!left) for (const side of [-10, 10]) for (const far of [64, 96]) world.shots.push({ by: me, x: x + c * far - n * side, y: y + n * far + c * side, vx: c * 900, vy: n * 900, t: 1 })
    // What leads up to the moment only leaves smoke and marks, so it is drawn as small as can be: at full size it took GitHub's machine over half a minute.
    const [W, H] = left ? [8, 5] : [w, h]
    view.draw(W, H, { x: 0, y: 0, w: W, h: H }, me.s, left ? 0.017 : 0, 1, { calm: true, world, quality: 'high', hold })
  }
}
/** The gunfight in the bend on Picnic Park that the owner picked for the cover. */
export const BEND = { map: 'picnic', k: 95, cars: [[0, 10, -0.5, 0.42, 1.6], [9, 54, 0.05, 2.7, 0], [-9, -50, -0.15, 0.45, 0.9], [17, -6, 0.15, 3.3, 0]] }
