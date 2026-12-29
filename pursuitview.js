// Black and orange toys belong to the pursuit. Red rings and stripes show
// which lane they have picked. Every solid round inside a ring can be hit.
import { THREE, box, cyl, solid, toGeometry, painted, glow, createHealth } from './models.js'
import { FLEET, WARNING, warningMarks } from './pursuit.js'
import { clamp } from './sim.js'

const black = '#171524', steel = '#48445e', orange = '#ff6a09', gold = '#ffc230', glass = '#25436a', red = '#ff244c', white = '#fff6cc'
const mesh = (parts, material = painted) => {
  const m = new THREE.Mesh(toGeometry(solid(parts, true)), material)
  m.castShadow = m.receiveShadow = material === painted
  return m
}
const sphere = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)
const rod = (r, length, x, y, z) => cyl(r, r, length, 12).rotateZ(Math.PI / 2).translate(x, y, z)
const ring = (r, w, color, y = 3) => mesh([[new THREE.RingGeometry(r - w, r, 40).rotateX(-Math.PI / 2).translate(0, y, 0), color]], glow)
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false })

function chassis(kind) {
  const parts = [], lamps = []
  const add = (c, ...shapes) => parts.push(...shapes.map(g => [g, c]))
  const light = (c, ...shapes) => lamps.push(...shapes.map(g => [g, c]))
  const boss = kind === 'boss', buggy = kind === 'buggy'
  const lift = kind === 'picnic' ? 31 : kind === 'driftwood' ? 46 : 0
  let roof = 30, rotor
  if (kind === 'picnic') {
    // Alternating gores on the balloon and a striped bomb basket.
    for (let i = 0; i < 12; i++) {
      const arc = new THREE.SphereGeometry(32, 4, 12, i * Math.PI / 6, Math.PI / 6)
      add(i % 2 ? orange : black, arc.scale(1, 1.09, 1).translate(0, 44, 0))
    }
    add(black, cyl(10, 13, 7, 12, 0, 75, 0), box(28, 15, 24, 0, 6, 0))
    light(gold, cyl(7, 7, 2, 12, 0, 79, 0), box(30, 4, 26, 0, 11, 0))
    roof = 78
  } else if (kind === 'driftwood') {
    add(black, sphere(21, 4, 13, 0).scale(1.5, .8, .8), box(51, 8, 7, -35, 15, 0))
    add(orange, box(12, 8, 38, -53, 16, 0), box(10, 21, 5, -54, 22, 0), cyl(7, 8, 16, 10, 4, 29, 0))
    add(glass, sphere(15, 20, 17, 0).scale(1, .8, 1))
    for (const z of [-20, 20]) {
      add(orange, rod(6, 34, 0, 8, z))
      light(red, rod(5, 3, -17, 8, z))
    }
    rotor = mesh([[box(115, 2, 5), black], [box(5, 2, 115), black],
      ...[-52, 52].flatMap(x => [[box(10, 3, 5, x, 0, 0), gold], [box(5, 3, 10, 0, 0, x), gold]])])
    rotor.position.set(4, 38, 0)
    roof = 39
  } else if (kind === 'palm') {
    add(black, box(60, 12, 34, -4, 7, 0), new THREE.ConeGeometry(19, 40, 8).rotateZ(-Math.PI / 2).translate(34, 8, 0))
    add(glass, box(24, 12, 26, 7, 17, 0).rotateZ(-.08))
    for (const z of [-16, 16]) {
      add(orange, box(65, 7, 5, -3, 13, z), rod(5, 17, -32, 6, z))
      light(white, box(48, 1, 5).rotateY(Math.sign(z) * .24).translate(-57, 2, z * 1.4))
    }
    add(orange, box(24, 4, 22, 7, 24, 0))
    roof = 26
  } else {
    const length = buggy ? 58 : boss ? 103 : 80, width = buggy ? 35 : boss ? 55 : 40
    const cab = buggy ? 4 : length * .28
    add(black, box(length, 14, width, 0, 13, 0), box(length - 8, 4, width + 4, 0, 19, 0))
    add(glass, box(25, 14, width - 7, cab, 24, 0))
    add(orange, box(23, 4, width - 4, cab - 2, 32, 0), box(6, 7, width, -length / 2, 12, 0))
    light(gold, box(3, 4, width - 4, length / 2, 14, 0))
    for (const sign of [-1, 1]) {
      const z = width / 2 * sign
      for (const x of [length * .32, -length * .32, ...(buggy ? [] : [-5])]) {
        const tire = (r, d) => cyl(r, r, d, 12).rotateX(Math.PI / 2).translate(x, 11, z)
        add(black, tire(11, 12))
        add(steel, tire(8, 13))
        add(gold, tire(4, 14))
        add(orange, box(22, 3, 11, x, 22, z))
      }
      light(red, box(4, 4, 8, -length / 2 - 3, 15, z * .72))
      if (boss) add(steel, rod(7, 70, -11, 28, z * .66), cyl(4, 5, 30, 10, 8, 32, z))
    }
    for (let z = -12; z <= 12; z += 8) add(black, box(6, 2, 4).rotateY(.42).translate(-length / 2, 16, z))
    if (kind === 'timber') {
      for (const z of [-12, 0, 12]) {
        add('#7c3c22', rod(6, 49, -15, 26, z))
        add('#efb767', rod(5, 2, -40, 26, z))
      }
      for (const x of [-29, 1]) add(gold, box(4, 3, 38, x, 32, 0))
    }
    if (kind === 'pinewood') {
      for (const sign of [-1, 1]) {
        add(orange, box(6, 24, 39).rotateY(-sign * .35).translate(44, 13, sign * 17))
        add(white, box(8, 4, 39).rotateY(-sign * .35).translate(44, 24, sign * 17))
      }
    }
    if (kind === 'lantern') for (const z of [-11, 0, 11]) {
      add('#bb1838', rod(5, 27, -18, 29, z))
      add(gold, new THREE.ConeGeometry(6, 13, 9).rotateZ(Math.PI / 2).translate(-36, 29, z))
    }
    roof = boss ? 44 : 34
  }
  if (kind !== 'picnic' && kind !== 'driftwood') {
    const x = buggy ? -7 : -14
    add(steel, cyl(10, 11, 7, 12, x, roof, 0))
    for (const z of boss ? [-10, 10] : [0]) {
      add(black, rod(6, 29, x - 11, roof + 6, z))
      add(orange, rod(8, 10, x - 23, roof + 6, z))
      light(red, rod(5, 2, x - 28, roof + 6, z))
    }
  }
  const g = new THREE.Group(), model = new THREE.Group()
  model.add(mesh(parts), mesh(lamps, glow))
  if (rotor) model.add(rotor)
  const beacon = mesh([[cyl(5, 7, 7, 8, 6, roof + 6, 0), red]], glow)
  model.add(beacon)
  const health = createHealth(-.48)
  health.g.position.set(0, lift + roof + 18, -31)
  health.g.scale.setScalar(boss ? 1.65 : 1.25)
  const reticle = ring(FLEET[kind].radius + 8, 2.8, orange)
  g.add(model, health.g, reticle)
  g.name = 'pursuer-' + kind
  g.userData = { health, model, rotor, lift, beacon, reticle }
  return g
}

function projectile(kind) {
  const g = new THREE.Group(), parts = []
  if (kind === 'timber') {
    parts.push([cyl(11, 11, 66, 12).rotateX(Math.PI / 2), '#9d4823'])
    for (const z of [-28, 28]) parts.push([cyl(12, 12, 5).rotateX(Math.PI / 2).translate(0, 0, z), gold])
  } else if (kind === 'lantern') {
    parts.push([rod(7, 26, 0, 0, 0), red], [new THREE.ConeGeometry(10, 15, 9).rotateZ(Math.PI / 2).translate(-18, 0, 0), gold])
  } else if (kind === 'pinewood') {
    for (const z of [-20, 0, 20]) parts.push([sphere(16, 0, 0, z), '#b5ecff'])
  } else {
    parts.push([sphere(13, 0, 0, 0), black], [cyl(8, 8, 6, 10, 0, 11, 0), red])
  }
  const body = mesh(parts)
  g.add(body, ring(kind === 'timber' || kind === 'pinewood' ? 37 : 20, 4, red),
    mesh([[sphere(5, 0, 14, 0), gold]], glow))
  g.userData.body = body
  g.name = 'incoming-' + kind
  return g
}

function warning() {
  const g = new THREE.Group(), beam = new THREE.Mesh(box(1, 1, 17, .5, 0, 0), flat(red, .42))
  const mark = ring(34, 4, red)
  g.add(beam, mark, ring(22, 2, white))
  g.userData = { beam, mark }
  return g
}

export function createPursuitView(moving, pool, away) {
  const warnings = pool(moving, warning, away)
  // Make models only on first encounter and reuse them across races.
  const fleet = Object.keys(FLEET).map(kind => ({
    kind, vehicles: pool(moving, () => chassis(kind), away), rounds: pool(moving, () => projectile(kind), away)
  }))
  let active = false
  return (world, calm) => {
    const hunt = world?.hunt
    if (!hunt && !active) return
    active = !!hunt
    const marks = []
    for (const { kind, vehicles, rounds } of fleet) {
      const foes = hunt?.foes.filter(q => q.kind === kind) ?? []
      vehicles(foes.length, (g, i) => {
        const q = foes[i], { model, health, lift, beacon, rotor, reticle } = g.userData
        g.position.set(q.x, 3, q.y)
        model.position.y = lift + (lift && !calm ? 4 * Math.sin(q.age * 4) : 0)
        model.rotation.y = -q.h
        if (rotor) rotor.rotation.y = calm ? .3 : q.age * 20
        beacon.visible = q.wait <= WARNING || q.hit > 0
        reticle.scale.setScalar(!calm && q.hit > 0 ? 1.18 : 1)
        health.left.visible = false
        health.low.visible = true
        health.low.scale.x = clamp(q.hp / FLEET[kind].hp, 0, 1)
        for (const p of warningMarks(q, world.cars[hunt.target].s)) marks.push({ p, q })
      })
      const shots = hunt?.fire.filter(q => q.kind === kind) ?? []
      rounds(shots.length, (g, i) => {
        const q = shots[i], f = q.age / FLEET[kind].flight
        g.position.set(q.x, 4, q.y)
        g.rotation.y = -q.h
        const body = g.userData.body
        body.position.y = 13 + (calm ? 0 : kind === 'lantern' ? 27 * Math.abs(Math.sin(f * Math.PI * 3)) :
          kind === 'picnic' || kind === 'palm' ? 40 * Math.sin(f * Math.PI) : 0)
        if (kind === 'timber' && !calm) body.rotation.z = q.age * 10
      })
    }
    warnings(marks.length, (g, i) => {
      const { p, q } = marks[i], { beam, mark } = g.userData
      g.position.set(p.x, 6, p.y)
      beam.scale.x = Math.hypot(q.x - p.x, q.y - p.y)
      beam.rotation.y = -Math.atan2(q.y - p.y, q.x - p.x)
      mark.scale.setScalar(1 + .45 * q.wait / WARNING)
    })
  }
}
