// Palm Bay's outer racing line runs clockwise around the island. The two
// outside forks form the west and east coasts. The shorter roads climb inland.
import { H, N, W, at, clamp } from './sim.js'
import { CROSSINGS } from './crossings.js'

const CELL = 12, MARGIN = 1200, BLOCK = 8, RANGE = 1350
const cache = new Map()

// A segment further than the nearest vertex plus twice the block radius
// cannot be nearest to any cell in this block. Allow for segment length too.
function candidates(edges, x, z) {
  let best = RANGE ** 2
  for (const e of edges) best = Math.min(best, (x - e.x) ** 2 + (z - e.z) ** 2)
  const radius = Math.sqrt(best) + Math.SQRT2 * BLOCK * CELL
  return edges.filter(e => (x - e.x) ** 2 + (z - e.z) ** 2 <= (radius + e.length) ** 2)
}

export function palmIsland(ways) {
  return coastalOutline('palm', ways)
}

export function coastalOutline(id, ways) {
  if (cache.has(id)) return cache.get(id)
  const outline = [], tide = CROSSINGS.palm
  for (let k = 0; k < N; k++) {
    const fork = ways.find(w => w.ka === k)
    if (fork) {
      for (let i = 0; i < fork.pts.length - 1; i += 2) outline.push([...fork.pts[i], -1])
      k = fork.kb - 1
    } else if (k % 2 === 0 || Math.abs(k - tide.k) < tide.reach + 2) outline.push([...at(k), k])
  }
  const edges = outline.map(([x, z, k], i) => {
    const [b, c] = outline[(i + 1) % outline.length], dx = b - x, dz = c - z
    return { x, z, k, dx, dz, length: Math.hypot(dx, dz), inv: 1 / Math.max(.001, dx * dx + dz * dz) }
  })
  // Signed distance to the nearest segment and how much of the tide reaches
  // this point. Both fields are continuous across road, verge and open sea.
  const nx = Math.ceil((W + MARGIN * 2) / CELL), nz = Math.ceil((H + MARGIN * 2) / CELL)
  const shore = new Float32Array(nx * nz), surge = new Float32Array(nx * nz)
  const blocks = []
  for (let j = 0; j < nz; j++) {
    const z = (j + .5) * CELL - MARGIN
    const cuts = edges.filter(e => (e.z > z) !== (e.z + e.dz > z)).map(e => e.x + e.dx * (z - e.z) / e.dz)
    if (j % BLOCK === 0) {
      for (let i = 0; i < nx; i += BLOCK) {
        blocks[i / BLOCK] = candidates(edges, (i + BLOCK / 2) * CELL - MARGIN, (j + BLOCK / 2) * CELL - MARGIN)
      }
    }
    for (let i = 0; i < nx; i++) {
      const x = (i + .5) * CELL - MARGIN, p = j * nx + i
      let best = RANGE ** 2, k = -1, inside = false
      for (const cut of cuts) if (x > cut) inside = !inside
      for (const e of blocks[Math.floor(i / BLOCK)]) {
        const a = x - e.x, b = z - e.z
        const f = clamp((a * e.dx + b * e.dz) * e.inv, 0, 1)
        const d = (a - f * e.dx) ** 2 + (b - f * e.dz) ** 2
        if (d < best) { best = d; k = e.k + f }
      }
      shore[p] = (inside ? 1 : -1) * Math.sqrt(best)
      const t = Math.min(1, Math.abs(k - tide.k) / tide.reach)
      surge[p] = (1 - t * t) ** 2
    }
  }
  const distance = (x, z) => {
    const a = clamp((x + MARGIN) / CELL - .5, 0, nx - 1.001), b = clamp((z + MARGIN) / CELL - .5, 0, nz - 1.001)
    const i = Math.floor(a), j = Math.floor(b), p = j * nx + i, u = a - i, v = b - j
    return (shore[p] * (1 - u) + shore[p + 1] * u) * (1 - v) + (shore[p + nx] * (1 - u) + shore[p + nx + 1] * u) * v
  }
  const cached = { nx, nz, wide: nx * CELL, deep: nz * CELL, margin: MARGIN, distance, shore, surge }
  cache.set(id, cached)
  return cached
}
