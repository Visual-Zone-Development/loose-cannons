// Hinged die-cast toys. The pivots and claw centres are in the same local
// coordinates as the hit tests. +x points out between the eyes.
import { THREE as T, box, cyl, createEnamel, painted } from './models.js'
import { casting } from './huntermodels.js'
import { extension } from './claw.js'
import { clamp } from './sim.js'

const red = '#ee3029',
  ink = '#201830',
  gold = '#ffb620',
  white = '#fff4d8'
const steel = '#aebdd4',
  black = '#111529',
  dark = '#50304a'
const { sin, cos, PI } = Math
const egg = (x, y, z, a, b = a, c = a) => new T.SphereGeometry(1, 16, 10).scale(a, b, c).translate(x, y, z)
const ring = (x, y, z, r, w) => new T.TorusGeometry(r, w, 6, 20).rotateX(PI / 2).translate(x, y, z)
const rod = (a, b, r) => new T.TubeGeometry(new T.LineCurve3(new T.Vector3(...a), new T.Vector3(...b)), 1, r, 8)
const sides = [-1, 1]
const paints = { king: red, lob: '#ffc228', snap: '#ff631c', shell: '#1b80e5' }

function gear(x, y, z, r) {
  const p = [
    [cyl(r, r, 5, 16, x, y, z), gold],
    [cyl(r * 0.5, r * 0.5, 6, 12, x, y, z), dark]
  ]
  for (let i = 0; i < 8; i++)
    p.push([
      box(0.4 * r, 5, 0.45 * r, r, 0, 0)
        .rotateY((PI * i) / 4)
        .translate(x, y, z),
      gold
    ])
  return p
}
export function toy(kind) {
  const boss = kind === 'king',
    colour = paints[kind],
    enamel = createEnamel()
  const root = new T.Group(),
    pivot = new T.Group()
  root.add(pivot)
  const part = (parts, paint = enamel, parent = pivot) => {
    const m = casting(parts, paint)
    parent.add(m)
    return m
  }
  const shell = [
    [egg(0, 38, 0, 81, 41, 87), ink],
    [egg(0, 49, 0, 83, 42, 88), colour],
    [egg(28, 34, 0, 63, 24, 68), white],
    [egg(57, 55, 0, 35, 21, 51), black]
  ]
  // Paint ribbons that follow the dome.
  for (const s of sides) {
    const arc = new T.SphereGeometry(1, 24, 6, 0, 2 * PI, 1.07, 0.15)
    shell.push([
      arc
        .rotateX((s * PI) / 2)
        .scale(84, 43, 89)
        .translate(0, 49, 0),
      white
    ])
    for (const x of [-46, 0, 46]) {
      const z = s * (x ? 60 : 75)
      shell.push([cyl(6, 6, 5, 10, x, 68, z), steel], [box(7, 1, 2, x, 71, z), ink])
    }
  }
  if (kind === 'shell') {
    shell.push([egg(-23, 72, 0, 69, 46, 65), '#2354b5'], [ring(-24, 106, 0, 38, 6), steel], [ring(-24, 117, 0, 17, 6), white])
  }
  if (kind === 'lob') {
    shell.push([cyl(38, 43, 48, 16, -15, 96, 0), ink], [ring(-15, 121, 0, 37, 6), steel], [egg(-15, 119, 0, 31), '#874129'])
  }
  const body = part(shell)
  const legs = [],
    claws = [],
    eyes = []
  for (const s of sides) {
    for (let i = -1; i <= 1; i++) {
      const knee = [i * 21, 13, s * 46],
        foot = [i * 28, -25, s * 66]
      const leg = part([
        [rod([0, 0, 0], knee, 9), steel],
        [rod(knee, foot, 8), colour],
        [egg(...knee, 12), ink],
        [egg(...foot, 10, 6, 9), dark],
        [cyl(6, 6, 6, 10, knee[0], 24, knee[2]), gold]
      ])
      leg.position.set(i * 39 - 11, 29, s * 54)
      legs.push(leg)
    }
    const eye = part([
      [cyl(6, 8, 39, 8, 0, -27, 0), steel],
      [ring(0, -22, 0, 9, 3), ink],
      [egg(0, 0, 0, 23), ink],
      [egg(2, 3, 0, 21), white],
      [egg(12, 14, 0, 12), black],
      [egg(13, 23, -4, 4), '#ffffff']
    ])
    eye.position.set(58, 93, s * 32)
    eyes.push(eye)
    const paint = createEnamel()
    const forearm = part([[cyl(12, 12, 1, 10), steel]], paint)
    const pincer = part(
      [
        [egg(0, 0, 0, 38, 29, 37), colour],
        [egg(27, 1, s * 21, 34, 22, 18), colour],
        [egg(50, 1, s * 14, 13, 13, 12), white],
        [cyl(14, 14, 4, 14, -8, 28, 0), ink],
        [cyl(10, 10, 5, 12, -8, 31, 0), gold],
        [box(12, 2, 3, -8, 34, 0), ink],
        [ring(-8, 29, 0, 14, 2.5), steel]
      ],
      paint
    )
    const thumb = part(
      [
        [egg(21, 0, 0, 30, 19, 15), colour],
        [egg(42, 0, s * 6, 12), white]
      ],
      paint,
      pincer
    )
    thumb.position.set(3, 1, -22 * s)
    const cuff = part([
      [egg(0, 0, 0, 20), ink],
      [cyl(17, 18, 14, 10, 0, 10, 0), gold],
      ...[-9, 0, 9].map((x) => [box(4, 2, 21, x, 17, 0).rotateY(0.35), ink])
    ])
    cuff.position.set(30, 38, s * 69)
    claws.push({ s, pincer, forearm, thumb, paint })
  }
  let crown, key, patch, cracks
  if (boss) {
    const points = [
      [cyl(28, 24, 14, 12), gold],
      [ring(0, -6, 0, 24, 4), white],
      [egg(0, 9, 0, 22, 13, 22), '#ae1947']
    ]
    for (let i = 0; i < 6; i++) {
      const x = 24 * cos((i * PI) / 3),
        z = 24 * sin((i * PI) / 3)
      points.push([cyl(1, 10, 23, 5, x, 14, z), gold], [egg(x, 26, z, 4), gold])
    }
    crown = part(points)
    crown.position.set(3, 99, 0)
    key = part([
      [cyl(18, 20, 9, 14), ink],
      [cyl(7, 7, 30, 12, 0, 16, 0), gold],
      ...sides.flatMap((s) => [
        [ring(0, 34, s * 17, 16, 6), gold],
        [ring(0, 36, s * 17, 16, 2), white]
      ])
    ])
    key.position.set(-90, 57, 0)
    part([
      [rod([-53, 45, 0], [-93, 45, 0], 14), steel],
      [ring(-88, 54, 0, 21, 3), ink]
    ])
    patch = part([[egg(-27, 85, 28, 24, 7, 23), ink], ...gear(-27, 92, 28, 13), ...gear(-49, 85, 14, 9)], painted)
    cracks = part([
      [rod([18, 88, -20], [5, 91, -35], 2.6), ink],
      [rod([5, 91, -35], [-18, 81, -50], 2.5), ink],
      [rod([5, 91, -35], [6, 89, -54], 2), ink],
      [egg(-42, 84, -15, 9, 2, 6), steel]
    ])
  }
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 32).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: ink, opacity: 0.32, transparent: true, depthWrite: false })
  )
  shadow.position.y = 3
  shadow.scale.set(94, 1, 107)
  root.add(shadow)
  const scale = boss ? 1 : kind === 'snap' ? 0.32 : 0.42
  root.scale.setScalar(scale)
  const up = new T.Vector3(0, 1, 0),
    shoulder = new T.Vector3(),
    v = new T.Vector3()
  function pose(q, calm) {
    root.visible = q.age >= 0
    root.position.set(q.x, 1, q.y)
    root.rotation.y = -q.h
    const rising = q.state === 'rise',
      rise = rising ? clamp(q.age / (boss ? 2 : 0.52), 0, 1) : 1
    const stride = q.state === 'dash' ? 48 : q.state === 'walk' ? 18 : 3
    const w = q.age * stride,
      warn = q.state === 'warn',
      stunned = q.state === 'stunned'
    const bounce = rising ? -119 * (1 - clamp((rise - 0.32) * 2, 0, 1)) + 54 * sin(PI * clamp((rise - 0.55) / 0.45, 0, 1)) : 0
    pivot.position.y = bounce + (calm ? 0 : 2 * sin(w)) - (stunned ? 12 : warn ? 6 : 0)
    pivot.rotation.z = stunned ? -0.14 : calm ? 0 : -q.hit * 0.75
    shadow.visible = rise > 0.45
    enamel.emissive.setRGB(1, 0.52, 0.27).multiplyScalar(calm || q.ping ? 0 : q.hit * 7)
    for (const [i, leg] of legs.entries()) {
      const beat = w + PI * (i % 2)
      leg.rotation.x = (i < 3 ? -1 : 1) * 0.28 * Math.max(0, sin(beat))
      leg.rotation.y = 0.25 * cos(beat)
    }
    for (const [i, eye] of eyes.entries()) {
      eye.position.y = 93 + (rising ? Math.max(0, 1 - rise * 2) * 100 : 0) + (calm ? 0 : 4 * sin(w * 0.55 + i) + q.hit * 85)
      eye.rotation.z = stunned ? -0.5 : 0.1 * sin(w * 0.4)
    }
    for (const [i, { s, forearm, pincer, thumb, paint }] of claws.entries()) {
      forearm.visible = pincer.visible = !boss || q.parts[i] > 0
      const slam = q.attack === 'slam' && q.side === s
      const swing = extension(q, s)
      const lift = warn && (slam || !boss) ? 1 - swing : 0
      pincer.position.set(76 + sin(w * 0.35) * 4, 48 + lift * 73 + 4 * sin(w * 0.58 + s), s * 92)
      if (swing) pincer.position.lerp(v.set(hypot2(q, q.target), 31, 0), swing)
      if (rising) pincer.position.y += s > 0 ? 30 : 6
      pincer.rotation.y = s * (0.15 + lift * 0.42)
      thumb.rotation.y = s * (warn ? 1.05 : 0.28 + 0.28 * sin(w * 1.3))
      paint.emissive.setRGB(1, 0.3, 0.08).multiplyScalar((!calm && q.ping === s ? q.hit * 8 : 0) + lift * 0.43)
      shoulder.set(30, 38, s * 69)
      v.subVectors(pincer.position, shoulder)
      forearm.position.copy(shoulder).addScaledVector(v, 0.5)
      forearm.scale.y = v.length()
      forearm.quaternion.setFromUnitVectors(up, v.normalize())
    }
    if (boss) {
      const fall = q.fall || 0
      pivot.position.y += sin(fall * PI) * 32 - fall * 36
      pivot.rotation.x = fall * (calm ? 0.3 : 1.12)
      crown.visible = !q.frenzy
      crown.rotation.x = calm ? 0 : sin(w) * (0.07 + q.hit * 3)
      key.rotation.y = q.age * (q.frenzy ? 9 : 2) + q.key * 6 - fall * 21
      key.scale.setScalar(1 + q.key + fall * 0.6)
      patch.visible = q.hp <= 320
      cracks.visible = q.hp <= 480
      body.rotation.z = q.frenzy && !calm ? 0.04 * sin(q.age * 32) : 0
    }
  }
  return { root, pose }
}
const hypot2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
