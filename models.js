// Everything built from simple solids in code: cars, trees, stands, vans, signs, weapons. One unit is
// one unit of the track (a car is 58 long); x is right, y is up, z is down the screen.
import * as THREE from './vendor/three/three.module.min.js'

const TAU = Math.PI * 2
/** Its own random numbers, so models and scenery come out the same every time. */
let seed = 5
export const reseed = (n) => (seed = n)
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const pick = (a) => a[Math.floor(rnd() * a.length)]

export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
export const cyl = (r0, r1, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z)
/** A round thing with uneven sides, so its facets catch the light differently. */
export const lumpy = (r, detail, amount) => {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const n = 1 + amount * Math.sin(p.getX(i) * 0.31 + p.getY(i) * 0.7) * Math.cos(p.getZ(i) * 0.43 + r)
    p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n)
  }
  return g
}
/**
 * Parts, each [geometry, colour], as one flat-shaded solid: { position, normal, color } arrays.
 * Each facet's lightness varies a little unless plain.
 */
export function solid(parts, plain = false) {
  const position = [], normal = [], color = [], c = new THREE.Color()
  for (const [geo, paint] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.computeVertexNormals()
    const p = g.attributes.position.array, n = g.attributes.normal.array
    c.set(paint)
    for (let i = 0; i < p.length; i += 9) {
      const v = plain ? 1 : 1 + (rnd() - 0.5) * 0.14
      for (let j = 0; j < 9; j += 3) {
        position.push(p[i + j], p[i + j + 1], p[i + j + 2])
        normal.push(n[i + j], n[i + j + 1], n[i + j + 2])
        color.push(c.r * v, c.g * v, c.b * v)
      }
    }
  }
  return { position, normal, color }
}
export function toGeometry({ position, normal, color }) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  return g
}
/** One material for everything whose colour is in its corners. */
export const painted = new THREE.MeshLambertMaterial({ vertexColors: true })
const mesh = (parts, { shadow = true, material = painted, plain = true } = {}) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, plain)), material)
  m.castShadow = m.receiveShadow = shadow
  return m
}
/** Its colours exactly as given, whatever the light: for things that must read at a glance. */
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
// Models tilt with the land as one piece, so a flat pad doesn't poke through its own markings: see land.js.
painted.userData.kind = glow.userData.kind = 'rigid'

// --- Scenery, as solids to be baked into the ground they stand on ---
const DARK = '#2b2840'
export const SCENERY = {
  pine: (theme) => {
    const parts = [[cyl(4, 7, 26, 5, 0, 12, 0), '#6a4030']]
    for (const [r, h, y, c] of [[34, 46, 30, '#2c6a4a'], [28, 42, 54, '#34784f'], [21, 38, 78, '#3d8654'], [13, 32, 102, '#4c975a']]) {
      const g = new THREE.ConeGeometry(r, h, 9, 1, true), p = g.attributes.position
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) < 0) {
          const odd = (i - 10) % 9 % 2, k = 1 + (odd - 0.5) * 0.34
          p.setXYZ(i, p.getX(i) * k, p.getY(i) - odd * 5, p.getZ(i) * k)
        }
      parts.push([g.translate(0, y, 0), theme === 'pinewood' && y >= 78 ? '#e5f6ff' : c])
    }
    return solid(parts)
  },
  oak: (theme) => solid([[cyl(5, 9, 34, 6, 0, 16, 0), '#6d4736'], ...[[0, 58, 0, 30, '#4f8f45'], [20, 48, 8, 21, '#457f42'], [-19, 50, 10, 22, '#4a8a44'], [4, 50, -20, 22, '#3f783f'], [6, 78, 4, 20, '#66a34c'], [-10, 72, -8, 18, '#5b9a49']].map(([x, y, z, r, c]) => [lumpy(r, 1, 0.12).translate(x, y, z), theme === 'timber' ? (y > 55 ? '#ef9e33' : '#bb5329') : c])]),
  palm: () => {
    const parts = []
    for (let i = 0; i < 6; i++) parts.push([cyl(4 - i * 0.3, 5 - i * 0.3, 17, 6, i * i * 0.6, 8 + i * 15, 0), i % 2 ? '#8a6248' : '#7a543f'])
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) parts.push([box(17, 2, 13 - j * 2.6, 10 + j * 14, 6 - j * j * 3.4, 0).rotateY((i / 8) * TAU).translate(16, 94, 0), i % 2 ? '#3f8f4a' : '#58a64e'])
    return solid(parts)
  },
  stand: (roof) => {
    const parts = []
    for (let i = 0; i < 5; i++) parts.push([box(270, 12 + i * 11, 18, 0, (12 + i * 11) / 2, 36 - i * 18), i % 2 ? '#6a6f8c' : '#7b809c'])
    for (const x of [-134, 134]) parts.push([box(5, 74, 100, x, 37, -4), '#41465f'])
    for (const x of [-130, 0, 130]) parts.push([box(5, 124, 5, x, 62, -46), '#41465f'])
    parts.push([box(280, 5, 76, 0, 126, -26).rotateX(-0.04), roof])
    return solid(parts)
  },
  van: (c) => solid([[box(84, 22, 38, 0, 18, 0), c], [box(70, 16, 36, -5, 37, 0), '#f3ede2'], [box(64, 9, 37, -5, 35, 0), '#33405e'], [box(6, 10, 34, 40, 24, 0), '#33405e'], ...[[-26, 19], [26, 19], [-26, -19], [26, -19]].map(([x, z]) => [cyl(8, 8, 6, 8).rotateX(Math.PI / 2).translate(x, 8, z), '#2a2338'])]),
  tent: (c) => solid([[new THREE.ConeGeometry(56, 24, 4, 1).rotateY(Math.PI / 4).translate(0, 60, 0), c], [box(80, 8, 80, 0, 46, 0), new THREE.Color(c).multiplyScalar(0.8)], ...[[-37, -37], [37, -37], [-37, 37], [37, 37]].map(([x, z]) => [box(4, 46, 4, x, 23, z), '#efe7da'])]),
  hut: (c, winter = false) => solid([[box(92, 50, 80, 0, 25, 0), c], [new THREE.ExtrudeGeometry(shape([[-52, 0], [52, 0], [0, 40]]), { depth: 96, bevelEnabled: false }).translate(0, 49, -48), winter ? '#f0f8ff' : '#8a4b5c'], [box(20, 34, 4, -16, 17, 41), '#f7efe2'], [box(24, 18, 4, 20, 28, 41), winter ? '#ffb73c' : '#5b8fb8']]),
  tyre: (c) => solid([[new THREE.TorusGeometry(9, 5, 5, 8).rotateX(Math.PI / 2), c]]),
  bale: () => solid([[box(22, 18, 18), '#e0a045']]),
  person: (shirt, head) => solid([[cyl(4.4, 3.2, 17, 5, 0, 9, 0), shirt], [new THREE.IcosahedronGeometry(4.6, 0).translate(0, 21.5, 0), head]]),
  post: (c) => solid([[box(5, 29, 5, 0, 13, 0), c]])
}
function shape(points) {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
}

// --- Cars ---
/** Each car's paint and trim. The player is the red one. */
export const PAINT = [['#e8402f', '#fff4e6'], ['#2f7de1', '#fff4e6'], ['#f5b820', '#3a2350'], ['#8b45c9', '#f7e6ff']]
/** A touring car pointing right: { group, top, body, gun, front, brakeLights } with the roof gun and the front wheels free to turn. */
export function createCar(n) {
  const [c, trim] = PAINT[n], glass = '#46658c'
  const side = (points, w, b = 1.6) => new THREE.ExtrudeGeometry(shape(points), { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, -(w - b * 2) / 2)
  const wheel = (x, z) => [[cyl(7, 7, 5, 12).rotateX(Math.PI / 2).translate(x, 7, z), '#262033'], [cyl(3.9, 3.9, 5.8, 8).rotateX(Math.PI / 2).translate(x, 7, z), '#e9e2dc']]
  const body = [
    [side([[-28, 5], [28, 5], [29, 11], [26, 15], [10, 17], [-27, 18], [-29, 12]], 30), c],
    [side([[-20, 17], [11, 16], [3, 27], [-14, 27]], 25), glass],
    [side([[-15, 26.4], [2.5, 26.4], [1, 28.4], [-13, 28.4]], 22, 1), c],
    [box(5, 1.6, 31, -27, 26, 0), DARK], [box(3, 3, 26, 29, 5, 0), DARK],
    ...wheel(-17, -14.5), ...wheel(-17, 14.5)
  ]
  for (const z of [-5, 5]) body.push([box(17, 0.7, 4.6, 19, 17.1, z).rotateZ(-0.03), trim], [box(15, 0.7, 4.6, -6, 29.2, z), trim])
  for (const z of [-11, 11]) body.push([box(3, 8, 2, -26, 21, z), DARK], [box(2.4, 3.6, 7, 28.6, 12, z), '#fff3c4'], [box(2, 3.4, 7, -29.4, 13, z), '#ff5a4a'])
  for (const z of [-1, 1]) {
    body.push([box(5, 2, 4, 7, 19, 16 * z), c], [box(3, 3, 2, -27, 26, 15 * z), trim],
      [box(6, 1, 2, 18, 17.5, z * 10), DARK], [box(24, 2, 1, 0, 7, z * 15), trim])
  }
  const lacquer = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 32, specular: '#9699ae' })
  lacquer.userData.kind = 'rigid'
  const group = new THREE.Group(), shell = mesh(body, { material: lacquer }), front = [-14.5, 14.5].map((z) => {
    const w = mesh(wheel(0, 0))
    w.position.set(18, 0, z)
    return w
  })
  // Twin blasters on a turret of their own.
  const gun = mesh([[cyl(8, 9, 6, 10), DARK], [cyl(5, 5.4, 5, 8, 0, 5, 0), '#ffcf33'], ...[-10, 10].flatMap((z) => [[box(38, 6.5, 6.5, 17, 3, z), '#aeb7ca'], [box(8, 8.5, 8.5, 36, 3, z), '#ffcf33'], [box(14, 9, 8, -1, 3, z), DARK]])])
  gun.position.set(-6, 31, 0)
  const top = new THREE.Group()
  const brakeLights = mesh([-11, 11].map(z => [box(3.2, 4, 7, -29.4, 13, z), '#ff3821']), { shadow: false, material: glow })
  brakeLights.visible = false
  top.add(shell, gun, brakeLights)
  group.add(top, ...front)
  group.name = 'car'
  gun.name = 'gun'
  return { group, top, body: shell, gun, front, brakeLights }
}

/** The white ring round a car while nothing can hit it, just outside its corners: close enough that cars side by side keep their rings apart. */
export function safeRing() {
  const ring = (r, c, y) => [new THREE.TorusGeometry(34, r, 4, 14, TAU).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, y, 0), c]
  return toGeometry(solid([ring(2.9, '#4a4068', 2), ring(1.9, '#ffffff', 4)], true))
}
export const ringMaterial = glow

// --- Things in a race ---
export const boltGeometry = () => new THREE.CapsuleGeometry(3.6, 26, 2, 7).rotateZ(Math.PI / 2)
export const ballGeometry = (r) => new THREE.IcosahedronGeometry(r, 1)
const RUBBER = ['#f4efe6', '#e23a28']
export const createTyre = (i) => mesh([[new THREE.TorusGeometry(12, 6.6, 6, 10).rotateX(Math.PI / 2), RUBBER[i % 2]]], { plain: false })
/** A car's health, over its roof: a dark strip and the part that is left, leaning back to face the camera. */
export function createHealth(lean) {
  const g = new THREE.Group(), bar = (long, high, z, c) => mesh([[box(long, high, 1, 0.5 * long, 0, z), c]], { shadow: false, material: glow })
  const back = bar(50, 9, 0, '#1e1730'), left = bar(46, 5, 1, '#6fdc5a'), low = bar(46, 5, 1, '#ff5a3c')
  back.position.x = -25
  left.position.x = low.position.x = -23
  g.add(back, left, low)
  g.rotation.x = lean
  return { g, left, low }
}
/** A gate's bar, hinged at 0,0 and `long` across, with the post it hangs from. */
export function createGate(long) {
  const bar = [], n = Math.round(long / 15)
  for (let i = 0; i < n; i++) bar.push([box(long / n, 13, 5, ((i + 0.5) * long) / n, 32, 0), i % 2 ? '#fff4ee' : '#e23a28'], [box(long / n, 8, 5, ((i + 0.5) * long) / n, 14, 0), i % 2 ? '#e23a28' : '#fff4ee'])
  return { bar: mesh(bar), post: mesh([[box(9, 46, 11, 0, 23, 0), DARK]]) }
}
/** A ramp across the road, rising to the right: `long` by `half` twice, `high` at its lip, with arrows up it. */
export function rampSolid(long, half, high) {
  const wedge = (z0, z1, c, up = 0) => [new THREE.ExtrudeGeometry(shape([[-long / 2, up], [long / 2, high + up], [long / 2, up], [-long / 2 + 0.5, 0]]), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), c]
  const slope = Math.atan2(high, long), parts = [wedge(-half, half, '#ff7a1f'), wedge(-half - 5, -half, '#fff4ee', 2), wedge(half, half + 5, '#fff4ee', 2)]
  for (const z of [-42, 0, 42]) for (const x of [-14, 12]) parts.push([new THREE.ShapeGeometry(shape([[x - 8, -15], [x, -15], [x + 13, 0], [x, 15], [x - 8, 15], [x + 5, 0]])).rotateX(-Math.PI / 2).translate(0, 0.8, z).rotateZ(slope).translate(0, high / 2, 0), '#ffffff'])
  return solid(parts, true)
}
/** A boost strip, flat on the road and pointing right. */
export const createStrip = (long, half) => {
  const arrow = (x) => [new THREE.ShapeGeometry(shape([[x - 9, -half + 7], [x, -half + 7], [x + 16, 0], [x, half - 7], [x - 9, half - 7], [x + 6, 0]])).rotateX(-Math.PI / 2).translate(0, 0.6, 0), '#ffffff']
  return mesh([[box(long * 2 + 6, 0.6, half * 2 + 6, 0, 0, 0), '#ffffff'], [box(long * 2, 1, half * 2, 0, 0, 0), '#ff7a1f'], ...[-28, 0, 26].map(arrow)], { shadow: false, material: glow })
}
/** Oil on the road, 1 across each way: a few overlapping pools and a rainbow streak. */
export const createOil = () => mesh([[new THREE.CircleGeometry(0.9, 26).rotateX(-Math.PI / 2), '#1b1430'], [new THREE.CircleGeometry(0.45, 18).rotateX(-Math.PI / 2).translate(0.62, 0.05, 0.32), '#1b1430'], [new THREE.CircleGeometry(0.4, 18).rotateX(-Math.PI / 2).translate(-0.6, 0.05, -0.38), '#1b1430'], [new THREE.CircleGeometry(0.3, 18).rotateX(-Math.PI / 2).scale(1.3, 1, 0.5).translate(-0.2, 0.3, -0.25), '#6d5bb0']], { shadow: false, material: glow })

/** The crown: gold, with a stone on every point. */
export const createCrown = () => mesh([[cyl(17, 15, 8, 12), '#f5b820'], ...Array.from({ length: 6 }, (_, i) => (i * TAU) / 6).flatMap((a, i) => [[new THREE.ConeGeometry(6.5, 20, 4).translate(Math.cos(a) * 13.5, 12, Math.sin(a) * 13.5), '#ffcf33'], [new THREE.IcosahedronGeometry(3.8, 0).translate(Math.cos(a) * 13.5, 24, Math.sin(a) * 13.5), i % 2 ? '#e8402f' : '#5fd0ff']])], { material: glow, shadow: true })
export { THREE }
