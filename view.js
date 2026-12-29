import { tideEdge } from './crossings.js'
import { MOMENTS } from './moments.js'
// Draws the race in 3D: the camera, the cars, everything that moves, and the effects. The track
// itself is scene.js and the models models.js. Nothing here changes the game; it only looks at it.
import { KART, LIMIT, TUNING, clamp, lerp, targets, trackId, wrap } from './sim.js'
import { FIGHT } from './combat.js'
import { CUT_HALF, course } from './course.js'
import { PITCH, layScene } from './scene.js'
import { U, applyWeather, createFall, layHills, sprayOf } from './land.js'
import { hillsHere } from './hills.js'
import { WEATHER } from './storm.js'
import { createEventView } from './eventview.js'
import { createGarage, dressedCar } from './carparts.js'
import { AMMO, GUNS, loadTime } from './guns.js'
import { COLOURS } from './gunmarks.js'
import { drawPart } from './icons.js'
import { healthOf } from './parts.js'
import { WAY, waySide } from './ways.js'
import { RACE } from './race.js'
import { TOOLS } from './tools.js'
import { PAINT, THREE, ballGeometry, boltGeometry, box, createBomb, createBumper, createBoomerang, createCrate, createCrown, createFire, createFlames, createIce, createGate, createJet, createHealth, createMine, createOil, createPad, createRocket, createSign, createStrip, createTrap, createTyre, ringMaterial, shieldRings, solid, toGeometry } from './models.js'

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

/** Traps are pink, and nothing else is. */
const PINK = '#ff4fa0'
/** The symbol over a trap: a tyre, a drop of oil, or a gate, on a pink card pointing down at it. */
function trapCard(kind) {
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
  g.strokeStyle = g.fillStyle = '#fff'
  g.lineCap = 'round'
  g.beginPath()
  if (kind === 'tyres') {
    g.lineWidth = 15
    g.arc(64, 53, 22, 0, TAU)
    g.stroke()
  } else if (kind === 'oil') {
    g.moveTo(64, 20)
    g.bezierCurveTo(74, 40, 88, 48, 86, 66)
    g.bezierCurveTo(83, 90, 45, 90, 42, 66)
    g.bezierCurveTo(40, 48, 54, 40, 64, 20)
    g.fill()
  } else {
    g.lineWidth = 11
    g.moveTo(34, 76)
    g.lineTo(34, 32)
    g.moveTo(34, 54)
    g.lineTo(92, 28)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteMaterial({ map: t, toneMapped: false, depthTest: false, transparent: true })
}

/** What land.js does to everything that must not happen in the garage. */
const INDOORS = ['uTall', 'uFog', 'uBanks', 'uBeams', 'uSnow', 'uWet', 'uDust']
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
  /** Well off the screen, wherever the land puts it. */
  const away = (p) => Math.abs(p.x - cam.x) * cam.z > 1150 || Math.abs(p.z - cam.y) * cam.z > 1050
  let place = null, placeOf = null, space = [0, 0], tier = null, trauma = 0, flash = 0, struck = null, spray = null, clock = 0, lift = 0, parts = [], rect = { x: 0, y: 0, w: 1, h: 1 }

  // --- What moves ---
  const cars = PAINT.map((_, i) => {
    const c = dressedCar(i), ring = new THREE.Mesh(undefined, ringMaterial), bumper = createBumper()
    c.group.visible = ring.visible = bumper.visible = false
    const ice = createIce()
    c.group.add(ice)
    ice.visible = false
    ice.renderOrder = 4
    moving.add(c.group, ring, bumper)
    return { ...c, ring, bumper, ice }
  })
  const rings = shieldRings(FIGHT.shields), oneRing = shieldRings(1)
  const dashes = toGeometry(solid(Array.from({ length: 9 }, (_, i) => [box(13, 1.5, 4, 58 + i * 26, SHOT_Y, 0), '#ffffff']), true))
  const aimLine = new THREE.Mesh(dashes, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }))
  aimLine.renderOrder = 3
  moving.add(aimLine)
  const bolt = boltGeometry(), pellet = boltGeometry().scale(0.7, 0.8, 0.8), ball = ballGeometry(9), plain = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false })
  const boltPaint = [plain('#ffe36b'), ...PAINT.slice(1).map(([c]) => plain(new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.45)))], pelletPaint = plain('#ffa85a'), ballPaint = plain('#a8ff66')
  // A shot with ammo in it is the colour of the ammo, whoever fired it.
  const ammoPaint = Object.fromEntries(['ice', 'fire', 'blast', 'shock', 'leech', 'pierce', 'slug'].map((k) => [k, plain(COLOURS[k])]))
  const bolts = pool(moving, () => new THREE.Mesh(bolt, boltPaint[0]), away), pellets = pool(moving, () => new THREE.Mesh(pellet, pelletPaint), away), balls = pool(moving, () => new THREE.Mesh(ball, ballPaint), away)
  const rockets = pool(moving, createRocket, away), mines = pool(moving, createMine, away), crates = pool(moving, createCrate, away), burning = pool(moving, createFlames, away), fires = pool(moving, createFire, away), rangs = pool(moving, createBoomerang, away)
  // All tracer tails share a draw call, even for four twin scatter volleys.
  // The cap is cosmetic. Every projectile is still drawn below.
  const tail = new THREE.ConeGeometry(1, 1, 6).rotateZ(Math.PI / 2).translate(-.5, 0, 0)
  const streaks = new THREE.InstancedMesh(tail, new THREE.MeshBasicMaterial({
    transparent: true, opacity: .78, depthWrite: false, toneMapped: false
  }), 128)
  streaks.count = 0
  streaks.setColorAt(0, new THREE.Color())
  moving.add(streaks)
  const needle = plain(COLOURS.long)
  const shieldsUp = pool(moving, () => {
    const g = new THREE.Group(), { board } = createSign('shield')
    board.scale.setScalar(0.8)
    board.rotation.x = -(Math.PI / 2 - PITCH)
    g.add(board, createPad())
    g.userData = { board }
    return g
  }, away)
  // Wind streaming past a car that is flying down a straight or sits in another's slipstream.
  const strips = pool(moving, () => createStrip(RACE.strip.long, RACE.strip.half), away)
  const health = PAINT.map(() => {
    const h = createHealth(-(Math.PI / 2 - PITCH))
    h.g.visible = false
    moving.add(h.g)
    return h
  })
  const [purple, teal, blue] = [['#a04be0', '#f6e6ff'], ['#2fd0c8', '#f0fffd'], ['#2f8dff', '#e6fbff']].map((ink) => pool(moving, () => createJet(...ink), away))
  // The crown, and the ring of light under whoever has it.
  const crown = createCrown(), halo = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf33', opacity: 0.95, transparent: true, depthWrite: false, toneMapped: false }))
  halo.renderOrder = 3
  moving.add(crown, halo)
  // Weapons to pick up in a battle: the symbol on a disc that faces the camera, over a ring of the same colour.
  const discs = {}, discOf = (id) => {
    if (discs[id]) return discs[id]
    const c = document.createElement('canvas'), g = c.getContext('2d')
    c.width = c.height = 256
    g.fillStyle = '#17132b'
    g.beginPath()
    g.arc(128, 128, 124, 0, TAU)
    g.fill()
    g.lineWidth = 14
    g.strokeStyle = COLOURS[id]
    g.stroke()
    drawPart(g, id, 128, 128, 150, COLOURS[id])
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    return (discs[id] = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }))
  }
  const armoury = pool(moving, () => {
    const g = new THREE.Group(), disc = new THREE.Mesh(new THREE.PlaneGeometry(78, 78)), ground = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2).scale(46, 1, 46), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }))
    disc.rotation.x = -(Math.PI / 2 - PITCH)
    ground.position.y = 4.2
    g.add(ground, disc)
    g.userData = { disc, ground }
    return g
  }, away)
  const wind = pool(moving, () => new THREE.Mesh(box(70, 1.5, 2.6, 0, 0, 0), flat('#ffffff', 0.5)), away)
  let gusts = []
  const signs = Object.fromEntries(['speed', 'shield', 'ammo'].map((perk) => [perk, pool(moving, () => {
    const g = new THREE.Group(), { board, post } = createSign(perk)
    g.add(board, post)
    g.userData = { board, post }
    return g
  }, away)]))
  const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false })
  const ringOf = (r0, r1) => new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2)
  // A charge line for each car: where the shot will go, filling up until it does. The same yellow for
  // everyone, so it always means danger; the ball of light on the car says whose it is.
  const lineBar = (wide, high) => box(1, high, wide, 0.5, 0, 0), glowBall = ballGeometry(1)
  const charges = PAINT.map(() => {
    const g = new THREE.Group(), bright = '#ffcf33'
    const all = new THREE.Mesh(lineBar(6, 1), flat(bright, 0.45)), full = new THREE.Mesh(lineBar(13, 1.5), flat(bright, 0.95)), core = new THREE.Mesh(lineBar(4.5, 2.5), flat('#ffffff', 1)), ball = new THREE.Mesh(glowBall, flat('#fff3c0', 0.95)), halo = new THREE.Mesh(glowBall, flat(bright, 0.45))
    for (const m of [all, full, core, ball, halo]) {
      m.position.x = 34
      m.renderOrder = 4
      g.add(m)
    }
    ball.position.y = halo.position.y = 8
    g.visible = false
    moving.add(g)
    return { g, all, full, core, ball, halo }
  })
  const powers = pool(moving, () => {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(ballGeometry(11), plain('#fff3c0')), new THREE.Mesh(ballGeometry(17), flat('#ffc21f', 0.5)))
    return g
  }, away)
  // Traps, what they leave, and bombs with the circle where each will land.
  const cards = Object.fromEntries(['tyres', 'oil', 'gate'].map((k) => [k, trapCard(k)]))
  const symbols = pool(moving, () => {
    const m = new THREE.Sprite(cards.oil)
    m.scale.set(62, 62, 1)
    m.renderOrder = 6
    return m
  }, away)
  const stacks = pool(moving, createTrap.tyres, away), barrels = pool(moving, createTrap.oil, away), oils = pool(moving, createOil, away), bombs = pool(moving, createBomb, away)
  let tyreCount = 0
  const tyres = pool(moving, () => createTyre(tyreCount++), away)
  const B = TOOLS.lob.blast, rim = ringOf(B - 6, B), edge = ringOf(B + 2, B + 5), disc = new THREE.CircleGeometry(B, 48).rotateX(-Math.PI / 2)
  const landings = pool(moving, () => {
    const g = new THREE.Group(), fill = new THREE.Mesh(disc, flat('#e8402f', 0.5))
    g.add(new THREE.Mesh(disc, flat('#e8402f', 0.2)), fill, new THREE.Mesh(rim, flat('#e8402f', 1)), new THREE.Mesh(edge, flat('#ffffff', 1)))
    fill.position.y = 0.4
    for (const m of g.children) m.renderOrder = 3
    g.userData.fill = fill
    return g
  }, away)
  const aimRing = new THREE.Mesh(ringOf(B - 4, B), flat('#ffffff', 0.85))
  aimRing.renderOrder = 3
  aimRing.visible = false
  moving.add(aimRing)
  const gates = [0, 1].map(() => {
    const g = new THREE.Group(), { bar, post } = createGate(160), far = post.clone()
    far.position.x = 164
    g.add(bar, post, far)
    moving.add(g)
    return { g, bar }
  })
  let ajar = 0
  const blastBall = ballGeometry(1)
  const shockwave = ringOf(.86,1)
  const shockwaves = pool(moving, () => new THREE.Mesh(shockwave,flat('#ffbc47',.8)),away)
  const blasts = pool(moving, () => new THREE.Mesh(blastBall, new THREE.MeshBasicMaterial({ color: '#ffcf55', transparent: true, depthWrite: false })), away)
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
    if (e === 'shot' && cars[a?.id]) cars[a.id].kick = 1
    if (e === 'hurt' && cars[a.id]) {
      cars[a.id].hit = 1
      burst(9,a.s.x,a.s.y,330,.23,4,[COLOURS[b?.parts?.ammo] ?? '#ff8c28','#ffdf5e','#fffde3'],23)
    }
    if (e === 'wall') {
      trauma = Math.min(1, trauma + a / 900)
      burst(8, b, c, 170, 0.35, 5, ['#ffffff', '#e8d8c8'])
    }
    if (e === 'hit') burst(16, a, b, 230, 0.5, 7, ['#ffcf33', '#ffffff', '#ff7a1f'], 34)
    if (e === 'boost') trauma = Math.min(1, trauma + 0.12 * a)
    if (e === 'chain') burst(6 + b * 3, a.s.x, a.s.y, 170, 0.35, 6, ['#ffcf33', '#ffffff', '#e05cff'], 20)
    if (e === 'tyre') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.4)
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
      if (a.id === 0) trauma = Math.min(1, trauma + 0.7)
      burst(14, a.s.x, a.s.y, 210, 0.5, 9, ['#cbb6a6', '#8a7488', '#ffb45c'], 8)
    }
    if (e === 'rough') burst(6, a.s.x, a.s.y, 150, 0.35, 7, ['#a48fa2', '#6d6072'], 6)
    if (e === 'power') burst(16, a.s.x, a.s.y, 210, 0.55, 8, ['#ffcf33', '#ffffff', '#ff7a1f'], 34)
    if (e === 'crunch') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.35)
      burst(9, a.s.x, a.s.y, 230, 0.45, 6, ['#ffcf33', '#ffffff', '#8a8098'], 16)
    }
    if (e === 'lifted' || e === 'dropped') burst(12, a.s.x, a.s.y, 170, 0.5, 7, ['#c9ff9a', '#ffffff'], 12)
    if (e === 'struck' && a.id === 0) trauma = Math.min(1, trauma + 0.6)
    if (e === 'dent') burst(14, a, b, 230, 0.4, 7, ['#fff4ee', '#e23a28', PINK], 26)
    if (e === 'strip' && trackId === 'picnic') burst(32, a.s.x, a.s.y, 320, .8, 8, ['#ff247a', '#ffdf17', '#54ffdf'], 24)
    else if (e === 'strip') burst(8, a.s.x, a.s.y, 200, 0.35, 6, ['#ff7a1f', '#ffffff'], 10)
    if (e === 'land') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.25)
      burst(12, a.s.x, a.s.y, 190, 0.4, 9, ['#f1e6ea', '#ffffff'], 6)
    }
    if (e === 'ping') {
      const chips = { timber: ['#9d5735','#ffce89'], palm: ['#fff2c2','#e6ad61'], pinewood: ['#8be6ff','#ffffff'] }
      burst(7, a, b, 165, .3, 4, chips[trackId] ?? ['#ffb632','#ffffff'])
    }
    if (e === 'saved') burst(16, a.s.x, a.s.y, 280, 0.35, 7, [SHIELD, '#ffffff'], 20)
    if (e === 'crate') burst(10, b, c, 200, 0.45, 7, ['#d79a4a', '#fff4e6'])
    if (e === 'boom') burst(24, a, b, 260, 0.65, 15, ['#ffb01f', '#ff5a2a', '#fff1d0', '#5a5068'])
    if (e === 'pop') burst(12, a, b, 210, 0.4, 10, ['#ffb347', '#ff5a2a', '#fff1d0'])
    if (e === 'frozen') burst(12, a.s.x, a.s.y, 170, 0.5, 6, ['#dff8ff', '#8fe4ff', '#ffffff'], 18)
    if (e === 'jet' || e === 'slam') {
      if (a.id === 0) trauma = Math.min(1, trauma + (e === 'jet' ? 0.25 : 0.6))
      burst(e === 'jet' ? 16 : 26, a.s.x, a.s.y, e === 'jet' ? 220 : 420, 0.5, e === 'jet' ? 9 : 13, e === 'jet' ? ['#5fd0ff', '#ffffff', '#ff7a1f'] : ['#ffffff', '#e8dfe6', '#5fd0ff'], 8)
      if (e === 'slam') for (let i = 0; i < 26; i++) {
        const q = (i / 26) * Math.PI * 2
        puff(a.s.x + Math.cos(q) * 34, a.s.y + Math.sin(q) * 34, Math.cos(q) * 420, Math.sin(q) * 420, 0.36, 13, i % 3 ? '#ffffff' : '#5fd0ff', 10, 10)
      }
    }
    if (e === 'sling') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.35)
      burst(18, a.s.x, a.s.y, 260, 0.5, 9, ['#2fd0c8', '#ffffff', '#b6fff6'], 14)
    }
    if (e === 'bang') {
      burst(30, a, b, 380, 0.7, 16, ['#ff6a1a', '#ffcf33', '#ffffff', '#5a5068'], 14)
      trauma = Math.max(trauma, clamp(0.75 - Math.hypot(a - cam.x, b - cam.y) / 900, 0, 0.6))
    }
    if (e === 'big') burst(10, a.s.x, a.s.y, 200, 0.35, 9, ['#ff6a1a', '#ffcf33'], 30)
    if (e === 'crown') burst(22, a.s.x, a.s.y, 260, 0.6, 9, ['#ffcf33', '#ffffff', '#ff7a1f'], 40)
    if (e === 'armed') burst(14, a.s.x, a.s.y, 210, 0.45, 8, [COLOURS[b], '#ffffff'], 30)
    if (e === 'home') burst(16, a, b, 200, 0.6, 8, ['#ffcf33', '#ffffff'], 30)
    if (e === 'sunk') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.5)
      burst(26, a.s.x, a.s.y, 230, 0.7, 13, ['#9fdcf2', '#ffffff', '#4fa8cc'], 6)
    }
    if (e === 'nitro') {
      if (a.id === 0) trauma = Math.min(1, trauma + 0.45)
      burst(18, a.s.x, a.s.y, 260, 0.5, 9, ['#c98bff', '#ffffff', '#e05cff'], 14)
    }
    if (e === 'jolt') burst(10, a.s.x, a.s.y, 260, 0.25, 4, ['#c9a2ff', '#ffffff'], 24)
    if (e === 'alight') burst(10, a.s.x, a.s.y, 150, 0.45, 8, ['#ff7a1f', '#ffcf33'], 16)
    if (e === 'trap') burst(16, a, b, 220, 0.5, 8, d === 'oil' ? ['#1b1430', '#6d5bb0', PINK] : [PINK, '#ffffff', '#e23a28'], 26)
    if (e === 'ready') burst(7, a.s.x, a.s.y, 90, 0.35, 4, ['#ffcf33', '#ffffff'], 34)
    if (e === 'shove') for (let i = 0; i < 9; i++) {
      const q = c + (Math.random() - 0.5) * 1.3
      puff(a.s.x + Math.cos(q) * 30, a.s.y + Math.sin(q) * 30, Math.cos(q) * 260, Math.sin(q) * 260, 0.28, b ? 8 : 6, b ? '#ffffff' : '#e8dfe6', 12, 20)
    }
    if (e === 'block') burst(d ? 16 : 9, b, c, d ? 300 : 200, 0.28, 5, ['#ffcf33', '#ffffff'], 18)
    if (e === 'hurt' || e === 'out') burst(e === 'out' ? 16 : 9, a.s.x, a.s.y, 240, 0.4, 6, e === 'out' ? ['#ffffff', '#cfd4e6'] : [SHIELD, '#ffffff'])
  }

  /** The height the camera looks at: the car's own, and the lie of the land from there to where it looks. */
  function liftFor(x, y, cx, cy) {
    const q = hillsHere()
    return q ? q.height(x, y) + q.smooth(cx, cy) - q.smooth(x, y) : 0
  }
  /** Build the current track a little at a time: each step is short, and the last leaves it ready to draw. */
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
  let garage = null
  /** Clean track, camera on the car. Also moves to the current track if it has changed. */
  function reset(s) {
    for (const _ of prepare());
    layHills(hillsHere())
    lift = liftFor(s.x, s.y, s.x, s.y)
    ajar = 0
    markCount = 0
    markGeometry.setDrawRange(0, 0)
    lastMark = []
    for (const c of cars) {
      c.kick = c.hit = c.mud = 0
      c.flecks.visible = false
      c.lacquer.color.set(0xffffff)
    }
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
  function trail(s, x, y, h, id, dt, { feel = TUNING, height = 0, jet = false, using = false, slung = false } = {}) {
    if (jet && Math.random() < dt * 90 * tier.puffs) {
      const c = Math.cos(h), n = Math.sin(h), f = Math.random() < 0.5 ? 17 : -23, q = Math.random() < 0.5 ? 21 : -21
      puff(x + c * f - n * q, y + n * f + c * q, s.vx * 0.8, s.vy * 0.8, 0.28, 11, Math.random() < 0.6 ? '#5fd0ff' : '#ffffff', Math.max(4, height - 12), -160)
    }
    if (height > 0) return (lastMark[id] = null)
    const sp = Math.hypot(s.vx, s.vy), last = lastMark[id], c = Math.cos(h), n = Math.sin(h), rx = x - c * 17, ry = y - n * 17
    const marking = !s.grass && sp > 90 && (s.drift || s.slip > 0.22)
    if (marking && last) for (const o of [-14.5, 14.5]) layMark(last[0] - last[3] * o, last[1] + last[2] * o, -last[3] * 3.4, last[2] * 3.4, rx - n * o, ry + c * o, -n * 3.4, c * 3.4)
    lastMark[id] = marking ? [rx, ry, c, n] : null
    // As many puffs a second whatever the frame rate.
    if (Math.random() > dt * (feel === TUNING ? 60 : 100) * tier.puffs) return
    const o = Math.random() < 0.5 ? -14 : 14, a = rx - n * o, b = ry + c * o
    if (!spray && trackId === 'palm' && sp > 180) puff(a, b, -s.vx * .1, -s.vy * .1, .32, marking ? 10 : 5, cars[id].wetSand ? '#d6ffff' : '#ffe2aa', 5, 22)
    if (!spray && sp > 180 && (trackId === 'timber' || trackId === 'forest')) {
      puff(a, b, -s.vx * .09, -s.vy * .09, .42, marking ? 13 : 7, '#de9e5d', 5, 23)
      if (marking) puff(a, b, -s.vx * .19 + o * 6, -s.vy * .19, .23, 3, '#81512f', 6, 55)
    }
    if (marking && !spray && sp > 400 && Math.random() < .32) puff(a, b, -c * 140, -n * 140, .16, 3, '#ffb545', 5, 40)
    if (s.grass && sp > 80) puff(a, b, -s.vx * 0.15, -s.vy * 0.15, 0.5, 9, '#c89a62')
    else if (marking && feel === TUNING) puff(a, b, -s.vx * 0.08, -s.vy * 0.08, 0.6, 10, '#f1e6ea')
    else if (marking) {
      // In a race the smoke itself takes the colour of the boost, so it reads from the corner of an eye.
      const k = feel.stages.filter((q) => s.charge >= q).length
      puff(a, b, -s.vx * 0.08, -s.vy * 0.08, 0.5, k ? 11 : 8, SMOKE[k])
    }
    if (s.drift && s.charge > 0) {
      const k = feel.stages.filter((q) => s.charge >= q).length
      if (k) puff(a, b, -s.vx * 0.3 + (Math.random() - 0.5) * 160, -s.vy * 0.3 + (Math.random() - 0.5) * 160, 0.28, 5, SPARK[k], 6, 50)
    }
    // Spray, snow or sand off the back wheels.
    if (spray && sp > 200) for (const q of [-15, 15]) puff(rx - n * q, ry + c * q, -s.vx * 0.12 - n * q * 3.5, -s.vy * 0.12 + c * q * 3.5, 0.45, 7, spray, 5, 40)
    if (s.boost > 0) puff(rx - c * 14, ry - n * 14, -s.vx * 0.25, -s.vy * 0.25, 0.34, using ? 15 : 11, using ? (Math.random() < 0.6 ? '#c98bff' : '#ffffff') : slung ? '#2fd0c8' : SPARK[s.boostN], 9, 5)
  }

  function drawCar(k, car, x, y, h, world, dt, calm) {
    const { group, top, gun, front, ring, bumper, dress, ice } = cars[k], s = car.s, turn = car.turn ?? 0
    dress.wear(car)
    const damage = world?.guns ? clamp(1-car.health/healthOf(car),0,1) : 0
    const chips = cars[k].chips
    chips.visible = damage > .16
    if (chips.visible) chips.geometry.setDrawRange(0,36*Math.ceil(damage*12))
    ice.visible = car.cold > 0
    const model = cars[k], kick = model.kick || 0
    const reload = car.load > 0 && car.gun ? Math.sin(Math.PI * clamp(car.load/loadTime(car),0,1)) : 0
    dress.animate(calm ? 0 : kick, calm ? 0 : reload, car.charge ?? 0)
    model.lacquer.emissive.setRGB(1,.32,.06).multiplyScalar(calm ? 0 : (model.hit || 0)*.85)
    model.hit = Math.max(0,(model.hit || 0)-dt*7)
    model.kick = Math.max(0,kick-dt*6)
    const mine = car.gun?.kind === 'mines' || car.extra?.kind === 'mine'
    if (!mine && !calm && kick > 0)
      U.uMuzzle.value[k].set(x+Math.cos(s.aim)*32,y+Math.sin(s.aim)*32,kick*kick)
    group.position.set(x, 1.9 + (car.height ?? 0), y)
    group.visible = !away(group.position)
    gun.visible = world?.mode !== 'race' || Boolean(car.gun)
    group.rotation.y = -(h + turn)
    // Thrown, it goes once right over.
    group.rotation.x = car.thrown ? (1 - car.air / car.airFor) * Math.PI * 2 : 0
    // The body leans out of a turn, and squats under a boost.
    top.rotation.x = clamp(-s.yaw * 0.035, -0.13, 0.13)
    top.rotation.z = (s.boost > 0 ? 0.05 : 0) + (car.air > 0 && !car.thrown ? (car.air / car.airFor - 0.45) * 0.35 : 0)
    gun.rotation.y = mine ? 0 : -(s.aim - h)
    for (const w of front) w.rotation.y = -clamp(s.yaw * 0.16, -0.5, 0.5)
    ring.visible = world && !(car.spin > 0)
    if (ring.visible) {
      ring.position.set(x, 2, y)
      const set = world.mode === 'guns' ? rings : oneRing
      ring.geometry = car.safe > 0 ? set.safe : car.grace > 0 ? set.hit[car.shield] : set.rings[car.shield]
      if (set === oneRing && !car.shield && !(car.safe > 0)) ring.visible = false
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
    const shots = { blaster: [], scatter: [], rocket: [], bouncer: [], power: [], charge: [], boomerang: [] }, hue = (b, own) => ammoPaint[b.ammo] ?? own
    for (const b of world.shots) (shots[b.kind] ?? shots.blaster).push(b)
    const fly = (m, b) => {
      m.position.set(b.x, SHOT_Y, b.y)
      m.rotation.y = -Math.atan2(b.vy, b.vx)
      m.scale.setScalar(b.big ? 2.7 : 1)
    }
    let count = 0
    for (const b of world.shots) {
      if (count === streaks.instanceMatrix.count) break
      if (away(at3.set(b.x, SHOT_Y, b.y))) continue
      const scatter = b.kind === 'scatter', long = b.kind === 'long'
      const span = long ? 136 : scatter ? 26 : b.kind === 'burst' ? 38 : 59
      const age = Math.max(0, (b.life ?? .5) - b.t)
      const length = Math.min(span, age * Math.hypot(b.vx, b.vy))
      if (!(length > 1)) continue
      const r = scatter ? 2 : long ? 3 : b.kind === 'charge' ? 9 : 4
      matrix.makeRotationY(-Math.atan2(b.vy, b.vx)).scale(size3.set(length, r, r)).setPosition(at3)
      streaks.setMatrixAt(count, matrix)
      streaks.setColorAt(count++, tint.set(COLOURS[b.ammo] ?? COLOURS[b.kind] ?? '#ffe65a'))
    }
    streaks.count = count
    streaks.visible = count > 0
    if (count) streaks.instanceMatrix.needsUpdate = streaks.instanceColor.needsUpdate = true
    // A big one trails fire.
    if (dt > 0) for (const b of world.shots) if (b.big && Math.random() < dt * 110) puff(b.x, b.y, 0, 0, 0.45, 13, Math.random() < 0.5 ? '#ff6a1a' : '#ffcf33', SHOT_Y, 0)
    bolts(shots.blaster.length, (m, i) => {
      const b = shots.blaster[i]
      m.material = hue(b,b.kind === 'long' ? needle : boltPaint[b.by.id])
      fly(m,b)
      if (b.kind === 'long') m.scale.x *= 1.7
      if (b.kind === 'burst') m.scale.x *= .63
    })
    pellets(shots.scatter.length, (m, i) => {
      m.material = hue(shots.scatter[i], pelletPaint)
      fly(m, shots.scatter[i])
    })
    balls(shots.bouncer.length, (m, i) => {
      m.material = hue(shots.bouncer[i], ballPaint)
      fly(m, shots.bouncer[i])
    })
    rockets(shots.rocket.length, (m, i) => {
      const b = shots.rocket[i]
      fly(m, b)
      if (dt > 0 && Math.random() < dt * 50) puff(b.x - Math.cos(b.a) * 24, b.y - Math.sin(b.a) * 24, 0, 0, 0.45, 8, Math.random() < 0.4 ? COLOURS[b.ammo] ?? '#ffb01f' : '#f1e6ea', SHOT_Y)
    })
    mines(world.mines.length, (m, i) => {
      const q = world.mines[i], f = Math.min(1, q.age / FIGHT.mine.flight)
      m.position.set(lerp(q.fx, q.x, f), 2 + Math.sin(f * Math.PI) * 45, lerp(q.fy, q.y, f))
      m.scale.setScalar((q.age > FIGHT.mine.arm && q.age % 0.6 < 0.3 ? 1.12 : 1) * (q.big ? 1.7 : 1))
    })
    const full = world.crates.filter((c) => !(c.down > 0))
    crates(full.length, (m, i) => {
      m.position.set(full[i].x, 2 + Math.sin(world.t * 2.4 + i) * 2 + 2, full[i].y)
      m.rotation.y = 0.35 + Math.sin(world.t * 1.2 + i) * 0.15
    })
    const alight = world.hazards.filter((z) => z.kind === 'fire')
    fires(alight.length, (m, i) => {
      const z = alight[i], f = Math.min(1, z.age * 8, (z.life - z.age) * 2.5)
      m.position.set(z.x, 2, z.y)
      m.rotation.y = i * 2.1
      m.scale.set(f, f * (0.85 + 0.25 * Math.sin(world.t * 17 + i * 2)), f)
    })
    const hot = world.cars.flatMap((c, i) => (c.burn > 0 && !(c.spin > 0) ? [-27, -13].map((f) => [cars[i].group.position, c.s.h, f]) : []))
    burning(hot.length, (m, i) => {
      const [p, h, f] = hot[i], k = 0.9 + 0.22 * Math.sin(world.t * 19 + i * 2.4)
      m.position.set(p.x + Math.cos(h) * f, p.y + 10, p.z + Math.sin(h) * f)
      m.rotation.y = i * 1.7 + world.t * 3
      m.scale.set(0.95, k, 0.95)
    })
    const lie = world.lying ?? []
    armoury(lie.length, (g, i) => {
      const q = lie[i], { disc, ground } = g.userData, up = !(q.wait > 0)
      g.position.set(q.x, 0, q.y)
      disc.visible = up
      if (up) disc.material = discOf(q.kind)
      disc.position.y = 50 + Math.sin(clock * 2.6 + i) * 5
      ground.material.color.set(up ? COLOURS[q.kind] : '#ffffff')
      ground.material.opacity = up ? 0.95 : 0.22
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
    // What the speed parts burn: two flames behind a car, and under one the jets have lifted, four.
    const burns = (f) => world.cars.flatMap((c, i) => (c.parts && f(c) ? [[c, cars[i].group]] : [])), lick = (i) => 0.86 + 0.26 * Math.abs(Math.sin(clock * 31 + i * 1.9))
    const behind = (list) => (m, i) => {
      const [c, g] = list[i >> 1], h = c.s.h, side = i % 2 ? 9 : -9
      m.position.set(g.position.x - Math.cos(h) * 31 - Math.sin(h) * side, g.position.y + 12, g.position.z - Math.sin(h) * 31 + Math.cos(h) * side)
      m.rotation.y = -h
      m.scale.set(1.5 * lick(i), 1.1, 1.1)
    }
    const nitro = burns((c) => c.using), slung = burns((c) => c.slung > 0 && c.s.boost > 0), jets = burns((c) => c.jet)
    purple(nitro.length * 2, behind(nitro))
    teal(slung.length * 2, behind(slung))
    blue(jets.length * 4, (m, i) => {
      const [c, g] = jets[i >> 2], h = c.s.h, f = i & 1 ? 17 : -23, side = i & 2 ? 21 : -21
      m.position.set(g.position.x + Math.cos(h) * f - Math.sin(h) * side, g.position.y + 6, g.position.z + Math.sin(h) * f + Math.cos(h) * side)
      m.rotation.set(0, -h, Math.PI / 2)
      m.scale.set(0.75 * lick(i), 0.8, 0.8)
    })
    if (dt > 0) for (const car of world.cars) {
      const { x, y } = car.s, hop = () => (Math.random() - 0.5) * 34
      if (car.burn > 0 && Math.random() < dt * 60 * tier.puffs) puff(x + hop(), y + hop(), car.s.vx * 0.2, car.s.vy * 0.2, 0.4, 8, Math.random() < 0.5 ? '#ff7a1f' : '#ffcf33', 20, 70)
      if (car.cold > 0 && Math.random() < dt * 30 * tier.puffs) puff(x + hop(), y + hop(), 0, 0, 0.5, 5, Math.random() < 0.5 ? '#dff8ff' : '#8fe4ff', 16, 20)
      if (car.jolt > 0 && Math.random() < dt * 45 * tier.puffs) puff(x + hop(), y + hop(), hop() * 6, hop() * 6, 0.18, 4, Math.random() < 0.5 ? '#c9a2ff' : '#ffffff', 26, 0)
    }
    const lying = world.pickups.filter((c) => !(c.down > 0))
    shieldsUp(lying.length, (g, i) => {
      g.position.set(lying[i].x, 2.6, lying[i].y)
      g.userData.board.position.set(0, 34 + Math.sin(world.t * 3 + i) * 3, 0)
    })
    for (const { s, rush, tow, wake = 0, sling = 0 } of world.cars) {
      const push = Math.max(rush, tow, wake, sling * 1.6, world.race && s.boost > 0 ? 1 : 0)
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
    rangs(shots.boomerang.length, (m, i) => {
      const b = shots.boomerang[i]
      m.position.set(b.x, SHOT_Y + 4, b.y)
      m.rotation.y = world.t * 22
      m.scale.setScalar(b.big ? 1.9 : 1)
      if (dt > 0 && Math.random() < dt * 50) puff(b.x, b.y, 0, 0, .24, 5, COLOURS[b.ammo] ?? COLOURS.boomerang, SHOT_Y, 0)
    })
    const big = [...shots.power, ...shots.charge]
    powers(big.length, (m, i) => {
      const b = big[i]
      fly(m, b)
      m.children[1].material.color.set(COLOURS[b.ammo] ?? (b.kind === 'charge' ? '#ce69ff' : '#ffc21f'))
      m.scale.setScalar((b.size ?? 14) / (b.big ? 10 : 14))
      if (dt > 0 && Math.random() < dt * 90) puff(b.x, b.y, 0, 0, 0.35, 9, Math.random() < 0.5 ? COLOURS[b.ammo] ?? '#ffc21f' : '#fff3c0', SHOT_Y, 0)
    })
    drawTools(world, dt)
    const strikes = world.storm?.strikes ?? []
    warnings(strikes.length, (g, i) => {
      const q = strikes[i], f = clamp(1 - q.t / WEATHER.bolt.warn, 0, 1)
      g.position.set(q.x, 4.8, q.y)
      g.userData.fill.scale.setScalar(Math.max(0.05, f))
      g.userData.closing.scale.setScalar(2.4 - 1.4 * f)
    })
    for (const perk in signs) {
      const mine = world.race && !world.guns ? [] : targets.filter((q) => q.perk === perk)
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
    shockwaves(world.blasts.length,(m,i) => {
      const b = world.blasts[i], phase = Math.sqrt(clamp(1-b.t/b.m,0,1))
      m.position.set(b.x,9,b.y)
      m.scale.setScalar(b.r*phase)
      m.material.opacity = .86*(1-phase)
    })
    blasts(world.blasts.length, (m, i) => {
      const b = world.blasts[i], f = 1 - b.t / b.m
      m.position.set(b.x, 10, b.y)
      m.scale.setScalar(b.r * (0.35 + 0.65 * Math.sqrt(f)))
      m.material.opacity = 0.7 * (1 - f)
    })
  }

  function drawTools(world, dt) {
    world.cars.forEach((car) => {
      const c = charges[car.id], on = car.charge > 0
      c.g.visible = on
      if (!on) return
      const s = car.s, long = TOOLS.duel.speed * TOOLS.duel.life - 34, locked = car.lock, blink = locked && (car.charge * 14) % 1 < 0.5
      c.g.position.set(cars[car.id].group.position.x, SHOT_Y, cars[car.id].group.position.z)
      c.g.rotation.y = -s.aim
      c.all.scale.x = long
      c.full.scale.x = c.core.scale.x = Math.max(1, long * Math.min(1, car.charge))
      // White and fat for the last quarter second: now.
      c.full.scale.z = locked ? 1 : .56
      c.core.scale.z = blink ? 1.6 : locked ? 1 : .55
      c.ball.scale.setScalar(4 + car.charge * 7)
      c.halo.scale.setScalar(6 + car.charge * 12)
    })
    for (const c of charges.slice(world.cars.length)) c.g.visible = false

    const set = world.mode === 'traps' || world.guns ? world.traps.filter((q) => !(q.down > 0)) : [], of = (k) => set.filter((q) => q.kind === k)
    for (const [show, list] of [[stacks, of('tyres')], [barrels, of('oil')]]) show(list.length, (m, i) => {
      m.position.set(list[i].x, 0, list[i].y)
      m.scale.setScalar(1.05)
    })
    symbols(set.length, (m, i) => {
      const q = set[i]
      m.material = cards[q.kind]
      m.position.set(q.x, (q.kind === 'tyres' ? 104 : 92) + Math.sin(world.t * 3 + i) * 3, q.y)
    })
    const lying = (k) => world.hazards.filter((z) => z.kind === k && z.age >= 0), T = TOOLS.traps, loose = lying('tyre'), pools = lying('oil')
    tyres(loose.length, (m, i) => {
      const z = loose[i], f = Math.min(1, z.age / 0.45), out = Math.min(1, (z.life - z.age) * 3)
      m.position.set(lerp(z.fx, z.x, f), 9 + Math.sin(f * Math.PI) * 60, lerp(z.fy, z.y, f))
      m.rotation.set(f * TAU, i, 0)
      m.scale.setScalar(1.15 * out)
    })
    // Health shows over whoever has lost some (your own is drawn with the ring, see gunmarks.js), and a car near the end of its health smokes.
    health.forEach(({ g, left, low }, i) => {
      const car = world.cars[i]
      const hurt = Boolean(world.guns && car && car.health < healthOf(car) && !(car.spin > 0))
      g.visible = hurt && i > 0
      if (!hurt) return
      const { x, y, z } = cars[i].group.position, weak = car.health <= GUNS.smoking
      g.position.set(x, y + 40, z - 22)
      left.visible = !weak
      low.visible = weak
      left.scale.x = low.scale.x = Math.max(0.03, car.health / healthOf(car))
      if (weak && dt > 0 && Math.random() < dt * 26 * tier.puffs) puff(x, z, -car.s.vx * 0.05, -car.s.vy * 0.05, 0.7, 9, Math.random() < 0.6 ? '#4a4452' : '#77707f', 20, 60)
    })
    oils(pools.length, (m, i) => {
      const z = pools[i], f = Math.min(1, z.age / 0.45, (z.life - z.age) * 2)
      m.position.set(z.x, 3.9, z.y)
      m.rotation.y = -z.h
      m.scale.set(T.oil[0] * f, 1, T.oil[1] * f)
    })
    bombs(world.bombs.length, (m, i) => {
      const b = world.bombs[i], f = b.age / TOOLS.lob.flight
      m.position.set(lerp(b.fx, b.x, f), 14 + Math.sin(f * Math.PI) * 150, lerp(b.fy, b.y, f))
      m.rotation.set(f * 5, 0, f * 3)
    })
    landings(world.bombs.length, (g, i) => {
      const b = world.bombs[i]
      g.position.set(b.x, 4.6, b.y)
      g.scale.setScalar(1)
      g.userData.fill.scale.setScalar(Math.max(0.05, b.age / TOOLS.lob.flight))
    })
    const flash = world.race?.strips ?? []
    strips(flash.length, (m, i) => {
      m.position.set(flash[i].x, 4.2, flash[i].y)
      m.rotation.y = -flash[i].h
    })
    const spot = world.cars[0].spot
    aimRing.visible = Boolean(spot)
    if (spot) {
      aimRing.position.set(spot.x, 4.6, spot.y)
      aimRing.scale.setScalar(1)
    }

    ajar += ((world.gate > 0 ? 1 : 0) - ajar) * Math.min(1, dt * 9)
    const { cut } = course()
    gates.forEach(({ g, bar }, i) => {
      g.visible = Boolean(cut) && (world.guns || !world.race)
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
    cam.z += (1 - C.zoomOut * clamp(sp / 700, 0, 1.25) * (calm ? 0.5 : 1) - cam.z) * K * 0.6
    if (hold) Object.assign(cam, hold)
    lift = hold ? (hillsHere()?.height(cam.x, cam.y) ?? 0) : lerp(lift, liftFor(x, y, cam.x, cam.y), dt > 0 ? 1 - Math.exp(-10 * dt) : 0)
    trauma = Math.max(0, trauma - dt * 2.2)
    spray = sprayOf(world?.storm)
    const m = calm || !(dt > 0) ? 0 : trauma * trauma * 14, ox = (Math.random() - 0.5) * m, oy = (Math.random() - 0.5) * m

    for (const light of U.uMuzzle.value) light.z = 0
    for (const c of cars) c.group.visible = c.ring.visible = c.bumper.visible = false
    list.forEach((car, i) => {
      const [cx, cy, ch] = pose(car.s)
      const model = cars[car.id]
      model.wetSand = car.inCrossing
      model.brakeLights.visible = Boolean(car.braking)
      if (world?.storm?.kind === 'mud' && world.storm.amt > .1 && !(car.air > 0)) {
        model.mud = Math.min(.52, model.mud + dt * world.storm.amt * Math.hypot(car.s.vx, car.s.vy) * .000055)
        const count = Math.floor(model.mud * 60)
        model.flecks.visible = count > 0
        model.flecks.geometry.setDrawRange(0, count * 60)
        model.lacquer.color.setRGB(1 - model.mud * .32, 1 - model.mud, 1 - model.mud * 1.3)
      }
      drawCar(car.id, car, cx, cy, ch, world, dt, calm)
      if (dt > 0) trail(car.s, cx, cy, ch, i, dt, world?.race ? { feel: KART.feel, height: car.height, jet: car.jet, using: car.using, slung: car.slung > 0 } : {})
    })
    // The charge line or the landing ring says it better, when there is one.
    const me = world?.cars[0]
    aimLine.visible = Boolean(s.aiming) && !(world?.race && me.gun?.kind === 'mines') && (!world?.race || Boolean(me.gun)) && !(me && (me.spin > 0 || me.charge > 0 || me.spot))
    aimLine.position.set(x, 0, y)
    aimLine.rotation.y = -s.aim
    const crossing = world?.race?.crossing
    place.animate?.(cam, world?.cars[0], clock, calm)
    place.crossing?.(crossing, cam, puff, dt)
    if (crossing && crossing.kind !== 'train') {
      U.uCrossing.value.set(crossing.k, crossing.reach, crossing.kind === 'tide' ? tideEdge(crossing) : -300, crossing.age)
    } else U.uCrossing.value.set(0, 0, 0, 0)
    if (world) drawWorld(world, dt)
    else streaks.visible = false
    events(world, dt, { puff })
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
    draw,
    event,
    reset,
    prepare,
    /**
     * The garage between races, over the whole canvas: see carparts.js. show: { parts, drop } to change what is on the car. True as a part lands.
     */
    garage(w, h, dt, { quality: name = 'high', calm = false, show = null, preview = false } = {}) {
      garage ??= createGarage()
      const q = QUALITY[name] ?? QUALITY.high
      if (space[0] !== w || space[1] !== h || tier) {
        // The race sets its own size and shadows again when it is next drawn.
        renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1) * q.pixels)
        renderer.setSize(w, h, false)
        space = [w, h]
        tier = null
      }
      garage.sun.castShadow = q.shadow > 0
      if (show) garage.show(show.parts, show.drop)
      const landed = garage.step(dt, w / h, calm)
      // Put the turntable to the right of the weapon card. Restore the
      // centred camera for the shop, which shares this garage.
      if (preview) garage.camera.setViewOffset(w,h,-w*.185,h*.105,w,h)
      else if (garage.camera.view?.enabled) garage.camera.clearViewOffset()
      // Indoors: flat ground and no weather, whatever the track has.
      const was = Object.fromEntries(INDOORS.map((k) => [k, U[k].value]))
      for (const k of INDOORS) U[k].value = 0
      renderer.setViewport(0, 0, w, h)
      renderer.setScissor(0, 0, w, h)
      renderer.render(garage.scene, garage.camera)
      for (const k of INDOORS) U[k].value = was[k]
      return landed
    },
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
    towards(px, py) {
      const p = cars[0].group.position, dx = px - p.x, dy = (py - p.z) * Math.sin(PITCH), d = Math.hypot(dx, dy) || 1
      ray.set(px, (hillsHere()?.height(px, py) ?? 0) + 30, py).project(camera)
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
