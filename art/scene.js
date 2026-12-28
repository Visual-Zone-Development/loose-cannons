// The library pictures are drawn with the game's own code: the real cars, driven by the real physics
// to a real moment on a real track, then seen from closer up.
import { DT, KART, at, dirAt, near, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { GUNS } from '../guns.js'
import { racer } from '../race.js'
import { loadFonts } from '../ui.js'
import { createView } from '../view.js'

/** The same dust and sparks every time the picture is built. */
function steadyRandom() {
  let n = 5
  Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
}

/**
 * Race alone for `steps` physics steps, as well as the computer can, then draw that moment with rivals
 * put around it. rivals: [car, track points ahead, side of the road, turn, aim]. shot: which of them is being shot at.
 * camera(s, w, h) says where to look: { x, y, z } with z as the zoom.
 */
export async function scene(canvas, { track, steps, rivals, camera, shot }) {
  steadyRandom()
  await loadFonts()
  setTrack(track)
  const w = innerWidth, h = innerHeight, view = createView(canvas), rect = { x: 0, y: 0, w, h }, alone = newWorld(), me = alone.cars[0], s = me.s
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` })
  view.reset(s)
  alone.race.count = 0
  for (let i = 0; i < steps; i++) {
    stepWorld(alone, racer(alone, me), 'go', KART)
    alone.ev.length = 0
    // Only the last second leaves marks and smoke, so only it needs drawing.
    if (i > steps - 110 && i % 2) view.draw(8, 5, { x: 0, y: 0, w: 8, h: 5 }, s, DT * 2, 1, { calm: true, quality: 'low' })
  }
  const k = near(s.x, s.y)[0], world = newWorld({ guns: true, rivals: 3 }), gun = GUNS.twin
  world.cars[0].s = s
  for (const [id, ahead, off, turn, aim] of rivals) {
    const p = at(k + ahead), d = dirAt(k + ahead), x = p[0] - Math.sin(d) * off, y = p[1] + Math.cos(d) * off
    Object.assign(world.cars[id].s, { x, y, px: x, py: y, h: d + turn, ph: d + turn, aim: d + aim, vx: 0, vy: 0 })
  }
  const foe = world.cars[shot].s
  s.aim = Math.atan2(foe.y - s.y, foe.x - s.x)
  for (const o of [-gun.apart, gun.apart]) world.shots.push({ by: world.cars[0], x: s.x + Math.cos(s.aim) * 96 - Math.sin(s.aim) * o, y: s.y + Math.sin(s.aim) * 96 + Math.cos(s.aim) * o, vx: Math.cos(s.aim), vy: Math.sin(s.aim), t: 1 })
  view.draw(w, h, rect, s, 0, 1, { calm: true, world, hold: camera(s, w, h) })
}
