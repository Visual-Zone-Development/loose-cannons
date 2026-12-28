// Makes new race tracks, a different one for every number. The road runs round the outside of a random
// branching shape on a grid, so it always closes, never crosses itself and is nearly all bends.
import { GOOD, MAPS } from './tracks.js'
import { TRACKS, even, setTrack, spline, wrap } from './sim.js'

/** cell: how far apart neighbouring stretches of road lie. A track is `cells` shapes of 2 by 2 of them. */
const MAKER = { half: 155, verge: 50, cell: 800, cells: [4, 6], wide: 4, tall: 3, weave: [80, 190], edge: 620, closest: 436, tightest: 118, start: 46, ramp: 58, longest: 135, shortest: 1150, round: 20, loop: 92 }
const SETTINGS = ['circuit', 'forest', 'seaside', 'dusk']
const FIRST = ['Copper', 'Foxglove', 'Tumble', 'Marrow', 'Bramble', 'Kettle', 'Magpie', 'Saffron', 'Thistle', 'Pepper', 'Juniper', 'Biscuit', 'Otter', 'Cinder', 'Plum', 'Walnut']
const LAST = ['Loop', 'Bends', 'Hollow', 'Ring', 'Twist', 'Run', 'Corners', 'Mile', 'Park', 'Circuit']

/** A closed list of corners round a random tree of cells. */
function outline(rnd) {
  const { wide, tall, cells, cell, weave } = MAKER, key = (x, y) => `${x},${y}`
  const inTree = new Map(), links = new Set(), list = [[Math.floor(rnd() * wide), Math.floor(rnd() * tall)]]
  inTree.set(key(...list[0]), 1)
  const want = cells[0] + Math.floor(rnd() * (cells[1] - cells[0] + 1))
  for (let tries = 0; list.length < want && tries < 400; tries++) {
    // Mostly from the newest cell, so it winds instead of clumping.
    const [x, y] = list[rnd() < 0.65 ? list.length - 1 : Math.floor(rnd() * list.length)], [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)], a = x + dx, b = y + dy
    if (a < 0 || b < 0 || a >= wide || b >= tall || inTree.has(key(a, b))) continue
    inTree.set(key(a, b), 1)
    list.push([a, b])
    links.add(`${key(x, y)}>${key(a, b)}`).add(`${key(a, b)}>${key(x, y)}`)
  }
  // Walk round the tree with it always on the right: each cell is four grid points.
  const joined = (x, y, dx, dy) => links.has(`${key(x, y)}>${key(x + dx, y + dy)}`)
  const nextOf = (px, py) => {
    const cx = px >> 1, cy = py >> 1, right = px & 1, low = py & 1
    if (!right && !low) return joined(cx, cy, 0, -1) ? [px, py - 1] : [px + 1, py]
    if (right && !low) return joined(cx, cy, 1, 0) ? [px + 1, py] : [px, py + 1]
    if (right && low) return joined(cx, cy, 0, 1) ? [px, py + 1] : [px - 1, py]
    return joined(cx, cy, -1, 0) ? [px - 1, py] : [px, py - 1]
  }
  const from = [list[0][0] * 2, list[0][1] * 2], path = []
  let p = from
  do {
    path.push(p)
    p = nextOf(...p)
  } while (p[0] !== from[0] || p[1] !== from[1])
  // Push whole rows and columns of the grid to and fro, so that every stretch weaves and neighbours stay as far apart.
  // Now and then two in a row go the same way, which leaves a straight.
  const pushes = (n) => {
    let way = rnd() < 0.5 ? -1 : 1
    return Array.from({ length: n }, () => (way = rnd() < 0.84 ? -way : way) * (weave[0] + rnd() * (weave[1] - weave[0])))
  }
  const across = pushes(tall * 2), along = pushes(wide * 2), lean = (rnd() - 0.5) * 0.3
  return path.map(([x, y]) => {
    const u = x * cell, v = y * cell * 0.94
    return [u + v * lean + across[y] + (rnd() - 0.5) * 50, v + along[x] + (rnd() - 0.5) * 50]
  })
}

/** Every stretch that is nearly straight, longest first: [first point, how many]. */
function straights(S) {
  const N = S.length, dir = (i) => Math.atan2(S[(i + 3 + N) % N][1] - S[(i - 3 + N) % N][1], S[(i + 3 + N) % N][0] - S[(i - 3 + N) % N][0])
  const flat = S.map((_, i) => Math.abs(wrap(dir(i + 4) - dir(i - 4))) < 0.13), from = flat.indexOf(false), out = []
  for (let i = 0, n = 0; i <= N; i++) {
    if (i < N && flat[(from + i) % N]) n++
    else {
      if (n) out.push([(from + i - n) % N, n])
      n = 0
    }
  }
  return out.sort((a, b) => b[1] - a[1])
}
/** A quick look at the outline: two stretches that come this close will not be put right by laying it out. */
function tangled(P) {
  const n = P.length, Q = P.flatMap((p, i) => [0, 1, 2, 3].map((j) => [p[0] + ((P[(i + 1) % n][0] - p[0]) * j) / 4, p[1] + ((P[(i + 1) % n][1] - p[1]) * j) / 4]))
  for (let i = 0; i < Q.length; i++) for (let j = i + 8; j < Q.length - Math.max(0, 8 - i); j++) if (Math.hypot(Q[i][0] - Q[j][0], Q[i][1] - Q[j][1]) < MAKER.closest - 40) return true
  return false
}
function sound(S) {
  const N = S.length
  for (let i = 0; i < N; i += 4) {
    for (let j = i + MAKER.loop; j < N - Math.max(0, MAKER.loop - i); j += 4) if (Math.hypot(S[i][0] - S[j][0], S[i][1] - S[j][1]) < MAKER.closest) return false
    const [a, b, c] = [S[(i - 5 + N) % N], S[i], S[(i + 5) % N]], turn = Math.abs(wrap(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])))
    if (turn > 53 / MAKER.tightest) return false
  }
  return true
}

/** Corners to road: evenly spaced points, rounded all the way round until the bends are open enough to drift. */
function layOut(P) {
  let S = even(spline(P, 14))
  for (let pass = 0; pass < MAKER.round; pass++) S = S.map((p, i) => [0, 1].map((j) => (S[(i - 2 + S.length) % S.length][j] + p[j] * 2 + S[(i + 2) % S.length][j]) / 4))
  return even(S)
}
/** One of the tracks found to be good beforehand, by its place in the list. Returns its id for setTrack(). */
export function goodTrack(i) {
  const [number, ...ways] = GOOD[i % GOOD.length]
  return makeTrack(number, ways)
}
/** Whether a closed line of points goes round clockwise on the screen. */
export const clockwise = (S) => S.reduce((sum, [x, y], i) => sum + x * S[(i + 1) % S.length][1] - S[(i + 1) % S.length][0] * y, 0) > 0
/** What a number makes: name, setting, road, ramp. */
function draw(number) {
  let seed = (Math.imul(number + 11, 48271) >>> 0) % 2147483646 + 1
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 5; i++) rnd()
  const setting = SETTINGS[Math.floor(rnd() * 4)], name = `${FIRST[Math.floor(rnd() * FIRST.length)]} ${LAST[Math.floor(rnd() * LAST.length)]}`
  for (let tries = 0; ; tries++) {
    // It has never come to this, but a game must not hang: another number's track will do.
    if (tries > 4000) return draw(number + 7919)
    const P = outline(rnd)
    if (rnd() < 0.5) P.reverse()
    // The road cuts the corners, so it comes out shorter than its outline. Laying it out is the slow part.
    if (P.reduce((sum, p, i) => sum + Math.hypot(p[0] - P[(i + 1) % P.length][0], p[1] - P[(i + 1) % P.length][1]), 0) < MAKER.shortest * 10.6) continue
    if (tangled(P)) continue
    let S = layOut(P)
    if (S.length < MAKER.shortest) continue
    const x0 = Math.min(...S.map((p) => p[0])) - MAKER.edge, y0 = Math.min(...S.map((p) => p[1])) - MAKER.edge
    S = S.map(([x, y]) => [x - x0, y - y0])
    if (!sound(S)) continue
    const [first, ...others] = straights(S)
    if (!first || first[1] < MAKER.start || first[1] > MAKER.longest) continue
    // The start line goes on the longest straight, a grid's length in; the ramp on the next long one.
    const zero = first[0], N = S.length, second = others.find(([, n]) => n >= MAKER.ramp)
    S = S.map((_, i) => S[(i + zero) % N])
    // Every race goes round clockwise: a track drawn the other way is turned over, left for right, which changes
    // nothing about how it drives. Its other roads are turned over with it, see ways.js.
    const wide = Math.max(...S.map((p) => p[0])) + MAKER.edge, mirror = !clockwise(S)
    if (mirror) S = S.map(([x, y]) => [wide - x, y])
    return { name, setting, mirror, S, W: wide, H: Math.max(...S.map((p) => p[1])) + MAKER.edge, ramp: second ? ((second[0] - zero + N) % N) + 24 : 0 }
  }
}
const RACE = { race: 3, hills: true, half: MAKER.half, verge: MAKER.verge, made: true, ponds: [] }
/** The track for a number, ready for setTrack(). The same number always gives the same track. ways: the numbers of its other roads, see ways.js. Returns its id. */
export function makeTrack(number, ways = []) {
  const id = `made:${number}`
  // Left out of lists of tracks: those are the ones to pick from.
  if (!TRACKS[id]) Object.defineProperty(TRACKS, id, { value: { ...RACE, ...draw(number), ways }, enumerable: false, configurable: true })
  return id
}
// The set maps are on the list of tracks from the start, but only laid out when first driven.
for (const { id, name, number, ways } of MAPS) {
  let laid = null
  const lay = () => (laid ??= draw(number))
  TRACKS[id] = { ...RACE, name, ways, get setting() { return lay().setting }, get mirror() { return lay().mirror }, get S() { return lay().S }, get W() { return lay().W }, get H() { return lay().H }, get ramp() { return lay().ramp } }
}
// Something to stand on until the game chooses.
setTrack(MAPS[0].id)
