import { scene } from './scene.js'

// The car sits in the middle, a little above centre; the lower left goes dark for the title the
// launcher writes there.
const { ctx, w, h } = scene(document.getElementById('c'), {
  steps: 474,
  camera: (s, w, h) => {
    const base = Math.sqrt((w * h) / (1250 * 700))
    const z = (h / 1240) * (w / h > 4 ? 8 : 5.6) / base
    return { x: s.x, y: s.y + (h * 0.1) / (z * base), z }
  }
})
const side = ctx.createLinearGradient(0, 0, w * 0.5, 0)
side.addColorStop(0, 'rgba(13,15,20,0.88)')
side.addColorStop(0.55, 'rgba(13,15,20,0.5)')
side.addColorStop(1, 'rgba(13,15,20,0)')
ctx.fillStyle = side
ctx.fillRect(0, 0, w, h)
const floor = ctx.createLinearGradient(0, h * 0.5, 0, h)
floor.addColorStop(0, 'rgba(13,15,20,0)')
floor.addColorStop(1, 'rgba(13,15,20,0.8)')
ctx.fillStyle = floor
ctx.fillRect(0, h * 0.5, w, h * 0.5)
