import { scene } from './scene.js'

await scene(document.getElementById('c'), {
  track: 'picnic',
  steps: 390,
  rivals: [[1, 15, 30, 0.12, 2.95], [2, -6, -66, -0.1, 0.2], [3, 27, -52, 0, 3]],
  shot: 1,
  camera: (s) => ({ x: s.x - 96, y: s.y - 62, z: 1.95 })
})
