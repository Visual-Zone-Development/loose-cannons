// Black and orange toys belong to the pursuit. Red rings and stripes show
// which lane they have picked. Every solid round inside a ring can be hit.
import { THREE, box, solid, toGeometry, glow, createHealth } from './models.js'
import { createHunter, createRound } from './huntermodels.js'
import { FLEET, WARNING, warningMarks } from './pursuit.js'
import { clamp } from './sim.js'

const orange = '#ff6a09', red = '#ff244c', white = '#fff6cc'
function ring(r, w, color, y = 3) {
  const geo = new THREE.RingGeometry(r - w, r, 40).rotateX(-Math.PI / 2).translate(0, y, 0)
  return new THREE.Mesh(toGeometry(solid([[geo, color]], true)), glow)
}
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false })

// Keep a soft footprint even on graphics settings without shadow maps.
function footprint(kind, airborne) {
  const radius = FLEET[kind].radius
  const geo = new THREE.RingGeometry(0, 1, 24, 4).rotateX(-Math.PI / 2)
  const color = []
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const r = Math.hypot(geo.attributes.position.getX(i), geo.attributes.position.getZ(i))
    color.push(1, 1, 1, 1 - r ** 3)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  const material = flat('#160e32', airborne ? .24 : .52)
  material.vertexColors = true
  const shade = new THREE.Mesh(geo, material)
  shade.position.y = 1.6
  if (kind === 'palm') shade.renderOrder = 5
  shade.scale.set(radius * 1.15, 1, radius * (airborne ? .89 : .74))
  return shade
}

function wake() {
  const foam = []
  for (const s of [-1, 1]) {
    for (const [x, z, length, width, angle] of [[-26, 23, 42, 2.4, .28], [-64, 16, 28, 3.7, .14],
      [-77, 35, 8, 1.7, .28], [-97, 21, 4, 1.5, .14]]) {
      const streak = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2).scale(length, 1, width)
      foam.push([streak.rotateY(s * angle).translate(x, 0, s * z), '#e3ffff'])
    }
  }
  // The transparent ocean in beach.js draws at height 3.9 with order 4.
  const spray = new THREE.Mesh(toGeometry(solid(foam, true)), flat('#e3ffff', .8))
  spray.position.y = 2
  spray.renderOrder = 6
  return spray
}

function chassis(kind) {
  const g = new THREE.Group(), hunter = createHunter(kind)
  const boss = kind === 'boss', lift = kind === 'picnic' ? 28 : kind === 'driftwood' ? 46 : 0
  const roof = kind === 'picnic' ? 92 : boss ? 50 : 39
  const health = createHealth(-.48)
  health.g.position.set(0, lift + roof + 18, -31)
  health.g.scale.setScalar(boss ? 1.65 : 1.25)
  const reticle = ring(FLEET[kind].radius + 8, 2.8, orange)
  const shade = footprint(kind, lift > 0)
  if (kind === 'palm') hunter.model.add(wake())
  g.add(hunter.model, health.g, reticle, shade)
  g.name = 'pursuer-' + kind
  g.userData = { ...hunter, health, lift, reticle, shade }
  return g
}

function projectile(kind) {
  const g = new THREE.Group(), body = createRound(kind)
  g.add(body, ring(kind === 'timber' || kind === 'pinewood' ? 37 : 20, 4, red))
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
      const shots = hunt?.fire.filter(q => q.kind === kind) ?? []
      vehicles(foes.length, (g, i) => {
        const q = foes[i], { model, health, lift, beacon, rotor, reticle, enamel, gun, shade } = g.userData
        g.position.set(q.x, 3, q.y)
        model.position.y = lift + (lift && !calm ? 4 * Math.sin(q.age * 4) : 0)
        shade.rotation.y = model.rotation.y = -q.h
        if (rotor) rotor.rotation.y = calm ? .3 : q.age * 20
        enamel.emissive.setRGB(1, .25, .04).multiplyScalar(calm ? 0 : q.hit * 6)
        if (gun) {
          const round = shots.find(b => b.slot === q.slot)
          gun.position.x = gun.userData.restX + (calm || !round ? 0 : 4 * Math.max(0, 1 - round.age / .16))
        }
        beacon.visible = q.wait <= WARNING || q.hit > 0
        reticle.scale.setScalar(!calm && q.hit > 0 ? 1.18 : 1)
        health.left.visible = false
        health.low.visible = true
        health.low.scale.x = clamp(q.hp / FLEET[kind].hp, 0, 1)
        for (const p of warningMarks(q, world.cars[hunt.target].s)) marks.push({ p, q })
      })
      rounds(shots.length, (g, i) => {
        const q = shots[i], f = q.age / FLEET[kind].flight
        g.position.set(q.x, 4, q.y)
        g.rotation.y = -q.h
        const body = g.userData.body
        body.position.y = 13 + (calm ? 0 : kind === 'lantern' ? 27 * Math.abs(Math.sin(f * Math.PI * 3)) :
          kind === 'picnic' || kind === 'palm' ? 40 * Math.sin(f * Math.PI) : 0)
        if (kind === 'timber') body.rotation.z = calm ? 0 : q.age * 10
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
