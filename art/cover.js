import { scene } from './scene.js'

scene(document.getElementById('c'), { steps: 474, camera: (s) => ({ x: s.x - 42, y: s.y + 4, z: 5 }) })
