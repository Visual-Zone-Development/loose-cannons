// Draws the race in 3D: the camera, the cars, everything that moves, and the effects. The track
// itself is scene.js and the models models.js. Nothing here changes the game; it only looks at it.
import { TUNING, clamp, lerp, targets, trackId, wrap } from './sim.js'
import { FIGHT } from './combat.js'
import { PITCH, buildScene } from './scene.js'
import { PAINT, THREE, ballGeometry, boltGeometry, box, createBumper, createCar, createCrate, createMine, createRocket, createSign, ringMaterial, shieldRings, solid, toGeometry } from './models.js'

const TAU = Math.PI * 2
const SPARK = ['#ffffff', '#4db8ff', '#ffb01f', '#e05cff']
const SHIELD = '#7fe3ff'
/** Shots fly at this height, and aiming is worked out there. */
const SHOT_Y = 16
const FOV = 30
/** What the Graphics setting changes: sharpness, shadow map (0 for none), share of the particles. bare is for a machine with no graphics chip. */
const QUALITY = { bare: { pixels: 0.5, shadow: 0, puffs: 0.35 }, low: { pixels: 0.7, shadow: 0, puffs: 0.35 }, medium: { pixels: 0.85, shadow: 1024, puffs: 0.7 }, high: { pixels: 1, shadow: 2048, puffs: 1 } }
const MOST_PUFFS = 320
const MOST_MARKS = 2400

/** Meshes made as they are needed and used again: draw(n, place) shows n of them. */
function pool(scene, make) {
  const all = []
  return (n, place) => {
    while (all.length < n) {
      const m = make()
      all.push(m)
      scene.add(m)
    }
    all.forEach((m, i) => {
      m.visible = i < n
      if (i < n) place(m, i)
    })
  }
}

/** Whether the browser draws 3D on the processor alone: far too slow for more than the bare picture. */
export function noGraphicsChip() {
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info')
  const name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|basic render/i.test(name)
}

/** One camera on the track, drawing into canvas. quality: 'low', 'medium', 'high' or 'bare'. */
export function createView(canvas, { quality = 'high' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low' && quality !== 'bare', powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.setScissorTest(true)
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 200, 6000)
  const moving = new THREE.Group()
  const cam = { x: 0, y: 0, z: 1 }
  let place = null, placeOf = null, space = [0, 0], tier = null, trauma = 0, parts = [], rect = { x: 0, y: 0, w: 1, h: 1 }

  // --- What moves ---
  const cars = PAINT.map((_, i) => {
    const c = createCar(i), ring = new THREE.Mesh(undefined, ringMaterial), bumper = createBumper()
    c.group.visible = ring.visible = bumper.visible = false
    moving.add(c.group, ring, bumper)
    return { ...c, ring, bumper }
  })
  const rings = shieldRings(FIGHT.shields)
  const dashes = toGeometry(solid(Array.from({ length: 9 }, (_, i) => [box(13, 1.5, 4, 58 + i * 26, SHOT_Y, 0), '#ffffff']), true))
  const aimLine = new THREE.Mesh(dashes, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }))
  aimLine.renderOrder = 3
  moving.add(aimLine)
  const bolt = boltGeometry(), pellet = boltGeometry().scale(0.7, 0.8, 0.8), ball = ballGeometry(9), plain = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false })
  const boltPaint = [plain('#ffe36b'), ...PAINT.slice(1).map(([c]) => plain(new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.45)))], pelletPaint = plain('#ffa85a'), ballPaint = plain('#a8ff66')
  const bolts = pool(moving, () => new THREE.Mesh(bolt, boltPaint[0])), pellets = pool(moving, () => new THREE.Mesh(pellet, pelletPaint)), balls = pool(moving, () => new THREE.Mesh(ball, ballPaint))
  const rockets = pool(moving, createRocket), mines = pool(moving, createMine), crates = pool(moving, createCrate)
  const signs = Object.fromEntries(['speed', 'shield', 'ammo'].map((perk) => [perk, pool(moving, () => {
    const g = new THREE.Group(), { board, post } = createSign(perk)
    g.add(board, post)
    g.userData = { board, post }
    return g
  })]))
  const blastBall = ballGeometry(1)
  const blasts = pool(moving, () => new THREE.Mesh(blastBall, new THREE.MeshBasicMaterial({ color: '#ffcf55', transparent: true, depthWrite: false })))
  const puffs = new THREE.InstancedMesh(ballGeometry(1), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.25, transparent: true, opacity: 0.88 }), MOST_PUFFS)
  puffs.frustumCulled = false
  puffs.setColorAt(0, new THREE.Color())
  puffs.count = 0
  moving.add(puffs)
  // Tyre marks: a ring of flat pieces, the oldest painted over first.
  const markGeometry = new THREE.BufferGeometry(), markAt = new THREE.BufferAttribute(new Float32Array(MOST_MARKS * 18), 3)
  markAt.setUsage(THREE.DynamicDrawUsage)
  markGeometry.setAttribute('position', markAt)
  const marks = new THREE.Mesh(markGeometry, new THREE.MeshBasicMaterial({ color: '#1c1430', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }))
  marks.frustumCulled = false
  marks.renderOrder = 2
  moving.add(marks)
  let markCount = 0
  let lastMark = []

  const matrix = new THREE.Matrix4(), still = new THREE.Quaternion(), at3 = new THREE.Vector3(), size3 = new THREE.Vector3(), tint = new THREE.Color()

  const puff = (x, z, vx, vz, t, r, c, y = 8, vy = 12) => {
    if (parts.length < MOST_PUFFS * (tier?.puffs ?? 1)) parts.push({ x, y, z, vx, vy, vz, t, m: t, r, c })
  }
  const burst = (n, x, z, speed, t, r, colours, y = 14) => {
    for (let i = 0; i < n; i++) {
      const q = (i / n) * TAU + Math.random() * 0.4, v = speed * (0.6 + Math.random() * 0.6)
      puff(x, z, Math.cos(q) * v, Math.sin(q) * v, t * (0.7 + Math.random() * 0.5), r * (0.7 + Math.random() * 0.6), colours[i % colours.length], y, 30 + Math.random() * 90)
    }
  }

  /** What one simulation event looks like. Sound, rumble, laps and words are the game's. */
  function event([e, a, b, c, d]) {
    if (e === 'wall') {
      trauma = Math.min(1, trauma + a / 900)
      burst(8, b, c, 170, 0.35, 5, ['#ffffff', '#e8d8c8'])
    }
    if (e === 'hit') burst(16, a, b, 230, 0.5, 7, ['#ffcf33', '#ffffff', '#ff7a1f'], 34)
    if (e === 'boost') trauma = Math.min(1, trauma + 0.12 * a)
    if (e === 'ping') burst(4, a, b, 140, 0.25, 4, ['#9dff5a', '#ffffff'])
    if (e === 'crate') burst(10, b, c, 200, 0.45, 7, ['#d79a4a', '#fff4e6'])
    if (e === 'boom') burst(24, a, b, 260, 0.65, 15, ['#ffb01f', '#ff5a2a', '#fff1d0', '#5a5068'])
    if (e === 'block') burst(d ? 16 : 9, b, c, d ? 300 : 200, 0.28, 5, ['#ffcf33', '#ffffff'], 18)
    if (e === 'hurt' || e === 'out') burst(e === 'out' ? 16 : 9, a.s.x, a.s.y, 240, 0.4, 6, e === 'out' ? ['#ffffff', '#cfd4e6'] : [SHIELD, '#ffffff'])
  }

  /** Clean track, camera on the car. Also moves to the current track if it has changed. */
  function reset(s) {
    if (placeOf !== trackId) {
      place?.dispose()
      placeOf = trackId
      place = buildScene()
      place.scene.add(moving)
      tier = null
    }
    markCount = 0
    markGeometry.setDrawRange(0, 0)
    lastMark = []
    parts = []
    trauma = 0
    cam.x = s.x
    cam.y = s.y
  }

  function layMark(x0, z0, nx0, nz0, x1, z1, nx1, nz1) {
    const i = (markCount++ % MOST_MARKS) * 18, y = 3.7
    markAt.array.set([x0 - nx0, y, z0 - nz0, x0 + nx0, y, z0 + nz0, x1 - nx1, y, z1 - nz1, x1 - nx1, y, z1 - nz1, x0 + nx0, y, z0 + nz0, x1 + nx1, y, z1 + nz1], i)
    markAt.addUpdateRange(i, 18)
    markAt.needsUpdate = true
    markGeometry.setDrawRange(0, Math.min(markCount, MOST_MARKS) * 6)
  }
  /** One car's tyre marks, dust, drift sparks and boost flame. */
  function trail(s, x, y, h, id, dt) {
    const sp = Math.hypot(s.vx, s.vy), last = lastMark[id], c = Math.cos(h), n = Math.sin(h), rx = x - c * 17, ry = y - n * 17
    const marking = !s.grass && sp > 90 && (s.drift || s.slip > 0.22)
    if (marking && last) for (const o of [-14.5, 14.5]) layMark(last[0] - last[3] * o, last[1] + last[2] * o, -last[3] * 3.4, last[2] * 3.4, rx - n * o, ry + c * o, -n * 3.4, c * 3.4)
    lastMark[id] = marking ? [rx, ry, c, n] : null
    // As many puffs a second whatever the frame rate.
    if (Math.random() > dt * 60 * tier.puffs) return
    const o = Math.random() < 0.5 ? -14 : 14, a = rx - n * o, b = ry + c * o
    if (s.grass && sp > 80) puff(a, b, -s.vx * 0.15, -s.vy * 0.15, 0.5, 9, '#c89a62')
    else if (marking) puff(a, b, -s.vx * 0.08, -s.vy * 0.08, 0.6, 10, '#f1e6ea')
    if (s.drift && s.charge > 0) {
      const k = TUNING.stages.filter((q) => s.charge >= q).length
      if (k) puff(a, b, -s.vx * 0.3 + (Math.random() - 0.5) * 160, -s.vy * 0.3 + (Math.random() - 0.5) * 160, 0.28, 5, SPARK[k], 6, 50)
    }
    if (s.boost > 0) puff(rx - c * 14, ry - n * 14, -s.vx * 0.25, -s.vy * 0.25, 0.34, 11, SPARK[s.boostN], 9, 5)
  }

  function drawCar(k, car, x, y, h, world) {
    const { group, top, gun, front, ring, bumper } = cars[k], s = car.s, turn = car.turn ?? 0
    group.visible = true
    group.position.set(x, 1.9, y)
    group.rotation.y = -(h + turn)
    // The body leans out of a turn, and squats under a boost.
    top.rotation.x = clamp(-s.yaw * 0.035, -0.13, 0.13)
    top.rotation.z = s.boost > 0 ? 0.05 : 0
    gun.rotation.y = -(s.aim - h)
    for (const w of front) w.rotation.y = -clamp(s.yaw * 0.16, -0.5, 0.5)
    ring.visible = world && !(car.spin > 0)
    if (ring.visible) {
      ring.position.set(x, 2, y)
      ring.geometry = car.safe > 0 ? rings.safe : car.grace > 0 ? rings.hit[car.shield] : rings.rings[car.shield]
      if (car.safe > 0 && car.safe % 0.3 > 0.2) ring.visible = false
    }
    bumper.visible = car.block > 0
    if (bumper.visible) {
      const age = FIGHT.block.time - car.block
      bumper.position.set(x, 2, y)
      bumper.rotation.y = -s.aim
      bumper.scale.setScalar(0.5 + 0.5 * Math.min(1, age / 0.06, car.block / 0.05 + 0.2))
    }
  }

  function drawWorld(world, dt) {
    const shots = { blaster: [], scatter: [], rocket: [], bouncer: [] }
    for (const b of world.shots) shots[b.kind].push(b)
    const fly = (m, b) => {
      m.position.set(b.x, SHOT_Y, b.y)
      m.rotation.y = -Math.atan2(b.vy, b.vx)
    }
    bolts(shots.blaster.length, (m, i) => {
      m.material = boltPaint[shots.blaster[i].by.id]
      fly(m, shots.blaster[i])
    })
    pellets(shots.scatter.length, (m, i) => fly(m, shots.scatter[i]))
    balls(shots.bouncer.length, (m, i) => fly(m, shots.bouncer[i]))
    rockets(shots.rocket.length, (m, i) => {
      const b = shots.rocket[i]
      fly(m, b)
      if (dt > 0 && Math.random() < dt * 50) puff(b.x - Math.cos(b.a) * 24, b.y - Math.sin(b.a) * 24, 0, 0, 0.45, 8, Math.random() < 0.4 ? '#ffb01f' : '#f1e6ea', SHOT_Y)
    })
    mines(world.mines.length, (m, i) => {
      const q = world.mines[i], f = Math.min(1, q.age / FIGHT.mine.flight)
      m.position.set(lerp(q.fx, q.x, f), 2 + Math.sin(f * Math.PI) * 45, lerp(q.fy, q.y, f))
      m.scale.setScalar(q.age > FIGHT.mine.arm && q.age % 0.6 < 0.3 ? 1.12 : 1)
    })
    const full = world.crates.filter((c) => !(c.down > 0))
    crates(full.length, (m, i) => {
      m.position.set(full[i].x, 2 + Math.sin(world.t * 2.4 + i) * 2 + 2, full[i].y)
      m.rotation.y = 0.35 + Math.sin(world.t * 1.2 + i) * 0.15
    })
    for (const perk in signs) {
      const mine = targets.filter((q) => q.perk === perk)
      signs[perk](mine.length, (g, i) => {
        const q = mine[i], gone = q.down > 0, up = gone ? 10 : 34, { board, post } = g.userData
        // The board stands where, seen from the camera, it covers the spot a shot has to reach.
        g.position.set(q.x, 0, q.y)
        board.position.set(0, up, (up - SHOT_Y) / Math.tan(PITCH))
        post.position.z = board.position.z
        post.visible = !gone
        board.rotation.x = gone ? -Math.PI / 2 : -(Math.PI / 2 - PITCH) - 0.1
        board.scale.setScalar(gone ? 0.55 : 0.88)
      })
    }
    blasts(world.blasts.length, (m, i) => {
      const b = world.blasts[i], f = 1 - b.t / b.m
      m.position.set(b.x, 10, b.y)
      m.scale.setScalar(b.r * (0.35 + 0.65 * Math.sqrt(f)))
      m.material.opacity = 0.7 * (1 - f)
    })
  }

  function drawPuffs(dt) {
    let n = 0
    for (const p of parts) {
      p.t -= dt
      if (p.t <= 0) continue
      p.x += p.vx * dt
      p.y = Math.max(3, p.y + p.vy * dt)
      p.vy -= 160 * dt * (p.vy > 20 ? 1 : 0)
      p.z += p.vz * dt
      const f = p.t / p.m, r = p.r * (f > 0.75 ? 0.7 + (1 - f) * 1.6 : 1.1) * Math.min(1, f * 1.8)
      puffs.setMatrixAt(n, matrix.compose(at3.set(p.x, p.y, p.z), still, size3.setScalar(r)))
      puffs.setColorAt(n++, tint.set(p.c))
    }
    parts = parts.filter((p) => p.t > 0)
    puffs.count = n
    puffs.visible = n > 0
    puffs.instanceMatrix.needsUpdate = puffs.instanceColor.needsUpdate = true
  }

  /** The Graphics setting, and the size of the space: checked every frame, changed only when they do. */
  function fitTo(w, h, name) {
    const next = QUALITY[name] ?? QUALITY.high
    if (space[0] === w && space[1] === h && tier === next) return
    space = [w, h]
    tier = next
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1) * tier.pixels)
    renderer.setSize(w, h, false)
    const { sun } = place
    sun.castShadow = tier.shadow > 0
    if (tier.shadow && sun.shadow.mapSize.x !== tier.shadow) {
      sun.shadow.mapSize.set(tier.shadow, tier.shadow)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
  }

  /**
   * Draw the car s and its world into rect r of a w × h space. dt 0 holds everything still (paused);
   * al is how far between the last two physics steps this frame falls. calm: no shake, less zoom.
   * hold: { x, y, z } fixes the camera, for still pictures.
   */
  function draw(w, h, r, s, dt, al, { calm = false, quality: name = 'high', hold = null, world = null } = {}) {
    if (placeOf !== trackId) reset(s)
    rect = r
    fitTo(w, h, name)
    const list = world ? world.cars : [{ s, id: 0 }], C = TUNING.camera, K = 1 - Math.exp(-C.smooth * dt), sp = Math.hypot(s.vx, s.vy)
    const pose = (q) => [lerp(q.px, q.x, al), lerp(q.py, q.y, al), q.ph + wrap(q.h - q.ph) * al]
    const [x, y] = pose(s)
    cam.x += (x + s.vx * C.ahead - cam.x) * K
    cam.y += (y + s.vy * C.ahead - cam.y) * K
    cam.z += (1 - C.zoomOut * clamp(sp / 700, 0, 1) * (calm ? 0.5 : 1) - cam.z) * K * 0.6
    if (hold) Object.assign(cam, hold)
    trauma = Math.max(0, trauma - dt * 2.2)
    const m = calm || !(dt > 0) ? 0 : trauma * trauma * 14, ox = (Math.random() - 0.5) * m, oy = (Math.random() - 0.5) * m

    for (const c of cars) c.group.visible = c.ring.visible = c.bumper.visible = false
    list.forEach((car, i) => {
      const [cx, cy, ch] = pose(car.s)
      drawCar(car.id, car, cx, cy, ch, world)
      if (dt > 0) trail(car.s, cx, cy, ch, i, dt)
    })
    aimLine.visible = Boolean(s.aiming) && !(world && world.cars[0].spin > 0)
    aimLine.position.set(x, 0, y)
    aimLine.rotation.y = -s.aim
    if (world) drawWorld(world, dt)
    drawPuffs(dt)

    // The same amount of track shows whatever the screen's shape, as much as the drawing board's 1250 × 700.
    const aspect = r.w / r.h, far = Math.sqrt((1250 * 700) / aspect) / 2 / Math.tan((FOV * Math.PI) / 360) / cam.z
    camera.aspect = aspect
    camera.position.set(cam.x + ox, Math.sin(PITCH) * far, cam.y + oy + Math.cos(PITCH) * far)
    camera.lookAt(cam.x + ox, 0, cam.y + oy)
    camera.near = far * 0.4
    camera.far = far * 3
    camera.updateProjectionMatrix()
    // The sun follows in whole steps, so shadow edges don't crawl as the camera moves.
    const { sun, from } = place, sx = Math.round(cam.x / 40) * 40, sy = Math.round((cam.y - 60) / 40) * 40
    sun.target.position.set(sx, 0, sy)
    sun.position.set(sx + from[0] * 1800, from[1] * 1800, sy + from[2] * 1800)
    const bottom = h - r.y - r.h
    renderer.setViewport(r.x, bottom, r.w, r.h)
    renderer.setScissor(r.x, bottom, r.w, r.h)
    renderer.render(place.scene, camera)
  }

  const ray = new THREE.Vector3()
  return {
    cam,
    renderer,
    get place() {
      return place
    },
    draw,
    event,
    reset,
    shake: (much) => (trauma = Math.min(1, trauma + much)),
    /** The point of the track, at shot height, under a point of the screen. */
    toTrack(px, py) {
      ray.set(((px - rect.x) / rect.w) * 2 - 1, 1 - ((py - rect.y) / rect.h) * 2, 0.5).unproject(camera).sub(camera.position)
      const t = (SHOT_Y - camera.position.y) / ray.y
      return [camera.position.x + ray.x * t, camera.position.z + ray.z * t]
    }
  }
}

/**
 * A stick pushed at an angle on the screen, as an angle on the track: the tilted camera squashes the
 * track up and down, so without this a shot would not follow the thumb. The length stays as it was.
 */
export function onTrack(x, y) {
  const d = Math.hypot(x, y)
  if (!d) return [0, 0]
  const sy = y / Math.sin(PITCH), k = d / Math.hypot(x, sy)
  return [x * k, sy * k]
}
