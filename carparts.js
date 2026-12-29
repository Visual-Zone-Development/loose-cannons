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
// X points down the barrel. Extra gold collars show power without replacing
// the silhouette of the chosen weapon. Only build loadouts that are used.
const ivory = '#fff3d8', carbon = '#17172b', red = '#ff3530'
const muzzle = { blaster: 26, long: 38, scatter: 25, charge: 28, mines: -19, rocket: 17, boomerang: 15, burst: 27 }
const tube = (r, length, x, z = 0, y = 6) => cyl(r,r,length,12).rotateZ(-Math.PI/2).translate(x,y,z)
function weapon(kind, power) {
  const parts = [[cyl(8,10,4,14),carbon],[cyl(8.2,8.2,1.5,14,0,2,0),GOLD]]
  const add = (g,c) => parts.push([g,c])
  if (kind === 'rocket') {
    for (const s of [-1,1]) {
      add(tube(7.5,20,3,s*7.5),ivory)
      add(tube(7.8,6,-4,s*7.5),DARK)
      add(tube(6.6,2,13,s*7.5),carbon)
      for (const a of [-2.7,2.7]) for (const b of [-2.7,2.7])
        add(new THREE.ConeGeometry(2.45,6,8).rotateZ(-Math.PI/2).translate(16,6+a,s*7.5+b),red)
    }
  } else if (kind === 'mines') {
    add(box(22,8,23,-8,5,0),DARK)
    add(cyl(8,8,4,16,-9,10,0),carbon)
    add(cyl(4,4,2,12,-9,13,0),red)
    for (const z of [-11,11]) for (let i = 0; i < 5; i++)
      add(box(4,10,3,-16+4*i,6,z),i%2 ? carbon : GOLD)
  } else if (kind === 'boomerang') {
    add(cyl(10,11,6,16,0,5,0),DARK)
    for (const s of [-1,1]) {
      add(box(22,5,6).rotateY(-s*.55).translate(5,9,s*6),ivory)
      add(box(16,2,3).rotateY(-s*.55).translate(5,12,s*6),'#08efce')
    }
  } else if (kind === 'charge') {
    add(tube(7,15,1),DARK)
    for (const z of [-8,8]) {
      add(box(25,9,6,14,7,z),ivory)
      add(box(19,2,4,15,12,z),'#ae35ff')
      add(box(5,10,7,25,7,z),GOLD)
    }
    add(new THREE.IcosahedronGeometry(6,1).translate(11,7,0),'#dc68ff')
  } else if (kind === 'long') {
    add(box(40,8,9,13,6,0),carbon)
    add(box(35,2,4,16,10,0),'#51edff')
    for (const z of [-5,5]) add(box(36,6,2,16,7,z),STEEL)
    add(box(7,11,13,35,6,0),DARK)
    add(box(2,5,6,39,6,0),'#b7faff')
  } else if (kind === 'burst') {
    add(tube(8,14,1),DARK)
    for (const [z,y] of [[-4,5],[4,5],[0,11]]) {
      add(tube(3.4,22,16,z,y),STEEL)
      add(tube(3.7,4,24,z,y),GOLD)
      add(tube(2.5,1,27,z,y),carbon)
    }
    add(tube(8,3,16),DARK)
  } else if (kind === 'scatter') {
    add(tube(6,16,3),red)
    add(cyl(11,5,17,14).rotateZ(-Math.PI/2).translate(15,7,0),STEEL)
    add(tube(11.5,4,23,0,7),GOLD)
    add(tube(9.5,1,25,0,7),carbon)
  } else {
    add(tube(7,14,0),red)
    add(tube(7.5,4,6),ivory)
    add(tube(4.8,18,16),DARK)
    add(tube(5.6,6,23),STEEL)
    add(tube(3.9,1,26),carbon)
  }
  for (let i = 1; i < power; i++) add(box(3,12,18,-4*i,7,0),GOLD)
  const model = mesh(parts)
  model.name = kind
  model.frustumCulled = false
  return model
}

function createDress(top, holder) {
  const made = {}, guns = new Map()
  const put = id => {
    if (made[id]) return made[id]
    const g = new THREE.Group(), [solidParts, lit] = PARTS[id]()
    g.add(mesh(solidParts))
    if (lit) g.add(mesh(lit, glow))
    g.traverse(m => (m.frustumCulled = false))
    ;(TURRET.includes(id) ? holder : top).add(g)
    return (made[id] = g)
  }
  const effects = new THREE.Group()
  const flash = mesh([[cone(8,26,7).rotateZ(-Math.PI/2).translate(11,0,0),'#ffad16'],
    [cone(5,32,6).rotateZ(-Math.PI/2).translate(16,0,0),'#fffee0'],
    ...[-1,1].map(s => [cone(3,18,5).rotateZ(-Math.PI/2).rotateY(s*.72).translate(6,0,-s*6),'#ffeb85'])],glow)
  const orb = mesh([[new THREE.IcosahedronGeometry(7,1),'#ffbdff']],glow)
  for (const m of [flash,orb]) {
    m.visible = m.castShadow = m.receiveShadow = m.frustumCulled = false
    effects.add(m)
  }
  holder.add(effects)
  let worn, active, kind, power
  return {
    gun: holder,
    wear(car) {
      const extra = car.extra?.kind
      const chosen = car.gun?.kind ?? (extra === 'mine' ? 'mines' : extra) ?? car.parts?.gun ?? 'blaster'
      const next = Object.hasOwn(muzzle,chosen) ? chosen : 'blaster'
      const level = powerOf(car)
      if (worn === car.parts && kind === next && power === level) return
      worn = car.parts
      kind = next
      power = level
      for (const id of CAR_IDS) {
        if (car.parts?.[id]) put(id).visible = true
        else if (made[id]) made[id].visible = false
      }
      if (active) active.visible = false
      const key = kind + power
      if (!guns.has(key)) {
        guns.set(key,weapon(kind,power))
        holder.add(guns.get(key))
      }
      active = guns.get(key)
      active.visible = true
      active.scale.setScalar(.82 + (power-1)*.08)
    },
    animate(kick, load, charge) {
      const rack = kind === 'mines'
      active.position.x = (rack ? 1 : -1) * (kick*5 + load*3)
      active.rotation.z = load * .22
      flash.visible = kick > .45 && !rack
      flash.position.set(muzzle[kind]*active.scale.x + active.position.x,7,0)
      flash.scale.setScalar(kick)
      orb.visible = kind === 'charge' && charge > 0
      orb.position.set(19*active.scale.x,6,0)
      orb.scale.setScalar(.4+charge)
    },
    at: id => id === 'gun' ? holder : made[id]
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
  const { group, top, front, dress } = dressedCar(0)
  scene.add(sun, new THREE.HemisphereLight('#cdc6ff', '#4a3a6a', 2), floor, mesh([[cyl(74,80,6,64,0,-3.2,0),'#161835'],[cyl(70,71,1,64,0,-.3,0),GOLD],
    [cyl(68,68,.8,64,0,0,0),'#35426f'],[cyl(55,55,.6,64,0,.22,0),'#243153'],
    ...Array.from({length:48},(_,i)=>[box(i%4 ? 3 : 8,.4,1,63,.5,0).rotateY(i*TAU/48),i%4 ? STEEL : GOLD])]), group)
  for (const w of front) w.rotation.y = 0
  const sparks = [], shape = new THREE.IcosahedronGeometry(1.7, 0), paints = [GOLD, '#ffffff', '#ff7a1f'].map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false }))
  let turn = -0.33, fall = null, dip = 0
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
      camera.position.set(118 * far, 108 * far, 190 * far)
      camera.lookAt(0, 5, 0)
      camera.updateProjectionMatrix()
      return landed
    }
  }
}
