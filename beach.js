import { BOARD_HALF, BOARD_HEIGHT, BOARD_LENGTH, MOMENTS } from './moments.js'
import { THREE, SCENERY, box, cyl, solid } from './models.js'
import { N, at, dirAt } from './sim.js'
import { side } from './course.js'

// One unbroken water surface. The red channel stores signed distance from
// the outer race route and green is the local reach of the incoming tide.
export function ocean(coast, scene, keep) {
  const { nx, nz, wide, deep, margin, shore, surge } = coast
  const pixels = new Uint8Array(nx * nz * 2)
  for (let i = 0; i < shore.length; i++) {
    pixels[2*i] = Math.round(Math.min(255, Math.max(0, (shore[i]+780)/4)))
    pixels[2*i+1] = Math.round(255*surge[i])
  }
  const map = keep(new THREE.DataTexture(pixels, nx, nz, THREE.RGFormat))
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const water = keep(new THREE.MeshBasicMaterial({ map, transparent: true }))
  water.userData.kind = 'ocean'
  map.repeat.set(3, 3)
  map.offset.set(-1, -1)
  const plane = new THREE.Mesh(keep(new THREE.PlaneGeometry(wide * 3, deep * 3).rotateX(-Math.PI/2)), water)
  plane.position.set(wide/2-margin, 3.9, deep/2-margin)
  plane.renderOrder = 4
  scene.add(plane)
}

export function sailboat(paint) {
  const sail = (radius, height, x, y, colour) =>
    [new THREE.ConeGeometry(radius, height, 3).scale(1, 1, .09).translate(x, y, 0), colour]
  return solid([
    [new THREE.IcosahedronGeometry(1, 1).scale(58, 10, 19).translate(0, 9, 0), '#fff9d9'],
    [box(61, 6, 23, -4, 17, 0), '#b87042'], [cyl(2, 2, 103, 6, 0, 60, 0), '#593850'],
    sail(31, 79, -19, 67, paint), sail(22, 62, 17, 57, '#fffaf1'),
    [box(14, 7, 3, -6, 110, 0), '#fa4632']
  ])
}

export function beachProps(coast, ways, put, take, room) {
  // A short wooden launch at the end of the tidal bend. The car rises
  // the same amount as each tread before the free flight starts.
  const lip = MOMENTS.palm.k
  for (let j = 0; j < BOARD_LENGTH; j++) {
    const [x, z, h] = side(lip - BOARD_LENGTH + j, 0)
    const y = BOARD_HEIGHT * (j + .5) / BOARD_LENGTH
    const slat = solid([
      [box(10.2, y, BOARD_HALF * 2, 0, y / 2, 0), j % 2 ? '#b86733' : '#de9a56'],
      ...[-1, 1].map(sign => [box(10.4, 2, 9, 0, y, sign * (BOARD_HALF - 5)), j % 2 ? '#fbf0cf' : '#fa452b']),
      ...[-60, 0, 60].flatMap(o => [-1, 1].map(sign =>
        [box(11, 1, 13, 0, y + .6, o + sign * (5 - j) * 3.8), '#fff4bc']))
    ], true)
    put(slat, x + 5 * Math.cos(h), 2, z + 5 * Math.sin(h), -h)
  }

  // Clusters on the landward side make the scale and turn direction readable.
  // Alternating fabric panels on a little stitched parasol and matching towel.
  const shelters = ['#fb4041','#14acbd','#ffb81e'].map(paint => {
    const parts = [[cyl(1.6,2,40,7,0,20,0),'#905037'],[box(30,1,58,26,1,0),paint],
      [box(31,1,6,26,1.7,-21),'#fff4cc'],[box(31,1,6,26,1.7,21),'#fff4cc']]
    for (let j = 0; j < 12; j++) {
      parts.push([new THREE.ConeGeometry(31,14,2,1,true,j*Math.PI/6,Math.PI/6).translate(0,41,0),
        j%2 ? paint : '#fffbde'])
    }
    parts.push([cyl(3,3,4,8,0,49,0),'#ffdc7a'])
    return solid(parts,true)
  })
  for (let k = 9; k < N; k += 32) {
    const [x,z,h] = side(k,277)
    if (!room(x,z,44,54)) continue
    put(shelters[k%3],x,0,z,-h+.25)
    take(x,z,48)
  }
  const palm = SCENERY.palm()
  for (let k = 3; k < N; k += 19) {
    for (const [step, distance, scale] of [[0, 284, 1.1], [6, 364, 1.37], [11, 276, .78]]) {
      const [x, z, h] = side(k + step, distance)
      if (!room(x, z, 38 * scale, 113 * scale)) continue
      put(palm, x, 0, z, -h + step, scale)
      take(x, z, 34 * scale)
    }
  }

  const buoys = ['#f74a32', '#ffc926'].map(c => solid([
    [cyl(10, 14, 10, 8, 0, 9, 0), c], [cyl(8, 10, 8, 8, 0, 18, 0), '#fff5e5'],
    [cyl(5, 8, 8, 8, 0, 26, 0), c]
  ]))
  const flags = ['#ff5143', '#04b7b1'].map(c => solid([
    [cyl(1.6, 2.5, 54, 6, 0, 27, 0), '#794533'], [box(24, 17, 2, 11, 45, 0), c],
    [box(5, 17, 2, 4, 45, 0), '#fff6d9']
  ]))
  const boats = ['#ff6246', '#ffbe38', '#f64578'].map(sailboat)
  const route = (points, half) => {
    for (let i = 0; i < points.length; i += 14) {
      const [x, z, h] = points[i]
      for (const dir of [-1, 1]) {
        const px = x - Math.sin(h)*half*dir, pz = z + Math.cos(h)*half*dir
        const d = coast.distance(px, pz), colour = (i / 14) % 2
        // Leave the fork entrances and the start grid clear.
        if (d < -120) put(buoys[colour], px, 0, pz)
        else if (d > 125) {
          put(flags[colour], px, 0, pz, -h)
          take(px, pz, 12)
        }
      }
    }
  }
  const points = []
  for (let k = 0; k < N; k++) {
    if (ways.some(w => Math.abs(w.ka-k) < 23 || Math.abs(w.kb-k) < 23)) continue
    points.push([...at(k), dirAt(k)])
  }
  route(points, 193)
  for (const w of ways) route(w.pts.map(([x,z], i) => [x,z,w.dirs[i]]).slice(21,-21), 144)
  for (const [i,k] of [38, 104, 499, 551, 1030, 1090, 1173].entries()) {
    const [x,z,h] = side(k, -420 - (i%2)*75)
    if (coast.distance(x,z) < -335) put(boats[i%3], x, 0, z, -h + .3)
  }
}
