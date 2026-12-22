import { scene } from './scene.js'

await scene(document.getElementById('c'), {
  track: 'lakeside',
  steps: 1055,
  rivals: [[1, 13, 34, 0.12, 2.95, 3], [2, -5, -62, -0.1, 0.2, 2], [3, 40, 30, 0, 3.2, 1]],
  shot: 0.22,
  camera: (s) => ({ x: s.x - 74, y: s.y - 52, z: 2.7 })
})
