// Scenery belongs to the track and is released by layScene's normal cleanup.
import { THREE, box, cyl, solid, toGeometry } from './models.js'
import { side } from './course.js'
import { newCrossing, plankFall, trainMoving, trainOffset } from './crossings.js'

export function buildCrossing(scene, keep) {
  const spec = newCrossing()
  if (!spec || spec.kind === 'tide') return
  const group = new THREE.Group()
  scene.add(group)
  const [x, z, h] = side(spec.k, 0)
  const lit = keep(new THREE.MeshLambertMaterial({ vertexColors: true }))
  const bright = keep(new THREE.MeshBasicMaterial({ vertexColors: true }))
  lit.userData.kind = 'thing'
  bright.userData.kind = 'plain'
  function model(parts, material = lit) {
    const m = new THREE.Mesh(keep(toGeometry(solid(parts, true))), material)
    m.frustumCulled = false
    m.receiveShadow = material === lit
    group.add(m)
    return m
  }

  if (spec.kind === 'bridge') {
    const boards = [], wood = keep(lit.clone())
    wood.userData.kind = 'wood'
    const rail = []
    for (const s of [-1,1]) {
      for (const k of [-14,-7,0,7,14]) {
        const [a,b] = side(spec.k+k,s*190)
        rail.push([cyl(7,9,32,10,a,16,b),'#643333'],[cyl(8,8,4,10,a,29,b),'#ffc351'],
          [cyl(6,6,3,10,a,33,b),'#ffc875'])
      }
      for (let i = -14; i < 14; i+=2) {
        const [a,b] = side(spec.k+i,s*190), [u,v] = side(spec.k+i+2,s*190)
        const beam = (y,w,h) => box(Math.hypot(u-a,v-b)+1,h,w).rotateY(-Math.atan2(v-b,u-a)).translate((a+u)/2,y,(b+v)/2)
        rail.push([beam(6,22,10),'#693324'],[beam(20,5,5),'#b66033'])
      }
    }
    model(rail).castShadow = true
    for (let i = 0; i < spec.reach; i++) {
      const [a, b, turn] = side(spec.k - spec.reach + 2 * i + 1, 0)
      const plank = model([
        [box(20, 3, 104), ['#bc6633', '#e09b57', '#d28245'][i % 3]],
        ...[-42, 42].map(o => [cyl(2.5, 2.5, 2, 6, 0, 1.5, o), '#483141'])
      ],wood)
      plank.position.set(a, 5, b)
      plank.rotation.order = 'YXZ'
      plank.rotation.y = -turn
      boards.push(plank)
    }
    return (q, cam) => {
      group.visible = Math.hypot(cam.x - x, cam.y - z) < 1700 / cam.z
      if (!group.visible) return
      boards.forEach((board, i) => {
        const t = plankFall(q ?? spec, i)
        board.visible = t < 1
        board.rotation.x = (i % 2 ? -1 : 1) * t * 1.35
        board.position.y = 5 - t * t * 54
      })
    }
  }

  // Local X is along the road. The locomotive travels across it on local Z.
  const sleepers = []
  for (let i = -24; i <= 24; i++) sleepers.push([box(51, 1.3, 7, 0, 2.8, i * 14), '#734836'])
  for (const sign of [-1, 1]) {
    for (let i = -24; i < 24; i++) sleepers.push([box(4, 1.6, 14, sign * 16, 4, i * 14 + 7), '#dfd6bf'])
    // Covered approaches mask the train entering and leaving the playable area.
    for (const end of [-1, 1]) sleepers.push([box(12, 78, 100, end * 40, 39, sign * 320), '#53465a'])
    sleepers.push([box(103, 16, 106, 0, 81, sign * 320), '#615878'],
      [box(106, 7, 109, 0, 92, sign * 320), '#d4e9fa'],
      [box(74, 72, 6, 0, 36, sign * 359), '#241e36'])
    sleepers.push([box(5, 57, 5, -32, 29, sign * 176), '#45384c'],
      [box(12, 19, 34, -32, 56, sign * 176), '#241d33'])
    for (let j = -6; j <= 6; j++) sleepers.push([box(9, 1, 18, sign * 40, 3, j * 24), j % 2 ? '#ffb424' : '#fff7d8'])
  }
  const track = model(sleepers)
  track.position.set(x, 0, z)
  track.rotation.y = -h
  const lamps = ['#ff3226', '#46ffe1'].map(c => {
    const lamp = model([-176, 176].flatMap(o => [-8, 8].map(d =>
      [new THREE.IcosahedronGeometry(7, 1).translate(-32, 66, o + d), c])), bright)
    lamp.position.copy(track.position)
    lamp.rotation.y = -h
    return lamp
  })
  const cars = [0, 1, 2].map(i => {
    const body = [[box(45, 8, 62, 0, 11, 0), '#302039']]
    for (const sign of [-1, 1]) for (const d of [-18, 18])
      body.push([cyl(9, 9, 5, 10).rotateZ(Math.PI / 2).translate(sign * 21, 10, d), '#302737'])
    if (!i) body.push(
      [cyl(15, 15, 39, 12).rotateX(Math.PI / 2).translate(0, 27, 10), '#dd4233'],
      [box(41, 32, 25, 0, 29, -17), '#ed4333'], [box(42, 12, 18, 0, 35, -17), '#ffe284'],
      [box(48, 6, 30, 0, 47, -17), '#313059'], [cyl(10, 6, 19, 9, 0, 48, 18), '#29233e'],
      [cyl(11, 11, 4, 9, 0, 57, 18), '#ffc356'], [box(46, 6, 6, 0, 16, 30), '#ffc356'])
    else body.push([box(41, 27, 58, 0, 26, 0), i === 1 ? '#157a88' : '#c24531'],
      [box(44, 11, 51, 0, 31, 0), '#ffda83'], [box(46, 6, 60, 0, 42, 0), '#e3ebfc'],
      ...[-17, 0, 17].map(d => [box(45, 14, 4, 0, 31, d), '#293957']))
    return model(body)
  })
  return (q = spec, cam, puff, dt) => {
    group.visible = Math.hypot(cam.x - x, cam.y - z) < 1800 / cam.z
    if (!group.visible) return
    const moving = trainMoving(q), sign = q.lap % 2 ? -1 : 1
    lamps[0].visible = moving
    lamps[1].visible = !moving
    cars.forEach((car, i) => {
      car.visible = moving
      if (!moving) return
      const off = trainOffset(q) + sign * (1 - i) * 65
      if (Math.abs(off) > 326) { car.visible = false; return }
      car.position.set(x - Math.sin(h) * off, 0, z + Math.cos(h) * off)
      car.rotation.y = -h + (sign < 0 ? Math.PI : 0)
      if (!i && dt > 0 && Math.random() < 19 * dt)
        puff(car.position.x, car.position.z, 12, -8, .5, 12, '#f6e7de', 62, 60)
    })
  }
}
