import { tideEdge } from './crossings.js'
import { MOMENTS } from './moments.js'
// Draws the race in 3D: the camera, the cars, everything that moves, and the effects. The track
// itself is scene.js and the models models.js. Nothing here changes the game; it only looks at it.
import { KART, LIMIT, TUNING, clamp, lerp, trackId, wrap } from './sim.js'
import { CUT_HALF, course } from './course.js'
import { PITCH, layScene } from './scene.js'
import { U, applyWeather, createFall, layHills, sprayOf } from './land.js'
import { hillsHere } from './hills.js'
import { WEATHER } from './storm.js'
import { createPursuitView } from './pursuitview.js'
import { createEventView } from './eventview.js'
import { GUNS } from './guns.js'
import { BODY } from './body.js'
import { RACE } from './race.js'
import { PAINT, THREE, ballGeometry, boltGeometry, box, createCar, createCrown, createGate, createHealth, createOil, createStrip, createTyre, ringMaterial, safeRing, solid, toGeometry } from './models.js'

const TAU = Math.PI * 2
const SPARK = ['#ffffff', '#4db8ff', '#ffb01f', '#e05cff']
/** The drift smoke in a race, by how many stages it has charged. */
const SMOKE = ['#f1e6ea', '#1187ff', '#ff7d00', '#c81cff']
const SHIELD = '#7fe3ff'
/** Shots fly at this height, and aiming is worked out there. */
const SHOT_Y = 16
const FOV = 30
/** What the Graphics setting changes: sharpness, shadow map (0 for none), share of the particles. bare is for a machine with no graphics chip. */
const QUALITY = { bare: { pixels: 0.5, shadow: 0, puffs: 0.35 }, low: { pixels: 0.7, shadow: 0, puffs: 0.35 }, medium: { pixels: 0.85, shadow: 1024, puffs: 0.7 }, high: { pixels: 1, shadow: 2048, puffs: 1 } }
const MOST_PUFFS = 320
const MOST_MARKS = 2400

/**
 * three.js leaves out what it takes to be off the screen, but it doesn't know that hills lift things (land.js), so
 * on high ground it would leave out the cars. So nothing that moves is left to it: see `away` in createView.
 */
const alwaysDrawn = (o) => o.traverse((m) => (m.frustumCulled = false))
/** Meshes made as they are needed and used again: draw(n, place) shows n of them. */
function pool(scene, make, away = () => false) {
  const all = []
  return (n, place) => {
    while (all.length < n) {
      const m = make()
      alwaysDrawn(m)
      all.push(m)
      scene.add(m)
    }
    all.forEach((m, i) => {
      m.visible = i < n
      if (i < n) place(m, i)
      if (away(m.position)) m.visible = false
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

/** What there is to shoot beside the road is pink, and nothing else is. */
const PINK = '#ff4fa0'
/** The symbol over a shortcut's gate, on a pink card pointing down at it. */
function gateCard() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.beginPath()
  g.moveTo(64, 126)
  g.lineTo(44, 98)
  g.lineTo(84, 98)
  g.fill()
  g.beginPath()
  g.roundRect(8, 4, 112, 98, 26)
  g.fill()
  g.fillStyle = PINK
  g.beginPath()
  g.roundRect(16, 12, 96, 82, 19)
  g.fill()
  g.strokeStyle = '#fff'
  g.lineCap = 'round'
  g.beginPath()
  g.lineWidth = 11
  g.moveTo(34, 76)
  g.lineTo(34, 32)
  g.moveTo(34, 54)
  g.lineTo(92, 28)
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteMaterial({ map: t, toneMapped: false, depthTest: false, transparent: true })
}

/** One camera on the track, drawing into canvas. quality: 'low', 'medium', 'high' or 'bare'. renderer: a stand-in, for the tests. */
export function createView(canvas, { quality = 'high', renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low' && quality !== 'bare', powerPreference: 'high-performance' }) } = {}) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.setScissorTest(true)
  const camera = new THREE.PerspectiveCamera(FOV, 1.6, 200, 6000)
  const moving = new THREE.Group()
  const cam = { x: 0, y: 0, z: 1 }
  /** Well off the screen, wherever the land puts it. */
  const away = (p) => Math.abs(p.x - cam.x) * cam.z > 1150 || Math.abs(p.z - cam.y) * cam.z > 1050
  let place = null, placeOf = null, space = [0, 0], tier = null, trauma = 0, flash = 0, struck = null, spray = null, clock = 0, lift = 0, parts = [], rect = { x: 0, y: 0, w: 1, h: 1 }, mine = 0 // the car the camera follows

  // --- What moves ---
  const safe = safeRing()
  const garage = PAINT.map((_, i) => {
    const c = createCar(i), ring = new THREE.Mesh(safe, ringMaterial)
    c.group.visible = ring.visible = false
    moving.add(c.group, ring)
    return { ...c, ring }
  })
  /** Each car's own model. In a boss challenge the car you drive is the only one in its world, whatever colour it has: world.skin says which model each is. */
  let cars = garage
  const dashes = toGeometry(solid(Array.from({ length: 9 }, (_, i) => [box(13, 1.5, 4, 58 + i * 26, SHOT_Y, 0), '#ffffff']), true))
  const aimLine = new THREE.Mesh(dashes, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }))
  aimLine.renderOrder = 3
  moving.add(aimLine)
  const bolt = boltGeometry(), plain = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false })
  const boltPaint = [plain('#ffe36b'), ...PAINT.slice(1).map(([c]) => plain(new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.45)))]
  // All tracer tails share a draw call, even when all four cars fire together.
  // The cap is cosmetic. Every projectile is still drawn below.
  const tail = new THREE.ConeGeometry(1, 1, 6).rotateZ(Math.PI / 2).translate(-.5, 0, 0)
  const streaks = new THREE.InstancedMesh(tail, new THREE.MeshBasicMaterial({
    transparent: true, opacity: .78, depthWrite: false, toneMapped: false
  }), 128)
  streaks.name = 'tracers'
  streaks.count = 0
  streaks.setColorAt(0, new THREE.Color())
  moving.add(streaks)
  const bolts = pool(moving, () => new THREE.Mesh(bolt, boltPaint[0]), away)
  // Wind streaming past a car that is boosting or sits in another's slipstream.
  const strips = pool(moving, () => createStrip(RACE.strip.long, RACE.strip.half), away)
  const health = PAINT.map(() => {
    const h = createHealth(-(Math.PI / 2 - PITCH))
    h.g.visible = false
    moving.add(h.g)
    return h
  })
  // The crown, and the ring of light under whoever has it.
  const crown = createCrown(), halo = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf33', opacity: 0.95, transparent: true, depthWrite: false, toneMapped: false }))
  halo.renderOrder = 3
  moving.add(crown, halo)
  const wind = pool(moving, () => new THREE.Mesh(box(70, 1.5, 2.6, 0, 0, 0), flat('#ffffff', 0.5)), away)
  let gusts = []
  const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false })
  const ringOf = (r0, r1) => new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2)
  // The gate's symbol, and what a new lap may drop on the road.
  const card = gateCard(), symbols = pool(moving, () => {
    const m = new THREE.Sprite(card)
    m.scale.set(62, 62, 1)
    m.renderOrder = 6
    return m
  }, away)
  const oils = pool(moving, createOil, away)
  let tyreCount = 0
  const tyres = pool(moving, () => createTyre(tyreCount++), away)
  const gates = [0, 1].map(() => {
    const g = new THREE.Group(), { bar, post } = createGate(160), far = post.clone()
    far.position.x = 164
    g.add(bar, post, far)
    moving.add(g)
    return { g, bar }
  })
  let ajar = 0
  const pursuit = createPursuitView(moving, pool, away)
  const events = createEventView(moving, pool, away)
  const fall = createFall()
  moving.add(fall.mesh)
  // Where lightning is about to strike: a ring closing on a spot that fills; then the bolt itself.
  const S = WEATHER.bolt.size, warnings = pool(moving, () => {
    const g = new THREE.Group(), fill = new THREE.Mesh(new THREE.CircleGeometry(S, 40).rotateX(-Math.PI / 2), flat('#ffe45c', 0.4)), rim = new THREE.Mesh(ringOf(S - 6, S), flat('#fff3a8', 1)), closing = new THREE.Mesh(ringOf(S - 4, S), flat('#ffffff', 0.9))
    g.add(fill, rim, closing)
    for (const m of g.children) m.renderOrder = 3
    g.userData = { fill, closing }
    return g
  }, away)
  const zigzag = [[0, 0], [16, 70], [-10, 95], [20, 190], [-6, 215], [30, 420]].flatMap(([x, y], i, all) => {
    if (!i) return []
    const [a, b] = all[i - 1], long = Math.hypot(x - a, y - b)
    return [[box(7, long + 5, 7).rotateZ(-Math.atan2(x - a, y - b)).translate((x + a) / 2, (y + b) / 2, 0), '#ffffff']]
  })
  const bolt3 = new THREE.Mesh(toGeometry(solid(zigzag, true)), flat('#fff7cf', 1))
  bolt3.visible = false
  moving.add(bolt3)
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

  alwaysDrawn(moving)

  /** What one simulation event looks like. Sound, rumble, laps and words are the game's. */
  function event([e, a, b, c, d]) {
    place?.effect?.([e, a, b, c, d], burst)
    if (e === 'volley') burst(6, a, b, 160, .16, 4, ['#ff365c', '#ffb629'], 28)
    if (e === 'burst') burst(11, a, b, 240, .28, 5, ['#ff8224', '#ffcc50', '#faf9ff'], 16)
    if (e === 'takedown') {
      burst(24, a, b, 320, .48, 9, ['#ff6724', '#ffbf28', '#fff9ce', '#413746'], 20)
      burst(9, a, b, 140, .74, 11, ['#4b4162', '#aca6ad'], 24)
    }
    if (e === 'shot' && cars[a?.id]) cars[a.id].kick = 1
    if (e === 'hurt' && cars[a?.id]) {
      cars[a.id].hit = 1
      burst(9, a.s.x, a.s.y, 330, 0.23, 4, ['#ff8c28', '#ffdf5e', '#fffde3'], 23)
    }
    if (e === 'wall') {
      trauma = Math.min(1, trauma + a / 900)
      burst(8, b, c, 170, 0.35, 5, ['#ffffff', '#e8d8c8'])
    }
    if (e === 'boost') trauma = Math.min(1, trauma + 0.12 * a)
    if (e === 'chain') burst(6 + b * 3, a.s.x, a.s.y, 170, 0.35, 6, ['#ffcf33', '#ffffff', '#e05cff'], 20)
    if (e === 'tyre') {
      if (a.id === mine) trauma = Math.min(1, trauma + 0.4)
      burst(12, b, c, 230, 0.4, 7, ['#f4efe6', '#e23a28'], 14)
    }
    if (e === 'splash') burst(9, a.s.x, a.s.y, 210, 0.4, 7, [spray ?? '#cfdcf5', '#ffffff'], 5)
    if (e === 'bolt') {
      flash = 1
      struck = { x: a, y: b, t: 0.22 }
      burst(14, a, b, 260, 0.45, 7, ['#fff6c0', '#ffffff', '#9fc0ff'], 12)
      burst(8, a, b, 120, 0.9, 10, ['#5a5068', '#8a8098'], 8)
    }
    if (e === 'impact') {
      burst(18, a, b, 280, 0.6, 12, ['#ff8a3a', '#ffcf4a', '#6d6072', '#a48fa2'], 12)
      trauma = Math.max(trauma, clamp(0.6 - Math.hypot(a - cam.x, b - cam.y) / 900, 0, 0.6))
    }
    if (e === 'fell') {
      if (a.id === mine) trauma = Math.min(1, trauma + 0.7)
      burst(14, a.s.x, a.s.y, 210, 0.5, 9, ['#cbb6a6', '#8a7488', '#ffb45c'], 8)
    }
    if (e === 'rough') burst(6, a.s.x, a.s.y, 150, 0.35, 7, ['#a48fa2', '#6d6072'], 6)
    if (e === 'crunch') {
      if (a.id === mine) trauma = Math.min(1, trauma + 0.35)
      burst(9, a.s.x, a.s.y, 230, 0.45, 6, ['#ffcf33', '#ffffff', '#8a8098'], 16)
    }
    if (e === 'lifted' || e === 'dropped') burst(12, a.s.x, a.s.y, 170, 0.5, 7, ['#c9ff9a', '#ffffff'], 12)
    if (e === 'struck' && a.id === mine) trauma = Math.min(1, trauma + 0.6)
    if (e === 'dent') burst(14, a, b, 230, 0.4, 7, ['#fff4ee', '#e23a28', PINK], 26)
    if (e === 'strip' && trackId === 'picnic') burst(32, a.s.x, a.s.y, 320, .8, 8, ['#ff247a', '#ffdf17', '#54ffdf'], 24)
    else if (e === 'strip') burst(8, a.s.x, a.s.y, 200, 0.35, 6, ['#ff7a1f', '#ffffff'], 10)
    if (e === 'land') {
      if (a.id === mine) trauma = Math.min(1, trauma + 0.25)
      burst(12, a.s.x, a.s.y, 190, 0.4, 9, ['#f1e6ea', '#ffffff'], 6)
    }
    if (e === 'ping') burst(4, a, b, 140, 0.25, 4, ['#9dff5a', '#ffffff'])
    if (e === 'crown') burst(22, a.s.x, a.s.y, 260, 0.6, 9, ['#ffcf33', '#ffffff', '#ff7a1f'], 40)
    if (e === 'home') burst(16, a, b, 200, 0.6, 8, ['#ffcf33', '#ffffff'], 30)
    if (e === 'sunk') {
      if (a.id === mine) trauma = Math.min(1, trauma + 0.5)
      burst(26, a.s.x, a.s.y, 230, 0.7, 13, ['#9fdcf2', '#ffffff', '#4fa8cc'], 6)
    }
    if (e === 'trap') burst(16, a, b, 220, 0.5, 8, [PINK, '#ffffff', '#e23a28'], 26)
    if (e === 'hurt' || e === 'out') burst(e === 'out' ? 16 : 9, a.s.x, a.s.y, 240, 0.4, 6, e === 'out' ? ['#ffffff', '#cfd4e6'] : [SHIELD, '#ffffff'])
  }

  /** The height the camera looks at: the car's own, and the lie of the land from there to where it looks. */
  function liftFor(x, y, cx, cy) {
    const q = hillsHere()
    return q ? q.height(x, y) + q.smooth(cx, cy) - q.smooth(x, y) : 0
  }
  /** Build the current track a little at a time: each step is short, and the last leaves it ready to draw. */
  /**
   * Without a graphics chip, making ready to draw each kind of thing takes a good part of a second, and all of them in one picture stopped the game for five.
   * So a new place shows two kinds more in each picture, behind the sweep (see `settling`).
   */
  let veiled = [], veiledOf = null
  function unveil() {
    if (veiledOf !== place) {
      for (const m of veiled) m.visible = true
      const all = new Set()
      place.scene.traverse((o) => o.material && [o.material].flat().forEach((m) => m.visible && all.add(m)))
      veiled = [...all]
      veiledOf = place
      for (const m of veiled) m.visible = false
    }
    for (const m of veiled.splice(0, 2)) m.visible = true
  }
  function* prepare() {
    if (placeOf === trackId) return
    const next = yield* layScene()
    // The old one goes after the new one is first drawn, so what the two share in the graphics chip is kept.
    if (place) old.push(place)
    placeOf = trackId
    place = next
    place.scene.add(moving)
    tier = null
  }
  const old = []
  /** Clean track, camera on the car. Also moves to the current track if it has changed. */
  function reset(s) {
    for (const _ of prepare());
    layHills(hillsHere())
    lift = liftFor(s.x, s.y, s.x, s.y)
    ajar = 0
    markCount = 0
    markGeometry.setDrawRange(0, 0)
    lastMark = []
    for (const car of garage) car.kick = car.hit = 0
    parts = []
    gusts = []
    trauma = flash = 0
    struck = null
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
  function trail(s, x, y, h, id, dt, height = 0) {
    if (height > 0) return (lastMark[id] = null)
    const { stages } = KART.feel, sp = Math.hypot(s.vx, s.vy), last = lastMark[id], c = Math.cos(h), n = Math.sin(h), rx = x - c * 17, ry = y - n * 17
    const marking = !s.grass && sp > 90 && (s.drift || s.slip > 0.22)
    if (marking && last) for (const o of [-14.5, 14.5]) layMark(last[0] - last[3] * o, last[1] + last[2] * o, -last[3] * 3.4, last[2] * 3.4, rx - n * o, ry + c * o, -n * 3.4, c * 3.4)
    lastMark[id] = marking ? [rx, ry, c, n] : null
    // As many puffs a second whatever the frame rate.
    if (Math.random() > dt * 100 * tier.puffs) return
    const o = Math.random() < 0.5 ? -14 : 14, a = rx - n * o, b = ry + c * o
    if (s.gridRev && Math.random() < s.gridRev * 0.45) puff(rx - c * 8, ry + o * 0.66, -90, o, .33, 6, '#eaf6ff', 8, 45)
    if (!spray && (trackId === 'palm' || trackId === 'claw') && sp > 180) puff(a, b, -s.vx * .1, -s.vy * .1, .32, marking ? 10 : 5, cars[id].wetSand ? '#d6ffff' : '#ffe2aa', 5, 22)
    if (!spray && sp > 180 && trackId === 'timber') {
      puff(a, b, -s.vx * .09, -s.vy * .09, .42, marking ? 13 : 7, '#de9e5d', 5, 23)
      if (marking) puff(a, b, -s.vx * .19 + o * 6, -s.vy * .19, .23, 3, '#81512f', 6, 55)
    }
    if (marking && !spray && sp > 400 && Math.random() < .32) puff(a, b, -c * 140, -n * 140, .16, 3, '#ffb545', 5, 40)
    if (s.grass && sp > 80) puff(a, b, -s.vx * 0.15, -s.vy * 0.15, 0.5, 9, '#c89a62')
    else if (marking) {
      // The smoke itself takes the colour of the boost, so it reads from the corner of an eye.
      const k = stages.filter((q) => s.charge >= q).length
      puff(a, b, -s.vx * 0.08, -s.vy * 0.08, 0.5, k ? 11 : 8, SMOKE[k])
    }
    if (s.drift && s.charge > 0) {
      const k = stages.filter((q) => s.charge >= q).length
      if (k) puff(a, b, -s.vx * 0.3 + (Math.random() - 0.5) * 160, -s.vy * 0.3 + (Math.random() - 0.5) * 160, 0.28, 5, SPARK[k], 6, 50)
    }
    // Spray or snow off the back wheels.
    if (spray && sp > 200) for (const q of [-15, 15]) puff(rx - n * q, ry + c * q, -s.vx * 0.12 - n * q * 3.5, -s.vy * 0.12 + c * q * 3.5, 0.45, 7, spray, 5, 40)
    if (s.boost > 0) puff(rx - c * 14, ry - n * 14, -s.vx * 0.25, -s.vy * 0.25, 0.34, 11, SPARK[s.boostN], 9, 5)
  }

  /**
   * Turn a model to glass, or back. Seen through as it is, a car shows its seams and its insides; so first only how near it is gets drawn, and then just the
   * outermost of it, tinted over the road.
   */
  function glaze(m, on, much = 0.5) {
    if (on && !m.glass) {
      const made = new Map()
      m.glass = []
      m.group.traverse((o) => o.isMesh && m.glass.push(o))
      m.glass = m.glass.map((o) => {
        if (!made.has(o.material)) {
          const pane = o.material.clone()
          Object.assign(pane, { transparent: true, depthWrite: false })
          const near = new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false })
          // On the land as the car is, but with no light of its own to work out.
          near.userData.kind = o.material.userData.kind === 'enamel' ? 'rigid' : o.material.userData.kind
          made.set(o.material, { pane, near })
        }
        const { pane, near } = made.get(o.material), shape = new THREE.Mesh(o.geometry, near)
        shape.renderOrder = 4
        o.add(shape)
        return { o, shape, pane, own: o.material, shadow: o.castShadow }
      })
    }
    if (!m.glass) return
    for (const q of m.glass) {
      if (on) q.pane.opacity = much
      if (m.glazed === on) continue
      q.shape.visible = on
      Object.assign(q.o, { material: on ? q.pane : q.own, castShadow: on ? false : q.shadow, renderOrder: on ? 5 : 0 })
    }
    m.glazed = on
  }

  function drawCar(k, car, x, y, h, world, dt, calm) {
    const m = cars[k], kick = calm ? 0 : m.kick || 0
    const load = clamp((car.load || 0) / GUNS.twin.reload, 0, 1)
    const damage = world?.guns ? clamp(1 - car.health / BODY.health, 0, 1) : 0
    m.chips.visible = damage > 0.16
    if (m.chips.visible) m.chips.geometry.setDrawRange(0, m.chips.geometry.attributes.position.count * Math.ceil(damage * 12) / 12)
    m.lacquer.emissive.setRGB(1, 0.32, 0.06).multiplyScalar(calm ? 0 : (m.hit || 0) * 0.85)
    m.hit = Math.max(0, (m.hit || 0) - dt * 7)
    m.kick = Math.max(0, (m.kick || 0) - dt * 7)
    const weapon = world?.challenge?.gun.id ?? world?.weapons?.[car.slot]?.id
    const length = weapon === 'scatter' ? .78 : weapon === 'harpoon' ? 1.22 : weapon === 'flak' ? .7 : weapon === 'vulcan' ? 1.1 : 1
    const width = weapon === 'scatter' ? 1.18 : weapon === 'harpoon' ? .45 : weapon === 'flak' ? 1.28 : weapon === 'vulcan' ? .66 : 1
    m.cannons.scale.set(length, weapon === 'harpoon' ? 1.35 : 1, width)
    m.cannons.position.x = -kick * (weapon ? 8 : 5) - (calm ? 0 : 3 * Math.sin(Math.PI * load))
    m.flash.visible = kick > 0.45
    m.flash.position.x = m.cannons.position.x
    m.flash.scale.set(length, kick * (weapon ? 1.5 : 1), width)
    const full = load ? 1 - load : (car.gun?.n ?? 0) / GUNS.twin.shots
    m.rounds.geometry.setDrawRange(0, m.rounds.geometry.attributes.position.count * Math.ceil(7 * full) / 7)
    if (kick && car.gun) U.uMuzzle.value[k].set(x + Math.cos(car.s.aim) * 32, y + Math.sin(car.s.aim) * 32, kick * kick)
    const { group, top, gun, front, ring } = cars[k], s = car.s, turn = car.turn ?? 0
    group.position.set(x, 1.9 + (car.height ?? 0), y)
    group.visible = !away(group.position)
    gun.visible = Boolean(car.gun)
    group.rotation.y = -(h + turn)
    // The body leans out of a turn, and squats under a boost.
    top.rotation.x = clamp(-s.yaw * 0.035, -0.13, 0.13)
    top.rotation.z = (s.boost > 0 ? 0.05 : 0) + (car.air > 0 ? (car.air / car.airFor - 0.45) * 0.35 : 0)
    gun.rotation.y = -(s.aim - h)
    for (const w of front) w.rotation.y = -clamp(s.yaw * 0.16, -0.5, 0.5)
    if (car.compression > 0) group.position.y -= 4 * Math.sin(Math.PI * car.compression / .22)
    // White and blinking while nothing can hit it.
    ring.visible = car.safe > 0 && !(car.spin > 0) && car.safe % 0.3 <= 0.2
    ring.position.set(x, 2, y)
  }

  function drawWorld(world, dt) {
    let count = 0
    for (const b of world.shots) {
      if (count === streaks.instanceMatrix.count) break
      if (away(at3.set(b.x, SHOT_Y, b.y))) continue
      const age = Math.max(0, (b.life ?? GUNS.twin.life) - b.t)
      const scale = b.weapon?.sizeScale ?? 1, length = Math.min(58 * scale, age * Math.hypot(b.vx, b.vy))
      if (!(length > 1)) continue
      matrix.makeRotationY(-Math.atan2(b.vy, b.vx)).scale(size3.set(length, 3 * scale, 3 * scale)).setPosition(at3)
      streaks.setMatrixAt(count, matrix)
      streaks.setColorAt(count++, b.by.id ? boltPaint[b.by.id].color : tint.set(b.weapon?.tint ?? '#ff8216'))
    }
    streaks.count = count
    streaks.visible = count > 0
    if (count) streaks.instanceMatrix.needsUpdate = streaks.instanceColor.needsUpdate = true
    bolts(world.shots.length, (m, i) => {
      const b = world.shots[i]
      m.material = boltPaint[b.by.id]
      m.scale.setScalar(b.weapon?.sizeScale ?? 1)
      m.position.set(b.x, SHOT_Y, b.y)
      m.rotation.y = -Math.atan2(b.vy, b.vx)
    })
    const top = world.crown
    crown.visible = halo.visible = Boolean(top)
    if (top) {
      const g = top.by && cars[top.by.id].group.position, x = g?.x ?? top.x, z = g?.z ?? top.y, up = g ? Math.max(0, g.y) + 62 : 34, land = Math.min(1, top.t * 3)
      crown.position.set(x, up + Math.sin(clock * 3) * 4 + (1 - land) * 60, z)
      crown.rotation.y = clock * 1.6
      crown.scale.setScalar(1.25)
      halo.position.set(x, 4.4, z)
      halo.scale.setScalar(58 * (1 + 0.06 * Math.sin(clock * 6)))
    }
    for (const { s, wake = 0 } of world.cars) {
      const push = s.boost > 0 ? 1 : wake
      if (!(dt > 0) || push < 0.35 || gusts.length > 40 || Math.random() > dt * 26 * push * tier.puffs) continue
      const o = (Math.random() < 0.5 ? -1 : 1) * (22 + Math.random() * 34), f = 40 - Math.random() * 60, c = Math.cos(s.h), n = Math.sin(s.h)
      gusts.push({ x: s.x + c * f - n * o, y: s.y + n * f + c * o, h: s.h, v: Math.hypot(s.vx, s.vy) * 0.35, t: 0.3 })
    }
    for (const q of gusts) {
      q.t -= dt
      q.x += Math.cos(q.h) * q.v * dt
      q.y += Math.sin(q.h) * q.v * dt
    }
    gusts = gusts.filter((q) => q.t > 0)
    wind(gusts.length, (m, i) => {
      const q = gusts[i], f = q.t / 0.3
      m.position.set(q.x, 14, q.y)
      m.rotation.y = -q.h
      m.scale.set(0.4 + f * 0.6, 1, Math.min(1, f * 2))
    })
    drawRoadside(world, dt)
    const strikes = world.storm?.strikes ?? []
    warnings(strikes.length, (g, i) => {
      const q = strikes[i], f = clamp(1 - q.t / WEATHER.bolt.warn, 0, 1)
      g.position.set(q.x, 4.8, q.y)
      g.userData.fill.scale.setScalar(Math.max(0.05, f))
      g.userData.closing.scale.setScalar(2.4 - 1.4 * f)
    })
  }

  /** What stands beside the road and lies on it, and the cars' health. */
  function drawRoadside(world, dt) {
    const set = world.traps.filter((q) => !(q.down > 0))
    symbols(set.length, (m, i) => m.position.set(set[i].x, 92 + Math.sin(world.t * 3 + i) * 3, set[i].y))
    const lying = (k) => world.hazards.filter((z) => z.kind === k && z.age >= 0), loose = lying('tyre'), pools = lying('oil')
    tyres(loose.length, (m, i) => {
      const z = loose[i], f = Math.min(1, z.age / 0.45), out = Math.min(1, (z.life - z.age) * 3)
      m.position.set(lerp(z.fx, z.x, f), 9 + Math.sin(f * Math.PI) * 60, lerp(z.fy, z.y, f))
      m.rotation.set(f * TAU, i, 0)
      m.scale.setScalar(1.15 * out)
    })
    // Health shows over whoever has lost some (your own is drawn with the ring, see gunmarks.js), and a car near the end of its health smokes.
    health.forEach(({ g, left, low }, i) => {
      const car = world.cars[i]
      const hurt = Boolean(world.guns && car && car.health < BODY.health && !(car.spin > 0))
      g.visible = hurt && i !== mine
      if (!hurt) return
      const { x, y, z } = cars[i].group.position, weak = car.health <= GUNS.smoking
      g.position.set(x, y + 40, z - 22)
      left.visible = !weak
      low.visible = weak
      left.scale.x = low.scale.x = Math.max(0.03, car.health / BODY.health)
      if (weak && dt > 0 && Math.random() < dt * 26 * tier.puffs) puff(x, z, -car.s.vx * 0.05, -car.s.vy * 0.05, 0.7, 9, Math.random() < 0.6 ? '#4a4452' : '#77707f', 20, 60)
    })
    oils(pools.length, (m, i) => {
      const z = pools[i], f = Math.min(1, z.age / 0.45, (z.life - z.age) * 2)
      m.position.set(z.x, 3.9, z.y)
      m.rotation.y = -z.h
      m.scale.set(RACE.oil.long * f, 1, RACE.oil.wide * f)
    })
    const flash = world.race?.strips ?? []
    strips(flash.length, (m, i) => {
      m.position.set(flash[i].x, 4.2, flash[i].y)
      m.rotation.y = -flash[i].h
    })
    ajar += ((world.gate > 0 ? 1 : 0) - ajar) * Math.min(1, dt * 9)
    const cut = world.challenge ? null : course().cut
    gates.forEach(({ g, bar }, i) => {
      g.visible = Boolean(cut) && world.guns
      if (!g.visible) return
      // Hung on the lane's left post, swinging into the lane.
      const q = cut.gates[i]
      g.position.set(q.x + cut.uy * CUT_HALF, 0, q.y - cut.ux * CUT_HALF)
      g.scale.x = CUT_HALF / 80
      g.rotation.y = -(cut.turn + Math.PI / 2)
      bar.rotation.y = ajar * 1.75 * (i ? -1 : 1)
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
    // Flowers and grass are the first thing to go.
    for (const m of place.plants) m.visible = tier !== QUALITY.low && tier !== QUALITY.bare
    if (tier.shadow && sun.shadow.mapSize.x !== tier.shadow) {
      sun.shadow.mapSize.set(tier.shadow, tier.shadow)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
  }

  /**
   * Draw the car s and its world into rect r of a w × h space. dt 0 holds everything still (paused);
   * al is how far between the last two physics steps this frame falls. calm: no shake, less zoom.
   * hold: { x, y, z } fixes the camera, for still pictures. ghosts: cars of other worlds, { id, s, height }, drawn as glass.
   */
  function draw(w, h, r, s, dt, al, { calm = false, quality: name = 'high', hold = null, world = null, ghosts = [] } = {}) {
    if (placeOf !== trackId) reset(s)
    rect = r
    fitTo(w, h, name)
    mine = world?.me ?? 0
    const list = world ? world.cars : [{ s, id: 0 }], C = TUNING.camera, K = 1 - Math.exp(-C.smooth * dt), sp = Math.hypot(s.vx, s.vy)
    const pose = (q) => [lerp(q.px, q.x, al), lerp(q.py, q.y, al), q.ph + wrap(q.h - q.ph) * al]
    const [x, y] = pose(s)
    cam.x += (x + s.vx * C.ahead - cam.x) * K
    cam.y += (y + s.vy * C.ahead - cam.y) * K
    cam.z += (1 - C.zoomOut * clamp(sp / 700, 0, 1.25) * (calm ? 0.5 : 1) - cam.z) * K * 0.6
    if (hold) Object.assign(cam, hold)
    lift = hold ? (hillsHere()?.height(cam.x, cam.y) ?? 0) : lerp(lift, liftFor(x, y, cam.x, cam.y), dt > 0 ? 1 - Math.exp(-10 * dt) : 0)
    trauma = Math.max(0, trauma - dt * 2.2)
    spray = sprayOf(world?.storm)
    const m = calm || !(dt > 0) ? 0 : trauma * trauma * 14, ox = (Math.random() - 0.5) * m, oy = (Math.random() - 0.5) * m

    for (const light of U.uMuzzle.value) light.z = 0
    cars = world?.skin ? world.skin.map((k) => garage[k]) : garage
    for (const c of garage) c.group.visible = c.ring.visible = false
    list.forEach((car, i) => {
      const [cx, cy, ch] = pose(car.s)
      const model = cars[car.id]
      glaze(model, false)
      model.wetSand = car.inCrossing
      model.brakeLights.visible = Boolean(car.braking)
      drawCar(car.id, car, cx, cy, ch, world, dt, calm)
      if (dt > 0) trail(car.s, cx, cy, ch, i, dt, car.height)
    })
    for (const car of ghosts) {
      const model = cars[car.id], gap = Math.hypot(car.s.x - x, car.s.y - y)
      // Fainter the closer it is to your own car, which it must never hide.
      glaze(model, true, lerp(0.3, 0.62, clamp((gap - 24) / 70, 0, 1)))
      model.brakeLights.visible = false
      drawCar(car.id, car, car.s.x, car.s.y, car.s.h, null, dt, true)
    }
    const me = world?.cars[mine]
    aimLine.visible = Boolean(s.aiming) && Boolean(me?.gun) && !(me.spin > 0)
    aimLine.position.set(x, 0, y)
    aimLine.rotation.y = -s.aim
    const crossing = world?.race?.crossing
    place.animate?.(cam, world?.cars[mine], clock, calm)
    place.crossing?.(crossing, cam, puff, dt)
    if (crossing && crossing.kind !== 'train') {
      U.uCrossing.value.set(crossing.k, crossing.reach, crossing.kind === 'tide' ? tideEdge(crossing) : -300, crossing.age)
    } else U.uCrossing.value.set(0, 0, 0, 0)
    if (world) drawWorld(world, dt)
    else streaks.visible = false
    events(world, dt, { puff })
    pursuit(world, calm)
    place.update?.(world, dt, calm, puff)
    // The ground shaking, without the shake for anyone who asked for calm.
    if (world?.event?.shake > 0) trauma = Math.max(trauma, 0.45)
    clock += dt
    flash = Math.max(0, flash - dt * 4)
    if (struck && (struck.t -= dt) <= 0) struck = null
    bolt3.visible = Boolean(struck)
    if (struck) bolt3.position.set(struck.x, 4, struck.y)
    U.uSection.value.set(MOMENTS[trackId]?.k ?? 0, MOMENTS[trackId]?.surface ?? 0)
    U.uLantern.value = trackId === 'lantern' ? 1 : 0
    U.uPolish.value = name === 'bare' || name === 'low' ? 0 : 1
    if (place.halo) place.halo.visible = Boolean(U.uPolish.value)
    U.uMotion.value = calm ? 0 : 1
    U.uTime.value = clock
    U.uCars.value.forEach((q, i) => {
      if (i >= list.length) q.set(-10000, -10000, 1, 0)
      U.uBrake.value.setComponent(i, list[i]?.braking ? 1 : 0)
    })
    U.uMid.value.set(cam.x, cam.y)
    list.forEach((c, i) => U.uCars.value[i].set(...pose(c.s).slice(0, 2), Math.cos(c.s.h), Math.sin(c.s.h)))
    // Less of a flash for anyone who asked for calm.
    applyWeather(place, world?.storm, { limit: LIMIT, flash: flash * flash * (calm ? 0.15 : 0.6), me: [x, y], far: 1.12, hour: world?.hour })
    fall.draw(world?.storm, cam, lift, dt, tier.puffs)
    drawPuffs(dt)

    // The same amount of track shows whatever the screen's shape, as much as the drawing board's 1250 × 700.
    const aspect = r.w / r.h, far = Math.sqrt((1250 * 700) / aspect) / 2 / Math.tan((FOV * Math.PI) / 360) / cam.z
    camera.aspect = aspect
    camera.position.set(cam.x + ox, lift + Math.sin(PITCH) * far, cam.y + oy + Math.cos(PITCH) * far)
    camera.lookAt(cam.x + ox, lift, cam.y + oy)
    camera.near = far * 0.4
    camera.far = far * 3
    camera.updateProjectionMatrix()
    // The sun follows in whole steps, so shadow edges don't crawl as the camera moves.
    const { sun, from } = place, sx = Math.round(cam.x / 40) * 40, sy = Math.round((cam.y - 60) / 40) * 40, up = Math.round(lift / 40) * 40
    sun.target.position.set(sx, up, sy)
    sun.position.set(sx + from[0] * 1800, up + from[1] * 1800, sy + from[2] * 1800)
    const bottom = h - r.y - r.h
    renderer.setViewport(r.x, bottom, r.w, r.h)
    renderer.setScissor(r.x, bottom, r.w, r.h)
    if (name === 'bare' && !world?.challenge) unveil()
    else if (veiled.length) for (const m of veiled.splice(0)) m.visible = true
    renderer.render(place.scene, camera)
    while (old.length) old.pop().dispose()
  }

  const ray = new THREE.Vector3()
  return {
    cam,
    camera,
    renderer,
    get place() {
      return place
    },
    /** Whether the picture still lacks something, as it does at first without a graphics chip. */
    settling: () => veiled.length > 0,
    draw,
    event,
    reset,
    prepare,
    shake: (much) => (trauma = Math.min(1, trauma + much)),
    /** Where car i was last drawn, on the screen: { x, y, k }, k being how long 50 units of track are there. */
    carAt(i) {
      const p = cars[i].group.position, land = hillsHere()?.height(p.x, p.z) ?? 0
      const on = (dx) => {
        ray.set(p.x + dx, p.y + land, p.z).project(camera)
        return [rect.x + ((ray.x + 1) / 2) * rect.w, rect.y + ((1 - ray.y) / 2) * rect.h]
      }
      const [x, y] = on(0)
      return { x, y, k: on(50)[0] - x }
    },
    /** Where a spot of the track is on the screen, and the way there from car 0: { x, y, way: [x, y], far }. far: too far off for x and y to mean anything. */
    towards(px, py, height = 30) {
      const p = cars[mine].group.position, dx = px - p.x, dy = (py - p.z) * Math.sin(PITCH), d = Math.hypot(dx, dy) || 1
      ray.set(px, (hillsHere()?.height(px, py) ?? 0) + height, py).project(camera)
      return { x: rect.x + ((ray.x + 1) / 2) * rect.w, y: rect.y + ((1 - ray.y) / 2) * rect.h, way: [dx / d, dy / d], far: ray.z > 1 || d > 1600 }
    },
    /** The point of the track, at shot height, under a point of the screen. */
    toTrack(px, py) {
      ray.set(((px - rect.x) / rect.w) * 2 - 1, 1 - ((py - rect.y) / rect.h) * 2, 0.5).unproject(camera).sub(camera.position)
      const q = hillsHere(), to = (y) => (SHOT_Y + lift + y - camera.position.y) / ray.y
      let t = to(0)
      if (q) {
        // Down the line of sight to where it first meets the land, then closer in between the last two steps.
        const under = (at) => camera.position.y + ray.y * at < SHOT_Y + q.height(camera.position.x + ray.x * at, camera.position.z + ray.z * at)
        let above = to(500), below = above
        for (let y = 480; y >= -600 && !under(below); y -= 20) {
          above = below
          below = to(y)
        }
        for (let i = 0; i < 9; i++) {
          t = (above + below) / 2
          if (under(t)) below = t
          else above = t
        }
      }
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
