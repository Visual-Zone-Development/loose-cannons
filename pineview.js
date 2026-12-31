import { THREE as T, box, cyl, lumpy, painted, glow, solid, toGeometry, rnd } from './models.js'
import { courseGates } from './clawview.js'
import { COVE, LAGOON, FINISH, JUMP, GATE_RADIUS } from './claw.js'
import { walls, blockHP, huntRadius, huntPath, inRing, fan, pineRoute, bridges, iceAt, lakeSize, throat } from './pinepass.js'
import { serpentModel, wolfModel } from './frostmodels.js'

const { sin, cos, PI, abs } = Math
const snow = '#effeff',
  navy = '#222e55',
  cyan = '#56f5ff',
  gold = '#ffd438',
  hot = '#ff324e'
const geo = (parts) => toGeometry(solid(parts, true))
const flat = (color, opacity = 1) =>
  new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, toneMapped: false })
const disc = (r = 1) => new T.CircleGeometry(r, 40).rotateX(-PI / 2)
const ring = (r = 1) => new T.RingGeometry(0.936 * r, r, 48).rotateX(-PI / 2)
const shard = (r, h, x, y, z, a = 0) => cyl(0, r, h, 5).rotateZ(a).translate(x, y, z)
const both = [-1, 1]

// Cross sections at eight-unit intervals keep the slippery shortcut and the
// snow lines under the tyres in sync. A single noise texture spans the pass.
function terrain(put) {
  const map = document.createElement('canvas')
  map.width = map.height = 512
  const ctx = map.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = i % 2 ? '#426e9921' : '#6984bc19'
    ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 9, rnd() * 3)
  }
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = '#48629e21'
    ctx.beginPath()
    let x = rnd() * 512,
      y = rnd() * 512
    ctx.moveTo(x, y)
    for (let k = 0; k < 4; k++) {
      x += rnd() * 36
      y += rnd() * 32 - 13
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  const tex = new T.CanvasTexture(map)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  const mat = new T.MeshLambertMaterial({ map: tex, vertexColors: true })
  const { edge } = pineRoute
  const colors = ['#bed5fc', '#94b4e1', '#f8ffff', '#829dcb', '#5477ad', '#6488b9', '#63c6e8', '#409ad7', '#3d6dc0']
  const palette = colors.map((c) => new T.Color(c))
  for (let start = -2048; start < FINISH + 1500; start += 2048) {
    const pos = [],
      tint = [],
      uv = [],
      idx = []
    for (let x = start; x <= start + 2048; x += 8) {
      const lo = edge(x, -1),
        hi = edge(x, 1)
      const samples = [
        lo - 1800,
        lo - 120,
        lo - 28,
        lo - 8,
        lo,
        ...Array.from({ length: 49 }, (_, i) => lo + 8 + ((hi - lo - 16) * i) / 48),
        hi,
        hi + 8,
        hi + 28,
        hi + 120,
        hi + 1800
      ]
      const k = samples.length
      for (const [i, z] of samples.entries()) {
        const n = pos.length / 3,
          sid = Math.min(i, k - 1 - i)
        const chasm = bridges.some(([a, b]) => x > a && x < b) || (x > JUMP && x < JUMP + 390)
        const frozen = iceAt(x, z)
        const c = palette[chasm ? 8 : sid < 5 ? [0, 1, 2, 2, 3][sid] : frozen ? (Math.abs(z) < 200 ? 6 : 7) : sid < 7 ? 4 : 5]
        pos.push(x, x > JUMP && x < JUMP + 390 ? -40 : 0, z)
        tint.push(c.r, c.g, c.b)
        uv.push(x / 460, z / 460)
        if (i && n >= k) idx.push(n - 1 - k, n - k, n, n - 1 - k, n, n - 1)
      }
    }
    const g = new T.BufferGeometry()
    for (const [key, a, size] of [
      ['position', pos, 3],
      ['uv', uv, 2],
      ['color', tint, 3]
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(a, size))
    g.setIndex(idx)
    g.computeVertexNormals()
    put(g, 0, 0, 0, mat).receiveShadow = true
  }
}

// The jump spans the whole channel. Flow, foam and drifting surface ice
// share one downstream axis, with shallow, brighter water along the banks.
function glacierRiver(put) {
  const centre = JUMP + 195
  const positions = [],
    colours = []
  const depth = ['#154584', '#12559d', '#0964ae', '#087dc1', '#0d97ce', '#16bede', '#51dcf0', '#b4faff']
  const rows = []
  for (let j = 0; j <= 46; j++) {
    const z = (j - 23) * 48
    const row = []
    for (let i = 0; i <= 16; i++) {
      const v = i / 8 - 1
      const x = v * 195 + (1 - v * v) * (29 * sin(z / 118) + 13 * sin(z / 47) + (rnd() - 0.5) * 21)
      row.push([x, rnd() * 4, z + rnd() * 27])
    }
    rows.push(row)
  }
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < 17; i++) {
      const a = rows[j - 1],
        b = rows[j]
      for (const triangle of [
        [a[i - 1], b[i - 1], a[i]],
        [a[i], b[i - 1], b[i]]
      ]) {
        const c = new T.Color(depth[Math.min(7, Math.floor(abs(i - 8.5) * 0.83 + rnd() * 1.9))])
        for (const point of triangle) {
          positions.push(...point)
          colours.push(c.r, c.g, c.b)
        }
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  put(g, centre, -18, 0, glow)
  const banks = []
  const froth = []
  for (const d of both) {
    for (let z = -960; z <= 970; z += 64) {
      const x = d * (196 + rnd() * 14)
      const h = abs(z) < 235 ? 0 : 24 + rnd() * 40
      const r = abs(z) < 235 ? 20 : 39 + rnd() * 20
      banks.push([
        lumpy(r, 0, 0.18)
          .scale(1, 0.91, 1.3)
          .translate(x, h - r - 5, z),
        '#31416d'
      ])
      if (h)
        banks.push([
          lumpy(r * 0.93, 0, 0.12)
            .scale(1, 0.47, 1.31)
            .translate(x, h - r * 0.5, z),
          snow
        ])
      for (let i = 0; i < 5; i++) {
        froth.push([cyl(6 + rnd() * 8, 16, 4, 6, d * (168 + rnd() * 21), -10 + rnd() * 3, z + i * 13), i % 2 ? snow : cyan])
      }
    }
    for (const z of [-550, -285, 330, 540]) {
      const x = d * (112 + rnd() * 36),
        r = 22 + rnd() * 22
      banks.push(
        [lumpy(r, 1, 0.24).translate(x, -8, z), navy],
        [
          lumpy(r * 0.86, 0, 0.1)
            .scale(1, 0.5, 1)
            .translate(x, r * 0.52, z),
          snow
        ]
      )
      for (let k = 0; k < 12; k++) {
        const a = PI + (k * PI) / 11
        froth.push([cyl(10, 15, 6, 6, x + r * cos(a), -10, z + r * sin(a)), snow])
      }
    }
  }
  put(geo(banks), centre, 0, 0)
  put(geo(froth), centre, 0, 0, glow)
  const ripple = geo([[new T.OctahedronGeometry(1).scale(1, 0.4, 1), snow]])
  const floe = geo([
    [cyl(24, 25, 10, 6, 0, 0, 0), cyan],
    [cyl(21, 24, 5, 6, 0, 7, 0), snow]
  ])
  const drift = Array.from({ length: 87 }, (_, i) => {
    const chunk = i % 13 === 0
    const x = (rnd() - 0.5) * 290
    const mesh = put(chunk ? floe : ripple, centre, -10, 0, glow)
    if (chunk) mesh.scale.set(0.65 + rnd() * 0.7, 0.72, 0.5 + rnd() * 0.6)
    else mesh.scale.set(1 + rnd() * 2, 2, 6 + rnd() * 30)
    return { mesh, chunk, x, z: rnd() * 1640, speed: chunk ? 48 + rnd() * 21 : 166 + rnd() * 140 }
  })
  const shade = put(disc(), centre, -6, 0, flat(navy, 0.6))
  return (s, car, t) => {
    shade.visible = car.air > 0 && abs(s.x - centre) < 195
    if (shade.visible) {
      shade.position.set(s.x - 14, -5, s.y + 18)
      shade.scale.set(37, 1, 21)
      shade.rotation.y = -s.h
    }
    if (abs(s.x - centre) > 1550) return
    for (const { mesh, x, z, speed, chunk } of drift) {
      const y = ((z + t * speed) % 1640) - 820
      mesh.position.set(centre + x + 20 * sin(y / 112) + 7 * sin(y / 51 + x), -10 + sin(y / 48), y)
      mesh.rotation.y = chunk ? x + t * 0.27 : 0.18 * cos(y / 112) + 0.14 * cos(y / 51 + x)
    }
  }
}

export function iceRun(scene, C, sun, hemi) {
  Object.assign(C, { sun: '#fff1e1', sky: '#d3e6ff', bounce: '#6e86ca', power: 2.25, fill: 1.97 })
  const put = (g, x, y, z, m = painted, h = 0, size = 1) => {
    const v = new T.Mesh(g, m)
    v.position.set(x, y, z)
    v.scale.setScalar(size)
    v.rotation.y = h
    v.castShadow = v.receiveShadow = m === painted
    scene.add(v)
    return v
  }
  terrain(put)
  const river = glacierRiver(put)
  const post = geo([
    [cyl(7, 10, 41, 6, 0, 20, 0), navy],
    [cyl(10, 10, 15, 6, 0, 39, 0), '#ff4936'],
    [cyl(10, 11, 8, 6, 0, 51, 0), snow]
  ])
  const furniture = courseGates(put, post, { ...pineRoute, bridges, targets: [] })
  const slalom = pineRoute.targets.map(({ x, y, h, colour }) => {
    const parts = [
      [box(18, 2, GATE_RADIUS * 2, 0, 7, 0), navy],
      [box(10, 2, GATE_RADIUS * 2, 0, 9, 0), colour]
    ]
    for (const d of both) {
      const z = d * GATE_RADIUS
      parts.push(
        [cyl(8, 11, 11, 6, 0, 10, z), navy],
        [cyl(3, 4, 94, 7, 0, 51, z), snow],
        [cyl(4, 4, 41, 7, 0, 57, z), colour],
        [box(56, 34, 5, -25, 79, z), navy],
        [box(51, 28, 7, -25, 79, z), colour],
        [box(9, 28, 8, -14, 79, z), snow]
      )
      for (const dx of [-44, -85])
        parts.push(
          [
            box(21, 2, 53)
              .rotateY(-d * 0.68)
              .translate(dx, 7, d * 17),
            navy
          ],
          [
            box(13, 2, 47)
              .rotateY(-d * 0.68)
              .translate(dx, 9, d * 17),
            colour
          ]
        )
    }
    return put(geo(parts), x, 0, y, glow, -h)
  })
  const block = geo([
    [cyl(44, 50, 22, 8, 0, 11, 0), navy],
    [cyl(38, 44, 46, 6, 0, 40, 0), '#1777ce'],
    [cyl(27, 38, 18, 6, 0, 72, 0), cyan],
    [cyl(23, 27, 6, 6, 0, 84, 0), snow],
    ...both.map((d) => [
      box(8, 3, 39)
        .rotateY((d * PI) / 4)
        .translate(0, 89, 0),
      hot
    ])
  ])
  const barricades = walls.map((p) => put(block, p.x, 0, p.y, glow))
  const pine = geo([
    [cyl(7, 12, 51, 7, 0, 25, 0), '#38294c'],
    ...[0, 1, 2].flatMap((i) => [
      [shard(52 - 10 * i, 83, 0, 61 + i * 36, 0), ['#143453', '#195475', '#267496'][i]],
      [shard(46 - 10 * i, 71, 0, 73 + i * 36, 0), i === 2 ? snow : '#d4faff']
    ])
  ])
  const stone = geo([
    [lumpy(55, 1, 0.15).scale(1, 0.86, 1).translate(0, 23, 0), '#455681'],
    [lumpy(47, 1, 0.14).scale(1, 0.48, 1).translate(-3, 54, -3), snow]
  ])
  const chevron = geo(
    both.map((d) => [
      box(11, 2, 33)
        .rotateY(-d * 0.68)
        .translate(0, 0, d * 11),
      snow
    ])
  )
  const stripe = geo([[box(65, 1, 6), snow]])
  const flag = geo([
    [cyl(3, 5, 88, 7, 0, 42, 0), navy],
    [box(45, 22, 4, 20, 75, 0), '#ff5536'],
    [box(42, 5, 4, 19, 61, 0), snow]
  ])
  const lee = flat('#3c5596', 0.26)
  const shadow = disc()
  for (let x = -650; x < FINISH + 925; x += 96) {
    if (x > JUMP && x < JUMP + 390) continue
    for (const d of both) {
      const z = pineRoute.edge(x, d)
      const heading = Math.atan2(pineRoute.edge(x + 1, d) - pineRoute.edge(x - 1, d), 2)
      if (pineRoute.widthAt(x) < 380 && !bridges.some(([a, b]) => x > a && x < b)) {
        put(stripe, x, 2, z - d * 34, glow, -heading)
        if ((x + 650) % 480 === 0) put(flag, x, 0, z + d * 12, painted, -heading)
      }
      if (abs(x - LAGOON) > 900 && abs(x - 11400) > 900) put(post, x, 0, z)
      for (let j = 0; j < 2; j++) {
        const a = x + rnd() * 80,
          b = pineRoute.edge(a, d) + d * (125 + j * 228 + rnd() * 115),
          size = 0.7 + rnd() * 0.7
        if (bridges.some(([l, r]) => a >= l && a <= r) || (a > JUMP && a < JUMP + 390)) continue
        put(rnd() < 0.24 ? stone : pine, a, 0, b, painted, rnd() * 5, size)
        put(shadow, a - 13, 1, b + 17, lee, 0, 57 * size)
      }
    }
    if ((x + 650) % 384 === 0 && abs(x - FINISH) > 100 && !iceAt(x, 0) && pineRoute.widthAt(x) < 300) {
      const h = Math.atan2(pineRoute.middle(x + 1) - pineRoute.middle(x - 1), 2)
      for (const i of [-1, 0, 1]) put(chevron, x + i * cos(h) * 24, 5, pineRoute.middle(x) + i * sin(h) * 24, glow, -h)
    }
  }
  for (const p of pineRoute.rocks) put(stone, p.x, 0, p.y)
  // A pair of switchback warning boards above each steep section.
  const board = geo([
    [box(96, 7, 67), navy],
    ...[-22, 0, 22].flatMap((x) =>
      both.map((d) => [
        box(9, 4, 30)
          .rotateY(-d * 0.62)
          .translate(x, 6, 10 * d),
        gold
      ])
    )
  ])
  for (const x of [822, 2270, 13040, 14540, 15780, 23150, 32560]) {
    const a = Math.atan2(pineRoute.middle(x + 1) - pineRoute.middle(x - 1), 2)
    for (const d of both) put(board, x, 22, pineRoute.edge(x, d) + d * 49, glow, -a)
  }
  const paint = flat('#c9f5ff', 0.27)
  // The tracks in the snow show where to cut across the Alpha's loop.
  const tracks = []
  for (let i = 0; i < 112; i++) {
    const a = huntPath((2 * PI * i) / 112),
      b = huntPath((2 * PI * (i + 1)) / 112)
    const h = Math.atan2(b.y - a.y, b.x - a.x)
    for (const d of both)
      tracks.push([
        box(17, 1, 9)
          .rotateY(-h)
          .translate(a.x - d * sin(h) * 19, 2, a.y + d * cos(h) * 19),
        snow
      ])
  }
  put(geo(tracks), COVE, 0, 0, paint)

  const crystal = geo([
    [cyl(48, 62, 25, 7, 0, 13, 0), navy],
    [cyl(52, 47, 10, 7, 0, 27, 0), gold],
    ...[-1, 0, 1].flatMap((i) => [
      [
        cyl(17, 29, 88 - i * i * 39, 5)
          .rotateZ(-i * 0.24)
          .translate(i * 29, 61, 0),
        i ? '#218fd8' : '#04cfe1'
      ],
      [shard(21, 45, i * 36, 123 - i * i * 20, 0, -i * 0.29), snow]
    ])
  ])
  // Fine cracks run between the pillars on the frozen lake.
  const seams = []
  for (let i = 0; i < 38; i++) {
    const x = (rnd() - 0.5) * 1490,
      z = (rnd() - 0.5) * 790,
      a = rnd() * PI
    for (let j = 0; j < 3; j++) {
      seams.push([
        box(82, 1, j === 1 ? 3 : 1.5)
          .rotateY(-a + 0.27 * (j % 2))
          .translate(x + j * 70 * cos(a), 1, z + j * 70 * sin(a)),
        i % 3 ? '#93daed' : '#4994d5'
      ])
    }
  }
  put(geo(seams), LAGOON, 0, 0)
  const pillars = Array.from({ length: 4 }, () => ({ rock: put(crystal, 0, 0, 0), rim: put(ring(71), 0, 4, 0, flat(gold)) }))
  // The fractured bands are the closing lake perimeter. Striped warning
  // lines show the next boundary before the dark surface breaks through.
  const banks = []
  const fault = geo(
    Array.from({ length: 20 }, (_, i) => [
      box(95, 2, 6)
        .rotateY(i % 2 ? 0.21 : -0.21)
        .translate((i - 9.5) * 92, 1, 0),
      '#15336b'
    ])
  )

  for (const d of both)
    for (const axis of [0, 1]) {
      const edge = put(box(1, 1, 1), 0, 2, 0, flat('#182857', 0.87))
      const warning = put(box(1, 1, 1), 0, 4, 0, flat('#ff8742', 0.75))
      banks.push({ d, axis, edge, warning, seam: put(fault, 0, 4, 0, glow, axis ? 0 : PI / 2) })
    }
  const flakes = new T.BufferGeometry(),
    positions = new Float32Array(360 * 3)
  for (let i = 0; i < positions.length; i++) positions[i] = rnd() * (i % 3 === 1 ? 210 : 2200)
  flakes.setAttribute('position', new T.BufferAttribute(positions, 3))
  const snowflakes = new T.Points(flakes, new T.PointsMaterial({ color: snow, size: 4, transparent: true, opacity: 0.73, depthWrite: false }))
  snowflakes.frustumCulled = false
  scene.add(snowflakes)
  const actors = new Map(),
    marks = [],
    rounds = []
  const bolt = geo([
    [new T.OctahedronGeometry(22).scale(1.25, 0.77, 0.8), hot],
    [new T.OctahedronGeometry(15).translate(6, 7, 0), '#ffe5ae']
  ])
  const line = box(1, 1, 1),
    outline = ring()
  const crack = geo(
    Array.from({ length: 12 }, (_, i) => {
      const a = i * 2.4,
        r = 68 + i * 7
      return [
        box(98, 2, 5)
          .rotateY(-a + 0.17)
          .translate(r * cos(a), 0, r * sin(a)),
        navy
      ]
    })
  )
  const fragment = geo([
    [new T.OctahedronGeometry(1), cyan],
    [new T.OctahedronGeometry(0.88).translate(0, 0.2, 0), snow]
  ])
  const rim = put(
    geo(
      Array.from({ length: 22 }, (_, i) => {
        const a = (i * PI) / 11,
          r = 120 + sin(13 * i) * 9
        const size = 17 + 7 * cos(i * 9)
        return [
          cyl(size * 0.72, size * 1.3, 13 + 8 * sin(i * 6.6), 5)
            .rotateX(0.42 * cos(a))
            .rotateZ(0.42 * sin(a))
            .translate(r * cos(a), 6, r * sin(a)),
          i % 3 ? snow : cyan
        ]
      })
    ),
    0,
    0,
    0,
    glow
  )
  const chunks = Array.from({ length: 16 }, () => put(fragment, 0, 0, 0, glow))
  let index,
    run,
    defeat,
    clock = 0
  function mark(g, x, y, c, opacity, w, h, angle = 0, level = 5) {
    const v = (marks[index++] ??= put(g, x, level, y, flat(c, 0.5)))
    v.geometry = g
    v.material.color.set(c)
    v.material.opacity = opacity
    v.scale.set(w, 1, h)
    v.position.set(x, level, y)
    v.rotation.y = -angle
    v.visible = true
  }
  function update(w, dt, calm, puff) {
    if (run !== w) {
      run = w
      defeat = null
      clock = 0
    }
    clock += dt
    furniture(w, clock, calm)
    slalom.forEach((m, i) => (m.visible = !w.targets[i].done))
    barricades.forEach((m, i) => {
      m.visible = !!w.blocks[i].hp
      m.scale.y = 0.45 + (0.55 * w.blocks[i].hp) / blockHP
    })
    const s = w.cars[0].s
    river(s, w.cars[0], calm ? 0 : clock)
    snowflakes.visible = !calm
    snowflakes.position.set(s.x - 1100, 0, s.y - 1100)
    if (!calm) {
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = (positions[i] + 2200 - dt * 54) % 2200
        positions[i + 1] = (positions[i + 1] + 210 - dt * 68) % 210
      }
      flakes.attributes.position.needsUpdate = true
    }
    pillars.forEach(({ rock, rim }, i) => {
      const p = w.pillars[i]
      rock.visible = rim.visible = !!p
      if (p) {
        rock.position.set(p.x, 0, p.y)
        rim.position.set(p.x, 4, p.y)
        rim.scale.setScalar(1 + 0.045 * sin(clock * 5))
      }
    })
    for (const { d, axis, edge, warning, seam } of banks) {
      const size = lakeSize(w),
        r = axis ? size.y : size.x,
        full = axis ? 605 : 850
      edge.visible = !!w.fracture
      edge.scale.set(axis ? 1700 : full - r, 1, axis ? full - r : 1210)
      edge.position.set(LAGOON + (axis ? 0 : (d * (full + r)) / 2), 2, axis ? (d * (full + r)) / 2 : 0)
      warning.visible = !!w.area && w.enemies[0]?.phase === 3 && w.fracture < 2
      seam.visible = warning.visible
      seam.scale.x = (axis ? size.x : size.y) / 920
      warning.material.opacity = 0.63 + 0.29 * sin(clock * 10)
      warning.scale.set(axis ? size.x * 2 : 9, 1, axis ? 9 : size.y * 2)
      const next = lakeSize(w, 1)
      warning.position.set(LAGOON + (axis ? 0 : d * next.x), 4, axis ? d * next.y : 0)
      seam.position.copy(warning.position)
    }
    rim.visible = false
    for (const piece of chunks) piece.visible = false
    for (const a of actors.values()) a.root.visible = false
    for (const v of marks) v.visible = false
    index = 0
    // Let the last coil sink while the exit opens. This never delays the finish.
    if (defeat) {
      const model = actors.get('serpent0')
      const f = Math.min(1, (defeat.fall += dt / 0.72))
      if (model && f < 1) {
        model.root.visible = true
        defeat.age += dt
        defeat.height = (calm ? 0 : 96 * sin(PI * f)) - 245 * f * f
        model.pose(defeat, calm)
        const radius = 75 + 255 * f
        mark(outline, defeat.x, defeat.y, snow, 1 - f, radius, radius)
      } else {
        defeat.burst(36, defeat.x, defeat.y, 360, 0.54, 12, [snow, cyan, gold], 14)
        defeat = null
      }
    }
    for (const q of w.enemies) {
      const id = q.kind + q.i
      if (!actors.has(id)) {
        const m = q.boss ? serpentModel() : wolfModel(q.kind === 'alpha', q.kind === 'leader')
        scene.add(m.root)
        actors.set(id, m)
      }
      const actor = actors.get(id)
      actor.root.visible = true
      actor.pose(q, calm)
      const k = 1 - q.left / q.duration
      mark(shadow, q.x, q.y, navy, 0.36, q.r * 1.23, q.r * 0.93, 0, 3)
      if (q.hit > 0) mark(outline, q.x, q.y, snow, q.hit * 9, q.r + 9, q.r + 9)
      if (q.boss && q.state === 'breach') {
        rim.position.set(q.x, 1, q.y)
        rim.scale.setScalar(1 + 0.08 * k)
        rim.visible = true
        mark(shadow, q.x, q.y, '#102c61', 0.92, 122, 122, 0, 4)
        for (const r of [111, 158]) mark(outline, q.x, q.y, snow, 1 - k, r + 126 * k, r + 126 * k, 0, 7)
        if (!calm)
          chunks.forEach((m, i) => {
            const a = i * 2.4,
              d = 73 + (119 + 42 * sin(i * 8)) * k
            m.visible = true
            m.position.set(q.x + cos(a) * d, 6 + (72 + 55 * (i % 3)) * sin(PI * k), q.y + sin(a) * d)
            m.rotation.set(i + 5 * k, a + k * 4, 8 * k)
            m.scale.set(14, 12 + 5 * (i % 4), 20).multiplyScalar(1 - k * k)
          })
      }
      if (q.kind === 'leader') {
        const tint = inRing(s, q) ? '#39ffc8' : gold
        mark(shadow, q.x, q.y, tint, 0.12, huntRadius, huntRadius)
        mark(outline, q.x, q.y, tint, 0.79, huntRadius, huntRadius)
        mark(outline, q.x, q.y, q.snap > 0 ? hot : navy, 0.95, 84, 84)
        if (q.state === 'howl') {
          for (const off of fan) {
            const a = q.h + off
            mark(line, q.x + cos(a) * 600, q.y + sin(a) * 600, hot, 0.46 + 0.42 * k, 1200, 14, a, 7)
          }
          mark(outline, q.x, q.y, hot, 1, 91 + 65 * (1 - k), 91 + 65 * (1 - k))
        }
        if (q.state === 'run' && dt && !calm) puff(q.x, q.y, -q.vx * 0.1, -q.vy * 0.1, 0.3, 12, snow, 10, 10)
      } else if (q.state === 'warn' || q.state === 'track' || q.state === 'feint') {
        const alpha = q.state === 'track' ? 0.17 : 0.52
        const length = q.boss ? 1710 : q.spit ? 890 : 520
        for (const d of q.spit ? [-1, -0.5, 0, 0.5, 1] : [0]) {
          const a = q.h + d * 0.4
          const x = q.x + (cos(a) * length) / 2,
            y = q.y + (sin(a) * length) / 2
          mark(line, x, y, q.state === 'feint' ? gold : hot, alpha, length, q.boss ? 202 : q.spit ? 31 : 99, a)
          mark(line, x, y, snow, alpha + 0.13, length, 5, a, 6)
        }
        mark(outline, q.x, q.y, hot, 0.98, q.r + 24, q.r + 24)
      } else if (q.state === 'burrow') {
        // The red disk predicts the landing, the shadow follows the moving fin.
        const to = q.to
        for (let i = 0; i < 6; i++) {
          const x = q.x - i * 37 * cos(q.h) - sin(q.h) * i * 7 * sin(clock * 8 - i)
          const y = q.y - i * 37 * sin(q.h) + cos(q.h) * i * 7 * sin(clock * 8 - i)
          mark(shadow, x, y, navy, 0.43 - i * 0.045, 67 - i * 6, 48 - i * 6, q.h, 3)
        }
        mark(crack, to.x, to.y, navy, 1, 1, 1, q.h)
        mark(outline, to.x, to.y, hot, 0.96, 183, 183)
        mark(shadow, to.x, to.y, hot, 0.33, 183 * k, 183 * k)
        mark(outline, q.x, q.y, gold, 0.92, 49, 49, 0, 7)
        if (!calm && dt) puff(q.x, q.y, 0, 0, 0.28, 10, cyan, 12, 43)
      } else if (q.state === 'howl') {
        const radius = 120 + 60 * k
        mark(outline, q.x, q.y, hot, 0.9, radius, radius)
      } else if (q.state === 'stunned') {
        const p = q.boss ? throat(q) : q,
          r = q.boss ? 76 : 52
        mark(outline, p.x, p.y, gold, 1, r, r, 0, q.boss ? 95 : 5)
      }
    }
    for (const m of rounds) m.visible = false
    w.fire.forEach((b, i) => {
      const m = (rounds[i] ??= put(bolt, 0, 0, 0, glow))
      m.visible = true
      m.position.set(b.x, 15, b.y)
      m.rotation.y = b.orbit === undefined ? -Math.atan2(b.vy, b.vx) : -b.orbit - b.t * 1.62
    })
  }
  function effect([kind, x, y, source], burst) {
    if (kind === 'land') burst(24, x.s.x, x.s.y, 245, 0.49, 12, [snow, cyan, '#b8dbfc'], 12)
    if (kind === 'bite') burst(10, x, y, 156, 0.21, 10, [hot, snow], 18)
    if (kind === 'collapse') defeat = { ...source, state: 'howl', fall: 0, burst }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (['cut', 'scoreGate', 'critical', 'stagger'].includes(kind)) burst(19, x, y, 300, 0.45, 9, [gold, snow, '#33ffbe'], 45)
    if (['shatter', 'pop', 'breach', 'slam', 'surface', 'collapse', 'frenzy'].includes(kind))
      burst(kind === 'collapse' ? 80 : 26, x, y, 385, 0.66, 13, [snow, cyan, '#448eff'], 42)
    if (['ping', 'armour', 'burst'].includes(kind)) burst(6, x, y, 175, 0.22, 7, [snow, cyan], 35)
  }
  return {
    scene,
    C,
    sun,
    hemi,
    from: C.from,
    plants: [],
    ruts: {},
    rubber: {},
    tint: new T.Color(),
    other: new T.Color(),
    update,
    effect,
    dispose() {
      const materials = new Set()
      scene.traverse((m) => {
        m.geometry?.dispose()
        if (m.material && m.material !== painted && m.material !== glow) materials.add(m.material)
      })
      for (const m of materials) {
        m.map?.dispose()
        m.dispose()
      }
      for (const g of [bolt, line, outline, crack]) g.dispose()
      sun.shadow.map?.dispose()
    }
  }
}
