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
const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
// Models tilt with the land as one piece, so a flat pad doesn't poke through its own markings: see land.js.
painted.userData.kind = glow.userData.kind = 'rigid'

// --- Scenery, as solids to be baked into the ground they stand on ---
const DARK = '#2b2840'
export const SCENERY = {
  pine: () => {
    const parts = [[cyl(4, 7, 26, 5, 0, 12, 0), '#6a4030']]
    for (const [r, h, y, c] of [[34, 46, 30, '#2c6a4a'], [28, 42, 54, '#34784f'], [21, 38, 78, '#3d8654'], [13, 32, 102, '#4c975a']]) {
      const g = new THREE.ConeGeometry(r, h, 9, 1, true), p = g.attributes.position
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) < 0) {
          const odd = (i - 10) % 9 % 2, k = 1 + (odd - 0.5) * 0.34
          p.setXYZ(i, p.getX(i) * k, p.getY(i) - odd * 5, p.getZ(i) * k)
        }
      parts.push([g.translate(0, y, 0), c])
    }
    return solid(parts)
  },
  oak: () => solid([[cyl(5, 9, 34, 6, 0, 16, 0), '#6d4736'], ...[[0, 58, 0, 30, '#4f8f45'], [20, 48, 8, 21, '#457f42'], [-19, 50, 10, 22, '#4a8a44'], [4, 50, -20, 22, '#3f783f'], [6, 78, 4, 20, '#66a34c'], [-10, 72, -8, 18, '#5b9a49']].map(([x, y, z, r, c]) => [lumpy(r, 1, 0.12).translate(x, y, z), c])]),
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
  hut: (c) => solid([[box(92, 50, 80, 0, 25, 0), c], [new THREE.ExtrudeGeometry(shape([[-52, 0], [52, 0], [0, 40]]), { depth: 96, bevelEnabled: false }).translate(0, 49, -48), '#8a4b5c'], [box(20, 34, 4, -16, 17, 41), '#f7efe2'], [box(24, 18, 4, 20, 28, 41), '#5b8fb8']]),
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
/** A touring car pointing right: { group, gun, front } with the roof gun and the front wheels free to turn. */
export function createCar(n) {
  const [c, trim] = PAINT[n], glass = '#46658c'
  const side = (points, w, b = 1.6) => new THREE.ExtrudeGeometry(shape(points), { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1 }).translate(0, 0, -(w - b * 2) / 2)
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
  const group = new THREE.Group(), shell = mesh(body), front = [-14.5, 14.5].map((z) => {
    const w = mesh(wheel(0, 0))
    w.position.set(18, 0, z)
    return w
  })
  const gun = mesh([[cyl(7, 8, 5, 10), DARK], [box(24, 4.6, 5.4, 13, 3, 0), DARK], [box(5, 6, 7, 25, 3, 0), trim], [cyl(4, 4.4, 4, 8, 0, 4, 0), '#ffcf33']])
  gun.position.set(-6, 31, 0)
  const top = new THREE.Group()
  top.add(shell, gun)
  group.add(top, ...front)
  return { group, top, gun, front }
}

/** What bolts on to a car: each part that shows, by its id. They sit on `top`, which leans with the body. */
export function createFittings() {
  const spike = (x, z, turn) => [new THREE.ConeGeometry(3, 13, 5).rotateZ(-Math.PI / 2).rotateY(turn).translate(x, 11, z), '#d8dce8']
  const plate = (c) => [[box(30, 9, 2.4, -2, 14, 17), c], [box(30, 9, 2.4, -2, 14, -17), c], [box(12, 2, 24, 20, 18.6, 0), c]]
  const all = {
    spikes: mesh([...[-18, -4, 10].flatMap((x) => [spike(x, 20, -Math.PI / 2), spike(x, -20, Math.PI / 2)]), ...[-9, 0, 9].map((z) => spike(35, z, 0)), ...[-9, 0, 9].map((z) => spike(-34, z, Math.PI))]),
    ram: mesh([[box(5, 13, 34, 33, 10, 0), '#e9e2dc'], [box(6, 5, 35, 34, 10, 0), '#f03d2e'], [box(9, 4, 4, 29, 9, 9), DARK], [box(9, 4, 4, 29, 9, -9), DARK]]),
    armour: mesh([...plate('#8d97ad'), [box(3, 11, 30, -31, 12, 0), '#8d97ad']]),
    mirror: mesh([...plate('#d9f3ff'), [box(3, 11, 30, 31, 12, 0), '#d9f3ff']]),
    magnet: mesh([[box(5, 5, 16, -24, 34, 0), '#f03d2e'], [box(13, 5, 5, -18, 34, 7), '#f03d2e'], [box(13, 5, 5, -18, 34, -7), '#f03d2e'], [box(4, 5.4, 5.4, -10, 34, 7), '#f4f6ff'], [box(4, 5.4, 5.4, -10, 34, -7), '#f4f6ff']]),
    oil: mesh([[cyl(6, 6, 24, 10).rotateX(Math.PI / 2).translate(-24, 24, 0), '#3a3158'], [cyl(6.4, 6.4, 3, 10).rotateX(Math.PI / 2).translate(-24, 24, 0), '#ffcf33']]),
    repair: mesh([[box(13, 8, 15, -21, 24, 0), '#ffffff'], [box(3.4, 8.6, 10, -21, 24, 0), '#e8402f'], [box(9, 8.6, 3.4, -21, 24, 0), '#e8402f']]),
    trunk: mesh([[lumpy(9, 1, 0).translate(-23, 27, 0), '#2b2840'], [cyl(2, 2, 7, 6, -23, 37, 0), '#ffcf33']]),
    field: mesh([...[-1, 1].flatMap((q) => [[cyl(2.4, 2.4, 22, 6, -20, 32, q * 9), '#8d97ad'], [lumpy(4.6, 1, 0).translate(-20, 44, q * 9), '#c9a2ff']])]),
    jets: mesh([...[-12, 6].flatMap((x) => [-1, 1].map((q) => [cyl(3.4, 4.4, 9, 8).rotateX((q * Math.PI) / 2).translate(x, 11, q * 19), '#ff7a2a']))]),
    piggy: mesh([[lumpy(9, 1, 0).scale(1.2, 0.9, 0.9).translate(-22, 28, 0), '#ff8fb4'], [box(4, 5, 7, -9.5, 28, 0), '#ff6f9c']]),
    lap: mesh([[cyl(8, 8, 3, 6).translate(-22, 29, 0), '#7fe3ff']])
  }
  const g = new THREE.Group()
  for (const k in all) g.add(all[k])
  return { g, all }
}
/** A coin on its edge, its face to the camera as it turns. */
export const createCoin = () => mesh([[cyl(11, 11, 4, 14).rotateX(Math.PI / 2), '#e0a01c'], [cyl(8, 8, 5, 14).rotateX(Math.PI / 2), '#ffd84a'], [box(2.6, 9, 6), '#e0a01c']], { material: glow })
export const createBoomerang = () => mesh([[box(30, 5, 9, 9, 0, -9).rotateY(0.75), '#9dff5a'], [box(30, 5, 9, 9, 0, 9).rotateY(-0.75), '#e9ffd8']], { material: glow })
/** The ice round a frozen car, and a patch of fire on the road. */
export const createIce = () => new THREE.Mesh(lumpy(33, 1, 0.12).scale(1.05, 0.62, 0.72).translate(0, 14, 0), new THREE.MeshBasicMaterial({ color: '#a8ecff', transparent: true, opacity: 0.42, depthWrite: false }))
export const createFire = () => mesh([[new THREE.ConeGeometry(15, 32, 6).translate(0, 14, 0), '#ff6a1f'], [new THREE.ConeGeometry(8, 22, 6).translate(3, 10, 9), '#ffcf33'], [new THREE.ConeGeometry(9, 20, 6).translate(-7, 9, 6), '#ff9a2a']], { material: glow })

/** Just outside the car's corners: close enough that cars side by side keep their rings apart. */
const RING = 34
/** The shield rings for 0 to `count` shields left, and the white one while nothing can hit the car. */
export function shieldRings(count) {
  const arc = (r, i, n, c, y) => [new THREE.TorusGeometry(RING, r, 4, 14, TAU / n - (n > 1 ? 0.28 : 0)).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - (i * TAU) / n - 0.14).scale(1, 0.5, 1).translate(0, y, 0), c]
  const rings = Array.from({ length: count + 1 }, (_, left) => {
    const parts = []
    for (let i = 0; i < count; i++) parts.push(...(i < left ? [arc(3, i, count, '#0b3a5c', 2), arc(1.9, i, count, '#7fe3ff', 4)] : [arc(1.6, i, count, '#4a4068', 3)]))
    return toGeometry(solid(parts, true))
  })
  const all = (c) => toGeometry(solid([arc(2.9, 0, 1, '#4a4068', 2), arc(1.9, 0, 1, c, 4)], true))
  return { rings, safe: all('#ffffff'), hit: rings.map((_, left) => toGeometry(solid(Array.from({ length: count }, (_, i) => arc(i < left ? 3 : 1.6, i, count, i < left ? '#ffffff' : '#4a4068', 5)), true))) }
}
export const ringMaterial = glow

// --- Things in a fight ---
/** The striped bumper on its arm, pointing right. */
export function createBumper() {
  const parts = [[box(40, 5, 5, 28, 14, 0), DARK]]
  for (let i = -3; i <= 3; i++) parts.push([box(9, 22, 12.4).translate(58, 15, 0).rotateY(-i * 0.21), i % 2 ? '#fff4ee' : '#e23a28'])
  return mesh(parts)
}
export const createRocket = () => mesh([[cyl(5.5, 5.5, 28, 8).rotateZ(Math.PI / 2), '#f0ece6'], [new THREE.ConeGeometry(5.5, 12, 8).rotateZ(-Math.PI / 2).translate(20, 0, 0), '#ff4a37'], [box(9, 1.6, 22, -13, 0, 0), '#ff4a37'], [box(9, 18, 1.6, -13, 0, 0), '#ff4a37']])
export const createMine = () => mesh([[lumpy(13, 1, 0).translate(0, 9, 0), DARK], ...Array.from({ length: 8 }, (_, i) => [box(6, 5, 5, 14, 8, 0).rotateY((i * TAU) / 8), '#4a4562']), [cyl(5, 5, 5, 8, 0, 21, 0), '#ff4b3a']])
export const createCrate = () => mesh([[box(32, 32, 32, 0, 16, 0), '#f2b062'], ...[-1, 1].flatMap((s) => [[box(35, 5, 35, 0, 16 + s * 14, 0), '#b9743a']]), [box(6, 1, 15, 0, 33, -5), '#fff4e6'], [box(6, 1, 5, 0, 33, 9), '#fff4e6']], { plain: false })
export const boltGeometry = () => new THREE.CapsuleGeometry(3.6, 26, 2, 7).rotateZ(Math.PI / 2)
export const ballGeometry = (r) => new THREE.IcosahedronGeometry(r, 1)

export const createBomb = () => mesh([[new THREE.IcosahedronGeometry(15, 1), DARK], [cyl(5, 6, 8, 8, 0, 16, 0), '#ffcf33'], [new THREE.IcosahedronGeometry(4, 0).translate(0, 23, 0), '#ff7a1f']])
const RUBBER = ['#f4efe6', '#e23a28']
export const createTyre = (i) => {
  const m = mesh([[new THREE.TorusGeometry(12, 6.6, 6, 10).rotateX(Math.PI / 2), RUBBER[i % 2]]], { plain: false })
  return m
}
const baleParts = (x, y, z) => [[box(34, 20, 24, x, y, z), '#e8bd5a'], [box(5, 21, 25, x - 8, y, z), '#b98a35'], [box(5, 21, 25, x + 8, y, z), '#b98a35']]
export const createBale = () => mesh(baleParts(0, 10, 0), { plain: false })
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
/** The standing traps: a pair of tyre stacks, and a pair of oil barrels. */
export const createTrap = {
  bales: () => mesh([...baleParts(-18, 10, 0), ...baleParts(18, 10, 0), ...baleParts(0, 31, 0)], { plain: false }),
  tyres: () => mesh([-17, 17].flatMap((x, j) => Array.from({ length: 5 - j }, (_, i) => [new THREE.TorusGeometry(12, 6.6, 5, 9).rotateX(Math.PI / 2).translate(x, 7 + i * 11, j * 5), RUBBER[(i + j) % 2]])), { plain: false }),
  oil: () => mesh([-17, 17].flatMap((x) => [[cyl(15, 15, 38, 10, x, 19, 0), '#35406b'], [cyl(15.8, 15.8, 4, 10, x, 10, 0), '#ffcf33'], [cyl(15.8, 15.8, 4, 10, x, 29, 0), '#ffcf33'], [cyl(12, 12, 2, 10, x, 38.6, 0), '#4a5a8c']]), { plain: false })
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

/** What lies on the road under a shield to pick up. */
export const createPad = () => mesh([[new THREE.RingGeometry(25, 31, 32).rotateX(-Math.PI / 2), '#7fe3ff'], [new THREE.CircleGeometry(25, 32).rotateX(-Math.PI / 2), '#2b6f9e']], { shadow: false, material: glow })

const SIGN = { speed: ['#ff7a1f', '#a33d00', '#ffffff'], shield: ['#35b6ff', '#0d5f94', '#ffffff'], ammo: ['#ffcf33', '#9c7400', '#3a2b00'] }
/** A perk's sign: board and post apart, the board facing the camera when leaned back by `lean`. */
export function createSign(perk) {
  const [col, dark, ink] = SIGN[perk], s = perk === 'speed' ? shape([[-34, 22], [10, 22], [36, 0], [10, -22], [-34, -22], [-18, 0]]) : perk === 'ammo' ? shape([[-28, -28], [28, -28], [28, 28], [-28, 28]]) : new THREE.Shape()
  if (perk === 'shield') {
    s.moveTo(0, 34)
    s.lineTo(30, 24)
    s.quadraticCurveTo(30, -18, 0, -36)
    s.quadraticCurveTo(-30, -18, -30, 24)
  }
  const slab = (sh, depth, z, c, k = 1) => [new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 6 }).scale(k, k, 1).translate(0, 0, z), c]
  const parts = [slab(s, 7, -7, dark, 1.14), slab(s, 2, 0, '#ffffff', 1.12), slab(s, 1.5, 1.5, col, 0.95)]
  if (perk === 'speed') for (const o of [-12, 6]) parts.push(slab(shape([[o - 7, 13], [o, 13], [o + 11, 0], [o, -13], [o - 7, -13], [o + 3, 0]]), 1, 3, ink))
  if (perk === 'shield') parts.push(slab(s, 1, 3, ink, 0.48))
  if (perk === 'ammo') for (const o of [-13, 0, 13]) parts.push(slab(shape([[o - 4, -15], [o + 4, -15], [o + 4, 6], [o, 17], [o - 4, 6]]), 1, 3, ink))
  return { board: mesh(parts, { material: glow }), post: mesh([[box(6, 30, 6, 0, 14, -8), '#4a3a55']]) }
}
export { THREE }
