import { dressCourse, reserved } from './places.js'
import { coastalOutline, palmIsland } from './island.js'
import { ocean, beachProps } from './beach.js'
import { buildCrossing } from './crossingview.js'
import { CROSSINGS } from './crossings.js'
import { MOMENTS, lanes } from './moments.js'
// A track as a 3D place: road, kerbs, rails, and the trees, stands, tents and crowds around it. All of
// it stands still, so it is baked into a few big pieces per square of land, and only the squares on
// screen are drawn.
import { H, HALF, LIMIT, N, TRACKS, near as near0, W, at, dirAt, ponds, targets, trackId, wrap } from './sim.js'
import { CUT_HALF, course, inCut } from './course.js'
import { WAY, inWays, waySide } from './ways.js'
import { RAMP, rampAt } from './race.js'
import { landmark, trimmings } from './landmarks.js'
import { MAPS } from './tracks.js'
import { HILLS, PAD, hillsHere } from './hills.js'
import { arenaHere, room as roomIn } from './arenas.js'
import { arenaCrowd, arenaGround, crownSpot } from './arenascene.js'
import { SCENERY, THREE, box, painted, pick, rampSolid, reseed, rnd, solid, toGeometry } from './models.js'

const TAU = Math.PI * 2
const PALETTES = {
  picnic: { grass: '#78b547', grass2: '#acd957', road: '#806e90', runoff: '#d9b051', rail: '#f4dfcc' },
  palm: { grass: '#f6ce85', grass2: '#ffe2a1', road: '#e6ac65', runoff: '#f4c77f', kerb: null, busy: .55, density: .00007, huts: ['#ff9390', '#5bdacd', '#ffe594'] },
  timber: { grass: '#91622e', grass2: '#c38839', road: '#ce793c', trees: ['oak', 'pine', 'pine'], rail: '#774027' },
  driftwood: { grass: '#477873', grass2: '#649578', sky: '#99bbef', road: '#515774', runoff: '#95847d', trees: ['pine'], huts: null, kerb: ['#45d4bd', '#fff6dc'] },
  pinewood: { huts: ['#914a33', '#a56437'], grass: '#b7ccdf', grass2: '#e2eff8', road: '#8292ae', sky: '#b7cdff', rail: '#315680', runoff: '#94aabf' },
  lantern: { grass: '#35435b', grass2: '#505475', sky: '#8983ef', road: '#48436c', rail: '#c13d32', kerb: ['#fa4e36', '#ffd48a'] }
}
const SQUARE = 1000
/** The first point of road the start line covers: just ahead of the front car, whose nose reaches it as a lap is counted. */
const LINE = 23
/** How far the camera leans from straight down shows how much ground a tall thing hides behind it. */
export const PITCH = (52 * Math.PI) / 180
const HIDES = 1 / Math.tan(PITCH)

/** Each track's setting. fill lights the shade: its sky colour is what makes shadows purple. */
const SETTINGS = {
  circuit: { meadow: { flowers: 2.6e-5, grass: 1.1e-3 }, grass: '#6b9440', grass2: '#83a548', road: '#776a86', edge: '#e9e2dc', kerb: ['#e8604c', '#f4e6d4'], runoff: '#c5733f', rail: '#2f6fae', sky: '#a9a4f4', bounce: '#8a5a8e', sun: '#ffd3a0', power: 3.2, fill: 1.7, from: [-0.62, 0.78, 0.38], trees: ['pine', 'oak', 'oak'], density: 6e-5, vans: 0.55, van: ['#e4574a', '#3f8fd0', '#f2b33d', '#5aa872', '#6b5a9a', '#f3ede2'], tent: ['#e4574a', '#3f8fd0', '#f2b33d'], roof: '#d2584a', busy: 1 },
  forest: { meadow: { flowers: 0.9e-5, grass: 0.9e-3 }, grass: '#3f7a3f', grass2: '#4f8c42', road: '#c0703c', edge: '#8a4a28', kerb: null, runoff: '#a35c30', rail: '#6b3f2a', sky: '#9a9cf0', bounce: '#6b4a82', sun: '#ffc78c', power: 3.3, fill: 1.6, from: [0.7, 0.66, 0.35], trees: ['pine'], density: 1.2e-4, vans: 1, van: ['#7a4a3a', '#f3ede2', '#3f7a5a'], tent: ['#3f7a5a'], roof: '#3f7a5a', busy: 0.25 },
  seaside: { meadow: { flowers: 1.5e-5, grass: 0.8e-3 }, grass: '#7fae4a', grass2: '#93bd54', road: '#7d7089', edge: '#f3ece2', kerb: ['#35b3a6', '#f7efe2'], runoff: '#eebd74', rail: '#f2ede4', sky: '#b4b6f6', bounce: '#9a6a90', sun: '#ffdfb2', power: 3.2, fill: 1.7, from: [-0.5, 0.92, 0.3], trees: ['palm'], density: 2.8e-5, vans: 0.3, van: ['#5bb5c0', '#f2b33d', '#f3ede2'], tent: ['#35b3a6', '#f4efe4', '#ef6f5a'], huts: ['#ef8d5a', '#5bb5c0', '#f2c063', '#e98a94'], roof: '#35b3a6', busy: 1, sea: true },
  dusk: { meadow: { flowers: 1.6e-5, grass: 0.9e-3 }, grass: '#557f4a', grass2: '#66904e', road: '#685f8c', edge: '#e6d9ea', kerb: ['#f0a13c', '#f4e6d4'], runoff: '#a9573f', rail: '#d8d3e2', sky: '#9c9cf0', bounce: '#6b4a92', sun: '#ffa566', power: 4.1, fill: 1.9, from: [-0.82, 0.46, -0.2], trees: ['pine', 'oak'], density: 6e-5, vans: 0.55, van: ['#e4574a', '#3f8fd0', '#f2b33d', '#f3ede2'], tent: ['#e4574a', '#f2b33d'], roof: '#6b5a9a', busy: 1 }
}
const SETTING_OF = { short: 'dusk', lakeside: 'circuit', forest: 'forest', grand: 'seaside', switchback: 'circuit' }
/** Made-up sponsors: name, board, ink. */
const SPONSORS = [['ROVERLO', '#d9483b', '#ffffff'], ['PEAK OIL', '#f4e9d6', '#2d4f8e'], ['TURNIP', '#3d8f63', '#ffffff'], ['ZIPLINE', '#f2b33d', '#3a2350'], ['MOSSGRIP', '#35406b', '#ffd98a']]
const SHIRTS = ['#e4574a', '#f2b33d', '#3f8fd0', '#f3ede2', '#5aa872', '#8d5bb8', '#ef8d5a', '#34405e']
const HEADS = ['#f0c19a', '#c98a62', '#8a5a40', '#f3ede2', '#e4574a', '#2f2a44']

function texture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
const speckled = (base, dark, light, n) =>
  texture(512, 512, (g, s) => {
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    // Fine aggregate and occasional clusters in the paving.
    for (let j = 0; j < 64; j++) {
      g.globalAlpha = 0.055
      g.fillStyle = j % 2 ? dark : light
      g.fillRect((j * 127) % 461, (j * 79) % 491, 14 + j % 34, 2 + j % 9)
    }
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.1 + rnd() * 0.25
      g.fillStyle = rnd() < 0.5 ? dark : light
      const r = rnd() * 1.8 + 0.4
      g.fillRect(rnd() * s, rnd() * s, r, r)
    }
  })
const grassy = (C) =>
  texture(1024, 1024, (g, s) => {
    g.fillStyle = C.grass
    g.fillRect(0, 0, s, s)
    // Each blotch is drawn again over the edges it crosses, so the repeats meet.
    const wrapped = (x, y, f) => {
      for (const dx of [-s, 0, s])
        for (const dy of [-s, 0, s]) {
          g.save()
          g.translate(x + dx, y + dy)
          f()
          g.restore()
        }
    }
    for (let i = 0; i < 110; i++) {
      g.globalAlpha = 0.1
      g.fillStyle = rnd() < 0.55 ? C.grass2 : trackId === 'palm' ? '#cd944b' : '#23502c'
      const a = 30 + rnd() * 120, b = 20 + rnd() * 60, turn = rnd() * 3
      wrapped(rnd() * s, rnd() * s, () => {
        g.beginPath()
        g.ellipse(0, 0, a, b, turn, 0, TAU)
        g.fill()
      })
    }
    g.globalAlpha = 0.35
    g.lineWidth = 2
    for (let i = 0; i < 800; i++) {
      g.strokeStyle = rnd() < 0.5 ? '#2c5b2c' : C.grass2
      const x = 8 + rnd() * (s - 16), y = 8 + rnd() * (s - 16)
      g.beginPath()
      g.moveTo(x - 4, y - 5)
      g.lineTo(x, y)
      g.lineTo(x + 4, y - 6)
      g.stroke()
    }
  })

/** Distance from the middle of the road, looked up from a grid so thousands of trees can ask. */
function distanceGrid(margin, ways) {
  const cell = 20, reach = 460, nx = Math.ceil((W + margin * 2) / cell), nz = Math.ceil((H + margin * 2) / cell), d = new Float32Array(nx * nz).fill(reach)
  // A way counts as road that is as much nearer as it is narrower.
  const road = [...Array.from({ length: Math.ceil(N / 2) }, (_, i) => [...at(i * 2), 0]), ...ways.flatMap((w) => w.pts.filter((_, i) => i % 2 === 0).map(([x, z]) => [x, z, LIMIT - WAY.half - WAY.verge]))]
  for (const [x, z, less] of road) {
    const cx = (x + margin) / cell, cz = (z + margin) / cell, r = reach / cell
    for (let b = Math.max(0, Math.floor(cz - r)); b < Math.min(nz, cz + r); b++)
      for (let a = Math.max(0, Math.floor(cx - r)); a < Math.min(nx, cx + r); a++) {
        const q = Math.hypot(a + 0.5 - cx, b + 0.5 - cz) * cell + less
        if (q < d[b * nx + a]) d[b * nx + a] = q
      }
  }
  return (x, z) => {
    const a = Math.floor((x + margin) / cell), b = Math.floor((z + margin) / cell)
    return a < 0 || b < 0 || a >= nx || b >= nz ? reach : d[b * nx + a]
  }
}

/** Build the current track, resting now and then so whoever asked can get on with something else. Returns { scene, sun, from, dispose }. */
export function* layScene() {
  const moment = MOMENTS[trackId]
  const C = { ...SETTINGS[TRACKS[trackId].setting ?? SETTING_OF[trackId]], ...PALETTES[trackId] }, scene = new THREE.Scene(), rubbish = []
  const keep = (x) => (rubbish.push(x), x)
  reseed(11)
  scene.background = new THREE.Color(C.grass)
  const hemi = new THREE.HemisphereLight(C.sky, C.bounce, C.fill)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(C.sun, C.power)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 1.5
  Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, near: 100, far: 3600 })
  scene.add(sun, sun.target)

  yield
  // --- Baking: solids and flat strips gather by square and by material ---
  const heaps = new Map()
  const heap = (x, z, kind) => {
    const key = `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)},${kind}`
    if (!heaps.has(key)) heaps.set(key, { kind, position: [], normal: [], color: [], uv: [] })
    return heaps.get(key)
  }
  const put = (model, x, y, z, turn = 0, s = 1, sy = s, kind = 'solid') => {
    const h = heap(x, z, kind), c = Math.cos(turn), n = Math.sin(turn), { position: p, normal: m, color: k } = model
    for (let i = 0; i < p.length; i += 3) {
      h.position.push(x + (p[i] * c + p[i + 2] * n) * s, y + p[i + 1] * sy, z + (p[i + 2] * c - p[i] * n) * s)
      h.normal.push(m[i] * c + m[i + 2] * n, m[i + 1], m[i + 2] * c - m[i] * n)
      h.color.push(k[i], k[i + 1], k[i + 2])
    }
  }
  const side = (k, o) => {
    const p = at(k), h = dirAt(k)
    return [p[0] - Math.sin(h) * o, p[1] + Math.cos(h) * o]
  }
  const grounds = []
  const TRACK = { n: N, side, dir: dirAt }
  const paint = new THREE.Color()
  const near2 = ([x, z]) => near0(x, z)[1]
  /** A strip along the whole road from offset a to b (b further right), at heights ya and yb. */
  const strip = (kind, a, b, ya, yb, { colour = () => '#ffffff', sway = 0, skip = null, on = TRACK, row = 0 } = {}) => {
    const upright = a === b
    // Wide strips in narrow ones, to lie on the land.
    if (hills && b - a > 100) {
      for (let i = 0; i < 7; i++) strip(kind, a + ((b - a) * i) / 7, a + ((b - a) * (i + 1)) / 7, ya, yb, { colour, skip, on, row })
      return
    }
    const point = (k, o, y, outer) => {
      const w = sway && outer ? Math.sin(((k % N) * TAU * 30) / N) * sway + Math.sin(((k % N) * TAU * 97) / N) * sway * 0.5 : 0
      const [x, z] = on.side(k, o + Math.sign(o) * w)
      return [x, y, z, (k * 10.6) / 160, o / 160 + row * 100]
    }
    for (let i = 0; i < on.n; i++) {
      if (skip?.(i)) continue
      const q = [point(i, a, ya, true), point(i, b, yb, true), point(i + 1, a, ya, true), point(i + 1, b, yb, true)]
      const h = heap(q[0][0], q[0][2], kind), dir = on.dir(i), facing = upright ? [-Math.sin(dir), 0, Math.cos(dir)] : [0, 1, 0]
      paint.set(colour(i))
      const order = [0, 1, 2, 1, 3, 2]
      const tri = (list, f) => {
        for (const j of list) {
          h.position.push(q[j][0], q[j][1], q[j][2])
          h.uv.push(q[j][3], q[j][4])
          h.normal.push(...f)
          h.color.push(paint.r, paint.g, paint.b)
        }
      }
      if (upright) {
        // Both faces: a rail is seen from either side of the track.
        tri([0, 2, 1, 1, 2, 3], facing)
        tri([0, 1, 2, 1, 3, 2], [-facing[0], 0, -facing[2]])
      } else tri(order, facing)
    }
  }

  yield
  // --- The road and its edges ---
  const arena = arenaHere()
  const { cut, traps, ways = [] } = course(), hills = hillsHere(), steep = hills ? hills.steep : () => 0, lie = hills ? hills.height : () => 0
  const beach = trackId === 'palm' && palmIsland(ways)
  const cliffs = trackId === 'driftwood' && coastalOutline(trackId, ways)
  const crossing = CROSSINGS[trackId]
  const washed = i => reserved(trackId, ...at(i), 0) || !beach && crossing && crossing.kind !== 'train' && Math.abs(i - crossing.k) <= crossing.reach
  const railway = crossing?.kind === 'train' ? [...at(crossing.k), dirAt(crossing.k)] : null
  const onRailway = (x, z, r) => {
    if (!railway) return false
    const [a, b, h] = railway, dx = x - a, dz = z - b
    return Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) < 42 + r &&
      Math.abs(dz * Math.cos(h) - dx * Math.sin(h)) < 360 + r
  }
  // How many points of road the start line is long: about 42.
  const long = Math.max(2, Math.round(42 / Math.hypot(at(LINE)[0] - at(LINE + 1)[0], at(LINE)[1] - at(LINE + 1)[1])))
  const R = HALF, bend = (i, w = 18) => wrap(dirAt(i + w) - dirAt(i - w))
  if (arena) yield* arenaGround(arena, { heap, put, C })
  else {
  // Only what shows either side of the road.
  strip('runoff', -R - 48, -R + 22, 0.8, 0.8, { sway: 10 })
  strip('runoff', R - 22, R + 48, 0.8, 0.8, { sway: 10 })
  yield
  strip('road', -R, R, 1.8, 1.8)
  if (moment && !beach) {
    const { k, span, colour } = moment
    // Paint on the same cross-sections as the road, including on steep ground.
    const band = (a, b, start, end, tint, y = 2.65) =>
      strip('inlay', a, b, y, y, { skip: i => i < start || i >= end, colour: tint })
    for (const sign of [-1, 1]) {
      const o = sign * (R - 12)
      band(o - 4, o + 4, k - span, k + span, i => i % 8 < 6 ? colour : '#fff3dc')
    }
    for (const [delta, off, length, width] of lanes(trackId)) {
      const lo = off - width, hi = off + width, start = k + delta - length, end = k + delta + length
      if (trackId === 'timber') {
        const bridge = CROSSINGS.timber, board = i => ['#985737', '#bf7743', '#ca8957', '#c88449'][i % 4]
        band(-180, lo, k-14, k+14, board, 4)
        band(hi, 180, k-14, k+14, board, 4)
        band(lo, hi, start, k - bridge.reach, board)
        band(lo, hi, k + bridge.reach, end, board)
      } else {
        band(lo, hi, start, end, () => trackId === 'pinewood' ? '#80bddb' : colour)
      }
      for (const o of [lo, hi]) band(o - 2, o + 2, start, end, () => '#fff3d7', 2.95)
    }
  }
  // The start line, a picture on the very triangles of the road under it: anything else has the road coming through wherever it bends with the land.
  strip('line', -R, R, 2.9, 2.9, { skip: (i) => i < LINE || i >= LINE + long })
  if (!beach) for (const s of [-1, 1]) {
    yield
    const flat = (a, b, ...rest) => strip('solid', Math.min(s * a, s * b), Math.max(s * a, s * b), ...rest)
    // No edge where a way turns off.
    const fork = (i) => reserved(trackId, ...side(i,s*R), 0) || ways.length > 0 && inWays(ways, ...side(i, s * R), -WAY.verge - 4)
    flat(R - 9, R - 3, 2.6, 2.6, { colour: () => C.edge, skip: fork })
    if (C.kerb) flat(R - 2, R + 13, 3.4, 3.4, { colour: (i) => C.kerb[Math.floor(i / 3) % 2], skip: fork })
    const o = s * (LIMIT + 6), top = C.rail === '#f2ede4' ? 20 : 26
    // The rail breaks where the shortcut's gates hang.
    const skip = (i) => reserved(trackId, ...side(i,o), 0) || onRailway(...side(i, o), 6) || inCut(cut, ...side(i, o), -4) || inWays(ways, ...side(i, o), 6)
    for (const [y0, y1] of top === 20 ? [[0, 20]] : [[9, 15], [19, top]]) {
      strip('solid', o - 2.5, o - 2.5, y0, y1, { colour: () => C.rail, skip })
      strip('solid', o + 2.5, o + 2.5, y0, y1, { colour: () => C.rail, skip })
      strip('solid', o - 2.5, o + 2.5, y1, y1, { colour: () => C.rail, skip })
    }
    const post = SCENERY.post(new THREE.Color(C.rail).multiplyScalar(0.55))
    for (let i = 0; i < N; i += 6) {
      const [x, z] = side(i, o + s * 4)
      if (skip(i)) continue
      put(post, x, 0, z, -dirAt(i), 1, (top + 3) / 29)
    }
  }
  // The other ways round: the same road, narrower, with rails of their own.
  ways.forEach((way, w) => {
    const on = { n: way.pts.length - 1, side: (i, o) => waySide(way, i, o).slice(0, 2), dir: (i) => way.dirs[Math.min(i, way.dirs.length - 1)] }, W2 = WAY.half
    const nearer = (more, o) => (i) => near2(on.side(i, o)) < more
    strip('runoff', -W2 - 30, -W2 + 8, 0.7, 0.7, { on, row: w + 1 })
    strip('runoff', W2 - 8, W2 + 30, 0.7, 0.7, { on, row: w + 1 })
    strip('road', -W2, W2, 1.6, 1.6, { on, row: w + 1 })
    if (!beach) for (const s of [-1, 1]) {
      const flat = (a, b, ...rest) => strip('solid', Math.min(s * a, s * b), Math.max(s * a, s * b), ...rest), joined = nearer(R + 6, s * W2)
      flat(W2 - 9, W2 - 3, 2.5, 2.5, { colour: () => C.edge, skip: joined, on })
      if (C.kerb) flat(W2 - 2, W2 + 11, 3.3, 3.3, { colour: (i) => C.kerb[Math.floor(i / 3) % 2], skip: joined, on })
      const o = s * (W2 + WAY.verge + 6), top = C.rail === '#f2ede4' ? 20 : 26, open = nearer(LIMIT + 4, o)
      for (const [y0, y1] of top === 20 ? [[0, 20]] : [[9, 15], [19, top]]) {
        strip('solid', o - 2.5, o - 2.5, y0, y1, { colour: () => C.rail, skip: open, on })
        strip('solid', o + 2.5, o + 2.5, y0, y1, { colour: () => C.rail, skip: open, on })
        strip('solid', o - 2.5, o + 2.5, y1, y1, { colour: () => C.rail, skip: open, on })
      }
      const post = SCENERY.post(new THREE.Color(C.rail).multiplyScalar(0.55))
      for (let i = 0; i < on.n; i += 6) if (!open(i)) {
        const [x, z] = on.side(i, o + s * 4)
        put(post, x, 0, z, -on.dir(i), 1, (top + 3) / 29)
      }
    }
  })
  const jump = rampAt()
  if (jump) put(rampSolid(RAMP.long, RAMP.half, RAMP.high), jump.x, 2, jump.y, -jump.h, 1, 1, 'clean')
  // The shortcut: a dirt lane between its own rails, from one gate to the other.
  if (cut) {
    const lane = (t, off) => [cut.x + cut.ux * t - cut.uy * off, cut.y + cut.uy * t + cut.ux * off], [from, to] = cut.gates.map((g) => g.t)
    for (let t = from - 60; t < to + 60; t += 40) {
      const q = [[t, -CUT_HALF], [t, CUT_HALF], [t + 40, -CUT_HALF], [t + 40, CUT_HALF]], h = heap(...lane(t, 0), 'runoff')
      for (const j of [0, 1, 2, 1, 3, 2]) {
        const [x, z] = lane(...q[j])
        h.position.push(x, 0.5, z)
        h.uv.push(q[j][0] / 160, q[j][1] / 160)
        h.normal.push(0, 1, 0)
        h.color.push(1, 1, 1)
      }
    }
    const rail = solid([[box(41, 6, 5, 0, 12, 0), C.rail], [box(41, 7, 5, 0, 22, 0), C.rail], [box(5, 27, 6, 0, 13, 0), new THREE.Color(C.rail).multiplyScalar(0.55)]])
    const count = Math.floor((to - from - 16) / 40)
    for (let i = 0; i < count; i++) for (const s of [-1, 1]) {
      const [x, z] = lane(from + 28 + i * ((to - from - 56) / Math.max(1, count - 1)), s * (CUT_HALF + 6))
      put(rail, x, 0, z, -cut.turn, 1)
    }
  }
  // Rubber laid down where cars turn in: darker road, drifting to the inside of each bend.
  if (C.kerb) {
    const lean = Array.from({ length: N }, (_, i) => clampUnit(bend(i, 30) * 0.8) * 44)
    const line = lean.map((_, i) => {
      let s = 0
      for (let j = -14; j <= 14; j += 2) s += lean[(i + j + N) % N]
      return s / 15
    })
    for (const w of [34, 20])
      for (let i = 0; i < N; i++) {
        if (washed(i)) continue
        const q = [[i, -w], [i, w], [i + 1, -w], [i + 1, w]].map(([k, d]) => side(k, line[k % N] + d)), h = heap(q[0][0], q[0][1], 'rubber')
        for (const j of [0, 1, 2, 1, 3, 2]) h.position.push(q[j][0], w === 34 ? 2.1 : 2.3, q[j][1])
      }
  } else for (const o of [-36, -20, 20, 38]) strip('ruts', o - 5, o + 5, 2.2, 2.2, { sway: 7, skip: washed })
  }

  yield
  // --- What stands around it ---
  const MARGIN = 900, away = arena ? (x, z) => LIMIT - roomIn(arena, x, z) : distanceGrid(MARGIN, ways), taken = new Map()
  const near = (x, z, f) => {
    const a = Math.floor(x / 200), b = Math.floor(z / 200)
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const q of taken.get(`${a + i},${b + j}`) ?? []) if (f(q)) return true
    return false
  }
  const take = (x, z, r) => {
    const key = `${Math.floor(x / 200)},${Math.floor(z / 200)}`
    if (!taken.has(key)) taken.set(key, [])
    taken.get(key).push([x, z, r])
  }
  /** Room for something r wide and h tall, clear of the road, that hides neither the road nor a sign from the camera. */
  const room = (x, z, r, h = 0, clear = LIMIT + 18 + r * 0.7) => {
    if (reserved(trackId,x,z,r) || cliffs && cliffs.distance(x,z) < r-220) return false
    if (beach && beach.distance(x, z) < 90 + r) return false
    if (onRailway(x, z, r)) return false
    if (C.sea && z + r > H - 70) return false
    for (const q of traps) if (Math.abs(q.x - x) < r + 75 && z - q.y > -50 - r && z - q.y < h * HIDES + r + 60) return false
    if (inCut(cut, x, z, r + 26)) return false
    // Nothing big on a cliff; and standing higher than the road behind it, a thing hides more of that road.
    if (hills && r > 14 && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => steep(x + a * r * 0.8, z + b * r * 0.8) > 0.46)) return false
    const over = hills ? Math.max(0, lie(x, z) - lie(x, z - h * HIDES - 30)) : 0, back = (h + over) * HIDES
    for (let t = 0; t <= back + 30; t += 30) for (const o of [-r * 0.7, 0, r * 0.7]) if (away(x + o, z - Math.min(t, back)) < (t ? HALF + 40 : clear) || (t && inCut(cut, x + o, z - Math.min(t, back)))) return false
    for (const q of targets) if (Math.abs(q.x - x) < r + 85 && z - q.y > -45 - r && z - q.y < back + r + 30) return false
    for (const [a, b, c, d] of ponds) if (((x - a) / (c + r + 30)) ** 2 + ((z - b) / (d + r + 30)) ** 2 < 1) return false
    return !near(x, z, ([a, b, q]) => Math.hypot(a - x, b - z) < q + r)
  }
  const crowdCache = SHIRTS.flatMap((s) => HEADS.slice(0, 4).map((h) => SCENERY.person(s, h)))
  const person = (x, y, z) => put(pick(crowdCache), x, y, z, rnd() * TAU, 0.9 + rnd() * 0.25, undefined, 'fans')

  // The landmark goes down first, so everything else makes room for it.
  const mark = arena?.landmark ?? MAPS.find((q) => q.id === trackId)?.landmark, big = mark?.size ?? 1
  // A local additive halo instead of a full-screen blur.
  const halo = trackId === 'lantern' && keep(new THREE.SpriteMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    map: keep(texture(64, 64, g => {
      const ramp = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      ramp.addColorStop(0, '#ffab69cc')
      ramp.addColorStop(.34, '#ff743d55')
      ramp.addColorStop(1, '#ff561300')
      g.fillStyle = ramp
      g.fillRect(0, 0, 64, 64)
    }, false))
  }))
  const place = (m, x, z, turn = 0, s = 1) => {
    put(m.body, x, 0, z, turn, s)
    if (halo && m.light && m.r === 18) {
      const lamp = new THREE.Sprite(halo)
      lamp.position.set(x + 20 * Math.cos(turn), 51, z - 20 * Math.sin(turn))
      lamp.scale.setScalar(94)
      scene.add(lamp)
    }
    if (m.light) put(m.light, x, 0, z, turn, s, s, 'glow')
  }
  if (mark) {
    const m = landmark(mark.name)
    place(m, mark.x, mark.z, 0, big)
    take(mark.x, mark.z, 180)
    for (const [c, a, b, y, dx, dz] of m.ground ?? []) grounds.push([c, a * big, b * big, y, mark.x + dx * big, mark.z + dz * big])
  }
  // Water down the tallest cliffs that are clear of the roads.
  const falls = []
  if (hills && !beach && !cliffs) {
    const spots = []
    for (let x = 200; x < W; x += 60) for (let z = 260; z < H - 420; z += 40) {
      if (reserved(trackId,x,z,150) || onRailway(x, z, 130)) continue
      if (steep(x, z) < HILLS.steep + 0.1 || away(x, z) < LIMIT + 60 || away(x, z + 165) < LIMIT + 62 || away(x, z - 150) < LIMIT + 52 || inCut(cut, x, z, 170) || (mark && Math.hypot(x - mark.x, z - mark.z) < 330)) continue
      spots.push([lie(x, z - 110) - lie(x, z + 110), x, z])
    }
    spots.sort((a, b) => b[0] - a[0])
    for (const [, x, z] of spots) if (falls.length < 6 && !falls.some((f) => Math.hypot(f[0] - x, f[1] - z) < 620)) {
      falls.push([x, z])
      for (const d of [-150, -60, 40, 110, 165]) take(x, z + d, Math.abs(d) > 100 ? 95 : 55)
    }
  }
  const animate = arena ? null : dressCourse({ scene, keep, put, take, room, ways, cliffs })
  let stands = [], shown = 0
  if (beach) beachProps(beach, ways, put, take, room)
  if (moment && !arena && !beach) {
    const decor = trimmings(moment.theme)
    const flag = solid([[box(3, 66, 3, 0, 33, 0), '#382945'], [box(27, 18, 3, 12, 56, 0), moment.colour],
      [box(5, 18, 3, 20, 56, 0), '#fff6cc']])
    for (let i = -moment.span; i <= moment.span; i += 9) {
      for (const sign of [-1, 1]) {
        const k = moment.k + i, m = decor[Math.abs(i) % decor.length]
        const [x, z] = side(k, sign * (LIMIT + m.r + 45))
        if (!room(x, z, m.r, Math.max(m.h, 70))) continue
        take(x, z, m.r + 6)
        if ((i + moment.span) % 27 === 0) put(flag, x, 0, z, -dirAt(k))
        else place(m, x, z, -dirAt(k))
      }
    }
  }
  const bits = mark ? trimmings(arena ? 'timber' : trackId) : []
  if (arena) stands = { length: yield* arenaCrowd(arena, { put, person, take, C, bits: arena.setting === 'forest' ? bits : [], place, free: (x, z, r, h, clear) => room(x, z, r, h, LIMIT + 18 + clear + r * 0.45) }) }
  else {
  for (let k = 20; bits.length && k < N; k += 26) {
    if (k % 240 < 30) yield
    const s = beach ? 1 : rnd() < 0.5 ? -1 : 1, m = pick(bits), [x, z] = side(k, s * (LIMIT + 30 + m.r))
    if (!room(x, z, m.r, m.h)) continue
    take(x, z, m.r + 4)
    place(m, x, z, m.light ? 0 : (rnd() - 0.5) * 1.2)
  }

  // Grandstands, each facing the road.
  const stand = SCENERY.stand(C.roof)
  if (!beach && !animate) for (let k = 40; k < N; k += 60)
    for (const s of [-1, 1]) {
      if (k % 180 !== 40 && rnd() < 0.4) continue
      const [x, z] = side(k, s * (LIMIT + 95)), turn = -dirAt(k) + (s > 0 ? Math.PI : 0)
      if (Math.abs(bend(k, 16)) > 0.25 || near(x, z, ([a, b, r]) => r > 140 && Math.hypot(a - x, b - z) < 900) || !room(x, z, 150, 128, LIMIT + 50)) continue
      take(x, z, 150)
      stands.push(k)
      put(stand, x, 0, z, turn)
      for (let i = 0; i < 95; i++) {
        const row = i % 5, a = (rnd() - 0.5) * 255, b = 36 - row * 18
        person(x + Math.cos(turn) * a + Math.sin(turn) * b, 12 + row * 11, z - Math.sin(turn) * a + Math.cos(turn) * b)
      }
    }
  // Sponsors' boards and tyre walls round the outside of the bends.
  const boards = SPONSORS.map(([name, bg, ink]) =>
    keep(new THREE.MeshLambertMaterial({
      map: keep(texture(512, 170, (g) => {
        g.fillStyle = bg
        g.fillRect(0, 0, 512, 170)
        g.strokeStyle = g.fillStyle = ink
        g.lineWidth = 10
        g.strokeRect(12, 12, 488, 146)
        g.font = '700 92px "Chakra Petch", system-ui, sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(name, 256, 92, 440)
      }, false))
    }))
  )
  const face = keep(new THREE.PlaneGeometry(132, 44)), frame = solid([[box(136, 48, 4, 0, 48, -3), '#4a3a55'], [box(5, 40, 5, -50, 16, -4), '#4a3a55'], [box(5, 40, 5, 50, 16, -4), '#4a3a55']])
  if (!beach && !animate) for (let k = 0; k < N; k += 22) {
    const b = bend(k)
    if (Math.abs(b) < 0.4) continue
    const s = b > 0 ? -1 : 1, [x, z] = side(k, s * (LIMIT + 36)), h = dirAt(k)
    // Only where it can face the camera: along the far side of the road.
    const inward = [Math.sin(h) * s, -Math.cos(h) * s]
    if (inward[1] < 0.35 || !room(x, z, 62, 70, LIMIT + 14)) continue
    take(x, z, 62)
    const turn = Math.atan2(inward[0], inward[1])
    put(frame, x, 0, z, turn)
    const m = new THREE.Mesh(face, boards[shown++ % boards.length])
    m.position.set(x, 48, z)
    m.rotation.y = turn
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, lie(x, z), 0), 90)
    scene.add(m)
  }
  const tyres = (C.kerb ?? ['#3a3048', '#e8604c']).map((c) => SCENERY.tyre(c))
  if (!beach && !animate) for (let k = 0; k < N; k += 2) {
    const b = bend(k)
    if (Math.abs(b) < 0.62) continue
    const [x, z] = side(k, (b > 0 ? -1 : 1) * (LIMIT - 8))
    if (inCut(cut, x, z, 14) || inWays(ways, x, z, 16)) continue
    for (const y of [6, 17]) put(tyres[Math.floor(k / 12) % 2], x, y, z)
  }
  const bale = SCENERY.bale()
  if (!beach && !animate) for (let k = 30; k < N; k += 80) {
    const [x, z] = side(k, (rnd() < 0.5 ? 1 : -1) * (LIMIT + 34))
    if (!room(x, z, 16, 30)) continue
    take(x, z, 26)
    for (const [a, y] of [[-12, 9], [12, 9], [0, 28]]) put(bale, x + a, y, z, 0.2)
  }
  // People along the rails, and the camp behind them.
  for (let k = 0; k < N; k += 24) {
    if (k % 240 < 30) yield
    const s = rnd() < 0.5 ? -1 : 1, [x, z] = side(k, s * (LIMIT + 34)), h = dirAt(k)
    if (rnd() < 0.25 || !room(x, z, 20, 20)) continue
    for (let i = 0; i < 9; i++) {
      const a = (rnd() - 0.5) * 130, b = (rnd() - 0.5) * 18, px = x + Math.cos(h) * a - Math.sin(h) * b, pz = z + Math.sin(h) * a + Math.cos(h) * b
      if (away(px, pz) > LIMIT + 14) person(px, 0, pz)
    }
  }
  const vans = C.van.map(SCENERY.van), tents = C.tent.map(SCENERY.tent), huts = C.huts?.map(c => SCENERY.hut(c, trackId === 'pinewood'))
  for (let i = 0; (!animate || trackId === 'picnic') && i < (N / 4) * C.busy; i++) {
    if (i % 60 === 0) yield
    const [x, z] = side(Math.floor(rnd() * N), (rnd() < 0.5 ? -1 : 1) * (LIMIT + 80 + rnd() * 190)), q = rnd(), turn = rnd() * TAU
    const [model, r, h, t] = huts && (beach || q > 0.68) ? [pick(huts), 82, 90, pick([0, 0.3, -0.3])] : q < C.vans ? [pick(vans), 48, 46, turn] : [pick(tents), 48, 72, turn]
    if (!room(x, z, r, h)) continue
    take(x, z, r)
    put(model, x, 0, z, t)
  }
  }
  const trees = Object.fromEntries(['pine', 'oak', 'palm'].map((k) => [k, C.trees.includes(k) ? [1, 2, 3].map(() => SCENERY[k](trackId)) : []]))
  for (let i = 0; i < (W + MARGIN * 2) * (H + MARGIN * 2) * C.density; i++) {
    if (i % 150 === 0) yield
    const x = rnd() * (W + MARGIN * 2) - MARGIN, z = rnd() * (H + MARGIN * 2) - MARGIN, s = 0.8 + rnd() * 0.75, tall = s * (0.9 + rnd() * 0.3), kind = pick(C.trees)
    if (!room(x, z, 32 * s, (kind === 'oak' ? 98 : 118) * tall)) continue
    take(x, z, 26 * s)
    put(pick(trees[kind]), x, 0, z, rnd() * TAU, s, tall)
  }

  // Meadows, grass and stones wherever nothing else is, and rubber from races gone by.
  yield
  const plants = yield* plantMeadows(C, { away, steep, lie, free: (x, z) => !reserved(trackId,x,z,12) && (!cliffs || cliffs.distance(x,z)>-210) && (!beach || beach.distance(x, z) > 300) && away(x, z) > LIMIT + 26 && steep(x, z) < HILLS.steep - 0.1 && !(C.sea && z > H - 200) && !inCut(cut, x, z, 30) && !near(x, z, ([a, b, r]) => Math.hypot(a - x, b - z) < r * 0.9) }, keep)
  for (const m of plants) scene.add(m)
  const stone = solid([[new THREE.IcosahedronGeometry(13, 0).scale(1.2, 0.7, 1).translate(0, 4, 0), '#8f889c']])
  for (let i = 0; i < 420; i++) {
    const x = rnd() * W, z = rnd() * H
    if (room(x, z, 14, 14)) put(stone, x, 0, z, rnd() * TAU, 0.6 + rnd() * 1.1)
  }
  if (C.kerb && !arena) for (let i = 0; i < 260; i++) {
    const from = Math.floor(rnd() * N), b = bend(from, 14)
    if (Math.abs(b) < 0.22) continue
    const o = (rnd() - 0.5) * 190, sweep = Math.sign(b) * (30 + rnd() * 70), n = 14 + Math.floor(rnd() * 18), edge = (v) => Math.max(8 - HALF, Math.min(HALF - 8, v))
    for (const w of [-14, 14]) for (let j = 0; j < n; j++) {
      if (washed(from + j)) continue
      const f = (t) => o + w + Math.sin((t / n) * 2.6) * sweep, q = [[j, -4], [j, 4], [j + 1, -4], [j + 1, 4]].map(([t, e]) => side(from + t, edge(f(t) + e))), h = heap(q[0][0], q[0][1], 'rubber')
      for (const m of [0, 1, 2, 1, 3, 2]) h.position.push(q[m][0], 2.5 + (i % 5) * 0.06, q[m][1])
    }
  }

  yield
  // --- Turn the heaps into meshes ---
  const lit = (o) => keep(new THREE.MeshLambertMaterial(o))
  // Two squares deep and right across, stopping short of the white edges; laid out by the road's own measure (see strip).
  const startLine = (R, long) => {
    const rows = Math.round((R * 2 - 24) / 20), t = keep(texture(64, 1024, (g, w, h) => {
      const edge = (h * 12) / (R * 2), tall = (h - edge * 2) / rows
      for (let i = 0; i < 2; i++) for (let j = 0; j < rows; j++) {
        g.fillStyle = (i + j) % 2 ? '#f4eee6' : '#2a2338'
        g.fillRect((i * w) / 2, edge + j * tall, w / 2, tall)
      }
    }))
    t.repeat.set(160 / 10.6 / long, 80 / R)
    t.offset.set(-LINE / long, 0.5)
    return t
  }
  const materials = {
    fans: Object.assign(keep(painted.clone()), { userData: { kind: 'fans' } }),
    solid: Object.assign(keep(painted.clone()), { userData: { kind: 'thing' } }),
    // The ramp stays clear of snow and sand: it has to be seen.
    clean: Object.assign(keep(painted.clone()), { userData: { kind: 'car' } }),
    inlay: Object.assign(keep(new THREE.MeshBasicMaterial({
      vertexColors: true, map: keep(texture(1, 1, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1) }))
    })), { userData: { kind: 'inlay' } }),
    glow: keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    runoff: lit({ map: keep(speckled(C.runoff, '#7c3d24', '#f0b070', 9000)) }),
    road: lit({ map: keep(speckled(C.road, beach ? '#96572d' : '#3e3560', beach ? '#fff4b0' : '#d9cfe6', 16000)) }),
    rubber: keep(new THREE.MeshBasicMaterial({ color: '#2b2140', transparent: true, opacity: 0.15, depthWrite: false })),
    line: arena ? null : lit({ map: startLine(R, long), alphaTest: 0.5 }),
    ruts: lit({ color: '#8f4c28', transparent: true, opacity: 0.45, depthWrite: false })
  }
  // What each is to the weather: see land.js.
  for (const [k, kind] of [['road', 'road'], ['runoff', 'runoff'], ['rubber', 'thing'], ['glow', 'plain'], ['ruts', 'plain']]) materials[k].userData.kind = kind
  if (materials.line) materials.line.name = 'start line'
  for (const h of heaps.values()) {
    yield
    const g = keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(h.position, 3))
    if (h.normal.length) g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(h.normal, (v) => Math.round(v * 127)), 3, true))
    if (['solid', 'glow', 'clean', 'fans', 'inlay'].includes(h.kind)) g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(h.color, (v) => Math.min(65535, v * 65535)), 3, true))
    if (h.uv.length && (h.kind === 'road' || h.kind === 'runoff' || h.kind === 'inlay' || h.kind === 'line')) g.setAttribute('uv', new THREE.Float32BufferAttribute(h.uv, 2))
    const m = new THREE.Mesh(g, materials[h.kind])
    m.castShadow = h.kind === 'solid' || h.kind === 'clean'
    m.receiveShadow = h.kind !== 'rubber'
    // The road before the run-off before the grass, so none is painted only to be covered.
    m.renderOrder = { road: 1, runoff: 2, rubber: 1, ruts: 1 }[h.kind] ?? 0
    m.matrixAutoUpdate = false
    if (hills) onLand(g, lie)
    scene.add(m)
  }
  const flat = (geo, material, x, y, z, turn = 0) => {
    const m = new THREE.Mesh(keep(geo.rotateX(-Math.PI / 2)), material)
    m.position.set(x, y, z)
    m.rotation.y = turn
    m.receiveShadow = true
    if (material.userData.kind === 'land') m.renderOrder = 3
    // Culled by where the land puts it.
    geo.computeBoundingSphere()
    m.boundingSphere = geo.boundingSphere.clone()
    if (hills) {
      m.boundingSphere.center.y += lie(x, z)
      m.boundingSphere.radius += Math.min(2000, m.boundingSphere.radius)
    }
    scene.add(m)
  }
  const land = keep(grassy(C)), [wide, deep] = hills ? [hills.wide, hills.deep] : [W + 5000, H + 5000]
  land.repeat.set(wide / 900, deep / 900)
  const ground = Object.assign(lit({ map: land, flatShading: Boolean(hills) }), { userData: { kind: 'land' } })
  if (!hills) flat(new THREE.PlaneGeometry(wide, deep), ground, W / 2, 0, H / 2)
  else {
    // In tiles, so only those on screen are drawn, and a little under the road, which follows the land more closely
    // than these squares can.
    const nx = Math.ceil(wide / 1000), nz = Math.ceil(deep / 1000), w = wide / nx, d = deep / nz
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const g = new THREE.PlaneGeometry(w, d, Math.round(w / 38), Math.round(d / 38)), uv = g.attributes.uv
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + uv.getX(k)) / nx, (nz - 1 - j + uv.getY(k)) / nz)
      flat(g, ground, (i + 0.5) * w - PAD, -4.5, (j + 0.5) * d - PAD)
    }
  }
  if (falls.length) {
    const stream = Object.assign(lit({ color: '#4fb0cc' }), { userData: { kind: 'water' } }), pond = (a, b) => new THREE.RingGeometry(0, 1, 30, 8).scale(a, b, 1)
    for (const [x, z] of falls) {
      flat(new THREE.PlaneGeometry(74, 330, 6, 40), stream, x, 5, z + 10)
      flat(pond(92, 52), stream, x, 4, z + 165)
      flat(pond(80, 44), stream, x, 4, z - 150)
    }
  }
  const sand = lit({ color: '#d9a866' }), water = lit({ color: '#4c9cc4', emissive: '#123a5a' })
  for (const [x, z, a, b, tilt] of ponds) {
    flat(new THREE.CircleGeometry(1, 40).scale(a + 26, b + 26, 1), sand, x, 0.9, z, -tilt)
    flat(new THREE.CircleGeometry(1, 40).scale(a, b, 1), water, x, 1.5, z, -tilt)
  }
  for (const [c, a, b, y, x, z] of grounds) flat(new THREE.RingGeometry(0, 1, 40, hills ? 9 : 1).scale(a, b, 1), lit({ color: c }), x, y, z)
  if (beach || cliffs) ocean(beach || cliffs, scene, keep)
  else if (C.sea) {
    // The beach and the sea run along the bottom of the map, beside the start.
    const foam = lit({ color: '#eaf6f2' })
    flat(new THREE.PlaneGeometry(W + 5000, 1200), lit({ color: C.runoff }), W / 2, 0.5, H - 125 + 600)
    flat(new THREE.PlaneGeometry(W + 5000, 1100), foam, W / 2, 0.8, H - 72 + 550)
    flat(new THREE.PlaneGeometry(W + 5000, 1100), Object.assign(lit({ color: trackId === 'driftwood' ? '#367b91' : '#28d5c5', emissive: '#0e3f58' }), { userData: { kind: 'surf' } }), W / 2, 1.1, H - 60 + 550)
    flat(new THREE.PlaneGeometry(W + 5000, 4000), lit({ color: '#3a9cc0', emissive: '#0e3f58' }), W / 2, 1.4, H + 30 + 2000)
  }
  for (const [x, z, w, h] of arena?.water ?? []) {
    const stream = lit({ color: '#4fa8cc', emissive: '#123a5a' }), wide = h * 2 + 260
    flat(new THREE.PlaneGeometry(w * 2 + 6, wide), stream, x, 0.7, z + Math.sign(z - arena.cy) * 128)
  }
  if (arena) flat(crownSpot(), lit({ color: '#ffcf33', emissive: '#5a4300' }), arena.crown[0], 2.9, arena.crown[1])

  return {
    scene,
    halo,
    animate, cliffs,
    river: trackId === 'timber' && [...at(crossing.k), Math.cos(dirAt(crossing.k)), Math.sin(dirAt(crossing.k))],
    beach: Boolean(beach),
    crossing: buildCrossing(scene, keep),
    C,
    hemi,
    plants,
    falls,
    ruts: materials.ruts,
    rubber: materials.rubber,
    tint: new THREE.Color(),
    other: new THREE.Color(),
    stands,
    boards: shown,
    sun,
    from: C.from,
    dispose() {
      for (const x of rubbish) x.dispose()
      sun.shadow.map?.dispose()
    }
  }
}
/** A baked piece moved up on to the land by the shader is culled by where it ends up. */
function onLand(g, lie) {
  g.computeBoundingBox()
  const { min, max } = g.boundingBox, steps = [0, 1, 2, 3, 4, 5, 6, 7, 8], a = steps.flatMap((i) => steps.map((j) => lie(min.x + ((max.x - min.x) * i) / 8, min.z + ((max.z - min.z) * j) / 8)))
  min.y += Math.min(...a) - 60
  max.y += Math.max(...a) + 60
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere())
}
const PETALS = ['#ffd84a', '#f7f2ff', '#ff7fae', '#a9a4ff', '#ff8a4a'], BLADES = ['#4f8a35', '#75a844', '#93bd50']
/** Flowers in drifts and tufts of grass, many copies of two small models: one draw for each in every square of land. */
function* plantMeadows(C, { free, lie }, keep) {
  const flower = keep(new THREE.OctahedronGeometry(4.8, 0).scale(1, 0.6, 1).translate(0, 7, 0)), tuft = keep(toGeometry(solid([-1, 0, 1].map((i) => [new THREE.ConeGeometry(2.6, 14, 3, 1, true).rotateZ(i * 0.42).translate(i * 3, 6, 0), '#ffffff'])))), squares = new Map()
  const put = (kind, x, z, s, c) => {
    const key = `${kind}${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`
    if (!squares.has(key)) squares.set(key, { kind, list: [] })
    squares.get(key).list.push([x, z, s, c])
  }
  const { flowers, grass } = C.meadow
  for (let i = 0; i < W * H * flowers; i++) {
    if (i % 90 === 0) yield
    const cx = rnd() * W, cz = rnd() * H, c = Math.floor(rnd() * PETALS.length), R = 50 + rnd() * 110
    for (let j = 0; j < 26; j++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.8 + rnd() * 0.8, p = rnd() < 0.82 ? c : 1
      if (free(x, z)) put('flower', x, z, s, PETALS[p])
    }
  }
  for (let i = 0; i < W * H * grass; i++) {
    if (i % 2500 === 0) yield
    const x = rnd() * W, z = rnd() * H, s = 0.8 + rnd() * 0.9, c = pick(BLADES)
    if (free(x, z)) put('tuft', x, z, s, c)
  }
  const material = { flower: keep(new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.06 })), tuft: keep(new THREE.MeshLambertMaterial({ vertexColors: true })) }, m4 = new THREE.Matrix4(), tint = new THREE.Color()
  for (const k in material) material[k].userData.kind = 'thing'
  return [...squares.values()].map(({ kind, list }) => {
    const m = new THREE.InstancedMesh(kind === 'flower' ? flower : tuft, material[kind], list.length)
    let low = 1e9, high = -1e9, sx = 0, sz = 0
    list.forEach(([x, z, s, c], i) => {
      m.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(x, 0, z))
      m.setColorAt(i, tint.set(c))
      low = Math.min(low, lie(x, z))
      high = Math.max(high, lie(x, z))
      sx += x / list.length
      sz += z / list.length
    })
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(sx, (low + high) / 2, sz), SQUARE + (high - low) / 2)
    m.receiveShadow = true
    keep(m)
    return m
  })
}
const clampUnit = (v) => Math.max(-1, Math.min(1, v))
