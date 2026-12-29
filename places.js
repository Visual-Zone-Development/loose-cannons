// Distinct landmarks on the approach as well as the outside routes.
// Static pieces use the same tile batching and sight checks as the rest of the track.
import { THREE, box, cyl, solid, toGeometry, lumpy } from './models.js'
import { N, LIMIT, trackId } from './sim.js'
import { side } from './course.js'
import { MOMENTS, lanes } from './moments.js'
import { CROSSINGS } from './crossings.js'

const red = '#e54128', navy = '#27334d', ivory = '#fff0cb'
const colours = ['#f52958', '#ffac16', '#06bcb2', '#9957ec']
const ball = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)

function bunting() {
  const parts = []
  for (const s of [-1, 1]) parts.push([cyl(2, 3, 65, 6, 55*s, 32, 0), ivory])
  for (let i = 0; i < 9; i++) {
    const x = (i-4)*12, y = 52 + x*x/240
    parts.push([box(13, 1.7, 2, x, y, 0), navy],
      [cyl(7, .2, 16, 4, x, y-8, 0), colours[i%4]])
  }
  return solid(parts, true)
}

function balloon(colour) {
  const parts = [[box(22, 15, 22, 0, 9, 0), '#b56b36'], [box(25, 4, 25, 0, 17, 0), '#faab4c']]
  for (const s of [-1, 1]) parts.push([cyl(1.4, 1.4, 27, 5, s*9, 28, 0), navy])
  for (let i = 0; i < 12; i++) {
    const panel = new THREE.SphereGeometry(42, 3, 7, i*Math.PI/6, Math.PI/6)
    parts.push([panel.scale(1, 1.22, 1).translate(0, 89, 0), i%3 ? colour : ivory])
  }
  for (const y of [46,126]) {
    parts.push([new THREE.TorusGeometry(23,2.5,5,16).rotateX(Math.PI/2).translate(0,y,0),ivory])
  }
  parts.push([cyl(10,11,6,12,0,140,0),colour],[cyl(5,9,13,8,0,30,0),'#ffa323'])
  return solid(parts, true)
}

function mill() {
  const parts = [[box(122, 56, 90, 0, 28, 0), '#854027'], [box(45, 46, 92, 0, 23, 0), '#392d34']]
  for (const s of [-1, 1]) {
    parts.push([box(140, 7, 60).rotateX(s*.45).translate(0, 69, s*26), '#204448'],
      [box(22, 16, 94, s*41, 34, 0), '#ffbf4e'])
  }
  parts.push([box(18, 92, 18, 40, 48, -18), '#603942'], [box(23, 7, 23, 40, 94, -18), '#df8340'])
  return solid(parts, true)
}

function chalet() {
  return solid([[box(82, 49, 70, 0, 25, 0), '#995238'],
    [box(14, 76, 14, 26, 44, -16), '#663b3a'],
    ...[-1, 1].flatMap(s => [
      [box(102, 10, 54).rotateX(s*.6).translate(0, 63, s*21), '#f6fcff'],
      [box(19, 18, 73, s*24, 30, 0), '#ffb12a'],
      [box(3, 22, 75, s*24, 30, 0), '#743729']])], true)
}

function teaHouse() {
  const walls = [], light = []
  for (const s of [-1,1]) {
    for (const i of [-2,-1,0,1,2]) {
      const x = i*25
      light.push([ball(6,x,36,s*47),i%2 ? '#ff4819' : '#ffb33e'])
      walls.push([box(3,17,3,x,39,s*47),navy])
    }
    for (const i of [-1,1]) light.push([box(4,2,94,s*58,56+i*3,0),'#dc4719'])
  }
  for (const y of [0, 48]) {
    const w = y ? 86 : 118
    walls.push([box(w, 41, 66, 0, y+21, 0), '#8a2024'], [box(w+20, 6, 84, 0, y+42, 0), red],
      [box(w+28, 6, 90, 0, y+47, 0), navy])
    for (const s of [-1, 1]) {
      walls.push([box(w+25, 5, 50).rotateX(.33*s).translate(0, y+55, s*22), '#3e3757'])
      for (let i = -2; i <= 2; i++) {
        const x = i*w*.18
        light.push([box(w*.14, 21, 3, x, y+24, s*34), i%2 ? '#ff9a37' : '#ffcf6f'])
        walls.push([box(2, 23, 4, x, y+24, s*36), navy])
      }
    }
  }
  return [solid(walls, true), solid(light, true)]
}

function blossom() {
  return solid([[cyl(5, 9, 54, 6, 0, 26, 0), '#4b263c'],
    ...[[-21, 54, 8], [17, 62, 0], [0, 74, -9], [6, 48, 20]].map(([x,y,z], i) =>
      [lumpy(30, 1, .2).translate(x,y,z), ['#e86897', '#ff8eb3', '#ffbad5', '#bc436d'][i]])])
}

function beacon() {
  const parts = [[cyl(13, 24, 59, 8, 0, 30, 0), ivory], [cyl(17, 21, 19, 8, 0, 29, 0), red],
    [cyl(21, 21, 6, 8, 0, 60, 0), navy], [cyl(0, 20, 17, 8, 0, 89, 0), red]]
  return [solid(parts, true), solid([[cyl(13, 14, 19, 8, 0, 72, 0), '#ffce60']], true)]
}

export const lakeRadius = (x, z) => Math.hypot((x-2200)/520, (z-2930)/330)
export function riverDistance(x, z) {
  const [a, b, h] = side(CROSSINGS.timber.k, 0)
  const along = (x-a)*Math.cos(h) + (z-b)*Math.sin(h)
  // Keep the spring below the upper switchback. Widen into a pool downstream.
  const dz = z-b, width = 1 + .65 * Math.max(0, Math.min(1, (dz-370)/220))
  return Math.hypot((along + 50*Math.sin(dz/175))/width, Math.max(0, -dz-510, dz-800))
}
export function reserved(id, x, z, radius) {
  if (id === 'timber') return riverDistance(x,z) < 145 + radius
  return id === 'pinewood' && lakeRadius(x,z) < 1 + radius/330
}

// Timber's bridge is a single landmark. Keep the wheel and mill on the
// high bank, outside the playable width, with the paddles over the water.
function sawmill({ scene, keep, put, take }) {
  const [x,z] = side(CROSSINGS.timber.k,0)
  const timber = '#89432a', gold = '#f9aa34', pine = '#1d514d'
  const hut = [[box(128,62,98,0,31,0),timber],[box(145,12,116,0,6,0),'#58312b']]
  for (const s of [-1,1]) {
    hut.push([box(148,8,74).rotateX(s*.53).translate(0,80,31*s),pine])
    for (let i = -3; i <= 3; i++) hut.push([box(3,4,72).rotateX(s*.53).translate(21*i,85,31*s),'#337465'])
  }
  for (let i = 0; i < 6; i++) hut.push([box(128,6,98-i*16,0,64+i*5,0),timber])
  hut.push([box(21,65,22,-43,85,-20), '#683532'],[box(27,7,27,-43,116,-20), '#b8663d'])
  for (const i of [-44,-9,26]) {
    hut.push([box(26,28,4,i,36,49),'#502938'],[box(21,22,4,i,36,51),'#ffca53'],
      [box(2,24,2,i,36,54),timber],[box(24,2,2,i,36,54),timber])
  }
  put(solid(hut,true),x-220,0,z-315)
  take(x-220,z-315,105)
  const wheel = [[cyl(8,8,40,10).rotateX(Math.PI/2),gold]]
  for (const dz of [-11,11]) wheel.push([new THREE.TorusGeometry(38,4,6,24).translate(0,0,dz),timber])
  for (let i = 0; i < 12; i++) {
    const a = Math.PI*i/6
    wheel.push([box(41,4,6,20,0,0).rotateZ(a),'#693522'],
      [box(9,5,30,40,0,0).rotateZ(a),'#db853c'])
  }
  const material = keep(new THREE.MeshLambertMaterial({vertexColors:true}))
  material.userData.kind = 'rigid'
  const rotor = new THREE.Mesh(keep(toGeometry(solid(wheel,true))),material)
  rotor.position.set(x-158,40,z-246)
  rotor.frustumCulled = false
  rotor.castShadow = true
  scene.add(rotor)
  const boulder = solid([[lumpy(18,1,.19).scale(1,.84,1),'#67505a'],
    [lumpy(13,0,.2).translate(13,3,10),'#997464'],[lumpy(11,0,.18).translate(-3,11,1),'#80953c']])
  const maple = solid([[cyl(4,8,38,6,0,17,0),timber],
    ...Array.from({length:10},(_,i) => [lumpy(23,1,.16).translate(23*Math.cos(i*2.4),41+i*4,23*Math.sin(i*2.4)),
      ['#c74b12','#f28313','#ffc02d'][Math.floor(i*.29)]])])
  for (const s of [-1,1]) for (const dir of [-1,1]) {
    for (let j = 0; j < 9; j++) {
      const dz = dir*(234+j*29)
      const dx = s*(136+11*Math.cos(j*5)) - dz*.088 + 50*Math.sin(dz/175)
      put(boulder,x+dx,3,z+dz,j,1+.28*Math.sin(j))
    }
    for (let j = 0; j < 6; j++) {
      if (dir < 0 && s < 0 && j < 3) continue
      const a = x+s*(186+62*j), b = z+dir*(321+32*Math.sin(j*4))
      put(maple,a,0,b,j,.82+.25*Math.cos(j))
      take(a,b,38)
    }
  }
  return (cam, clock, calm) => {
    rotor.visible = Math.hypot(cam.x-x,cam.y-z)*cam.z < 1600
    rotor.rotation.z = calm ? 0 : clock*.65
  }
}

export function dressCourse({ scene, keep, put, take, room, ways, cliffs }) {
  const id = trackId, m = MOMENTS[id]
  if (!['picnic', 'timber', 'pinewood', 'lantern', 'driftwood'].includes(id)) return
  const festival = id === 'picnic', night = id === 'lantern'
  if (cliffs) {
    const stack = solid([[cyl(31,62,86,7,0,40,0), '#51445a'],
      [cyl(34,42,20,7,0,70,0), '#846879'], [cyl(29,32,6,7,0,85,0), '#709446'],
      [cyl(15,34,46,6,43,21,12), '#675469'],
      ...[0,1,2].map(i => [lumpy(13,1,.15).translate(11*i-12,89,4),i%2 ? '#549562' : '#86bc51'])])
    const wash = solid(Array.from({length:16},(_,j) => {
      const a = Math.PI*j/8
      return [lumpy(11 + (j%3)*2,0,.15).scale(1,.42,1.35).translate(66,7,0).rotateY(a),'#c4f7ec']
    }))
    for (let k = 0; k < N; k += 29) {
      const [x,z] = side(k,-(425+75*Math.sin(k)))
      if (cliffs.distance(x,z) < -398) {
        const size = .84+.27*Math.sin(k*3)
        put(stack,x,0,z,k,size)
        put(wash,x,0,z,k,size,1)
      }
    }
  }
  if (id === 'pinewood') {
    const pole = solid([[cyl(3,4,43,5,0,21,0),navy],[box(8,16,8,0,39,0),red],[box(8,5,8,0,37,0),ivory]], true)
    for (let k = m.k-m.span; k < m.k+m.span; k += 10) for (const s of [-1,1]) {
      const [x,z] = side(k,s*163)
      if (reserved(id,x,z,0)) put(pole,x,0,z)
    }
  }
  const wheel = id === 'timber' && sawmill({scene,keep,put,take})
  const pieces = festival ? [bunting()] : night ? teaHouse() : id === 'timber' ? [mill()] : id === 'pinewood' ? [chalet()] : beacon()
  const moving = [], cherry = night && blossom()
  const lamp = night && solid([[cyl(2,3,66,6,0,33,0), red], [box(23,4,23,0,71,0), navy]], true)
  const globe = night && solid([[ball(11,0,57,0), '#ff5215'],
    [cyl(11,11,8,10,0,57,0),'#ffc34d'],[cyl(5,6,4,10,0,46,0),red]], true)
  const plant = (x, z, turn, index) => {
    const tree = night && index%2
    const r = tree ? 49 : festival ? 57 : id === 'driftwood' ? 27 : 78
    if (!room(x,z,r,tree ? 107 : 120)) return
    take(x,z,r)
    put(tree ? cherry : pieces[0], x, 0, z, turn)
    if (!tree && pieces[1]) put(pieces[1], x, 0, z, turn, 1, 1, 'glow')
  }
  // The lantern posts lead into three paired shrine entrances.
  if (night) {
    for (let k = 0; k < N; k += 14) for (const s of [-1,1]) {
      const [x,z,h] = side(k,s*307)
      plant(x,z,-h,k)
    }
    for (let k = 0; k < N; k += 10) for (const s of [-1,1]) {
      const [x,z,h] = side(k, s*(LIMIT+38))
      if (!room(x,z,12,75)) continue
      take(x,z,14)
      put(lamp,x,0,z,-h)
      put(globe,x,0,z,-h,1,1,'glow')
    }
    const arch = solid([[box(14, 86, 14, 0, 43, 0), red], [box(22, 16, 22, 0, 8, 0), navy],
      [box(18, 8, 78, 0, 71, 0), red], [box(26, 9, 98, 0, 89, 0), red],
      [box(28, 5, 104, 0, 96, 0), '#20182e']], true)
    for (const [i, [delta]] of lanes(id).entries()) for (const s of [-1,1]) {
      const [x,z,h] = side(m.k+delta,s*188)
      put(arch,x,0,z,-h,1,1,'glow')
      const material = keep(new THREE.MeshBasicMaterial({ color: '#ff9922' }))
      material.userData.kind = 'plain'
      const sign = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(16,1)),material)
      sign.position.set(x,60,z)
      sign.frustumCulled = false
      scene.add(sign)
      moving.push({ sign, i })
    }
  }
  if (festival) {
    const material = keep(new THREE.MeshLambertMaterial({ vertexColors: true }))
    material.userData.kind = 'rigid'
    const models = colours.map(c => keep(toGeometry(balloon(c))))
    for (let i = 0; i < 25; i++) for (const s of [-1,1]) {
      const k = m.k + (i%2 ? -1 : 1)*Math.ceil(i/2)*9
      for (const off of [295,335,385,460]) {
        const [x,z] = side(k, s*off)
        if (!room(x,z,32,146)) continue
        take(x,z,55)
        const sign = new THREE.Mesh(models[i%4],material)
        sign.scale.setScalar(.68)
        sign.position.set(x,0,z)
        sign.frustumCulled = false
        scene.add(sign)
        moving.push({sign,i})
        break
      }
    }
  }
  for (let k = 0; k < N; k += night ? 11 : festival ? 22 : 41) {
    for (const s of [-1, 1]) {
      const [x,z,h] = side(k, s*(LIMIT + (night ? 121 : 156)))
      plant(x,z,-h,Math.floor(k/11) + s)
    }
  }
  for (const way of ways) for (let i = 30; i < way.pts.length-30; i += 26) {
    const [x,z] = way.pts[i], h = way.dirs[i], d = i%4 ? 298 : -298
    plant(x-Math.sin(h)*d,z+Math.cos(h)*d,-h,i/2)
  }

  return (cam, me, clock, calm) => {
    if (wheel) wheel(cam,clock,calm)
    const gates = me?.gateLap === me?.s?.laps ? me?.gates ?? 0 : 0
    for (const {sign,i} of moving) {
      sign.visible = Math.hypot(sign.position.x-cam.x, sign.position.z-cam.y)*cam.z < 1200
      if (!sign.visible) continue
      if (festival) sign.position.y = 18 + (calm ? 0 : 11*Math.sin(clock*1.8+i) + (gates ? 20 : 0))
      else sign.material.color.set(gates & (1<<i) ? '#55ffca' : '#ff9922')
    }
  }
}
