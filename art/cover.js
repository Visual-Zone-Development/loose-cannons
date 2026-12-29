import { BEND, scene } from './scene.js'

await scene(document.getElementById('c'), { ...BEND, camera: (q) => ({ x: q.x - 68, y: q.y - 34, z: 3.2 }) })
