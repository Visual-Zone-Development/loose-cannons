// A track as a 3D place: road, kerbs, rails, and the trees, stands, tents and crowds around it. All of
// it stands still, so it is baked into a few big pieces per square of land, and only the squares on
// screen are drawn.
import { H, HALF, LIMIT, N, TRACKS, near as near0, W, at, dirAt, ponds, targets, trackId, wrap } from './sim.js'
import { CUT_HALF, course, inCut } from './course.js'
import { WAY, inWays, waySide } from './ways.js'
import { RAMP, rampAt } from './race.js'
import { landmark, trimmings } from './landmarks.js'
import { MAPS } from './tracks.js'
import { SCENERY, THREE, box, painted, pick, rampSolid, reseed, rnd, solid } from './models.js'

const TAU = Math.PI * 2
const SQUARE = 1000
/** How far the camera leans from straight down shows how much ground a tall thing hides behind it. */
export const PITCH = (52 * Math.PI) / 180
const HIDES = 1 / Math.tan(PITCH)

/** Each track's setting. fill lights the shade: its sky colour is what makes shadows purple. */
const SETTINGS = {
  circuit: { grass: '#6b9440', grass2: '#83a548', road: '#776a86', edge: '#e9e2dc', kerb: ['#e8604c', '#f4e6d4'], runoff: '#c5733f', rail: '#2f6fae', sky: '#a9a4f4', bounce: '#8a5a8e', sun: '#ffd3a0', power: 3.2, fill: 1.7, from: [-0.62, 0.78, 0.38], trees: ['pine', 'oak', 'oak'], density: 6e-5, vans: 0.55, van: ['#e4574a', '#3f8fd0', '#f2b33d', '#5aa872', '#6b5a9a', '#f3ede2'], tent: ['#e4574a', '#3f8fd0', '#f2b33d'], roof: '#d2584a', busy: 1 },
  forest: { grass: '#3f7a3f', grass2: '#4f8c42', road: '#c0703c', edge: '#8a4a28', kerb: null, runoff: '#a35c30', rail: '#6b3f2a', sky: '#9a9cf0', bounce: '#6b4a82', sun: '#ffc78c', power: 3.3, fill: 1.6, from: [0.7, 0.66, 0.35], trees: ['pine'], density: 1.2e-4, vans: 1, van: ['#7a4a3a', '#f3ede2', '#3f7a5a'], tent: ['#3f7a5a'], roof: '#3f7a5a', busy: 0.25 },
  seaside: { grass: '#7fae4a', grass2: '#93bd54', road: '#7d7089', edge: '#f3ece2', kerb: ['#35b3a6', '#f7efe2'], runoff: '#eebd74', rail: '#f2ede4', sky: '#b4b6f6', bounce: '#9a6a90', sun: '#ffdfb2', power: 3.2, fill: 1.7, from: [-0.5, 0.92, 0.3], trees: ['palm'], density: 2.8e-5, vans: 0.3, van: ['#5bb5c0', '#f2b33d', '#f3ede2'], tent: ['#35b3a6', '#f4efe4', '#ef6f5a'], huts: ['#ef8d5a', '#5bb5c0', '#f2c063', '#e98a94'], roof: '#35b3a6', busy: 1, sea: true },
  dusk: { grass: '#557f4a', grass2: '#66904e', road: '#685f8c', edge: '#e6d9ea', kerb: ['#f0a13c', '#f4e6d4'], runoff: '#a9573f', rail: '#d8d3e2', sky: '#9c9cf0', bounce: '#6b4a92', sun: '#ffa566', power: 4.1, fill: 1.9, from: [-0.82, 0.46, -0.2], trees: ['pine', 'oak'], density: 6e-5, vans: 0.55, van: ['#e4574a', '#3f8fd0', '#f2b33d', '#f3ede2'], tent: ['#e4574a', '#f2b33d'], roof: '#6b5a9a', busy: 1 }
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
      g.fillStyle = rnd() < 0.55 ? C.grass2 : '#23502c'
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

/** Build the current track. Returns { scene, sun, from, dispose }. */
export function buildScene() {
  const C = SETTINGS[TRACKS[trackId].setting ?? SETTING_OF[trackId]], scene = new THREE.Scene(), rubbish = []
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

  // --- The road and its edges ---
  const { cut, traps, ways = [] } = course()
  const R = HALF, bend = (i, w = 18) => wrap(dirAt(i + w) - dirAt(i - w))
  strip('runoff', -R - 48, R + 48, 0.8, 0.8, { sway: 10 })
  strip('road', -R, R, 1.8, 1.8)
  for (const s of [-1, 1]) {
    const flat = (a, b, ...rest) => strip('solid', Math.min(s * a, s * b), Math.max(s * a, s * b), ...rest)
    // No edge where a way turns off.
    const fork = (i) => ways.length > 0 && inWays(ways, ...side(i, s * R), -WAY.verge - 4)
    flat(R - 9, R - 3, 2.6, 2.6, { colour: () => C.edge, skip: fork })
    if (C.kerb) flat(R - 2, R + 13, 3.4, 3.4, { colour: (i) => C.kerb[Math.floor(i / 3) % 2], skip: fork })
    const o = s * (LIMIT + 6), top = C.rail === '#f2ede4' ? 20 : 26
    // The rail breaks where the shortcut's gates hang.
    const skip = (i) => inCut(cut, ...side(i, o), -4) || inWays(ways, ...side(i, o), 6)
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
    strip('runoff', -W2 - 30, W2 + 30, 0.7, 0.7, { on, row: w + 1 })
    strip('road', -W2, W2, 1.6, 1.6, { on, row: w + 1 })
    for (const s of [-1, 1]) {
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
        const q = [[i, -w], [i, w], [i + 1, -w], [i + 1, w]].map(([k, d]) => side(k, line[k % N] + d)), h = heap(q[0][0], q[0][1], 'rubber')
        for (const j of [0, 1, 2, 1, 3, 2]) h.position.push(q[j][0], w === 34 ? 2.1 : 2.3, q[j][1])
      }
  } else for (const o of [-36, -20, 20, 38]) strip('ruts', o - 5, o + 5, 2.2, 2.2, { sway: 7 })

  // --- What stands around it ---
  const MARGIN = 900, away = distanceGrid(MARGIN, ways), taken = new Map()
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
    if (C.sea && z + r > H - 70) return false
    for (const q of traps) if (Math.abs(q.x - x) < r + 75 && z - q.y > -50 - r && z - q.y < h * HIDES + r + 60) return false
    if (inCut(cut, x, z, r + 26)) return false
    const back = h * HIDES
    for (let t = 0; t <= back + 30; t += 30) for (const o of [-r * 0.7, 0, r * 0.7]) if (away(x + o, z - Math.min(t, back)) < (t ? HALF + 40 : clear) || (t && inCut(cut, x + o, z - Math.min(t, back)))) return false
    for (const q of targets) if (Math.abs(q.x - x) < r + 85 && z - q.y > -45 - r && z - q.y < back + r + 30) return false
    for (const [a, b, c, d] of ponds) if (((x - a) / (c + r + 30)) ** 2 + ((z - b) / (d + r + 30)) ** 2 < 1) return false
    return !near(x, z, ([a, b, q]) => Math.hypot(a - x, b - z) < q + r)
  }
  const crowdCache = SHIRTS.flatMap((s) => HEADS.slice(0, 4).map((h) => SCENERY.person(s, h)))
  const person = (x, y, z) => put(pick(crowdCache), x, y, z, rnd() * TAU, 0.9 + rnd() * 0.25)

  // The landmark goes down first, so everything else makes room for it.
  const mark = MAPS.find((q) => q.id === trackId)?.landmark
  const place = (m, x, z, turn = 0) => {
    put(m.body, x, 0, z, turn)
    if (m.light) put(m.light, x, 0, z, turn, 1, 1, 'glow')
  }
  if (mark) {
    const m = landmark(mark.name)
    place(m, mark.x, mark.z)
    take(mark.x, mark.z, 180)
    for (const [c, a, b, y, dx, dz] of m.ground ?? []) grounds.push([c, a, b, y, mark.x + dx, mark.z + dz])
  }
  const bits = mark ? trimmings(trackId) : []
  for (let k = 20; bits.length && k < N; k += 26) {
    const s = rnd() < 0.5 ? -1 : 1, m = pick(bits), [x, z] = side(k, s * (LIMIT + 30 + m.r))
    if (!room(x, z, m.r, m.h)) continue
    take(x, z, m.r + 4)
    place(m, x, z, m.light ? 0 : (rnd() - 0.5) * 1.2)
  }

  // Grandstands, each facing the road.
  const stand = SCENERY.stand(C.roof), stands = []
  for (let k = 40; k < N; k += 60)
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
  let shown = 0
  for (let k = 0; k < N; k += 22) {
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
    scene.add(m)
  }
  const tyres = (C.kerb ?? ['#3a3048', '#e8604c']).map((c) => SCENERY.tyre(c))
  for (let k = 0; k < N; k += 2) {
    const b = bend(k)
    if (Math.abs(b) < 0.62) continue
    const [x, z] = side(k, (b > 0 ? -1 : 1) * (LIMIT - 8))
    if (inCut(cut, x, z, 14) || inWays(ways, x, z, 16)) continue
    for (const y of [6, 17]) put(tyres[Math.floor(k / 12) % 2], x, y, z)
  }
  const bale = SCENERY.bale()
  for (let k = 30; k < N; k += 80) {
    const [x, z] = side(k, (rnd() < 0.5 ? 1 : -1) * (LIMIT + 34))
    if (!room(x, z, 16, 30)) continue
    take(x, z, 26)
    for (const [a, y] of [[-12, 9], [12, 9], [0, 28]]) put(bale, x + a, y, z, 0.2)
  }
  // People along the rails, and the camp behind them.
  for (let k = 0; k < N; k += 24) {
    const s = rnd() < 0.5 ? -1 : 1, [x, z] = side(k, s * (LIMIT + 34)), h = dirAt(k)
    if (rnd() < 0.25 || !room(x, z, 20, 20)) continue
    for (let i = 0; i < 9; i++) {
      const a = (rnd() - 0.5) * 130, b = (rnd() - 0.5) * 18, px = x + Math.cos(h) * a - Math.sin(h) * b, pz = z + Math.sin(h) * a + Math.cos(h) * b
      if (away(px, pz) > LIMIT + 14) person(px, 0, pz)
    }
  }
  const vans = C.van.map(SCENERY.van), tents = C.tent.map(SCENERY.tent), huts = C.huts?.map(SCENERY.hut)
  for (let i = 0; i < (N / 4) * C.busy; i++) {
    const [x, z] = side(Math.floor(rnd() * N), (rnd() < 0.5 ? -1 : 1) * (LIMIT + 80 + rnd() * 190)), q = rnd(), turn = rnd() * TAU
    const [model, r, h, t] = huts && q > 0.68 ? [pick(huts), 82, 90, pick([0, 0.3, -0.3])] : q < C.vans ? [pick(vans), 48, 46, turn] : [pick(tents), 48, 72, turn]
    if (!room(x, z, r, h)) continue
    take(x, z, r)
    put(model, x, 0, z, t)
  }
  const trees = Object.fromEntries(['pine', 'oak', 'palm'].map((k) => [k, C.trees.includes(k) ? [1, 2, 3].map(() => SCENERY[k]()) : []]))
  for (let i = 0; i < (W + MARGIN * 2) * (H + MARGIN * 2) * C.density; i++) {
    const x = rnd() * (W + MARGIN * 2) - MARGIN, z = rnd() * (H + MARGIN * 2) - MARGIN, s = 0.8 + rnd() * 0.75, tall = s * (0.9 + rnd() * 0.3), kind = pick(C.trees)
    if (!room(x, z, 32 * s, (kind === 'oak' ? 98 : 118) * tall)) continue
    take(x, z, 26 * s)
    put(pick(trees[kind]), x, 0, z, rnd() * TAU, s, tall)
  }

  // --- Turn the heaps into meshes ---
  const lit = (o) => keep(new THREE.MeshLambertMaterial(o))
  const materials = {
    solid: Object.assign(keep(painted.clone()), { userData: { kind: 'thing' } }),
    // The ramp stays clear of snow and sand: it has to be seen.
    clean: painted,
    glow: keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    runoff: lit({ map: keep(speckled(C.runoff, '#7c3d24', '#f0b070', 9000)) }),
    road: lit({ map: keep(speckled(C.road, '#3e3560', '#d9cfe6', 16000)) }),
    rubber: keep(new THREE.MeshBasicMaterial({ color: '#2b2140', transparent: true, opacity: 0.15, depthWrite: false })),
    ruts: lit({ color: '#8f4c28', transparent: true, opacity: 0.45, depthWrite: false })
  }
  // What each is to the weather: see land.js.
  for (const [k, kind] of [['road', 'road'], ['runoff', 'runoff'], ['rubber', 'plain'], ['glow', 'plain'], ['ruts', 'plain']]) materials[k].userData.kind = kind
  for (const h of heaps.values()) {
    const g = keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(h.position, 3))
    if (h.normal.length) g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(h.normal, (v) => Math.round(v * 127)), 3, true))
    if (['solid', 'glow', 'clean'].includes(h.kind)) g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(h.color, (v) => Math.min(65535, v * 65535)), 3, true))
    if (h.uv.length && (h.kind === 'road' || h.kind === 'runoff')) g.setAttribute('uv', new THREE.Float32BufferAttribute(h.uv, 2))
    const m = new THREE.Mesh(g, materials[h.kind])
    m.castShadow = h.kind === 'solid' || h.kind === 'clean'
    m.receiveShadow = h.kind !== 'rubber'
    m.renderOrder = h.kind === 'rubber' || h.kind === 'ruts' ? 1 : 0
    m.matrixAutoUpdate = false
    scene.add(m)
  }
  const flat = (geo, material, x, y, z, turn = 0) => {
    const m = new THREE.Mesh(keep(geo.rotateX(-Math.PI / 2)), material)
    m.position.set(x, y, z)
    m.rotation.y = turn
    m.receiveShadow = true
    scene.add(m)
  }
  const land = keep(grassy(C))
  land.repeat.set((W + 5000) / 900, (H + 5000) / 900)
  flat(new THREE.PlaneGeometry(W + 5000, H + 5000), Object.assign(lit({ map: land }), { userData: { kind: 'land' } }), W / 2, 0, H / 2)
  const sand = lit({ color: '#d9a866' }), water = lit({ color: '#4c9cc4', emissive: '#123a5a' })
  for (const [x, z, a, b, tilt] of ponds) {
    flat(new THREE.CircleGeometry(1, 40).scale(a + 26, b + 26, 1), sand, x, 0.9, z, -tilt)
    flat(new THREE.CircleGeometry(1, 40).scale(a, b, 1), water, x, 1.5, z, -tilt)
  }
  for (const [c, a, b, y, x, z] of grounds) flat(new THREE.CircleGeometry(1, 40).scale(a, b, 1), lit({ color: c }), x, y, z)
  if (C.sea) {
    // The beach and the sea run along the bottom of the map, beside the start.
    const foam = lit({ color: '#eaf6f2' })
    flat(new THREE.PlaneGeometry(W + 5000, 1200), lit({ color: '#eebd74' }), W / 2, 0.5, H - 125 + 600)
    flat(new THREE.PlaneGeometry(W + 5000, 1100), foam, W / 2, 0.8, H - 72 + 550)
    flat(new THREE.PlaneGeometry(W + 5000, 1100), lit({ color: '#5fbcd0', emissive: '#0e3f58' }), W / 2, 1.1, H - 60 + 550)
    flat(new THREE.PlaneGeometry(W + 5000, 4000), lit({ color: '#3a9cc0', emissive: '#0e3f58' }), W / 2, 1.4, H + 30 + 2000)
  }
  const start = at(20), grid = keep(texture(90, 360, (g) => {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 12; j++) {
        g.fillStyle = (i + j) % 2 ? '#f4eee6' : '#2a2338'
        g.fillRect(i * 30, j * 30, 30, 30)
      }
  }, false))
  flat(new THREE.PlaneGeometry(45, HALF * 2 - 12), lit({ map: grid }), start[0] + Math.cos(dirAt(20)) * 56, 2.9, start[1] + Math.sin(dirAt(20)) * 56, -dirAt(20))

  return {
    scene,
    C,
    hemi,
    ruts: materials.ruts,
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
const clampUnit = (v) => Math.max(-1, Math.min(1, v))
