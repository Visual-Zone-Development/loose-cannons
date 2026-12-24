// What the Chaos cup's events look like: see events.js for what they do.
import { THREE, cyl, box, lumpy, solid, toGeometry } from './models.js'
import { EVENT, crackSpan, placed, slabAt } from './events.js'
import { N, LIMIT, START, clamp } from './sim.js'
import { WAY } from './ways.js'

const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), lit = new THREE.MeshLambertMaterial({ vertexColors: true })
const sea = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide })
glow.userData.kind = lit.userData.kind = sea.userData.kind = 'rigid'
const mesh = (parts, material = lit, shadow = false) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, material !== lit)), material)
  m.castShadow = shadow
  return m
}
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false })
const disc = (r, material) => new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), material)
const ring = (a, b, material) => new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-Math.PI / 2), material)

/** A crack from off a to off b, along x its length: a ragged gap that wanders, narrow at both ends. grow: that much more all round. */
function crackShape(a, b, long, grow, seed) {
  const n = Math.max(5, Math.round((b - a) / 21)), up = [], down = [], wild = (i, k) => ((Math.sin(i * 12.9898 + seed * 7.13 + k * 78.233) * 43758.5453) % 1)
  for (let i = 0; i <= n; i++) {
    const z = a + ((b - a) * i) / n, end = i === 0 || i === n, thin = end ? 0.1 : i === 1 || i === n - 1 ? 0.62 : 0.92, mid = end ? 0 : wild(i, 1) * 8
    up.push([mid + (long / 2) * thin * (0.82 + 0.3 * Math.abs(wild(i, 2))) + grow, z + (end ? (i ? grow : -grow) : wild(i, 3) * 5)])
    down.push([mid - (long / 2) * thin * (0.82 + 0.3 * Math.abs(wild(i, 4))) - grow, z + (end ? (i ? grow : -grow) : wild(i, 5) * 5)])
  }
  return new THREE.ShapeGeometry(new THREE.Shape([...up, ...down.reverse()].map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)
}
/** Thin cracks running out of the gap into the road. */
function branches(a, b, long, seed) {
  return Array.from({ length: 6 }, (_, i) => {
    const z = a + (b - a) * (0.12 + 0.15 * i), way = i % 2 ? 1 : -1, far = 34 + ((seed * 31 + i * 17) % 26), x = way * long * 0.38
    return [new THREE.ShapeGeometry(new THREE.Shape([[x, -z - 5], [x + way * far * 0.5, -z + 9], [x + way * far, -z + 2], [x + way * far * 0.5, -z + 15], [x, -z + 5]].map(([p, q]) => new THREE.Vector2(p, q)))).rotateX(-Math.PI / 2), '#24121f']
  }).filter(([g]) => g.attributes.position.count > 2)
}
function crackOf(q) {
  const [a, b] = crackSpan(q), { long, slab: [, wide, far] } = EVENT.quake, g = new THREE.Group(), o = slabAt(q), seed = (q.i ?? q.k) % 97
  const pit = mesh([...branches(a, b, long, seed), [crackShape(a, b, long, 6, seed).translate(0, 0.4, 0), '#ffa24a'], [crackShape(a, b, long, 1, seed).translate(0, 0.9, 0), '#6e2a1c'], [crackShape(a, b, long * 0.84, -1, seed).translate(4, 1.4, 0), '#150915']], glow)
  const slope = box(far, 5, wide * 2).rotateZ(Math.atan2(20, far)).translate(-long / 2 - far / 2 + 4, 10, o), mark = (x) => box(9, 5.6, wide * 1.3).rotateZ(Math.atan2(20, far)).translate(-long / 2 - far / 2 + x, 10.4 + (x - 4) * (20 / far), o)
  const slab = mesh([[slope, '#f0b63f'], [mark(-16), '#2a1c3a'], [mark(4), '#2a1c3a'], [mark(24), '#2a1c3a']], lit, true)
  g.add(pit, slab)
  g.userData = { pit, slab }
  return g
}
function rockModel() {
  const g = new THREE.Group(), rock = mesh([[lumpy(30, 1, 0.22), '#6b4f5e'], [lumpy(26, 0, 0.3).translate(7, 6, 5), '#ff7a2a'], [lumpy(13, 0, 0.2).translate(-11, 13, 10), '#ffcf4a']], glow)
  const tail = mesh([[new THREE.ConeGeometry(24, 190, 7).translate(0, 105, 0), '#ff7a1f'], [new THREE.ConeGeometry(13, 130, 7).translate(0, 76, 4), '#ffe07a']], glow)
  tail.rotation.z = -0.42
  g.add(rock, tail)
  g.userData = { rock }
  return g
}
const craterModel = () => mesh([[new THREE.CylinderGeometry(EVENT.meteor.crater + 7, EVENT.meteor.crater + 11, 3, 13).translate(0, 1.2, 0), '#8a7488'], [new THREE.CylinderGeometry(EVENT.meteor.crater - 1, EVENT.meteor.crater - 1, 1, 13).translate(0, 3, 0), '#2a1a30'], [cyl(30, 30, 1, 10, 4, 3.5, 3), '#170d1e'], [lumpy(13, 0, 0.2).scale(1, 0.6, 1).translate(4, 6, 4), '#ff8a3a'], ...[0.4, 1.9, 3.3, 4.8].map((a) => [lumpy(8, 0, 0.3).translate(Math.cos(a) * 58, 4, Math.sin(a) * 58), '#a48fa2'])], glow)
/** The front of the wave, breaking at x = 0, and one stretch of the water behind it. Low and clear enough to see the cars in it. */
function swellModel(front) {
  const wide = LIMIT * 2 + 70, n = 34, g = new THREE.Group(), foam = [], at = (i) => (i / n - 0.5) * wide, bow = (i) => Math.sin(i * 0.9) * 7 + Math.sin(i * 2.3 + 1) * 5
  if (!front) {
    g.add(mesh([[new THREE.BoxGeometry(100, 3, wide - 10).translate(-46, 7, 0), '#3fa9d8']], sea))
    for (let i = 0; i < 26; i++) foam.push([lumpy(5 + ((i * 7) % 6), 0, 0.3).scale(1, 0.3, 1.5).translate(-8 - ((i * 61) % 84), 9, (((i * 0.618) % 1) - 0.5) * (wide - 40)), i % 3 ? '#c9f1fc' : '#ffffff'])
  } else {
    const strip = (profile, colour) => {
      const p = []
      for (let i = 0; i < n; i++) for (let q = 1; q < profile.length; q++) {
        const [[a, b], [c, d]] = [profile[q - 1], profile[q]], [z0, z1, m, k] = [at(i), at(i + 1), bow(i), bow(i + 1)]
        p.push(a + m, b, z0, c + m, d, z0, a + k, b, z1, c + m, d, z0, c + k, d, z1, a + k, b, z1)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      return [geo, colour]
    }
    g.add(mesh([strip([[-96, 9], [-58, 17], [-26, 30]], '#3fa9d8'), strip([[-26, 30], [-6, 36], [8, 30]], '#8adcf4'), strip([[8, 30], [14, 16], [18, 3]], '#1f7fb4')], sea))
    for (let i = 0; i <= n * 2; i++) {
      const f = i / 2, r = 5 + ((i * 7) % 5)
      foam.push([lumpy(r, 0, 0.2).translate(4 + bow(f) - ((i * 5) % 11), 35 + ((i * 3) % 5), at(f)), '#ffffff'], [lumpy(r * 0.8, 0, 0.2).translate(20 + bow(f) + ((i * 11) % 13), 4, at(f)), i % 3 ? '#ffffff' : '#c9f1fc'])
    }
  }
  g.add(mesh(foam, glow))
  return g
}
function saucerModel() {
  const g = new THREE.Group(), body = new THREE.Group()
  const lights = Array.from({ length: 10 }, (_, i) => [new THREE.IcosahedronGeometry(5.5, 1).translate(Math.cos((i / 10) * Math.PI * 2) * 60, -3, Math.sin((i / 10) * Math.PI * 2) * 60), '#ffcf33'])
  body.add(mesh([[cyl(40, 72, 12, 22, 0, 8, 0), '#c3cde2'], [cyl(72, 44, 11, 22, 0, -4, 0), '#7c88a6'], [cyl(30, 38, 6, 18, 0, 16, 0), '#8f9bb8']], lit, true), mesh([[new THREE.SphereGeometry(28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 17, 0), '#7ee6ff'], [new THREE.SphereGeometry(9, 8, 6).translate(-9, 34, 13), '#e6fbff'], ...lights], glow))
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(24, EVENT.ufo.size, 1, 30, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#b8ff8a', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))
  const pool = disc(EVENT.ufo.size, flat('#c9ff9a', 0.4)), rim = ring(EVENT.ufo.size - 6, EVENT.ufo.size, flat('#eaffc8', 1))
  pool.position.y = 4.4
  rim.position.y = 4.8
  for (const m of [beam, pool, rim]) m.renderOrder = 3
  g.add(body, beam, pool, rim)
  g.userData = { body, beam, pool, rim }
  return g
}

/** pool, away: from view.js. Returns draw(world, dt, { puff, lights }): lights is the player's level of Big lights. */
export function createEventView(moving, pool, away) {
  const M = EVENT.meteor, shadows = pool(moving, () => {
    const g = new THREE.Group(), fill = disc(M.size, flat('#1a0f26', 0.6)), rim = ring(M.size - 6, M.size, flat('#ffb347', 1)), closing = ring(0.93, 1, flat('#ffe27a', 1))
    for (const m of [fill, rim, closing]) m.renderOrder = 3
    g.add(fill, rim, closing)
    g.userData = { fill, closing }
    return g
  }, away)
  const rocks = pool(moving, rockModel, away), craters = pool(moving, craterModel, away), fronts = pool(moving, () => swellModel(true), away), swells = pool(moving, () => swellModel(false), away), saucers = pool(moving, saucerModel, away), cracks = new Map()
  const clear = () => {
    for (const g of cracks.values()) {
      moving.remove(g)
      g.traverse((m) => m.geometry?.dispose())
    }
    cracks.clear()
  }
  return (world, dt, { puff, lights = 0 }) => {
    const st = world?.event, t = world?.t ?? 0
    // Cracks are cut to their road, so each has a mesh of its own while it is there.
    for (const [q, g] of cracks) if (!st?.cracks.includes(q)) {
      moving.remove(g)
      g.traverse((m) => m.geometry?.dispose())
      cracks.delete(q)
    }
    if (!st && cracks.size) clear()
    for (const q of st?.cracks ?? []) {
      if (!cracks.has(q)) {
        const g = crackOf(q)
        g.traverse((m) => (m.frustumCulled = false))
        moving.add(g)
        cracks.set(q, g)
      }
      const g = cracks.get(q), { pit, slab } = g.userData, open = q.shut !== undefined ? clamp(q.shut / 0.5, 0, 1) : clamp(q.age / 0.25, 0, 1)
      g.position.set(q.x, 4.2, q.y)
      g.rotation.y = -q.h
      g.visible = !away(g.position)
      // First a thin blinking line, then the whole gap.
      pit.scale.x = q.age < 0 ? 0.13 + 0.05 * Math.sin(t * 26) : 0.13 + 0.87 * open
      slab.scale.y = Math.max(0.05, open)
      slab.visible = q.age > 0
      if (q.age < 0 && dt > 0 && Math.random() < dt * 22 && g.visible) {
        const [a, b] = crackSpan(q), o = a + Math.random() * (b - a)
        puff(q.x - Math.sin(q.h) * o, q.y + Math.cos(q.h) * o, 0, 0, 0.7, 9, '#cbb6a6', 6, 50)
      }
    }
    const see = M.show + M.more * lights, falling = (st?.rocks ?? []).filter((q) => q.t < see)
    shadows(falling.length, (g, i) => {
      const q = falling[i], f = clamp(1 - q.t / see, 0, 1)
      g.position.set(q.x, 4.6, q.y)
      g.userData.fill.scale.setScalar(0.35 + 0.65 * f)
      g.userData.closing.scale.setScalar(M.size * (2.1 - 1.1 * f))
    })
    const near = falling.filter((q) => q.t < 0.75)
    rocks(near.length, (g, i) => {
      const q = near[i], up = q.t * 760
      g.position.set(q.x + up * 0.42, 18 + up, q.y)
      g.userData.rock.rotation.set(t * 5 + q.turn, t * 3, 0)
    })
    const lying = st?.craters ?? []
    craters(lying.length, (m, i) => {
      const q = lying[i], f = Math.min(1, q.age * 6, (M.lasts - q.age) * 1.5)
      m.position.set(q.x, 3.4, q.y)
      m.rotation.y = q.turn
      m.scale.set(f, 1, f)
      if (q.age < 4 && dt > 0 && Math.random() < dt * 5) puff(q.x, q.y, 0, 0, 1, 8, '#6d6072', 14, 60)
    })
    // The wave follows the road, and every way that is as far round, though not where that is still one road with the track.
    const lines = [[], []]
    if (st?.wave) for (const back of [0, 9, 17]) {
      const k = START + st.wave.p - back, on = ((k % N) + N) % N, to = lines[back ? 1 : 0]
      to.push([placed(null, on, 0), 1])
      for (const way of world.ways) {
        const f = (on - way.ka) / (way.kb - way.ka)
        if (f > 0.07 && f < 0.92) to.push([placed(way, f * (way.pts.length - 2), 0), (WAY.half + WAY.verge + 35) / (LIMIT + 35)])
      }
    }
    fronts(lines[0].length, (g, i) => {
      const [{ x, y, h }, wide] = lines[0][i]
      g.position.set(x, 3, y)
      g.rotation.y = -h
      g.scale.set(1, 0.92 + 0.1 * Math.sin(t * 7 + i), wide)
      if (dt > 0 && Math.random() < dt * 40) {
        const o = (Math.random() - 0.5) * LIMIT * 2 * wide
        puff(x - Math.sin(h) * o + Math.cos(h) * 18, y + Math.cos(h) * o + Math.sin(h) * 18, Math.cos(h) * 260, Math.sin(h) * 260, 0.45, 8, Math.random() < 0.5 ? '#ffffff' : '#bfeaff', 26, 60)
      }
    })
    swells(lines[1].length, (g, i) => {
      const [{ x, y, h }, wide] = lines[1][i]
      g.position.set(x, 3 + Math.sin(t * 5 + i * 2), y)
      g.rotation.y = -h
      g.scale.set(1, 1, wide)
    })
    const q = st?.saucer
    saucers(q ? 1 : 0, (g) => {
      const { body, beam, pool: floor, rim } = g.userData, come = clamp(q.t / 0.9, 0, 1), go = clamp((EVENT.ufo.stays - q.t) / 0.5, 0, 1), high = 185 + (1 - Math.min(come, go)) * 700, ready = q.t >= EVENT.ufo.arrives
      g.position.set(q.x, 0, q.y)
      body.position.y = high
      body.rotation.set(Math.sin(t * 2) * 0.1, t * 1.6, Math.cos(t * 2.3) * 0.1)
      beam.scale.y = high - 8
      // Blinking until it can take hold of anyone.
      const show = go >= 1 && (ready || (t * 9) % 1 < 0.5)
      beam.visible = floor.visible = show && come >= 1
      rim.visible = go >= 1
      floor.material.opacity = ready ? 0.42 : 0.18
    })
  }
}
