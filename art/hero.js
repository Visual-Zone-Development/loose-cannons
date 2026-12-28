import { scene } from './scene.js'

// The player's car sits in the middle, a little above centre; the page darkens the lower left for the
// title the launcher writes there.
await scene(document.getElementById('c'), {
  track: 'picnic',
  steps: 390,
  rivals: [[1, 13, 34, 0.12, 2.95], [2, -9, -58, -0.1, 0.2], [3, 33, -20, 0, 3.2]],
  shot: 1,
  camera: (s, w, h) => ({ x: s.x, y: s.y + (w / h > 4 ? 6 : 22), z: w / h > 4 ? 2.4 : w / h > 2.5 ? 2 : 1.7 })
})
