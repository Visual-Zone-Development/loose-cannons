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
  const muzzle = node(head, 9, -4)
  part(muzzle, [
    [oval(9, -3, 0, 11, 3, 8), cream],
    [oval(10, 0, 0, 10, 1.6, 7), '#9e2046']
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
      const snap = (q.snap ?? 0) / 0.3
      muzzle.rotation.z = -0.08 - (warn ? 0.42 : 0) - 0.85 * Math.sin(PI * snap)
      head.position.x = 23 + 9 * Math.sin(PI * snap)
      head.rotation.z += 0.25 * snap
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
  const scales = '#283f86',
    midnight = '#191d4b',
    fin = '#00bad8',
    pearl = '#c5f2ff'
  // Each joint carries a dark armoured saddle, a ventral plate and a
  // swept crest. Overlap the joints while the neck rises and turns.
  const segments = []
  for (let i = 0; i < 14; i++) {
    const m = node(back)
    const crest = i % 2 === 0 ? 67 : 38
    part(m, [
      [oval(0, 0, 0, 44, 45, 49), midnight],
      [oval(-4, 9, 0, 44, 42, 50), i % 2 ? scales : '#3351a6'],
      [oval(5, -20, 0, 38, 32, 44), '#76b9e2'],
      [oval(8, -25, 0, 37, 31, 43), pearl],
      [spike(-7, 43, 0, 23, crest + 21, 0.97), '#2578b9'],
      [spike(-14, 52, 0, 19, crest, 0.97), fin],
      [spike(-25, 60, 0, 12, crest * 0.74, 0.97), ice],
      ...sides.flatMap((d) => [
        [oval(-6, 6, 38 * d, 36, 21, 17, -0.36), midnight],
        [oval(-9, 11, 39 * d, 35, 20, 17, -0.36), scales],
        [spike(-14, 19, 47 * d, 13, 59, 1.15, d * 0.73), i % 2 ? fin : ice]
      ])
    ])
    segments.push(m)
  }
  part(head, [
    [oval(-20, 3, 0, 72, 59, 75), midnight],
    [oval(-26, 24, 0, 58, 48, 66), scales],
    [oval(40, 4, 0, 72, 33, 52), midnight],
    [oval(50, 14, 0, 66, 30, 46), scales],
    [oval(74, 9, 0, 48, 22, 46), '#3f71bb'],
    [oval(57, -18, 0, 60, 9, 47), '#66143d'],
    [spike(-43, 65, 0, 24, 105, 1.05), fin],
    [spike(-60, 78, 0, 18, 91, 1.05), ice],
    [oval(3, 48, 0, 60, 16, 27, -0.47), '#314791'],
    ...sides.flatMap((d) => [
      [spike(-74, 48, d * 57, 26, 153, 1.1, d * 0.6), '#2778c1'],
      [spike(-96, 60, d * 64, 22, 136, 1.1, d * 0.6), ice],
      [spike(-121, 75, d * 73, 13, 94, 1.11, d * 0.6), pearl],
      [oval(21, 27, 52 * d, 38, 22, 19, -0.28), dark],
      [oval(22, 56, 49 * d, 46, 13, 22, -0.47), midnight],
      [oval(8, 66, 43 * d, 39, 6, 16, -0.48), '#5767ca'],
      [oval(92, 28, 24 * d, 11, 7, 8), midnight],
      [spike(94, -29, 32 * d, 11, 56, PI - 0.14), cream],
      [spike(64, -27, 43 * d, 9, 38, PI), cream],
      [spike(42, -23, 41 * d, 6, 23, PI), cream],
      ...[0, 1, 2].map((i) => [spike(-20 - i * 15, 16 - i * 16, d * (72 - i * 3), 17, 77, 1.29, d * 0.82), i % 2 ? scales : fin])
    ])
  ])
  const eyes = node(head, 0, 32)
  part(
    eyes,
    sides.flatMap((d) => [
      [oval(27, 0, d * 59, 24, 13, 13, -0.35), '#ff6a13'],
      [oval(31, 1, d * 62, 18, 10, 11, -0.35), gold],
      [oval(36, 2, d * 69, 5, 11, 6, -0.21), dark],
      [oval(40, 7, d * 70, 3, 3, 3), cream]
    ]),
    glow
  )
  part(jaw, [
    [oval(43, -29, 0, 64, 18, 48), pearl],
    [oval(44, -21, 0, 58, 13, 45), '#961542'],
    [oval(58, -12, 0, 37, 6, 29), '#fb5367'],
    ...sides.flatMap((d) => [0, 1, 2].map((i) => [spike(86 - i * 22, -11, d * (31 + i * 5), 7, 31), cream]))
  ])
  const throat = node(root, 24, 52)
  part(
    throat,
    [
      [oval(0, 0, 0, 66, 22, 66), midnight],
      [oval(0, 10, 0, 58, 24, 58), '#ff8f12'],
      [new T.OctahedronGeometry(50).scale(1, 0.65, 1).translate(0, 26, 0), gold],
      [new T.OctahedronGeometry(26).scale(1, 0.64, 1).translate(0, 46, 0), '#fff5b4']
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
        down = q.state === 'burrow'
      const loud = ['howl', 'warn', 'breach', 'charge', 'walk'].includes(q.state)
      const progress = q.duration ? 1 - q.left / q.duration : 0
      const fallen = stunned ? (calm ? 1 : Math.min(1, progress * 8)) : 0
      const recoil = calm ? 0 : q.hit * 90
      const lean = q.state === 'charge' ? 1 : q.state === 'warn' ? progress * 0.6 : 0
      const lift = q.state === 'breach' ? q.height : 0
      const arch = q.state === 'walk' ? 0.48 : lift / 82
      root.position.set(q.x, q.height - lift + 2, q.y)
      root.rotation.y = -q.h
      body.visible = back.visible = !down
      blade.visible = down
      stars.visible = throat.visible = stunned
      stars.rotation.y = calm ? 0 : q.age * 3
      throat.scale.setScalar(calm ? 1 : 1 + 0.09 * sin(q.age * 12))
      body.position.y = 105 + sin(q.age * 3) * 6 + (loud ? 20 : 0) - 48 * lean + lift + 30 * arch - 79 * fallen
      body.position.x = -105 * fallen
      body.position.z = 36 * fallen
      body.rotation.x = 1.55 * fallen
      body.rotation.z = -0.46 * fallen + (loud ? 0.25 : 0.05) - 0.32 * lean
      head.position.x = -recoil
      eyes.scale.y = stunned ? 0.06 : 0.9 + 0.1 * cos(q.age * 4)
      jaw.rotation.z = stunned ? -0.26 : loud ? -0.77 + 0.1 * sin(q.age * 9) : -0.2 + 0.1 * sin(q.age * 4)
      segments.forEach((m, i) => {
        const t = (i + 1) / segments.length
        const curve = sin(t * PI * 2)
        const sway = sin(q.age * 3.4 - t * 5.4)
        // Curl the base towards the hole as the head rises. Keep the
        // last few vertebrae connected even at the peak of the tail flick.
        const reach = 292 - 224 * arch
        m.position.set(
          body.position.x - reach * t - 17 * curve - 91 * arch * sin(PI * t),
          body.position.y * (1 - t) + 12 * curve + 11 * t - 25 * t ** 8,
          body.position.z + (64 * sin(t * PI * 1.6) * (1 - lean * 0.5) + sway * 36 * t) * (1 - arch * 0.88)
        )
        m.rotation.y = (0.78 * cos(t * PI * 1.6) - 0.4 * t * cos(q.age * 3.4 - t * 5.4)) * (1 - arch)
        m.rotation.z = 0.42 - 0.4 * cos(t * PI * 2) + arch * t * 1.57
        m.rotation.x = fallen * 1.2 * (1 - t) + sway * 0.15
        m.scale.setScalar(1.25 - 0.54 * t + 0.22 * arch * t)
      })
    }
  }
}
