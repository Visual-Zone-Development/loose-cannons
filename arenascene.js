// What an arena looks like: its ground, walls, water and what stands on and around it, put into the same heaps as a race track's scenery (scene.js).
import { JUMP, room, wallsOf, wet } from './arenas.js'
import { SCENERY, THREE, box, pick, rnd, solid } from './models.js'

const TAU = Math.PI * 2
/** The ground, its edges and the walls. T: { heap, put, C }, from layScene(). */
export function* arenaGround(A, { heap, put, C }) {
  const walls = wallsOf(A), colour = new THREE.Color(), v2 = (list) => list.map(([x, y]) => new THREE.Vector2(x, y)), river = A.water.map(([x, y, w, h]) => {
    // Where the river runs out under the outer wall the ground stops with it.
    const top = Math.max(y - h, A.cy - A.size[1] / 2 + 3), low = Math.min(y + h, A.cy + A.size[1] / 2 - 3)
    return [[x - w, top], [x + w, top], [x + w, low], [x - w, low]]
  })
  // The floor in one piece, with a hole for every block and the river. The bigger triangles are cut up so that light and weather lie well on them.
  const contour = v2(walls[0]), holes = [...walls.slice(1), ...river].map(v2), all = [contour, ...holes].flat(), floor = heap(A.cx, A.cy, 'road')
  for (const t of THREE.ShapeUtils.triangulateShape(contour, holes)) for (const i of [t[0], t[2], t[1]]) {
    const { x, y } = all[i]
    floor.position.push(x, 1.8, y)
    floor.uv.push(x / 160, y / 160)
    floor.normal.push(0, 1, 0)
    floor.color.push(1, 1, 1)
  }
  yield
  const quad = (kind, p, q, r, s, y0, y1, ink, n = [0, 1, 0]) => {
    const h = heap(p[0], p[1], kind)
    colour.set(ink)
    for (const [v, y] of [[p, y0], [q, y0], [r, y1], [q, y0], [s, y1], [r, y1]]) {
      h.position.push(v[0], y, v[1])
      h.normal.push(...n)
      h.color.push(colour.r, colour.g, colour.b)
    }
  }
  const kerb = C.kerb ?? [C.edge, '#d99a5c'], dark = new THREE.Color(C.rail).multiplyScalar(0.55), post = SCENERY.post(dark), tall = C.rail === '#f2ede4' ? 20 : 26
  walls.forEach((line, w) => {
    // Inwards is towards the floor: right of the outer wall as it is drawn, and out of a block.
    const n = line.length, at = (i) => line[((i % n) + n) % n], s = w ? -1 : 1, normal = (i) => { const [a, b] = at(i - 1), [c, d] = at(i + 1), l = Math.hypot(c - a, d - b) || 1; return [(-(d - b) / l) * s, ((c - a) / l) * s] }, off = (i, d) => { const [x, y] = at(i), [a, b] = normal(i); return [x + a * d, y + b * d] }
    let far = 0
    for (let i = 0; i < n; i++) {
      const [x, y] = at(i), [a, b] = at(i + 1), long = Math.hypot(a - x, b - y)
      if (long < 0.5) continue
      const flat = (d, e, h, ink) => (s > 0 ? quad('solid', off(i, d), off(i + 1, d), off(i, e), off(i + 1, e), h, h, ink) : quad('solid', off(i, e), off(i + 1, e), off(i, d), off(i + 1, d), h, h, ink))
      far += long
      flat(0, 15, 3.4, kerb[Math.floor(far / 40) % 2])
      flat(18, 23, 2.6, C.edge)
      const [nx, ny] = normal(i)
      for (const [y0, y1] of tall === 20 ? [[0, 20]] : [[9, 15], [19, tall]]) {
        for (const [d, f] of [[-2.5, 1], [-7.5, -1]]) {
          const [p, q] = [off(i, d), off(i + 1, d)], up = [nx * f, 0, ny * f]
          quad('solid', p, q, p, q, y0, y1, C.rail, up)
          quad('solid', q, p, q, p, y0, y1, C.rail, up)
        }
        flat(-7.5, -2.5, y1, C.rail)
      }
      if (i % 2 === 0) put(post, ...((p) => [p[0], 0, p[1]])(off(i, -9)), -Math.atan2(b - y, a - x), 1, (tall + 3) / 29)
    }
  })
  yield
  // The river's banks, and a low wooden rail where the bridge ends.
  for (const [[x0, y0], , [x1, y1]] of river) {
    for (const [a, b] of [[x0 - 14, x0], [x1, x1 + 14]]) quad('solid', [a, y0], [b, y0], [a, y1], [b, y1], 2.4, 2.4, '#eadfca')
    const end = Math.abs(y0 - A.cy) < Math.abs(y1 - A.cy) ? y0 : y1, plank = solid([[box(x1 - x0 + 40, 7, 8, 0, 21, 0), '#8a5636'], ...[-0.5, -0.17, 0.17, 0.5].map((f) => [box(9, 26, 9, f * (x1 - x0 + 24), 11, 0), '#5a3522'])])
    put(plank, (x0 + x1) / 2, 0, end, 0)
  }
  for (const [x, y, h] of A.jumps) for (const s of [-1, 1]) {
    const slope = new THREE.Shape([[-JUMP.half, 0], [JUMP.half, 0], [JUMP.half, JUMP.high]].map(([a, b]) => new THREE.Vector2(a, b)))
    const ramp = solid([[new THREE.ExtrudeGeometry(slope, { depth: h * 2, bevelEnabled: false }).translate(0, 0, -h), '#e0803a'], ...[-0.62, 0, 0.62].flatMap((f) => [-1, 1].map((e) => [box(30, 1.6, 9).rotateY(e * 0.7).translate(0, 0, e * 10).rotateZ(Math.atan2(JUMP.high, JUMP.half * 2)).translate(8, JUMP.high * 0.62, f * h), '#fff4e6']))])
    put(ramp, x + s * JUMP.from, 1.8, y, s > 0 ? Math.PI : 0, 1, 1, 'clean')
  }
  // Rubber from battles gone by: rings and swerves.
  for (let i = 0; i < 90; i++) {
    const x = A.cx + (rnd() - 0.5) * A.size[0], y = A.cy + (rnd() - 0.5) * A.size[1], r = 60 + rnd() * 150, from = rnd() * TAU, n = 12 + Math.floor(rnd() * 26), turn = rnd() < 0.5 ? -1 : 1
    const spot = (j, d) => { const a = from + (turn * j * 11) / r; return [x + Math.cos(a) * (r + d), y + Math.sin(a) * (r + d)] }
    for (const w of [-14, 14]) for (let j = 0; j < n; j++) {
      const q = [[j, w - 4], [j, w + 4], [j + 1, w - 4], [j + 1, w + 4]].map(([a, b]) => spot(a, b))
      if (q.some(([a, b]) => room(A, a, b) < 14 || wet(A, a, b, -18))) continue
      const h = heap(q[0][0], q[0][1], C.kerb ? 'rubber' : 'ruts')
      for (const m of turn > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) {
        h.position.push(q[m][0], 2.4 + (i % 5) * 0.06, q[m][1])
        if (!C.kerb) h.normal.push(0, 1, 0)
      }
    }
  }
}
/** What stands round it: stands full of people, tents, vans, tyres along the walls. T: { put, person, free(x, y, r, h, clear), take, C, crowd }. */
export function* arenaCrowd(A, { put, person, free, take, C, bits, place }) {
  const [rim] = wallsOf(A), out = (i, d) => { const n = rim.length, [a, b] = rim[(i - 1 + n) % n], [c, e] = rim[(i + 1) % n], l = Math.hypot(c - a, e - b) || 1, [x, y] = rim[i % n]; return [x + ((e - b) / l) * d, y - ((c - a) / l) * d, Math.atan2(e - b, c - a)] }
  const stand = SCENERY.stand(C.roof)
  let stands = 0
  for (let i = 0; i < rim.length; i += 4) {
    const [x, y, h] = out(i, 105), turn = -h + Math.PI
    if (rnd() < 0.25 || !free(x, y, 150, 128, 0)) continue
    take(x, y, 165)
    stands++
    // Its seats look at the floor.
    const t = turn + Math.PI
    put(stand, x, 0, y, t)
    for (let j = 0; j < 80; j++) {
      const row = j % 5, a = (rnd() - 0.5) * 255, b = 36 - row * 18
      person(x + Math.cos(t) * a + Math.sin(t) * b, 12 + row * 11, y - Math.sin(t) * a + Math.cos(t) * b)
    }
  }
  yield
  for (let i = 0; i < rim.length; i += 2) {
    const [x, y, h] = out(i, 40)
    if (rnd() < 0.3 || !free(x, y, 20, 20, 0)) continue
    for (let j = 0; j < 7; j++) { const a = (rnd() - 0.5) * 60, b = (rnd() - 0.5) * 16; person(x + Math.cos(h) * a - Math.sin(h) * b, 0, y + Math.sin(h) * a + Math.cos(h) * b) }
  }
  for (let i = 1; bits.length && i < rim.length; i += 3) {
    const m = pick(bits), [x, y] = out(i, 34 + m.r)
    if (!free(x, y, m.r, m.h, 0)) continue
    take(x, y, m.r + 4)
    place(m, x, y, m.light ? 0 : (rnd() - 0.5) * 1.2)
  }
  yield
  const vans = C.van.map(SCENERY.van), tents = C.tent.map(SCENERY.tent)
  for (let i = 0; i < 70 * Math.max(0.5, C.busy); i++) {
    const [x, y] = out(Math.floor(rnd() * rim.length), 90 + rnd() * 260), van = rnd() < C.vans
    if (!free(x, y, 48, van ? 46 : 72, 0)) continue
    take(x, y, 50)
    put(pick(van ? vans : tents), x, 0, y, rnd() * TAU)
  }
  const tyres = (C.kerb ?? ['#3a3048', '#e8604c']).map((c) => SCENERY.tyre(c))
  // Tyres at the ends of the walls and round the blocks, where cars run into them.
  for (const line of wallsOf(A).slice(1)) for (let i = 0; i < line.length; i += 1) {
    const [x, y] = line[i], [a, b] = line[(i + 1) % line.length]
    if (Math.hypot(a - x, b - y) > 14) continue
    for (const h of [6, 17]) put(tyres[i % 2], x, h, y)
  }
  return stands
}
/** Where the crown begins: a ring of gold on the floor. */
export const crownSpot = () => new THREE.RingGeometry(62, 72, 48)
