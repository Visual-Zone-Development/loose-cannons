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
      parts.push([g.translate(0,y,0),c])
      if (theme === 'pinewood') {
        const frost = new THREE.ConeGeometry(r*.82,h*.77,9,1,true)
        parts.push([frost.translate(0,y+h*.16,0), y >= 78 ? '#f6fdff' : '#bed9f2'])
      }
    }
    return solid(parts)
  },
  oak: (theme) => solid([[cyl(5, 9, 34, 6, 0, 16, 0), '#6d4736'], ...[[0, 58, 0, 30, '#4f8f45'], [20, 48, 8, 21, '#457f42'], [-19, 50, 10, 22, '#4a8a44'], [4, 50, -20, 22, '#3f783f'], [6, 78, 4, 20, '#66a34c'], [-10, 72, -8, 18, '#5b9a49']].map(([x, y, z, r, c]) => [lumpy(r, 1, 0.12).translate(x, y, z), theme === 'timber' ? (y > 55 ? '#ef9e33' : '#bb5329') : c])]),
  palm: () => {
    const parts = []
    for (let i = 0; i < 6; i++) parts.push([cyl(4 - i * 0.3, 5 - i * 0.3, 17, 6, i * i * 0.6, 8 + i * 15, 0), i % 2 ? '#8a6248' : '#7a543f'])
    // A folded blade with a tapered tip and a central vein.
    for (let i = 0; i < 10; i++) {
      const points = [], scale = i%2 ? .83 : 1
      for (const side of [-1,1]) for (let j = 0; j < 5; j++) {
        const edge = (k,v) => [k*12, 9-k*k*1.65-v*3, side*v*(1+Math.sin(k*Math.PI/5)*10)]
        const q = [edge(j,0),edge(j,1),edge(j+1,1),edge(j+1,0)]
        for (const t of side > 0 ? [0,1,2,0,2,3] : [0,2,1,0,3,2]) points.push(...q[t])
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(points,3))
      parts.push([g.scale(scale,scale,scale).rotateY(i*TAU/10).translate(16,90+i%2*5,0),
        i%2 ? '#89c72b' : '#1a9c57'])
    }
    for (let i = 0; i < 3; i++) parts.push([lumpy(6,0,.1).translate(14+i*5,89,5-i*4),'#854520'])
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
// Sweep rounded cross sections from tail to nose. Split the painted stripes
// into the skin so they follow the curves without any overlapping decals.
export function coachwork(sections, base, stripe, stripeOffset = 0) {
  const vertices = [], indices = [], paints = []
  for (const [x, floor, roof, w] of sections) {
    const h = roof - floor
    const ring = [[0,-w*.68],[.18,-w*.97],[.61,-w],[.87,-w*.92],[.98,-w*.72],
      [1, -6+stripeOffset],[1.01,-1+stripeOffset],[1.01,1+stripeOffset],[1,6+stripeOffset],
      [.98,w*.72],[.87,w*.92],[.61,w],[.18,w*.97],[0,w*.68]]
    const start = vertices.length / 3
    for (const [t,z] of ring) vertices.push(x, floor + t*h, z)
    if (start) for (let j = 0; j < ring.length; j++) {
      const a = start + j, b = start + (j+1)%ring.length, n = ring.length
      indices.push(a-n,b-n,a, a,b-n,b)
      const paint = j === 5 || j === 7 ? stripe : base
      paints.push(paint,paint)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  // Flat separate end caps leave a hard crease against the corner radii.
  const skin = g.toNonIndexed(), colors = [], c = new THREE.Color()
  for (const paint of paints) {
    c.set(paint)
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b)
  }
  const positions = Array.from(skin.attributes.position.array)
  const normals = Array.from(skin.attributes.normal.array)
  c.set(base)
  const count = vertices.length / (3*sections.length)
  for (const sign of [-1,1]) {
    const start = sign < 0 ? 0 : (sections.length-1)*count
    for (let i = 1; i < count-1; i++) {
      for (const j of sign > 0 ? [0,i,i+1] : [0,i+1,i]) {
        const offset = 3*(start+j)
        positions.push(vertices[offset],vertices[offset+1],vertices[offset+2])
        normals.push(sign,0,0)
        colors.push(c.r,c.g,c.b)
      }
    }
  }
  skin.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  skin.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  skin.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return skin
}

// Each vehicle has its own enamel so a hit only lights up that vehicle.
export function createEnamel() {
  const lacquer = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 52, specular: '#abb5c8' })
  lacquer.userData.kind = 'enamel'
  return lacquer
}

export function wheelParts(x, y, z, scale, hub, rim) {
  const disc = (r, w) => cyl(r * scale, r * scale, w * scale, 20).rotateX(Math.PI / 2).translate(x, y, z)
  return [[disc(8, 8), '#161526'], [disc(5.9, 8.4), rim], [disc(5, 8.7), DARK], [disc(2.1, 9.6), hub],
    ...[0, 1, 2].map(i => [box(9.3 * scale, 1.15 * scale, 9 * scale).rotateZ(i * Math.PI / 3).translate(x, y, z), '#c5d8e8'])]
}

export function createCar(n) {
  const [c, trim] = PAINT[n], rubber = '#161526', glass = '#112541', chrome = '#c5d8e8'
  const hatch = n === 1, truck = n === 2, tuner = n === 3
  const high = truck || hatch, hood = high ? 19 : 16, roof = high ? 30 : 27
  const rear = hatch ? -23 : truck ? -11 : -18, offset = tuner ? 1.4 : 0
  const lacquer = createEnamel()
  const skin = (sections, paint, stripe) => {
    const part = new THREE.Mesh(coachwork(sections,paint,stripe,offset),lacquer)
    part.castShadow = part.receiveShadow = true
    return part
  }
  const shell = skin([[-31,6,hood-1,13],[-29,4,hood+1,16],[-21,4,hood+2,17],
    [-10,4,hood+1,16],[5,4,hood,16],[19,4,hood,17],[27,4,hood-1,16],
    [31,6,hood-(high ? 2 : 5),13]],c,trim)
  const canopy = skin([[rear-4,hood-2,hood+2,14],[rear,hood-1,roof-3,13],
    [rear+3,hood-1,roof,13],[2,hood-1,roof,13],[5,hood-1,roof-2,13],
    [high ? 12 : 15,hood-2,hood+.5,14]],glass,glass)
  const cap = skin([[rear,roof-3,roof-1,11],[rear+3,roof-2,roof+1,12],
    [1,roof-2,roof+1,12],[5,roof-3,roof-1,11]],c,trim)
  // End plates, deep grille, splitter and two inset headlight clusters.
  const body = [
    [box(2,6,16,31,9,0),rubber],[box(4,2,31,29,4,0),rubber],
    [box(3,3,31,-30,5,0),rubber],[box(2,4,25,-31,12,0),rubber]]
  for (const y of [7.5,9,10.5]) body.push([box(1,.35,14,32,y,0),chrome])
  const lamps = []
  const wheel = (x, z) => wheelParts(x, 8, z, 1, c, truck ? chrome : trim)
  for (const s of [-1,1]) {
    for (const x of [-19,19]) {
      const arch = (r,tube,z) => new THREE.TorusGeometry(r,tube,7,20,Math.PI).translate(x,8,s*z)
      body.push([arch(8.8,1.35,17.5),rubber],[arch(9.9,1.55,16.4),c])
    }
    body.push(...wheel(-19,s*16), [box(24,2.5,2,0,6,s*16),rubber],
      [box(22,.9,1.5,0,7.6,s*16.5),trim],[box(5,2.5,4,7,hood+2,s*16),c],
      [box(1.5,roof-hood,1,-6,hood+4,s*13),rubber],
      [box(4,4,7,29,hood-4,s*11),rubber],
      [box(6,.85,1.5,-7,hood-3,s*16),chrome],
      [box(5,1.2,2.5,20,hood+.4,s*8.5),rubber],[box(2,3,8,-31,13,s*10),'#ca1422'],
      [cyl(1.8,1.8,5,10).rotateZ(Math.PI/2).translate(-31,5,s*9),chrome],
      [cyl(1.3,1.3,1,10).rotateZ(Math.PI/2).translate(-33.3,5,s*9),rubber])
    lamps.push([box(3,2.7,6,30.2,hood-3.5,s*11),'#fff2bd'],[box(2,1.4,6,-32,13,s*10),'#ff4733'])
    if (high) {
      body.push([cyl(3,3,3,14).rotateZ(Math.PI/2).translate(32,9,s*6),chrome])
      lamps.push([cyl(2.35,2.35,1.2,14).rotateZ(Math.PI/2).translate(33.6,9,s*6),'#ffdf88'])
    }
    if (!truck) {
      body.push([box(2,8,2,-27,hood+4,s*11),rubber],[box(7,tuner ? 8 : 4,2,-27,hood+8,s*17),c])
    } else body.push([box(17,3,3,-22,21,s*13),c],[box(3,8,2,-14,24,s*12),chrome])
  }
  if (truck) body.push([box(16,1,22,-22,21,0),rubber],[box(3,2,26,-14,28,0),chrome])
  else body.push([box(tuner ? 8 : 5,2,34,-27,hood+8,0),tuner ? DARK : c])
  const group = new THREE.Group(), front = [-16,16].map(z => {
    const w = mesh(wheel(0,0))
    w.position.set(19,0,z)
    return w
  })
  shell.add(canopy,cap,mesh(body),mesh(lamps,{material:glow,shadow:false}))
  // Rounded fender shoulders close the space above the wheel wells.
  const flares = []
  for (const s of [-1,1]) for (const x of [-19,19]) {
    const g = new THREE.SphereGeometry(1,16,10).scale(11.7,5.7,5.1)
    g.translate(x,high ? 14.4 : 13.2,s*14)
    flares.push(g.toNonIndexed())
  }
  const panels = new THREE.BufferGeometry()
  for (const attr of ['position','normal']) panels.setAttribute(attr,new THREE.Float32BufferAttribute(
    flares.flatMap(g => Array.from(g.attributes[attr].array)),3))
  const paint = new THREE.Color(c)
  const tint = new Float32Array(panels.attributes.position.count*3)
  for (let i = 0; i < tint.length; i+=3) paint.toArray(tint,i)
  panels.setAttribute('color',new THREE.BufferAttribute(tint,3))
  const shoulders = new THREE.Mesh(panels,lacquer)
  shoulders.castShadow = shoulders.receiveShadow = true
  shell.add(shoulders)
  const gun = new THREE.Group(), gunScale = 0.85
  gun.scale.setScalar(gunScale)
  gun.position.set(truck ? -1 : -3, roof + 2.6, 0)
  const top = new THREE.Group()
  const brakeLights = mesh([-11, 11].map(z => [box(3.2, 4, 7, -32, 13, z), '#ff3821']), { shadow: false, material: glow })
  brakeLights.visible = false
  // Small exposed metal chips appear progressively on the leading edges.
  const chips = mesh(Array.from({length:12},(_,i) => {
    const s = i%2 ? -1 : 1
    const x = i%3 ? 15+i%9 : -19
    return [box(3+i%4,.7,1.3).rotateY(.38*s).translate(x,
      (high ? 20 : 18.7)-Math.abs(Math.abs(x)-19)*.24,s*(12+i%4)),i%3 ? '#534152' : chrome]
  }),{shadow:false})
  chips.visible = false
  const barrel = (r,w,x,z) => cyl(r,r,w,14).rotateZ(-Math.PI/2).translate(x,5,z)
  const mount = mesh([[cyl(9,10,5,16),rubber],[cyl(8,9,2,16,0,3,0),'#fcb43a'],
    [box(11,6,23,0,4,0),rubber],[box(8,3,12,0,8,0),c]])
  // Keep each barrel on its firing line as the turret shrinks.
  const sides = [-11 / gunScale, 11 / gunScale]
  const cannons = mesh(sides.flatMap(z => [
    [barrel(6,14,3,z),c],[barrel(6.3,3,9,z),'#fff4d9'],
    [barrel(4.1,23,21,z),rubber],[barrel(5.3,7,31,z),chrome],
    [barrel(5.5,2,34,z),'#ffb525'],[barrel(3.6,1,35,z),rubber],
    ...[14,18,22].map(x => [barrel(4.6,1.3,x,z),chrome])
  ]))
  const flash = mesh(sides.flatMap(z => [
    [new THREE.ConeGeometry(7,24,7).rotateZ(-Math.PI/2).translate(45,5,z),'#ffac15'],
    [new THREE.ConeGeometry(4,31,6).rotateZ(-Math.PI/2).translate(50,5,z),'#fffeda'],
    ...[-1,1].map(s => [new THREE.ConeGeometry(3,17,5).rotateZ(-Math.PI/2).rotateY(s*.72)
      .translate(41,5,z-s*6),'#ffea75'])
  ]), { material: glow, shadow: false })
  flash.visible = false
  const rounds = mesh(Array.from({length:7},(_,i) =>
    [box(4,1,1.35,0,10,2*i-6),'#ffdd4a']), {material: glow, shadow: false})
  cannons.name = 'barrels'
  flash.name = 'muzzle'
  rounds.name = 'clip'
  gun.add(mount, cannons, flash, rounds)
  top.add(shell, gun, brakeLights, chips)
  group.add(top, ...front)
  group.name = 'car'
  gun.name = 'gun'
  return { group, top, body: shell, gun, front, brakeLights, chips, lacquer, cannons, flash, rounds }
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
