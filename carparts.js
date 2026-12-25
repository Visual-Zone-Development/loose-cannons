// What bolts on to a car: each part of parts.js, the weapon as it grows, and the garage where they are put on.
// The same parts show on every car in a race, so you can see what a rival has.
import { THREE, box, createCar, cyl, glow, painted, solid, toGeometry } from './models.js'
import { CAR_IDS, powerOf } from './parts.js'

const TAU = Math.PI * 2, DARK = '#2b2840', STEEL = '#aeb7ca', GOLD = '#ffcf33'
const mesh = (parts, material = painted) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, material === glow)), material)
  m.castShadow = m.receiveShadow = true
  return m
}
const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n)
const wheel = (r, w, x, z, c = '#262033') => [[cyl(r, r, w, 14).rotateX(Math.PI / 2).translate(x, r, z), c], [cyl(r * 0.55, r * 0.55, w + 1, 8).rotateX(Math.PI / 2).translate(x, r, z), '#e9e2dc']]
/** Each part: [solids, glowing solids]. */
const PARTS = {
  // The engine out in the open, and two purple bottles behind the roof.
  nitro: () => [[[box(17, 9, 15, 17, 21, 0), STEEL], ...[-5, 0, 5].flatMap((x) => [-7, 7].map((z) => [cyl(1.9, 1.9, 9, 7).rotateX(z > 0 ? 0.6 : -0.6).translate(17 + x, 26, z), GOLD])), [cyl(5, 5, 5, 12, 17, 29, 0), '#e8402f'], ...[-17, 17].flatMap((z) => [[cyl(2.3, 2.3, 34, 8).rotateZ(Math.PI / 2).translate(-4, 6, z), STEEL], [cyl(3, 3, 5, 8).rotateZ(Math.PI / 2).translate(-23, 6, z), DARK]]), ...[-8, 8].flatMap((z) => [[cyl(5, 5, 24, 12).rotateZ(Math.PI / 2).translate(-27, 25, z), '#a04be0'], [cyl(2.4, 4.4, 5, 10).rotateZ(-Math.PI / 2).translate(-12.6, 25, z), GOLD], [cyl(5.3, 5.3, 3, 12).rotateZ(Math.PI / 2).translate(-27, 25, z), '#f3ede2']])], [-17, 17].map((z) => [cone(3, 11, 8).rotateZ(Math.PI / 2).translate(-31, 6, z), '#c98bff'])],
  // A tall wing, side fins and a scoop to drink the wind of the car ahead.
  sling: () => [[[box(11, 3, 44, -31, 36, 0), '#2fd0c8'], ...[-21, 21].map((z) => [box(15, 13, 2.4, -31, 35, z), DARK]), ...[-8, 8].map((z) => [box(4, 14, 3, -29, 28, z), DARK]), [box(9, 3, 40, 33, 6, 0), '#2fd0c8'], ...[-19, 19].map((z) => [box(12, 8, 2.4, 32, 8, z), DARK]), [box(15, 7, 11, 17, 20, 0), DARK]], [[box(1.4, 4.4, 8.4, 25, 20.4, 0), '#b6fff6'], ...[-13, 0, 13].map((z) => [cone(3, 8, 4).rotateZ(-Math.PI / 2).translate(-30, 38.4, z), '#ffffff'])]],
  // Four fat nozzles pointing down, one at each corner.
  jets: () => [[-23, 17].flatMap((x) => [-21, 21].flatMap((z) => [[cyl(6.5, 5, 13, 12, x, 16, z), STEEL], [cyl(5, 8, 7, 12, x, 7, z), DARK], [cyl(6.9, 6.9, 3, 12, x, 19, z), '#ff7a1f']])), [-23, 17].flatMap((x) => [-21, 21].map((z) => [cyl(6, 2, 4, 10, x, 2.6, z), '#5fd0ff']))],
  // On the turret, so they turn with the aim: a second barrel either side, and the big shell waiting behind.
  twin: () => [[-10, 10].flatMap((z) => [[box(34, 6, 6, 15, 3, z), STEEL], [box(7, 8, 8, 32, 3, z), GOLD], [box(12, 9, 8, -2, 3, z), DARK]])],
  last: () => [[[cyl(8.6, 8.6, 9, 14).rotateZ(Math.PI / 2).translate(-14, 8, 0), DARK], [cyl(9.4, 9.4, 3, 14).rotateZ(Math.PI / 2).translate(-16, 8, 0), GOLD]], [[new THREE.IcosahedronGeometry(8.2, 1).translate(-6, 9, 0), '#ff6a1a'], [new THREE.IcosahedronGeometry(4, 0).translate(-1, 11, 0), '#fff0a0']]]
}
/** The parts that turn with the gun. */
const TURRET = ['twin', 'last']
/** The roof gun: level 1 to 3. */
const GUN = [
  () => [[cyl(7, 8, 5, 10), DARK], [box(24, 4.6, 5.4, 13, 3, 0), DARK], [box(5, 6, 7, 25, 3, 0), '#fff4e6'], [cyl(4, 4.4, 4, 8, 0, 4, 0), GOLD]],
  () => [[cyl(8, 9, 6, 10), DARK], ...[-4, 4].flatMap((z) => [[box(28, 4.6, 4.6, 15, 4, z), DARK], [box(5, 6, 6, 29, 4, z), GOLD]]), [cyl(5, 5.4, 5, 8, 0, 5, 0), GOLD]],
  () => [[cyl(10, 11, 7, 12), DARK], ...[[0, 9], [-6, 2], [6, 2]].flatMap(([z, y]) => [[cyl(2.7, 2.7, 36, 8).rotateZ(Math.PI / 2).translate(19, y + 2, z), STEEL], [cyl(3.7, 3.7, 6, 8).rotateZ(Math.PI / 2).translate(37, y + 2, z), '#ff5a3c']]), [cyl(8, 8, 9, 12).rotateX(Math.PI / 2).translate(-7, 8, 0), GOLD]]
]

/**
 * Everything one car can wear. Made when it is first needed. top: what leans with the body; gun:
 * the first weapon's model. Returns { gun, wear(car), at(id) }: gun turns with the aim whatever level it is, at() is the piece last put on for an id.
 */
function createDress(top, gun) {
  const made = {}, holder = new THREE.Group(), guns = [gun], put = (id) => {
    if (made[id]) return made[id]
    const g = new THREE.Group(), [solidParts, lit] = PARTS[id]()
    g.add(mesh(solidParts))
    if (lit) g.add(mesh(lit, glow))
    g.traverse((m) => (m.frustumCulled = false))
    ;(TURRET.includes(id) ? holder : top).add(g)
    return (made[id] = g)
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
      for (const id of CAR_IDS) {
        if (car.parts?.[id]) put(id).visible = true
        else if (made[id]) made[id].visible = false
      }
      const power = powerOf(car)
      if (!guns[power - 1]) {
        guns[power - 1] = mesh(GUN[power - 1]())
        guns[power - 1].frustumCulled = false
        holder.add(guns[power - 1])
      }
      guns.forEach((m, i) => m && (m.visible = i === power - 1))
    },
    at: (id) => (id === 'gun' ? holder : made[id])
  }
}

/** Car n, ready to wear parts: what createCar gives, `gun` being the turret that turns with the aim, and `dress`. Every car drawn is one of these. */
export function dressedCar(n) {
  const c = createCar(n), dress = createDress(c.top, c.gun)
  return { ...c, body: c.top.children[0], gun: dress.gun, dress }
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
  const { group, top, gun, front, dress } = dressedCar(0)
  scene.add(sun, new THREE.HemisphereLight('#cdc6ff', '#4a3a6a', 2), floor, mesh([[cyl(74, 80, 6, 40, 0, -3.2, 0), '#3b3272'], [cyl(68, 68, 0.8, 40, 0, 0, 0), '#50449a']]), group)
  for (const w of front) w.rotation.y = 0
  const sparks = [], shape = new THREE.IcosahedronGeometry(1.7, 0), paints = [GOLD, '#ffffff', '#ff7a1f'].map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false }))
  let turn = 0.6, fall = null, dip = 0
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
      top.position.y = dip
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
