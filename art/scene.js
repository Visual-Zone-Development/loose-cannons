// The library pictures are drawn with the game's own code: the real cars, driven by the real physics
// to a real moment on a real track, then seen from closer up.
import { DT, at, dirAt, near, newSim, pilot, setTrack, step, wrap, PRESETS } from '../sim.js'
import { newWorld } from '../combat.js'
import { loadFonts } from '../ui.js'
import { createView } from '../view.js'

/** The same dust and sparks every time the picture is built. */
function steadyRandom() {
  let n = 5
  Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
}

/**
 * Drive for `steps` physics steps, drifting through every bend, then draw that moment with rivals
 * around it. rivals: [car, track points ahead, side of the road, turn, aim, shields].
 * camera(s, w, h) says where to look: { x, y, z } with z as the zoom.
 */
export async function scene(canvas, { track, steps, rivals, camera, shot }) {
  steadyRandom()
  await loadFonts()
  setTrack(track)
  const w = innerWidth, h = innerHeight, view = createView(canvas), rect = { x: 0, y: 0, w, h }, world = newWorld({ rivals: 3 })
  Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` })
  const me = world.cars[0], s = (me.s = newSim())
  view.reset(s)
  for (let i = 0; i < steps; i++) {
    const I = pilot(s), k = near(s.x, s.y)[0]
    I.drift = Math.abs(wrap(dirAt(k + 25) - dirAt(k))) > 0.35
    step(s, { ...I, fire: false }, 'go', PRESETS.Grippy)
    s.ev.length = 0
    // Only the last second leaves marks and smoke, so only it needs drawing.
    if (i > steps - 110 && i % 2) view.draw(8, 5, { x: 0, y: 0, w: 8, h: 5 }, s, DT * 2, 1, { calm: true, quality: 'low' })
  }
  const k = near(s.x, s.y)[0]
  for (const c of world.cars) c.safe = 0
  world.crates = []
  for (const [id, ahead, off, turn, aim, shield] of rivals) {
    const p = at(k + ahead), d = dirAt(k + ahead), c = world.cars[id], x = p[0] - Math.sin(d) * off, y = p[1] + Math.cos(d) * off
    c.shield = shield
    Object.assign(c.s, { x, y, px: x, py: y, h: d + turn, ph: d + turn, aim: d + aim, vx: 0, vy: 0 })
  }
  s.aim = s.h + shot
  world.shots.push({ kind: 'blaster', by: me, x: s.x + Math.cos(s.aim) * 96, y: s.y + Math.sin(s.aim) * 96, vx: Math.cos(s.aim), vy: Math.sin(s.aim), t: 1 })
  view.draw(w, h, rect, s, 0, 1, { calm: true, world, hold: camera(s, w, h) })
}
