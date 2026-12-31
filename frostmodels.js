// Articulated creatures facing local +X. The fins and warning marks share the
// same horizontal anchors as the shootable parts in pinepass.js.
import { THREE as T, painted, glow, solid, toGeometry } from './models.js'
const { sin, cos, PI } = Math
const dark = '#13132f',
  fur = '#36426b',
  ice = '#72edff',
  cream = '#fff9db',
  gold = '#ffbd20',
  red = '#ff3944'
const sides = [-1, 1]
const oval = (x, y, z, a, b, c, tilt = 0) => new T.IcosahedronGeometry(1, 1).scale(a, b, c).rotateZ(tilt).translate(x, y, z)
const spike = (x, y, z, r, h, a = 0, b = 0) => new T.ConeGeometry(r, h, 6).rotateZ(a).rotateX(b).translate(x, y, z)
function part(parent, pieces, material = painted) {
  const m = new T.Mesh(toGeometry(solid(pieces, true)), material)
  m.castShadow = m.receiveShadow = material !== glow
  parent.add(m)
  return m
}
function node(parent, x = 0, y = 0, z = 0) {
  const n = new T.Group()
  n.position.set(x, y, z)
  parent.add(n)
  return n
}
export function wolfModel(alpha, leader = false) {
  const root = new T.Group(),
    body = node(root),
    head = node(body, 23, 28),
    tail = node(body, -26, 23)
  const coat = leader ? '#f2fdff' : alpha ? '#672977' : fur,
    mane = leader ? '#fa701f' : alpha ? '#d64272' : '#8b9fcd'
  part(body, [
    [oval(-2, 22, 0, 32, 15, 14), coat],
    [oval(15, 27, 0, 19, 19, 17), mane],
    [oval(18, 21, 0, 15, 15, 13), cream],
    ...[0, 1, 2].map((i) => [spike(13 - i * 9, 42 - i * 4, 0, 10, 24, 1), leader ? gold : i === 0 ? ice : mane])
  ])
  part(tail, [
    [oval(-15, 2, 0, 21, 9, 8, -0.28), coat],
    [oval(-28, 7, 0, 12, 7, 7, -0.37), cream]
  ])
  part(head, [
    [oval(3, 6, 0, 17, 15, 16), coat],
    [oval(16, 1, 0, 15, 8, 10), cream],
    [oval(28, 4, 0, 6, 5, 7), dark],
    [oval(18, -5, 0, 12, 3, 9), dark],
    ...sides.flatMap((d) => [
      [spike(-2, 22, d * 11, 9, 27, 0.2, 0.32 * d), coat],
      [spike(1, 23, d * 12, 6, 18, 0.1, 0.32 * d), ice],
      [spike(0, 1, 16 * d, 10, 23, 1.16, 0.7 * d), cream],
      [oval(13, 11, 8 * d, 5, 5, 5), dark],
      [oval(15, 12, 9 * d, 3, 3, 3), gold],
      [spike(22, -6, d * 7, 2.8, 10, PI), cream]
    ])
  ])
  const legs = []
  for (const d of sides)
    for (const j of sides) {
      const leg = node(body, j * 19, 21, d * 9)
      part(leg, [
        [oval(0, -7, 0, 7, 12, 6), coat],
        [oval(3, -17, 0, 7, 5, 5), cream]
      ])
      legs.push({ leg, d, j })
    }
  if (leader)
    part(
      head,
      sides.flatMap((d) => [
        [spike(-9, 24, d * 12, 7, 39, 0.88, d * 0.57), gold],
        [spike(-15, 27, d * 15, 5, 23, 0.27, d * 0.42), gold]
      ]),
      glow
    )
  const scale = leader ? 1.76 : alpha ? 1.22 : 1
  const aura = part(body, [[oval(16, 45, 0, 7, 3, 6), red]], glow)
  return {
    root,
    pose(q, calm) {
      const warn = q.state === 'warn' || q.state === 'howl',
        run = q.state === 'circle' || q.state === 'run',
        leap = q.state === 'lunge'
      const beat = q.age * 18
      root.position.set(q.x, 4 + q.height, q.y)
      root.rotation.y = -q.h
      root.scale.setScalar(scale * (q.hit > 0 && !calm ? 1.1 : 1))
      body.position.y = warn ? -6 : run ? Math.abs(sin(beat)) * 4 : 0
      body.rotation.z = leap ? 0.12 : warn ? -0.21 : 0
      body.rotation.x = q.state === 'stunned' ? 1.12 : 0
      head.rotation.z = warn ? 0.38 : sin(q.age * 4) * 0.08
      tail.rotation.y = sin(q.age * 10) * 0.35
      aura.visible = warn
      for (const { leg, d, j } of legs) leg.rotation.z = leap ? j * 0.95 : run ? j * sin(beat + d * 0.44) * 0.86 : 0
    }
  }
}
export function serpentModel() {
  const root = new T.Group(),
    body = node(root),
    head = node(body),
    jaw = node(head, 10, -7),
    back = node(root)
  const scales = '#225191',
    midnight = '#202852',
    fin = '#1fc6e1'
  // Overlapping shield scales curve down into the lake. Keep the tail cosmetic.
  const segments = []
  for (let i = 0; i < 6; i++) {
    const m = node(back)
    part(m, [
      [oval(0, 0, 0, 47, 40, 53), midnight],
      [oval(-5, 10, 0, 45, 37, 52), i % 2 ? scales : '#326ab1'],
      [spike(-6, 52, 0, 18, 64, 0.61), ice],
      ...sides.map((d) => [spike(-5, 19, 42 * d, 16, 48, 0.95, d * 0.75), fin])
    ])
    segments.push(m)
  }
  part(head, [
    [oval(-15, 4, 0, 76, 60, 79), midnight],
    [oval(-24, 23, 0, 60, 49, 72), scales],
    [oval(43, 7, 0, 63, 32, 59), scales],
    [oval(66, -6, 0, 45, 20, 54), fin],
    [oval(54, -17, 0, 53, 9, 49), '#720f45'],
    [spike(-33, 73, 0, 25, 87, 0.85), ice],
    ...sides.flatMap((d) => [
      [spike(-55, 49, d * 66, 27, 133, 0.99, d * 0.52), ice],
      [spike(-33, 38, d * 56, 30, 89, 0.99, d * 0.55), fin],
      [oval(22, 32, 54 * d, 34, 19, 17), dark],
      [oval(24, 34, 58 * d, 23, 14, 15), gold],
      [oval(31, 37, d * 68, 5, 12, 7), dark],
      [oval(17, 51, 51 * d, 39, 11, 19, -0.34), ice],
      [oval(84, 20, 22 * d, 11, 6, 8), midnight],
      [spike(83, -27, 36 * d, 10, 47, PI), cream],
      [spike(54, -26, 47 * d, 8, 33, PI), cream],
      [spike(28, -23, 45 * d, 6, 22, PI), cream],
      ...[0, 1, 2].map((i) => [spike(-17 - i * 16, 4 - i * 11, d * (73 - i * 2), 20, 73, 1.27, d * 0.64), i % 2 ? scales : fin])
    ])
  ])
  part(jaw, [
    [oval(43, -29, 0, 56, 18, 52), ice],
    [oval(44, -20, 0, 52, 13, 49), '#961542'],
    [oval(58, -10, 0, 30, 5, 28), '#fb5367'],
    ...sides.flatMap((d) => [0, 1, 2].map((i) => [spike(78 - i * 19, -11, d * (34 + i * 5), 8, 25), cream]))
  ])
  const throat = part(
    root,
    [
      [oval(24, 48, 0, 72, 27, 70), dark],
      [oval(24, 57, 0, 63, 28, 63), gold],
      [oval(24, 70, 0, 39, 24, 40), '#fff3a5']
    ],
    glow
  )
  const blade = part(root, [
    [spike(0, 34, 0, 36, 116, 0.63), scales],
    [spike(-5, 51, 0, 31, 98, 0.66), ice],
    [spike(-9, 72, 0, 20, 71, 0.66), gold]
  ])
  const stars = node(root, 0, 105)
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3
    part(stars, [[new T.OctahedronGeometry(14).scale(1, 1.2, 0.75).translate(94 * cos(a), 0, 94 * sin(a)), gold]], glow)
  }
  return {
    root,
    pose(q, calm) {
      const stunned = q.state === 'stunned',
        down = q.state === 'burrow',
        loud = ['howl', 'warn', 'breach', 'charge'].includes(q.state)
      root.position.set(q.x, q.height + 2, q.y)
      root.rotation.y = -q.h
      body.visible = back.visible = !down
      blade.visible = down
      stars.visible = throat.visible = stunned
      stars.rotation.y = q.age * 3
      throat.scale.setScalar(calm ? 1 : 1 + 0.06 * sin(q.age * 12))
      body.position.y = stunned ? 23 : 83 + sin(q.age * 3) * 6 + (loud ? 16 : 0)
      body.position.x = stunned ? -75 : 0
      body.rotation.x = stunned ? 1.55 : 0
      body.rotation.z = stunned ? -0.5 : loud ? 0.26 : 0
      head.position.x = q.hit > 0 && !calm ? -8 : 0
      jaw.rotation.z = stunned ? -0.2 : loud ? -0.64 : -0.12 + 0.09 * sin(q.age * 4)
      segments.forEach((m, i) => {
        m.position.set(-43 - i * 30, stunned ? 5 : 45 - i * 9 + sin(q.age * 4 - i) * 7, sin(q.age * 4 - i * 0.53) * i * 8)
        m.scale.setScalar(1.25 - i * 0.16)
      })
    }
  }
}
