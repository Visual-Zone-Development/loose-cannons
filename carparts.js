// What bolts on to a car: each part of parts.js at each of its two levels, the weapon as it grows, and the garage where they are put on.
// The same parts show on every car in a race, so you can see what a rival has.
import { THREE, box, createCar, cyl, glow, painted, solid, toGeometry } from './models.js'
import { CAR_IDS, levelOf, powerOf } from './parts.js'

const TAU = Math.PI * 2, DARK = '#2b2840', STEEL = '#aeb7ca', GOLD = '#ffcf33'
const mesh = (parts, material = painted) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, material === glow)), material)
  m.castShadow = m.receiveShadow = true
  return m
}
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n)
const wheel = (r, w, x, z, c = '#262033') => [[cyl(r, r, w, 14).rotateX(Math.PI / 2).translate(x, r, z), c], [cyl(r * 0.55, r * 0.55, w + 1, 8).rotateX(Math.PI / 2).translate(x, r, z), '#e9e2dc']]
const four = (r, w, out) => [[-17, -1], [-17, 1], [18, -1], [18, 1]].flatMap(([x, s]) => wheel(r, w, x, s * out))
const studs = (r, out) => [[-17, -1], [-17, 1], [18, -1], [18, 1]].flatMap(([x, s]) => Array.from({ length: 10 }, (_, i) => [box(2.4, 2.4, 8).translate(0, r, 0).rotateZ((i / 10) * TAU).translate(x, r, s * out), GOLD]))
const spike = (x, z, t) => [cone(3, 13, 5).rotateZ(-Math.PI / 2).rotateY(t).translate(x, 11, z), '#e4e8f2']
/** Each part at each level: [group of solids, glowing solids]. on: 'top' leans and lifts with the body, 'ground' stays with the wheels. */
const PARTS = {
  speed: [
    () => [[[box(15, 6, 13, 18, 20, 0), DARK], [box(4, 7, 14, 26, 21, 0), STEEL], [box(2, 4, 11, 28.2, 21, 0), '#16121f']]],
    () => [[[box(17, 9, 15, 17, 21, 0), STEEL], ...[-5, 0, 5].flatMap((x) => [-7, 7].map((z) => [cyl(1.9, 1.9, 9, 7).rotateX(z > 0 ? 0.6 : -0.6).translate(17 + x, 26, z), GOLD])), [cyl(5, 5, 5, 12, 17, 29, 0), '#e8402f'], ...[-17, 17].flatMap((z) => [[cyl(2.3, 2.3, 34, 8).rotateZ(Math.PI / 2).translate(-4, 6, z), STEEL], [cyl(3, 3, 5, 8).rotateZ(Math.PI / 2).translate(-23, 6, z), DARK]])]]
  ],
  boost: [
    () => [[-8, 8].flatMap((z) => [[cyl(4.4, 3.4, 13, 10).rotateZ(Math.PI / 2).translate(-33, 13, z), STEEL]]), [-8, 8].map((z) => [cone(3.4, 12, 8).rotateZ(Math.PI / 2).translate(-45, 13, z), '#4db8ff'])],
    () => [[[cyl(8.5, 8.5, 30, 14).rotateZ(Math.PI / 2).translate(-27, 25, 0), '#f3ede2'], [cone(8.5, 13, 14).rotateZ(-Math.PI / 2).translate(-5.5, 25, 0), '#e8402f'], [cyl(9.5, 7, 6, 14).rotateZ(Math.PI / 2).translate(-43, 25, 0), DARK], ...[0, 1, 2].map((i) => [box(12, 11, 1.8, -36, 13, 0).rotateX((i / 3) * TAU).translate(0, 25, 0), '#e8402f'])], [[cone(7, 26, 10).rotateZ(Math.PI / 2).translate(-59, 25, 0), '#e05cff'], [cone(4, 17, 8).rotateZ(Math.PI / 2).translate(-54, 25, 0), '#ffffff']]]
  ],
  grip: [() => [four(8.6, 9, 17)], () => [[...four(10.4, 12, 19), ...studs(10.4, 19)]]],
  armour: [
    () => [[[box(32, 11, 3, -2, 13, 18), STEEL], [box(32, 11, 3, -2, 13, -18), STEEL], [box(3, 12, 32, -31, 12, 0), STEEL], [box(13, 2.4, 25, 20, 18.6, 0), STEEL], ...[-14, 10].flatMap((x) => [20, -20].map((z) => [cyl(1.5, 1.5, 1, 6).rotateX(Math.PI / 2).translate(x, 14, z), GOLD]))]],
    () => [[[box(36, 13, 4, -2, 13, 19), '#7e889e'], [box(36, 13, 4, -2, 13, -19), '#7e889e'], [box(3, 14, 34, -31, 13, 0), '#7e889e'], [box(14, 3, 27, 20, 19, 0), '#7e889e'], ...[-18, -6, 6].flatMap((x) => [spike(x, 26, -Math.PI / 2), spike(x, -26, Math.PI / 2)]), ...[-9, 0, 9].flatMap((z) => [spike(36, z, 0), spike(-38, z, Math.PI)])]]
  ],
  weight: [
    () => [[...[-9, 0, 9].map((z) => [box(3, 13, 3, 33, 12, z), DARK]), [box(3.4, 3, 32, 34, 18, 0), DARK], [box(3.4, 3, 32, 34, 8, 0), DARK]]],
    () => [[...[-1, 1].flatMap((s) => [[box(22, 17, 3).rotateY(s * 0.62).translate(37, 9, s * 10.5), '#f5b820'], [box(23, 3, 3.6).rotateY(s * 0.62).translate(37, 18, s * 10.5), DARK], [box(7, 4, 3.4).rotateY(s * 0.62).translate(33, 9, s * 13.3), DARK]]), [box(12, 4, 14, 29, 7, 0), DARK]]]
  ],
  lights: [
    () => [[[box(3, 2, 26, 3, 31, 0), DARK], ...[-9, 9].map((z) => [cyl(4.6, 4.6, 4, 12).rotateZ(Math.PI / 2).translate(5, 34, z), DARK])], [-9, 9].map((z) => [cyl(3.7, 3.7, 1, 12).rotateZ(Math.PI / 2).translate(7.6, 34, z), '#fff3a8'])],
    () => [[[box(4, 3, 32, 3, 31, 0), DARK], ...[-13, -4.5, 4.5, 13].map((z) => [cyl(5, 5, 5, 12).rotateZ(Math.PI / 2).translate(5, 36, z), DARK]), ...[-10, 10].map((z) => [cyl(5.4, 5.4, 4, 12).rotateZ(Math.PI / 2).translate(31, 13, z), DARK])], [...[-13, -4.5, 4.5, 13].map((z) => [cyl(4.1, 4.1, 1, 12).rotateZ(Math.PI / 2).translate(8, 36, z), '#fff9c9']), ...[-10, 10].map((z) => [cyl(4.6, 4.6, 1, 12).rotateZ(Math.PI / 2).translate(33.5, 13, z), '#fff9c9'])]]
  ],
  seal: [
    () => [[...[-1, 1].flatMap((s) => [[box(26, 12, 2).rotateX(s * 0.12).translate(-6, 12, s * 18), '#e8b04a'], ...[-14, -6, 2].map((x) => [box(1.6, 12.6, 2.6).rotateX(s * 0.12).translate(x, 12, s * 18), '#a8702a'])]), [box(12, 1.8, 20, 20, 18.4, 0), '#e8b04a']]],
    () => [[...[-1, 1].flatMap((s) => [[box(32, 13, 2.6).rotateX(s * 0.12).translate(-4, 12, s * 18.4), '#ffd36a'], ...[-16, -8, 0, 8].map((x) => [box(1.8, 13.6, 3.2).rotateX(s * 0.12).translate(x, 12, s * 18.4), '#a8702a'])]), [box(13, 2, 22, 20, 18.6, 0), '#ffd36a'], [cyl(4.6, 4.6, 22, 12).rotateX(Math.PI / 2).translate(-24, 25, 0), '#f3ede2'], [cyl(4.8, 4.8, 4, 12).rotateX(Math.PI / 2).translate(-24, 25, 0), '#e8402f']], [[box(6, 1.4, 2, 20, 20.2, 0), '#ffffff'], [box(2, 1.4, 6, 20, 20.2, 0), '#ffffff']]]
  ]
}
/** How far a lift kit raises the body. */
export const LIFT = [0, 6, 13]
const springs = (up) => [[-17, -11], [-17, 11], [18, -11], [18, 11]].flatMap(([x, z]) => Array.from({ length: 4 }, (_, i) => [new THREE.TorusGeometry(3.4, 0.9, 5, 12).rotateX(Math.PI / 2).translate(x, 6 + (i * (up + 4)) / 4, z), GOLD]))
/** The roof gun: level 1 to 3. */
const GUN = [
  () => [[cyl(7, 8, 5, 10), DARK], [box(24, 4.6, 5.4, 13, 3, 0), DARK], [box(5, 6, 7, 25, 3, 0), '#fff4e6'], [cyl(4, 4.4, 4, 8, 0, 4, 0), GOLD]],
  () => [[cyl(8, 9, 6, 10), DARK], ...[-4, 4].flatMap((z) => [[box(28, 4.6, 4.6, 15, 4, z), DARK], [box(5, 6, 6, 29, 4, z), GOLD]]), [cyl(5, 5.4, 5, 8, 0, 5, 0), GOLD]],
  () => [[cyl(10, 11, 7, 12), DARK], ...[[0, 9], [-6, 2], [6, 2]].flatMap(([z, y]) => [[cyl(2.7, 2.7, 36, 8).rotateZ(Math.PI / 2).translate(19, y + 2, z), STEEL], [cyl(3.7, 3.7, 6, 8).rotateZ(Math.PI / 2).translate(37, y + 2, z), '#ff5a3c']]), [cyl(8, 8, 9, 12).rotateX(Math.PI / 2).translate(-7, 8, 0), GOLD]]
]

/**
 * Everything one car can wear. Made when it is first needed. group: the car, whose wheels stand on the ground; top: what leans with the body; gun:
 * the first weapon's model. Returns { gun, wear(car), at(id) }: gun turns with the aim whatever level it is, at() is the piece last put on for an id.
 */
export function createDress(group, top, gun) {
  const made = {}, holder = new THREE.Group(), guns = [gun], put = (id, level) => {
    const key = id + level
    if (made[key]) return made[key]
    const g = new THREE.Group()
    if (id === 'susp') g.add(mesh(springs(LIFT[level])))
    else {
      const [solidParts, lit] = PARTS[id][level - 1]()
      g.add(mesh(solidParts))
      if (lit) g.add(mesh(lit, glow))
    }
    g.traverse((m) => (m.frustumCulled = false))
    ;(id === 'grip' || id === 'susp' ? group : top).add(g)
    return (made[key] = g)
  }
  holder.position.copy(gun.position)
  gun.position.set(0, 0, 0)
  top.remove(gun)
  holder.add(gun)
  top.add(holder)
  let worn = null
  return {
    gun: holder,
    /** Put on what this car has. Cheap when nothing has changed. */
    wear(car) {
      if (worn === car.parts && worn) return
      worn = car.parts
      for (const id of CAR_IDS) for (const n of [1, 2]) {
        const on = levelOf(car.parts, id) === n
        if (on) put(id, n).visible = true
        else if (made[id + n]) made[id + n].visible = false
      }
      top.position.y = LIFT[levelOf(car.parts, 'susp')]
      const power = powerOf(car)
      if (!guns[power - 1]) {
        guns[power - 1] = mesh(GUN[power - 1]())
        guns[power - 1].frustumCulled = false
        holder.add(guns[power - 1])
      }
      guns.forEach((m, i) => m && (m.visible = i === power - 1))
    },
    at: (id) => (id === 'gun' ? holder : made[id + levelOf(worn, id)])
  }
}

/** The garage: your car on a turntable. show(parts, drop) puts parts on, the one named falling from above; step(dt) before each picture. */
export function createGarage() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1.6, 10, 2000), sun = new THREE.DirectionalLight('#fff0dc', 2.6)
  scene.background = new THREE.Color('#2f2660')
  sun.position.set(120, 220, 140)
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 130, bottom: -130, near: 10, far: 600 })
  const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2a2256' }))
  floor.receiveShadow = true
  floor.position.y = -6.3
  const { group, top, gun, front } = createCar(0), dress = createDress(group, top, gun)
  scene.add(sun, new THREE.HemisphereLight('#cdc6ff', '#4a3a6a', 2), floor, mesh([[cyl(74, 80, 6, 40, 0, -3.2, 0), '#3b3272'], [cyl(68, 68, 0.8, 40, 0, 0, 0), '#50449a']]), group)
  for (const w of front) w.rotation.y = 0
  const sparks = [], shape = new THREE.IcosahedronGeometry(1.7, 0), paints = [GOLD, '#ffffff', '#ff7a1f'].map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false }))
  let turn = 0.6, fall = null, dip = 0, lift = 0
  const burst = () => {
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(shape, paints[i % 3]), a = Math.random() * TAU, v = 60 + Math.random() * 130
      m.position.set(Math.cos(a) * 22, 18, Math.sin(a) * 18)
      scene.add(m)
      sparks.push({ m, x: Math.cos(a) * v, z: Math.sin(a) * v, y: 60 + Math.random() * 120, t: 0.6 })
    }
  }
  return {
    scene, camera, sun,
    show(parts, drop = null) {
      if (fall) fall.g.position.y = fall.home
      dress.wear({ parts: { ...parts } })
      lift = top.position.y
      const g = drop && dress.at(drop)
      fall = g ? { g, home: drop === 'gun' ? g.position.y : 0, y: 66, v: 0 } : null
    },
    /** Returns true at the moment a part lands. calm: no spinning, no sparks. */
    step(dt, aspect, calm = false) {
      let landed = false
      if (!calm) turn += dt * 0.45
      group.rotation.y = turn
      if (fall) {
        fall.v += dt * 620
        fall.y = calm ? 0 : Math.max(0, fall.y - fall.v * dt)
        fall.g.position.y = fall.home + fall.y
        if (!fall.y) {
          fall = null
          landed = true
          dip = -4
          if (!calm) burst()
        }
      }
      dip *= Math.exp(-dt * 9)
      top.position.y = lift + dip
      for (const s of sparks) {
        s.t -= dt
        s.y -= 420 * dt
        s.m.position.set(s.m.position.x + s.x * dt, Math.max(0, s.m.position.y + s.y * dt), s.m.position.z + s.z * dt)
        s.m.scale.setScalar(Math.max(0.01, s.t * 1.7))
        if (s.t <= 0) scene.remove(s.m)
      }
      sparks.splice(0, sparks.length, ...sparks.filter((s) => s.t > 0))
      // As much of the car on a tall screen as on a wide one.
      const far = Math.max(1, 1.5 / aspect)
      camera.aspect = aspect
      camera.position.set(134 * far, 128 * far, 222 * far)
      camera.lookAt(0, 5, 0)
      camera.updateProjectionMatrix()
      return landed
    }
  }
}
