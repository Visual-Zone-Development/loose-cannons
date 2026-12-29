import { BEND, scene } from './scene.js'

// The fight sits in the middle, a little above centre; the page darkens the lower left for the
// title the launcher writes there.
const wide = innerWidth / innerHeight
await scene(document.getElementById('c'), { ...BEND, camera: (q) => ({ x: q.x + 8, y: q.y - (wide > 4 ? 42 : wide > 2.5 ? 30 : 8), z: wide > 4 ? 1.75 : wide > 2.5 ? 2.15 : 2.3 }) })
