// An open beach run between two fenced tidal basins. All scenery and effects
// live in this scene, including the pools reused when a fight is restarted.
import { THREE as T, box, cyl, lumpy, painted, glow, solid, toGeometry, SCENERY, createStrip, rnd } from './models.js'
import { ocean, sailboat } from './beach.js'
import {
  partAt,
  clawPose,
  SWEEP_REACH,
  SWEEP_ARC,
  GRAB_WIDTH,
  GRAB_REACH,
  AREAS,
  FINISH,
  TARGETS,
  GATE_RADIUS,
  ROCKS,
  BRIDGES,
  PADS,
  REEFS,
  JUMP,
  middle,
  edge,
  widthAt
} from './claw.js'
import { createCrab } from './crabmodels.js'

const { sin, cos, PI, abs } = Math
const red = '#f93242',
  cream = '#fff6dc',
  dark = '#231936',
  gold = '#ffbb14',
  mint = '#22ffbe'
const both = [-1, 1]
const flat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })
const geometry = (parts) => toGeometry(solid(parts, true))
const hoop = (r, t) => new T.RingGeometry(r - t, r, 48).rotateX(-PI / 2)

export function beachRun(scene, C, sun, hemi) {
  const put = (geo, x, y, z, material = painted, theta = 0, size = 1) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    mesh.rotation.y = theta
    mesh.scale.setScalar(size)
    mesh.castShadow = mesh.receiveShadow = material === painted
    scene.add(mesh)
    return mesh
  }
  // Pass the coast field through the same animated surf shader as Palm Bay.
  const margin = 1800,
    wide = FINISH + 2 * margin,
    deep = margin * 2
  const nx = 3000,
    nz = 300,
    shore = new Float32Array(nx * nz)
  for (let i = 0; i < nx; i++) {
    const x = (i * wide) / (nx - 1) - margin
    const inlet = BRIDGES.reduce((best, [a, b]) => Math.max(best, Math.min(x - a, b - x)), 0)
    const water = Math.max(
      edge(x, -1) - 24 + sin(x / 123) * 17,
      410 - abs(x - JUMP - 198) * 3.8,
      middle(x) - widthAt(x) - 180 + Math.min(410, inlet * 1.6)
    )
    for (let j = 0; j < nz; j++) shore[j * nx + i] = (j * deep) / (nz - 1) - margin - water - 200
  }
  ocean({ margin, wide, deep, nx, nz, shore, surge: new Float32Array(nx * nz) }, scene, (x) => x)

  // Flecks of warm sand under the skid marks. The darkened edges and the
  // marshalling flags use the actual drivable boundary, even on the bends.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#eeac56'
  pen.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 6200; i++) {
    pen.fillStyle = i % 3 ? '#93452251' : '#fffded60'
    pen.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 4, 1 + rnd())
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  const sand = new T.MeshLambertMaterial({ map, vertexColors: true })
  const pos = [],
    col = [],
    uv = [],
    indices = []
  const bands = [
    [-1600, 0.78],
    [-80, 0.79],
    [-15, 0.85],
    [0, 0.93],
    [35, 0.98],
    [85, 1]
  ]
  for (let x = -1200; x <= FINISH + 1200; x += 16) {
    const w = widthAt(x)
    const samples = [...bands.map(([a, c]) => [-w + a, c]), [0, 1], ...bands.map(([a, c]) => [w - a, c]).reverse()]
    for (const [i, [offset, tint]] of samples.entries()) {
      const n = pos.length / 3,
        len = samples.length,
        y = middle(x) + offset
      pos.push(x, 0, y)
      col.push(tint, tint * tint, tint * tint)
      uv.push(x / 350, y / 350)
      if (i && n >= len) indices.push(n - 1 - len, n - len, n, n - 1 - len, n, n - 1)
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, data, k] of [
    ['position', pos, 3],
    ['color', col, 3],
    ['uv', uv, 2]
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, k))
  g.setIndex(indices)
  g.computeVertexNormals()
  put(g, 0, 0, 0, sand).receiveShadow = true
  const palm = toGeometry(SCENERY.palm()),
    huts = ['#ff6954', '#42d5c5', '#ffc521'].map((c) => toGeometry(SCENERY.hut(c)))
  const boats = [red, mint, gold].map((c) => toGeometry(sailboat(c)))
  const flag = geometry([
    [cyl(3, 4, 49, 8, 0, 24, 0), dark],
    [box(25, 17, 2, 12, 43, 0), red],
    [box(9, 17, 3, 5, 43, 0), cream]
  ])
  const buoy = geometry([
    [cyl(6, 15, 31, 9, 0, 15, 0), red],
    [cyl(9, 12, 9, 9, 0, 17, 0), cream]
  ])
  const parasols = [red, '#02aeba', gold].map((c) =>
    geometry([
      [cyl(2, 3, 54, 8, 0, 27, 0), dark],
      ...Array.from({ length: 10 }, (_, i) => [new T.ConeGeometry(43, 21, 2, 1, true, (i * PI) / 5, PI / 5).translate(0, 58, 0), i % 2 ? cream : c])
    ])
  )
  const arrow = geometry(
    both.map((s) => [
      box(15, 1, 39)
        .rotateY(-s * 0.65)
        .translate(0, 0, s * 13),
      cream
    ])
  )
  const stone = geometry([
    [lumpy(49, 1, 0.11).scale(1.23, 0.83, 1.1).translate(0, 13, 0), '#765066'],
    [lumpy(34, 1, 0.14).translate(22, 36, -9), '#97707a'],
    [lumpy(26, 0, 0.1).translate(-34, 8, 25), '#b08472']
  ])
  for (let i = 0; i * 178 < FINISH + 1000; i++) {
    const x = i * 178
    put(flag, x, 0, edge(x, 1) + 4)
    put(buoy, x, 1, edge(x, -1) - 25)
    put(palm, x + 32, 0, edge(x + 32, 1) + 89 + rnd() * 72, painted, i, 1.1 + rnd() * 0.8)
    if (i % 3 === 1) put(huts[(i % 5) % 3], x, 0, edge(x, 1) + 238, painted, i * 0.35)
    else put(parasols[i % 3], x + 93, 0, edge(x + 93, 1) + 73, painted, i)
    if (i % 4 === 1) put(boats[i % 3], x, 5, edge(x, -1) - 228, painted, i * 0.72, 1.25)
    if (i % 4 === 0) put(stone, x, 0, edge(x, -1) - 115, painted, i, 1.3)
    if (
      i % 2 &&
      !REEFS.some((r) => abs(r.x - x) < 125) &&
      !PADS.some((p) => abs(p.x - x) < 100) &&
      widthAt(x) < 370 &&
      AREAS.every((a) => abs(a - x) > 1000)
    ) {
      const a = Math.atan2(middle(x + 2) - middle(x - 2), 4)
      for (const k of [-1, 0, 1]) put(arrow, x + k * 25 * cos(a), 6, middle(x) + k * 25 * sin(a), glow, -a)
    }
  }
  const outline = hoop(65, 4),
    rim = flat(cream, 0.88)
  for (const r of [...ROCKS, ...REEFS]) {
    put(stone, r.x, 0, r.y, painted, r.x, r.r / 60)
    put(outline, r.x, 5, r.y, rim, 0, r.r / 60)
  }
  const updateGates = courseGates(put, buoy, { edge, middle, widthAt, bridges: BRIDGES, targets: TARGETS, pads: PADS }, boats)
  // Lazily allocated actors and warnings. Retrying never rebuilds the course.
  const crabs = new Map(),
    markers = [],
    bombs = [],
    shards = []
  const bomb = geometry([
    [new T.IcosahedronGeometry(18, 2), '#632e20'],
    ...[-1, 0, 1].map((k) => [new T.IcosahedronGeometry(3, 1).translate(k * 6, 17, k ? 0 : 6), dark])
  ])
  const bubble = geometry([
    [new T.IcosahedronGeometry(17, 2), '#fc294c'],
    [new T.IcosahedronGeometry(7, 1).translate(-6, 12, -7), '#fff4be']
  ])
  // A fan follows the moving arm, with a bright edge on the current hit line.
  const fan = put(new T.RingGeometry(65, SWEEP_REACH + 20, 42, 1, -SWEEP_ARC, 2 * SWEEP_ARC).rotateX(-PI / 2), 0, 5, 0, flat(red, 0.29))
  const rimArc = put(
    new T.RingGeometry(SWEEP_REACH + 12, SWEEP_REACH + 20, 42, 1, -SWEEP_ARC, 2 * SWEEP_ARC).rotateX(-PI / 2),
    0,
    6,
    0,
    flat(red, 0.96)
  )
  const crest = geometry([
    [box(42, 10, 22), red],
    [box(45, 5, 9, 0, 6, -5), cream],
    [box(28, 5, 7, 0, 6, 6), gold]
  ])
  const chips = ['#fa5924', '#ffc157', '#e33e31'].map((c, i) => geometry([[new T.IcosahedronGeometry(9, 0).scale(1, 0.36 + i * 0.2, 1.34), c]]))
  let count = 0,
    clock = 0,
    run = null,
    defeat = null
  function mark(x, y, r, c, fill = 0, heading = 0, length = 0, thickness = r * 2) {
    const m = (markers[count++] ??= {
      ring: put(hoop(1, 0.06), 0, 0, 0, flat(red, 0.95)),
      fill: put(new T.CircleGeometry(1, 32).rotateX(-PI / 2), 0, 0, 0, flat(red, 0.26)),
      line: put(box(1, 1, 1), 0, 0, 0, flat(red, 0.35))
    })
    m.line.visible = length > 0
    m.fill.visible = !!fill
    m.ring.visible = thickness === r * 2
    for (const t of Object.values(m)) t.material.color.set(c)
    m.ring.position.set(x, 4, y)
    m.ring.scale.setScalar(r)
    m.fill.position.set(x, 3, y)
    m.fill.scale.setScalar(r * fill)
    m.line.rotation.y = -heading
    m.line.position.set(x + (cos(heading) * length) / 2, 3, y + (sin(heading) * length) / 2)
    m.line.scale.set(length, 1, thickness)
  }
  function scatter(x, y, n, size) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        speed = 95 + (i % 6) * 53
      const m = shards.find((m) => !m.visible) || shards[shards.push(put(chips[i % 3], 0, 0, 0)) - 1]
      m.visible = true
      m.position.set(x, 40, y)
      m.scale.setScalar(size)
      m.userData = { vx: cos(a) * speed, vz: sin(a) * speed, vy: 125 + speed * 0.66, life: 1 }
    }
  }
  function update(w, dt, calm, puff) {
    if (run !== w) {
      run = w
      defeat = null
      clock = 0
      for (const s of shards) s.visible = false
    }
    const tick = Math.floor(clock * 12) !== Math.floor((clock + dt) * 12)
    clock += dt
    updateGates(w, clock, calm)
    for (const v of crabs.values()) v.root.visible = false
    count = 0
    fan.visible = rimArc.visible = false
    if (defeat) {
      defeat.fall += dt / 0.42
      defeat.age += dt
      if (defeat.fall < 1) crabs.get('king0')?.pose(defeat, calm)
      else {
        const { x, y, burst } = defeat
        scatter(x, y, 32, 1.9)
        burst(54, x, y, 434, 0.64, 15, [cream, gold, red, '#5beaea'], 36)
        defeat = null
      }
    }
    for (const q of w.enemies) {
      if (q.age < 0) continue
      const id = q.kind + q.i
      if (!crabs.has(id)) {
        const v = createCrab(q.kind)
        crabs.set(id, v)
        scene.add(v.root)
      }
      crabs.get(id).pose(q, calm)
      const { x, y, r } = q
      if (q.state === 'rise') {
        mark(x, y, r * 1.3, cream, 0)
        if (tick) puff(x + sin(clock * 45) * r, y + cos(clock * 45) * r, 0, 0, 0.45, r * 0.23, '#fff7da', 6, 68)
      }
      if (q.boss && ['warn', 'reach', 'grip', 'guard', 'sweep'].includes(q.state)) {
        const hands = q.attack === 'guard' ? both : ['grab', 'slam', 'sweep'].includes(q.attack) ? [q.side] : []
        for (const side of hands) {
          const p = partAt(q, side)
          mark(p.x, p.y, 56, q.state === 'grip' ? red : gold, 0.35)
        }
      }
      if (['warn', 'dash', 'leap', 'spin', 'reach', 'guard', 'sweep'].includes(q.state)) {
        const f = 1 - q.left / q.duration
        if (q.attack === 'grab') {
          const length = GRAB_REACH + q.range * (q.state === 'reach' ? 1 - f : 1)
          mark(x, y, GRAB_WIDTH, red, 0, q.h, length)
          mark(x + cos(q.h) * length, y + sin(q.h) * length, GRAB_WIDTH, red, f)
        } else if (q.attack === 'sweep') {
          for (const m of [fan, rimArc]) {
            m.visible = true
            m.position.set(x, 5, y)
            m.rotation.y = -q.h
          }
          const a = q.h + clawPose(q, q.side).yaw
          mark(x, y, r, cream, 0, a, SWEEP_REACH, 12)
          if (tick && q.state === 'sweep') {
            const p = partAt(q, q.side)
            puff(p.x, p.y, 0, 0, 0.3, 17, cream, 8, 72)
          }
        } else if (q.attack === 'guard') {
          mark(x, y, 135, gold, 0.3)
        } else if (q.attack === 'charge') mark(x, y, r + 24, red, 0.6, q.h, q.range - (q.state === 'dash' ? q.travel : 0))
        else if (q.attack === 'breach') {
          const { x: tx, y: ty } = q.target
          mark(tx, ty, q.radius, red, q.state === 'leap' ? 0.5 + f * 0.5 : f * 0.5)
          mark(tx, ty, q.radius * (q.state === 'leap' ? 1.25 - 0.25 * f : 1.5 - 0.25 * f), cream)
        } else if (q.attack === 'spin') {
          for (let i = 0; i < (q.phase === 3 ? 3 : 2); i++) {
            const h = q.h + (i * 2 * PI) / (q.phase === 3 ? 3 : 2)
            mark(x, y, r, red, 0, h, 290, 16)
          }
          mark(x, y, r * 1.55, red)
        } else if (q.attack === 'slam') mark(q.target.x, q.target.y, q.radius, red, f)
        else for (const h of q.rays) mark(x, y, r * 0.95, red, 0, h, q.attack === 'burst' ? 215 + f * 112 : 420 + f * 125, 10)
      } else if (q.state === 'rest' && q.echo) {
        for (const h of q.rays) mark(x, y, r * 0.95, red, 0, h + PI / q.rays.length, 320, 10)
      }
      if (q.state === 'stunned' || q.state === 'embedded') mark(x, y, r * 1.25, gold)
      if (q.boss && q.state !== 'rise' && w.mode !== 'preview') {
        const rearX = x - 90 * cos(q.h),
          rearY = y - 90 * sin(q.h)
        mark(rearX, rearY, 42 + (calm ? 0 : 3 * sin(clock * 9)), q.weak ? cream : gold)
      }
      if (tick && q.state === 'dash') puff(x, y, -cos(q.h) * 135, -sin(q.h) * 135, 0.41, 17, '#f4cb8f', 12, 81)
    }
    for (const m of bombs) m.visible = false
    w.fire.forEach((b, i) => {
      const m = (bombs[i] ??= put(bomb, 0, 0, 0))
      m.geometry = b.wave ? crest : b.source.boss ? bubble : bomb
      m.rotation.y = b.wave ? Math.atan2(b.vx, b.vy) : 0
      m.position.set(b.x, 19 + 10 * abs(sin(PI * b.t * 3)), b.y)
      m.visible = true
      if (!b.wave) mark(b.x, b.y, 25, red)
      if (tick) puff(b.x, b.y, -b.vx * 0.23, -b.vy * 0.23, 0.22, 6, '#fb6552', 12, 10)
    })
    for (let i = count; i < markers.length; i++) for (const m of Object.values(markers[i])) m.visible = false
    for (const m of shards)
      if (m.visible) {
        const a = m.userData
        m.position.x += a.vx * dt
        m.position.z += a.vz * dt
        m.position.y += a.vy * dt
        a.vy -= 860 * dt
        if (m.position.y < 5) {
          m.position.y = 5
          a.vy = abs(a.vy) * 0.38
        }
        m.rotation.x += dt * 9
        m.rotation.z += dt * 6
        a.life -= dt
        m.scale.multiplyScalar(Math.max(0, 1 - dt * 6 * (a.life < 0.3)))
        m.visible = a.life > 0
      }
  }
  function effect([kind, x, y, q], burst) {
    if (kind === 'escapeGrip' || kind === 'exposed') burst(10, x, y, 215, 0.26, 7, [gold, cream], 40)
    if (kind === 'grip' || kind === 'fling') burst(15, x, y, 255, 0.35, 9, [red, cream, gold], 26)
    if (kind === 'critical') burst(13, x, y, 305, 0.29, 8, [gold, cream, '#ff8c19'], 56)
    if (kind === 'armour') burst(7, x, y, 173, 0.22, 6, ['#65ceff', cream], 42)
    if (kind === 'lightGate' || kind === 'scoreGate') burst(22, x, y, 265, 0.46, 10, [mint, cream, gold], 28)
    if (kind === 'breach') burst(28, x, y, 320, 0.61, 13, ['#e8a259', cream], 12)
    if (kind === 'stagger') burst(25, x, y, 365, 0.52, 11, [cream, gold], 76)
    if (kind === 'surface' || kind === 'emerge' || kind === 'slam' || kind === 'stagger')
      burst(18, x, y, 290, 0.54, 11, ['#ffe69e', cream, '#edb361'], 12)
    if (kind === 'collapse') defeat = { ...q, burst, state: 'stunned', fall: 0 }
    if (kind === 'breakClaw' || kind === 'pop' || kind === 'frenzy') {
      scatter(x, y, 9, kind === 'breakClaw' ? 1.55 : 1)
      burst(12, x, y, 250, 0.6, 8, [cream, gold, red, '#5beaea'], 34)
    }
    if (kind === 'unlocked') burst(22, x, y, 370, 0.61, 12, [mint, cream, gold], 26)
  }
  return {
    scene,
    C,
    sun,
    hemi,
    from: C.from,
    beach: true,
    plants: [],
    ruts: {},
    rubber: {},
    tint: new T.Color(),
    other: new T.Color(),
    update,
    effect,
    dispose() {
      bomb.dispose()
      bubble.dispose()
      crest.dispose()
      const materials = new Set()
      scene.traverse((m) => {
        m.geometry?.dispose()
        if (m.material && m.material !== painted && m.material !== glow) materials.add(m.material)
      })
      for (const m of materials) {
        m.map?.dispose()
        m.dispose()
      }
      sun.shadow.map?.dispose()
    }
  }
}

// Shared by both sprints so the scored gate and its flags always agree.
export function courseGates(put, buoy, { edge, middle, widthAt, bridges: BRIDGES, targets: TARGETS, pads: PADS }, boats) {
  // Planks follow the same bends and changing road width as the physical rails.
  const planks = []
  for (const [a, b] of BRIDGES) {
    for (let x = a; x < b; x += 26) {
      const y = middle(x),
        half = widthAt(x)
      planks.push([box(26, 4, half * 2, x + 13, 2, y), ((x - a) / 26) % 2 ? '#b56e3d' : '#da905a'])
      for (const d of both) planks.push([box(26, 6, 14, x + 13, 3, y + d * (half - 6)), (x - a) % 104 < 52 ? red : cream])
    }
  }
  put(geometry(planks), 0, 0, 0)
  const strip = createStrip(46, 52).geometry
  const pads = PADS.map((p) => put(strip, p.x, 7, p.y, glow, -p.h))
  // A bullseye retracts to reveal a green lane. The two posts sit exactly
  // at the scored edges, with enough clearance to read them on a bridge.
  const posts = geometry(
    both.flatMap((d) => [
      [box(27, 10, 21, 0, 10, d * GATE_RADIUS), dark],
      [box(14, 56, 12, 0, 35, d * GATE_RADIUS), mint],
      [box(17, 13, 15, 0, 58, d * GATE_RADIUS), cream],
      [box(10, 26, 29, 0, 53, d * (GATE_RADIUS + 19)), dark],
      [box(12, 14, 22, 0, 54, d * (GATE_RADIUS + 19)), mint]
    ])
  )
  const target = geometry(
    [
      [45, dark],
      [39, cream],
      [32, red],
      [22, cream],
      [13, red]
    ].map(([r, c], i) => [new T.CircleGeometry(r, 32).rotateX(-PI / 2).translate(0, i * 0.8, 0), c])
  )
  const lane = geometry([
    [box(10, 2, GATE_RADIUS * 2, 0, 0, 0), mint],
    ...both.map((d) => [
      box(13, 2, 46)
        .rotateY(-d * 0.72)
        .translate(-32, 1, d * 15),
      mint
    ])
  ])
  const checkpoints = TARGETS.map(({ x, y, h }) => ({
    flags: put(posts, x, 0, y, painted, -h),
    target: put(target, x, 26, y, glow, -h),
    lane: put(lane, x, 9, y, glow, -h)
  }))
  const deck = []
  for (let i = 0; i < 17; i++) {
    const h = i + 1,
      x = 10 * i - 165
    deck.push([box(10, h, 422, x, h / 2, 0), i % 2 ? '#bd673c' : '#e89655'])
    for (const s of both) deck.push([box(10, 2, 21, x, h, s * 200), i % 2 ? cream : red])
  }
  put(geometry(deck), JUMP, 0, 0)
  if (boats) for (const s of both) put(boats[1], JUMP + 202, 4, s * 148, painted, s * 1.12, 0.72)
  for (const x of [200, FINISH]) {
    const squares = []
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 3; j++) squares.push([box(24, 1, 26, j * 24, 1, (i - 7.5) * 26), (i + j) % 2 ? cream : dark])
    put(geometry(squares), x, 0, 0)
  }
  const gates = AREAS.map((x) => {
    const bar = []
    for (let i = -16; i <= 16; i++) bar.push([box(16, 34, 22, 0, 17, i * 22), i % 2 ? red : cream])
    const arms = []
    for (const s of both) {
      for (const j of [1, 2]) {
        const here = x + (j === 1 ? 850 : -850)
        put(
          geometry([
            [cyl(19, 23, 75, 8, 0, 37, 0), dark],
            [cyl(21, 21, 8, 8, 0, 60, 0), gold]
          ]),
          here,
          0,
          s * 305
        )
      }
      for (let i = -9; i <= 9; i++) {
        const z = x + i * 92
        put(buoy, z, 1, edge(z, s), painted, 0, 1.18)
      }
      arms.push(put(createStrip(44, 80).geometry, x + 932, 3, s * 85))
    }
    return { out: put(geometry(bar), x + 850, 0, 0), back: put(geometry(bar), x - 850, 0, 0), arms }
  })

  return (w, clock, calm) => {
    checkpoints.forEach(({ flags, target, lane }, i) => {
      const g = w.targets[i]
      flags.visible = !g.done
      target.visible = flags.visible && !g.lit
      target.position.y = 29 + (calm ? 0 : sin(clock * 6) * 5)
      lane.visible = flags.visible && g.lit
    })
    pads.forEach((pad, i) => (pad.visible = !w.used.has(PADS[i])))
    gates.forEach(({ out, back, arms }, i) => {
      out.visible = i >= w.cleared
      back.visible = w.area === AREAS[i] || w.cleared > i
      for (const m of arms) m.visible = !out.visible
    })
  }
}
