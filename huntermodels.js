// Pursuit castings. As on the racers, +x is the nose and +y is up.
// The three finishes are batched separately, with moving pieces on their own pivots.
import { THREE, box, cyl, coachwork, createEnamel, wheelParts, painted, glow, solid, toGeometry } from './models.js'

const ink = '#161527', navy = '#262944', orange = '#ff640a', gold = '#ffbb17'
const glass = '#102446', chrome = '#bfcee2', steel = '#56627e', ivory = '#fff0d2', red = '#ff273b'
const sides = [-1, 1]
const rod = (r, length, x, y, z) => cyl(r, r, length, 16).rotateZ(Math.PI / 2).translate(x, y, z)
const oval = (rx, ry, rz, x, y, z) => new THREE.SphereGeometry(1, 16, 10).scale(rx, ry, rz).translate(x, y, z)
const band = (r, tube, x, y, z) => new THREE.TorusGeometry(r, tube, 6, 28).rotateX(Math.PI / 2).translate(x, y, z)
const tube = (a, b, r) => new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, r, 8)
const mesh = (parts, material = painted) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, true)), material)
  m.castShadow = m.receiveShadow = material !== glow
  return m
}

// Keep the smooth normals on the cast panels, including the stripes swept
// into the bonnet. Recomputing them per triangle would break the reflections.
export function casting(panels, enamel) {
  const batch = { position: [], normal: [], color: [] }, tint = new THREE.Color()
  for (const [geometry, paint] of panels) {
    const { position, normal, color } = (geometry.index ? geometry.toNonIndexed() : geometry).attributes
    if (paint) tint.set(paint)
    for (let i = 0; i < position.count; i++) {
      batch.position.push(position.getX(i), position.getY(i), position.getZ(i))
      batch.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      if (color) batch.color.push(color.getX(i), color.getY(i), color.getZ(i))
      else batch.color.push(tint.r, tint.g, tint.b)
    }
  }
  const body = new THREE.Mesh(toGeometry(batch), enamel)
  body.castShadow = body.receiveShadow = true
  return body
}

function truck(kind, { panel, trim, light, shell, parts }) {
  const boss = kind === 'boss', buggy = kind === 'buggy', plough = kind === 'pinewood'
  const end = boss ? 49 : buggy ? 30 : 38, wide = boss ? 24 : buggy ? 16 : 18
  const cab = buggy ? 5 : boss ? 26 : 19, top = boss ? 39 : buggy ? 27 : 32
  const base = buggy ? 16 : 19, roof = boss ? ink : orange, stripe = boss ? orange : ivory
  shell(orange, ink, [[-end, 9, base - 2, wide - 3], [-end + 4, 6, base, wide], [cab, 6, base + 1, wide],
    [end - 5, 6, base, wide], [end, 8, base - 2, wide - 3]])
  shell(glass, glass, [[cab - 15, base - 1, base + 1, wide - 3], [cab - 11, base - 2, top - 3, wide - 2],
    [cab - 7, base - 2, top, wide - 2], [cab + 5, base - 2, top, wide - 2],
    [cab + 13, base - 2, base + 2, wide - 3]])
  shell(roof, stripe, [[cab - 12, top - 4, top - 1, wide - 3], [cab - 9, top - 3, top + 1, wide - 2],
    [cab + 3, top - 3, top + 1, wide - 2], [cab + 6, top - 3, top - 1, wide - 3]])
  trim(ink, box(end * 2 - 1, 5, wide * 2, 0, 7, 0), box(4, 8, wide * 2, -end, 10, 0),
    box(4, 7, 19, end - 1, 11, 0), box(6, 3, wide * 2, end - 1, 6, 0))
  for (const y of [9, 11, 13]) trim(chrome, box(1, .7, 18, end + 1.5, y, 0))
  for (const z of [-10, -5, 0, 5, 10]) trim(gold, box(1, 5, 2.4).rotateX(.5).translate(-end - 2, 10, z))
  const radius = boss ? 12 : buggy ? 10 : 9
  const axles = buggy ? [-19, 19] : boss ? [-35, -8, 30] : [-28, -7, 23]
  for (const sign of sides) {
    const z = wide * sign
    for (const x of axles) {
      parts.push(...wheelParts(x, radius, z, radius / 8, orange, chrome))
      const arch = (r, tube, off) => new THREE.TorusGeometry(r, tube, 7, 20, Math.PI).translate(x, radius, z + off * sign)
      trim(ink, arch(radius + .9, 1.5, 2.3))
      panel(orange, arch(radius + 2.2, 1.55, 2), oval(radius + 2.5, 5, 5.3, x, radius * 1.75, z - sign * 1.5))
    }
    trim(chrome, box(6, 1.6, 1.6, cab - 3, base + 1, z), box(12, 1.5, 3, cab - 10, 6, z))
    trim(ink, box(1.8, top - base, 1, cab - 5, (top + base) / 2, z - sign * 2))
    panel(orange, oval(3.6, 2, 2.4, cab + 6, base + 5, z + sign))
    trim(chrome, rod(2.4, 7, -end, 5.5, z * .45))
    trim(ink, rod(1.8, 1, -end - 3.5, 5.5, z * .45))
    light(ivory, box(3, 3.5, 6, end - 1, 13, z * .72))
    light(red, box(4, 3, 6, -end - 1, 14, z * .74))
  }
  if (buggy) {
    for (const z of [-12, 12]) trim(steel, tube([-26, 17, z], [-7, 27, z], 1.6))
    trim(ink, box(7, 2, 41, -26, 24, 0))
    trim(orange, ...sides.map(s => box(9, 5, 2, -26, 24, 20 * s)))
    return [-5, 29]
  }
  // Keep each cargo visible from overhead. The work trucks use their cargo
  // to attack and the Warden and Interceptor carry recoil-mounted cannons.
  trim(ink, box(end + 7, 3, wide * 2 - 3, -end / 2 + 3, base, 0))
  if (kind === 'timber') {
    for (const [y, z] of [[25,-11],[25,0],[25,11],[34,-5.5],[34,5.5]]) {
      panel(y > 30 ? '#c56427' : '#924021', rod(5.6, 44, -17, y, z))
      trim('#ffcd7c', rod(4.9, 1, -39, y, z))
      trim('#ad592e', rod(3.3, 1, -39.6, y, z))
      trim('#f0ae62', rod(2.4, 1, -40.2, y, z))
    }
    for (const x of [-30, -5]) {
      trim(ink, box(4, 2, 25, x, 40, 0))
      for (const sign of sides) {
        trim(ink, tube([x, 40, sign * 12], [x, 19, sign * 18], 2))
        trim(chrome, box(5, 5, 3, x, 26, sign * 17))
      }
    }
  } else if (kind === 'lantern') {
    for (const z of [-11, 0, 11]) {
      panel('#ed2139', rod(5.2, 28, -13, 27, z))
      panel(gold, new THREE.ConeGeometry(6.6, 14, 12).rotateZ(Math.PI / 2).translate(-34, 27, z))
      for (const x of [-25,-17,-5]) trim(x === -17 ? ivory : gold, rod(5.5, 2.2, x, 27, z))
      trim(steel, rod(4.4, 7, 3, 27, z))
      light(red, rod(2.6, 1, -41, 27, z))
    }
    for (const z of [-17, 17]) trim(gold, box(3, 16, 3, -12, 27, z), sphereCap(-12, 36, z))
  } else if (plough) {
    for (const s of sides) {
      const blade = (x, y, z, w, h, d) => box(w, h, d).rotateY(-s * .34).translate(x, y, s * z)
      panel(orange, blade(44, 13, 16, 5, 22, 36))
      trim(chrome, blade(44, 3, 16, 8, 4, 36))
      for (let i = 0; i < 5; i++) {
        const z = 4 + 6 * i
        panel('#d8f4ff', oval(4, 3 + i % 3, 5, 50 - z * .35, 24, s * z))
        trim(ink, blade(50 - z * .35, 17, z, 5.7, 7, 3))
      }
      trim(steel, tube([34, 9, 10*s], [45, 17, 14*s], 2))
    }
    panel('#d7efff', ...[-25,-12].flatMap(x => [-8,8].map(z => oval(8.8, 8, 8, x, 24, z))))
    trim(orange, box(4, 11, 36, -37, 24, 0))
  } else {
    for (const s of sides) {
      const z = 19 * s
      panel(steel, rod(6, 46, -19, 27, z))
      for (const x of [-38, -8]) trim(chrome, rod(6.8, 3, x, 27, z))
      trim(chrome, cyl(3.3, 4, 28, 12, 8, 33, z))
      trim(ink, cyl(2.5, 2.5, 2, 12, 8, 47, z))
      trim(orange, box(21, 4, 5, 25, 38, z * .75))
    }
    panel(navy, oval(25, 11, 19, -16, 25, 0))
    return [-14, 35]
  }
  return [cab - 4, top + 2]
}
const sphereCap = (x, y, z) => oval(2.7, 2.7, 2.7, x, y, z)

function boat({ panel, trim, light, shell }) {
  shell(navy, orange, [[-38, 3, 11, 14], [-30, 0, 15, 19], [6, 1, 14, 20], [31, 4, 14, 13], [48, 10, 12, 9]])
  shell(orange, ivory, [[-34, 9, 15, 15], [-23, 10, 16, 17], [13, 10, 17, 17], [32, 10, 15, 12], [47, 11, 13, 9]])
  shell(glass, glass, [[-12, 14, 17, 13], [-6, 13, 24, 13], [8, 14, 26, 13], [20, 14, 21, 11], [25, 15, 17, 10]])
  shell(orange, navy, [[-9, 20, 23, 12], [-5, 21, 27, 12], [6, 22, 27, 11], [10, 22, 26, 10]])
  for (const s of sides) {
    const z = 11 * s
    panel(steel, rod(5, 14, -34, 10, z))
    trim(chrome, rod(5.4, 4, -41, 10, z), tube([-28, 14, s * 17], [12, 15, s * 18], 1))
    trim(ink, rod(4.2, 1, -43, 10, z))
    light('#82eeff', rod(3, 1, -44, 10, z))
    panel(orange, oval(26, 4, 3.5, -5, 9, 18 * s))
    for (const x of [-24, -20, -16]) trim(ink, box(2, 1.5, 6, x, 15.5, z))
  }
  return [-20, 16]
}

function gunship({ panel, trim, light, shell, model }) {
  shell(orange, ink, [[-33, 10, 20, 9], [-20, 4, 26, 14], [-6, 1, 32, 18], [13, 2, 29, 18], [35, 7, 17, 11]])
  panel(glass, oval(18, 13, 16, 17, 18, 0))
  panel(orange, oval(18.5, 13.6, 1.7, 17, 18, 0))
  trim(navy, tube([-15,16,0], [-57,25,0], 4.5))
  trim(orange, box(12, 19, 4).rotateZ(.35).translate(-53, 29, 0), box(12, 3, 31, -48, 26, 0))
  for (const s of sides) {
    const z = 18 * s
    trim(chrome, tube([-12, 10, s*9], [-17,-1,z], 1.35), tube([11, 10, s*9], [17,-1,z], 1.35))
    trim(ink, rod(2, 40, 0, -1, z), tube([20,-1,z], [24,3,z], 2))
    panel(navy, rod(6.8, 31, -5, 14, z))
    for (const x of [-19, 7]) trim(chrome, rod(7, 2, x, 14, z))
    panel(orange, rod(6.2, 6, -23, 14, z), rod(4.6, 16, -15, 27, z * .48))
    light(red, rod(4.5, 1, -26, 14, z), sphereCap(-48, 27, s*15))
    light(ivory, sphereCap(32, 13, s * 7))
  }
  trim(chrome, cyl(4, 5, 10, 12, 0, 33, 0))
  const blades = [[cyl(7, 7, 4, 16), chrome], [cyl(4, 4, 3, 16, 0, 3, 0), orange]]
  for (let i = 0; i < 4; i++) {
    const blade = (length, x) => box(length, 1.6, 5.5, x, 0, 0).rotateY(i * Math.PI / 2)
    blades.push([blade(44, 26), ink], [blade(4, 50), ivory], [blade(7, 55.5), orange])
  }
  const rotor = mesh(blades)
  rotor.position.y = 39
  model.add(rotor)
  return { rotor, mount: [-54, 36] }
}

function balloon({ panel, trim, light }) {
  // Lobed gores, with a chequered band following the same envelope.
  for (let i = 0; i < 12; i++) {
    const gore = (start, length, rows, color) => {
      const g = new THREE.SphereGeometry(1, 6, rows, i * Math.PI / 6, Math.PI / 6, start, length)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        const r = (31 + 2.5 * Math.sin(j % 7 * Math.PI / 6)) * (1 + .18 * p.getY(j))
        p.setXYZ(j, p.getX(j) * r, 54 + p.getY(j) * 36, p.getZ(j) * r)
      }
      g.computeVertexNormals()
      panel(color, g)
    }
    const dark = i % 2, a = Math.PI * .52
    gore(0, a, 10, dark ? ink : orange)
    gore(a, .15, 2, dark ? ivory : navy)
    gore(a + .15, .15, 2, dark ? navy : ivory)
    gore(a + .3, Math.PI - a - .3, 7, dark ? ink : orange)
  }
  trim(chrome, band(10, 1.6, 0, 88, 0), band(12, 1.2, 0, 22, 0))
  panel(orange, cyl(9, 11, 3, 20, 0, 89, 0))
  trim(ink, cyl(6, 6, 1, 20, 0, 91, 0), box(23, 12, 19, 0, 5, 0))
  trim(orange, box(25, 3, 21, 0, 11, 0), box(23, 2, 19, 0, 1, 0))
  for (const x of [-10, 10]) for (const z of [-8, 8]) trim(chrome, tube([x, 9, z], [x * 1.2, 25, z * 1.2], 1))
  light(gold, cyl(5, 4, 7, 8, 0, 15, 0))
  return [0, 91]
}

function cannon(x, y, twin) {
  const parts = [[cyl(9, 11, 4, 16), ink], [cyl(8, 9, 2, 16, 0, 3, 0), chrome]]
  for (const z of twin ? [-9,9] : [0]) {
    const section = (c, r, width, offset) => parts.push([rod(r, width, offset, 7, z), c])
    section(orange, 7, 13, 0)
    section(ivory, 7.2, 2.5, -6)
    section(ink, 4.6, 20, -17)
    for (const i of [-11, -15, -19]) section(chrome, 5.1, 1.6, i)
    section(chrome, 6.2, 7, -26)
    section(gold, 6.4, 2, -29)
    section(ink, 4.7, 1.5, -30)
    section(red, 3, 1, -31)
  }
  const gun = mesh(parts)
  gun.position.set(x, y, 0)
  gun.userData.restX = x
  return gun
}

export function createHunter(kind) {
  const model = new THREE.Group(), enamel = createEnamel()
  const panels = [], parts = [], lamps = []
  const add = list => (c, ...items) => items.forEach(g => list.push([g, c]))
  const kit = { model, parts, panel: add(panels), trim: add(parts), light: add(lamps),
    shell: (color, stripe, sections) => panels.push([coachwork(sections, color, stripe)]) }
  let mount, rotor
  if (kind === 'picnic') mount = balloon(kit)
  else if (kind === 'palm') mount = boat(kit)
  else if (kind === 'driftwood') ({ mount, rotor } = gunship(kit))
  else mount = truck(kind, kit)
  const armed = ['buggy', 'boss', 'palm'].includes(kind)
  const [x, y] = mount, gun = armed && cannon(x, y, kind === 'boss')
  const beacon = mesh([[cyl(3, 3.8, 4, 12, x, y + (armed ? 15 : 2), 0), red]], glow)
  if (gun) model.add(gun)
  model.add(casting(panels, enamel), mesh(parts), mesh(lamps, glow), beacon)
  return { model, rotor, gun, beacon, enamel }
}

// The cargo and the rounds it launches use the same finishes. Keep the
// highlights attached to the round while it rolls or bounces above its target.
const roundPaint = createEnamel()
export function createRound(kind) {
  const body = new THREE.Group(), parts = [], lamps = []
  if (kind === 'timber') {
    const log = (r, length, z) => cyl(r, r, length, 16).rotateX(Math.PI / 2).translate(0, 0, z)
    parts.push([log(11, 66, 0), '#a54a21'])
    for (const s of sides) {
      parts.push([log(12, 5, 27 * s), gold], [log(9.8, 1, 33 * s), '#ffcd7c'],
        [log(7, 1, 33.6 * s), '#ad592e'], [log(5, 1, 34.2 * s), '#f0ae62'])
      lamps.push([log(12.2, 1.6, 27 * s), ivory])
    }
    for (let i = 0; i < 6; i++) parts.push([box(1, 1.5, 48, 10.7, 0, 0).rotateZ(i * Math.PI / 3), '#713119'])
  } else if (kind === 'lantern') {
    parts.push([rod(7, 25, 0, 0, 0), '#ed2139'], [new THREE.ConeGeometry(9, 14, 12).rotateZ(Math.PI / 2).translate(-18, 0, 0), gold],
      [rod(7.3, 3, -2, 0, 0), ivory], [rod(7.3, 3, 10, 0, 0), gold], [rod(5, 5, 14, 0, 0), steel])
    for (const s of sides) parts.push([box(9, 2, 7).rotateY(-s * .5).translate(11, 0, s * 8), red])
    lamps.push([oval(7, 3, 3, 19, 0, 0), gold], [rod(4, 3, 17, 0, 0), ivory])
  } else if (kind === 'pinewood') {
    for (const z of [-20, 0, 20]) parts.push([oval(16, 16, 16, 0, 0, z), '#b5ecff'])
  } else {
    parts.push([oval(13, 13, 13, 0, 0, 0), ink], [band(12.4, 1.4, 0, 0, 0), gold],
      [cyl(6, 7, 5, 12, 0, 13, 0), chrome])
    lamps.push([cyl(5, 5, 2, 12, 0, 16, 0), red], [sphereCap(0, 17, 0), gold])
  }
  body.add(casting(parts, roundPaint))
  if (lamps.length) body.add(mesh(lamps, glow))
  return body
}
