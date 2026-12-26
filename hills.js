// The lie of the land on tracks that have hills: one height for every spot. Each road lies on a ledge of its own;
// where two roads are at different heights there is a cliff between them. The land climbs away from the camera, so
// the cliff faces show and no road is hidden behind one. The rules read slopes here; land.js bends the picture.
import { coastalOutline, palmIsland } from './island.js'
import { course } from './course.js'
import { WAY } from './ways.js'
import { MAPS } from './tracks.js'
import { H, LIMIT, N, TRACKS, W, at, clamp, trackId } from './sim.js'

export const HILLS = {
  rise: 0.34, // how much higher the land is for each unit up the map
  sway: 26, // and how far it rolls from side to side
  ledge: 28, // flat ground past the barrier
  sharp: 7, // how suddenly one ledge gives way to the next
  steep: 0.62, // steeper than this is rock
  // What a slope of 1 would do to a car's top speed and pick-up. The steepest road is about 0.6.
  top: 0.14, accel: 0.4
}
const CELL = 36
export const PAD = 900
const smooth = (x, z) => (H - z) * HILLS.rise + HILLS.sway * (Math.sin(x / 420) + Math.sin(z / 370 + x / 900))

function build() {
  const { ways = [], cut } = course(), mark = MAPS.find((q) => q.id === trackId)?.landmark, pts = [], sea = TRACKS[trackId].setting === 'seaside'
  const island = trackId === 'palm' && palmIsland(ways)
  const cliffs = trackId === 'driftwood' && coastalOutline(trackId, ways)
  const elevation = cliffs ? (x, z) => 154 + 31 * Math.sin(x / 520) + .64 * Math.max(0, cliffs.distance(x, z)) : island ? (x, z) => Math.max(0, island.distance(x, z) - 175) * .61 : smooth
  // Everything that must lie flat: [x, z, how much nearer than the road it has to be, height].
  const add = (x, z, less) => pts.push(x, z, less - LIMIT - HILLS.ledge, elevation(x, z))
  for (let k = 0; k < N; k += 5) add(...at(k), 0)
  for (const w of ways) for (let i = 0; i < w.pts.length; i += 5) add(...w.pts[i], LIMIT - WAY.half - WAY.verge)
  if (cut) for (let t = 0; t <= cut.long; t += 45) add(cut.x + cut.ux * t, cut.y + cut.uy * t, 60)
  // A landmark stands on level ground.
  if (mark) for (let i = 0; i < 6; i++) pts.push(mark.x, mark.z + 14, -190, elevation(mark.x, mark.z))
  const shore = H - 190
  if (sea && !cliffs) for (let x = -PAD; x < W + PAD; x += 120) pts.push(x, H - 100, -90, 0)
  const nx = Math.ceil((W + PAD * 2) / CELL), nz = Math.ceil((H + PAD * 2) / CELL), data = new Float32Array(nx * nz), n = pts.length, road = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * CELL - PAD, z = (j + 0.5) * CELL - PAD
    if (cliffs || (sea && z > shore)) continue
    let sum = 0, all = 0, near = 1e9
    for (let q = 0; q < n; q += 4) {
      const dx = pts[q] - x, dz = pts[q + 1] - z, d = Math.max(0, Math.sqrt(dx * dx + dz * dz) + pts[q + 2]) / 60, d2 = d * d, weight = 1 / (d2 * d2 * d2 * d + 0.02)
      if (d < near) near = d
      sum += weight * pts[q + 3]
      all += weight
    }
    if (near < 0.5) road.push(j * nx + i)
    // Rough where nobody drives.
    const rough = Math.min(1, near)
    const level = island ? Math.min(sum / all, elevation(x, z)) : sum / all
    data[j * nx + i] = level + (island && level < 30 ? 0 : rough) * (Math.sin(x / 31 + Math.sin(z / 47) * 2) * 7 + Math.sin(z / 29 + Math.sin(x / 53) * 2.3) * 7 + Math.sin(x / 95) * Math.cos(z / 110) * 16)
  }
  // Where two roads join, their ledges meet: ease one into the other.
  for (let pass = 0; pass < 10; pass++) {
    const eased = road.map((o) => (data[o] * 2 + data[o - 1] + data[o + 1] + data[o - nx] + data[o + nx]) / 6)
    road.forEach((o, i) => (data[o] = eased[i]))
  }
  // Leave a rocky shelf beyond the rail, then drop to the breakers.
  // The lighthouse has a headland of its own, even outside the racing line.
  if (cliffs) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i + .5) * CELL - PAD, z = (j + .5) * CELL - PAD
    const shelf = Math.max(cliffs.distance(x, z) + 248, 174 - Math.hypot(x - mark.x, z - mark.z))
    const edge = clamp(1 + shelf / 92, 0, 1)
    const distance = Math.hypot(x - mark.x, z - mark.z)
    const flat = Math.max(0, distance - 124) * .6, base = elevation(mark.x, mark.z)
    data[j * nx + i] = edge * clamp(elevation(x, z), base - flat, base + flat)
  }
  // The ice sits on a level basin at the end of the climb.
  if (trackId === 'pinewood') for (let i = 0; i < data.length; i++) {
    const above = data[i] - 700
    data[i] -= clamp(above, -120, 120)
  }
  // Ease the castle's terrace into the dune without raising the beach.
  if (island) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const d = Math.hypot((i + .5) * CELL - PAD - mark.x, (j + .5) * CELL - PAD - mark.z)
    const w = clamp((215 - d) / 100, 0, 1)
    if (w) data[j * nx + i] += (elevation(mark.x, mark.z) - data[j * nx + i]) * w
  }
  /** Height of the ground at a spot, as the picture has it. */
  const height = (x, z) => {
    const u = clamp((x + PAD) / CELL - 0.5, 0, nx - 1.001), v = clamp((z + PAD) / CELL - 0.5, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * nx + i
    return (data[o] * (1 - f) + data[o + 1] * f) * (1 - g) + (data[o + nx] * (1 - f) + data[o + nx + 1] * f) * g
  }
  return {
    data, nx, nz, x: -PAD, z: -PAD, wide: nx * CELL, deep: nz * CELL, height, smooth: island || cliffs || trackId === 'pinewood' ? height : smooth,
    steep: (x, z) => Math.hypot(height(x + 25, z) - height(x - 25, z), height(x, z + 25) - height(x, z - 25)) / 50,
    /** How steeply the ground climbs in direction h: 0.1 is one up for ten along. */
    slope: (x, z, h) => (height(x + Math.cos(h) * 40, z + Math.sin(h) * 40) - height(x - Math.cos(h) * 40, z - Math.sin(h) * 40)) / 80
  }
}
let made = null, madeFor = null
/** The current track's land, or null where it is flat. */
export function hillsHere() {
  if (madeFor !== trackId) {
    madeFor = trackId
    made = TRACKS[trackId].hills ? build() : null
  }
  return made
}
/** The handling C on the slope car s is on: a little slower up, a little quicker down. */
export function climbing(s, C) {
  const q = hillsHere()
  if (!q) return C
  const up = clamp(q.slope(s.x, s.y, Math.atan2(s.vy, s.vx)), -0.5, 0.5)
  return { ...C, top: C.top * (1 - up * HILLS.top), accel: C.accel * (1 - up * HILLS.accel) }
}
