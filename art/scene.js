// The library pictures are drawn with the game's own code: the real car, driven by the real
// physics to a real moment on the real track, then seen from closer up.
import { newSim, step, pilot, dirAt, wrap, near, PRESETS, targets, DT } from '../sim.js'
import { createView } from '../view.js'

/** The same dust and sparks every time the picture is built. */
function steadyRandom() {
  let n = 5
  Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
}

/**
 * Drive for `steps` physics steps, drifting through every bend, then draw that moment.
 * camera(s) says where to look: { x, y, z } with z as the zoom.
 */
export function scene(canvas, { steps, camera }) {
  steadyRandom()
  const w = innerWidth, h = innerHeight
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const view = createView({ vector: true, skidScale: 2.4 })
  const tiny = document.createElement('canvas').getContext('2d')
  const rect = { x: 0, y: 0, w, h }
  const s = newSim()
  for (const t of targets) t.down = 0
  view.reset(s)
  for (let i = 0; i < steps; i++) {
    const I = pilot(s)
    const k = near(s.x, s.y)[0]
    I.drift = Math.abs(wrap(dirAt(k + 25) - dirAt(k))) > 0.35
    step(s, I, 'go', PRESETS.Grippy)
    for (const e of s.ev.splice(0)) view.event(e)
    if (i % 2) view.draw(tiny, { x: 0, y: 0, w: 1, h: 1 }, s, DT * 2, 1, { calm: true })
  }
  view.draw(ctx, rect, s, 0, 1, { calm: true, hold: camera(s, w, h) })
  return { ctx, w, h, s }
}
