// Fiddler, reef and swimming crabs. Local +x is the face, z runs across the shell.
import { THREE as T } from './models.js'
import { casting } from './huntermodels.js'
import { clamp } from './sim.js'
import { clawPose } from './claw.js'

const { sin, cos, PI } = Math
const sides = [-1, 1],
  cream = '#ffdf97',
  black = '#1b1021',
  ivory = '#fff3d4'
const palette = {
  king: ['#bf2616', '#fa5824', '#741529', '#ffa144'],
  snap: ['#ff6e13', '#ffa326', '#a82a15', '#ffdf5b'],
  lob: ['#b53964', '#f7837b', '#591638', '#fff1ac'],
  shell: ['#136579', '#21b4c2', '#0b314d', '#99ece0']
}
const ball = (x, y, z, a, b = a, c = a) => new T.SphereGeometry(1, 16, 10).scale(a, b, c).translate(x, y, z)
const vec = (p) => new T.Vector3(...p)
// Taper each segment from a fleshy joint to a fine point.
function limb(a, b, r, s) {
  const v = vec(b).sub(vec(a)),
    mid = vec(a).addScaledVector(v, 0.5)
  return new T.CylinderGeometry(s, r, v.length(), 9)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()))
    .translate(...mid)
}
function curve(points, radii) {
  const path = new T.CatmullRomCurve3(points.map(vec)),
    n = 12
  const g = new T.TubeGeometry(path, n, 1, 9, false),
    p = g.attributes.position
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (radii.length - 1),
      k = Math.min(radii.length - 2, Math.floor(t))
    const radius = radii[k] + (radii[k + 1] - radii[k]) * (t - k),
      center = path.getPointAt(i / n)
    for (let j = 0; j < 10; j++) {
      const index = i * 10 + j
      p.setXYZ(index, ...new T.Vector3().fromBufferAttribute(p, index).sub(center).multiplyScalar(radius).add(center))
    }
  }
  g.computeVertexNormals()
  return g
}
function chitin() {
  const m = new T.MeshPhongMaterial({ vertexColors: true, shininess: 24, specular: '#55413a' })
  m.userData.kind = 'rigid'
  return m
}
export function createCrab(kind) {
  const boss = kind === 'king',
    swimmer = kind === 'shell',
    lobber = kind === 'lob'
  const [base, bright, dark, spot] = palette[kind]
  const skin = chitin(),
    root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const part = (parts, material = skin, parent = body) => {
    const mesh = casting(parts, material)
    parent.add(mesh)
    return mesh
  }
  // Fluted lateral margins and a shallow central groove in the carapace.
  const carapace = new T.SphereGeometry(1, 40, 24)
  const pos = carapace.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const ridge = sin(17 * x + z * z * 9) * 1.35 - 4 * Math.exp(-70 * z * z)
    pos.setXYZ(i, 69 * x + 6 * z * z, 44 + (swimmer ? 49 : 36) * y + ridge * y, 95 * z * (1 + 0.2 * x + 0.05 * Math.cos(13 * x)))
  }
  carapace.computeVertexNormals()
  const shell = [
    [ball(-6, 28, 0, 65, 23, 88), dark],
    [ball(1, 35, 0, 68, 22, 97), bright],
    [carapace, base],
    [ball(50, 33, 0, 23, 16, 54), cream],
    [ball(65, 35, 0, 10, 10, 23), dark]
  ]
  const legs = [],
    eyes = [],
    claws = []
  for (const side of sides) {
    const s = side
    // Small mouthparts, feelers and black compound eyes on short eyestalks.
    shell.push(
      [ball(70, 36, 10 * s, 9, 8, 8), bright],
      [
        curve(
          [
            [64, 48, s * 15],
            [78, 53, s * 18],
            [98, 56, s * 29]
          ],
          [2.1, 1.4, 0.25]
        ),
        cream
      ]
    )
    const eye = part([
      [limb([0, 0, 0], [10, 18, 2 * s], 8, 6), bright],
      [ball(11, 20, 2 * s, 10, 12, 10), black],
      [ball(16, 26, 6 * s, 3.1), ivory]
    ])
    eye.position.set(53, 55, s * 35)
    eyes.push(eye)
    for (let i = 0; i < 6; i++) {
      const x = 47 - 14 * i,
        z = (83 - i * i * 1.14) * s
      const len = (boss ? 20 : 11) + (swimmer && i === 2 ? 20 : 0)
      shell.push([limb([x, 43, z * 0.87], [x + 7 - i * 3, 48, z + len * s], 12, 0.6), bright])
    }
    for (let i = 0; i < 4; i++) {
      const z = 15 + i * 13
      const lift = (x, z) => {
        let u = x / 69,
          v = z / 95
        for (let i = 0; i < 4; i++) {
          u = (x - 6 * v * v) / 69
          v = z / (95 * (1 + 0.2 * u + 0.05 * cos(13 * u)))
        }
        return 44 + ((swimmer ? 49 : 36) + sin(17 * u + v * v * 9) * 1.35 - 4 * Math.exp(-70 * v * v)) * Math.sqrt(Math.max(0, 1 - u * u - v * v))
      }
      const a = -42 + i * 3,
        b = 39 - i * 2
      const trail = [a, -25, 2, 24, b].map((x) => [x, lift(x, z + 4 * cos(x / 18)) - 0.4, s * (z + 4 * cos(x / 18))])
      shell.push([curve(trail, [0.2, 1.6, 2.5, 1.4, 0.15]), i % 2 ? dark : bright])
      for (let j = 0; j < 4; j++) {
        const x = -42 + 23 * j + sin(i * 7 + j) * 6,
          h = z + 9 * cos(i * 2 + j)
        const r = (swimmer ? 6 : 3.8) + 1.6 * cos(i + 2 * j)
        shell.push([ball(x, lift(x, h) - 0.3, h * s, r, 2, r * 0.8), i % 2 ? spot : bright])
      }
    }
    // Four pairs of walking legs, last pair flattened into paddles on the swimmer.
    for (let i = 0; i < 4; i++) {
      const offset = 1 - i,
        paddle = swimmer && i === 3
      const knee = [offset * 18, 22, (77 - i * 4) * s],
        ankle = [offset * 35, 4, (100 - i * 6) * s],
        tip = [offset * 44 - 9, -27, (113 - i * 6) * s]
      const leg = part([
        [limb([0, 0, 0], knee, 13, 9), base],
        [ball(...knee, 10), bright],
        [limb(knee, ankle, 9, 7), bright],
        [ball(...ankle, 7), dark],
        [limb(vec(ankle).lerp(vec(tip), 0.5).toArray(), tip, 3.8, 0.4), dark],
        [limb(ankle, vec(ankle).lerp(vec(tip), 0.55).toArray(), 7.4, 4.0), bright],
        ...(paddle ? [[ball(...tip, 21, 5, 12), spot]] : [])
      ])
      leg.position.set(25 - 23 * i, 30, (53 - i * 4) * s)
      legs.push(leg)
    }
    const material = chitin()
    const upper = part([[limb([0, -0.5, 0], [0, 0.5, 0], 14, 10), base]], material)
    const elbow = part(
      [
        [ball(0, 0, 0, 14), bright],
        [limb([0, 0, 0], [0, 8, s * 22], 9, 0.1), base]
      ],
      material
    )
    const forearm = part([[limb([0, -0.5, 0], [0, 0.5, 0], 11, 16), bright]], material)
    const palm = [
      [ball(0, 0, 0, 37, 28, 33), base],
      [ball(4, 7, 3 * s, 32, 24, 28), bright],
      [
        curve(
          [
            [9, 0, 18 * s],
            [36, 1, 28 * s],
            [64, 3, 21 * s],
            [79, 5, 4 * s]
          ],
          [15, 13, 7, 0.3]
        ),
        base
      ],
      [
        curve(
          [
            [52, 2, 26 * s],
            [68, 4, 18 * s],
            [79, 5, 4 * s]
          ],
          [9, 5, 0.3]
        ),
        dark
      ]
    ]
    for (let j = 0; j < 4; j++) {
      const a = j * 10
      palm.push(
        [limb([30 + a, 1, 21 * s], [33 + a, 1, (8 - j * 0.7) * s], 5, 0.7), cream],
        [ball(-15 + a, 29 - 0.03 * (a - 16) ** 2, 6 * s, 3.8, 2.7, 2.9), spot],
        [limb([-18 + a, 9, 23 * s], [-16 + a, 13, 37 * s], 6, 0.4), bright]
      )
    }
    const pincer = part(palm, material)
    const thumb = part(
      [
        [
          curve(
            [
              [0, 0, 0],
              [22, 3, -10 * s],
              [41, 4, -7 * s],
              [55, 3, 4 * s]
            ],
            [14, 12, 7, 0.2]
          ),
          bright
        ],
        [
          curve(
            [
              [35, 4, -9 * s],
              [47, 4, -4 * s],
              [55, 3, 4 * s]
            ],
            [8, 5, 0.2]
          ),
          dark
        ],
        [limb([20, 0, -6 * s], [22, 0, 10 * s], 6, 0.5), cream]
      ],
      material,
      pincer
    )
    thumb.position.set(16, 3, -13 * s)
    pincer.scale.setScalar(boss ? 1.06 : kind === 'snap' && s === 1 ? 1.34 : 0.84)
    claws.push({ s, upper, elbow, forearm, pincer, thumb, material })
  }
  const carapaceMesh = part(shell)
  const vulnerable =
    boss &&
    part(
      [
        [ball(-60, 43, 0, 20, 16, 32), '#ffb51c'],
        [ball(-68, 51, 0, 15, 11, 23), cream],
        ...[-1, 0, 1].map((i) => [ball(-71, 60, 11 * i, 7, 4, 3), '#ff7520'])
      ],
      chitin()
    )
  const sockets =
    boss &&
    sides.map((s) =>
      part(
        [
          [ball(40, 51, s * 72, 30, 14, 22), dark],
          [ball(42, 55, s * 72, 26, 13, 19), '#ff9a21'],
          ...[-1, 0, 1].map((i) => [ball(41 + i * 11, 66, s * 73, 4, 5, 13), ivory])
        ],
        chitin()
      )
    )
  const cracks =
    boss &&
    part([
      [
        curve(
          [
            [29, 75, 8],
            [8, 81, 20],
            [0, 81, 11],
            [-28, 76, 20],
            [-41, 70, 17]
          ],
          [0.4, 2.4, 3, 2, 0.5]
        ),
        dark
      ],
      [
        curve(
          [
            [8, 81, 20],
            [4, 77, 37],
            [17, 72, 54]
          ],
          [2.4, 2, 0.3]
        ),
        dark
      ]
    ])
  const coconut =
    lobber &&
    part([
      [ball(0, 0, 0, 32), '#633324'],
      [ball(10, 25, 3, 6), black],
      [ball(-4, 30, 8, 5), black],
      [ball(2, 31, -7, 4), black]
    ])
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 32).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: black, opacity: 0.28, transparent: true, depthWrite: false })
  )
  shadow.position.y = 2
  shadow.scale.set(87, 1, 107)
  root.add(shadow)
  root.scale.setScalar(boss ? 1 : kind === 'snap' ? 0.35 : 0.43)
  const up = new T.Vector3(0, 1, 0),
    v = new T.Vector3(),
    shoulder = new T.Vector3()
  function segment(mesh, a, b) {
    v.subVectors(b, a)
    mesh.position.copy(a).addScaledVector(v, 0.5)
    mesh.scale.y = v.length()
    mesh.quaternion.setFromUnitVectors(up, v.normalize())
  }
  function pose(q, calm) {
    const rise = q.state === 'rise' ? clamp(q.age / (boss ? 2 : 0.52), 0, 1) : 1
    const warn = q.state === 'warn',
      stunned = q.state === 'stunned',
      fall = q.fall || 0
    const t = q.age * (q.state === 'dash' ? 31 : q.state === 'walk' ? 15 : 4)
    root.visible = q.age >= 0
    root.position.set(q.x, 1, q.y)
    root.rotation.y = -q.h
    const flight = (q.height || 0) / 165
    const slump = stunned ? clamp(((q.duration ?? 1) - q.left) * 6, 0, 1) * clamp(q.left * 4, 0, 1) : 0
    body.position.y =
      (q.height || 0) -
      85 * (1 - rise) +
      19 * sin(PI * rise) +
      (calm ? 0 : 2 * sin(t)) -
      (stunned ? slump * 19 : warn ? (q.attack === 'breach' ? 15 : 6) : 0) -
      fall * 32
    body.rotation.z = -slump * 0.24 + (calm ? 0 : flight * 0.32 - q.hit * 0.74 - (q.weak || 0) * 0.47)
    shadow.material.opacity = 0.28 - flight * 0.14
    body.rotation.x = fall * (calm ? 0.3 : 1.3) + (calm ? 0 : slump * 0.065 * sin(t * 2.2))
    shadow.visible = rise > 0.4
    skin.emissive.setRGB(1, 0.42, 0.11).multiplyScalar(calm || q.ping ? 0 : q.hit * 6)
    for (const [i, leg] of legs.entries()) {
      const beat = t + PI * ((i + Math.floor(i / 4)) % 2)
      leg.rotation.x = (i < 4 ? 1 : -1) * (0.19 * Math.max(0, sin(beat)) + fall * 0.85)
      leg.rotation.y = 0.18 * cos(beat) * (1 - slump) + (i < 4 ? 1 : -1) * flight * 0.41
    }
    for (const eye of eyes) eye.rotation.z = stunned ? -1.1 * slump : 0.12 * sin(t * 0.36)
    for (const [i, { s, upper, elbow, forearm, pincer, thumb, material }] of claws.entries()) {
      upper.visible = elbow.visible = forearm.visible = pincer.visible = !boss || q.parts[i] > 0
      const pose = clawPose(q, s)
      const active = q.side === s && ['slam', 'grab', 'sweep'].includes(q.attack)
      const lift = warn && (active || !boss) ? (q.attack === 'slam' || !boss ? 1 - pose.extension : 0.34) : 0
      const guard = q.attack === 'guard' ? pose.extension : 0
      const grip = q.state === 'grip' && active
      const low = grip || (q.state === 'embedded' && active) || (q.state === 'sweep' && active)
      const idle = 1 - pose.extension
      pincer.position.set(
        pose.x + idle * sin(t * 0.4) * 3,
        (low ? 26 : 43) + lift * 71 + idle * 4 * sin(t * 0.55 + s) + flight * 42 + guard * 15,
        pose.z + s * slump * 15
      )
      pincer.rotation.y = -pose.yaw
      pincer.rotation.z = lift * 0.38 - slump * 0.24
      thumb.rotation.y = s * (grip ? -0.1 : warn || q.state === 'reach' ? 0.87 : 0.14 + 0.15 * sin(t * 0.91))
      material.emissive.setRGB(1, 0.32, 0.03).multiplyScalar((!calm && q.ping === s ? q.hit * 7 : 0) + lift * 0.5 + guard * 0.2 + (grip ? 0.4 : 0))
      shoulder.set(23, 32, s * 65)
      elbow.position.copy(shoulder).lerp(pincer.position, 0.48)
      elbow.position.z += s * 35
      elbow.position.y -= 9
      segment(upper, shoulder, elbow.position)
      segment(forearm, elbow.position, pincer.position)
    }
    if (boss) {
      sockets.forEach((patch, i) => {
        patch.visible = !q.parts[i]
        patch.material.emissive.setRGB(1, 0.44, 0.03).multiplyScalar(0.21 + (calm ? 0 : 0.12 * sin(t * 2) + q.hit))
      })
      cracks.visible = q.phase > 1
      const pulse = calm ? 0 : slump * (1 + sin(t * 2.7)) * 0.06
      const open = slump * 0.48 + pulse + (calm ? 0 : q.weak || 0)
      vulnerable.scale.set(1 + open * 0.6, 1 + open * 0.45, 1 + open)
      vulnerable.material.emissive.setRGB(1, 0.54, 0.02).multiplyScalar(slump * 0.55 + pulse * 3 + (q.weak || 0) * 4)
      carapaceMesh.rotation.z = q.frenzy && !calm ? 0.036 * sin(t * 3) : 0
    }
    if (lobber) {
      coconut.visible = q.state !== 'rest'
      coconut.position.set(76, 72 + (warn ? 68 : 0), -70)
    }
  }
  return { root, pose }
}
