// Takes the menus' pictures from the game itself: run it again when a map or the look changes.
// `skies` takes one of every map by day and night under every sky, for the single race screen; `skies:palm` only those of one map. The arenas of the battles are taken in the same way.
// `cars` takes the four cars on their own, for the online screens, and the title's picture of them.
//   python3 -m http.server 5401 &   then   NODE_PATH=$(npm root -g) node test/take-pictures.cjs http://localhost:5401
const { chromium } = require('playwright'), { mkdirSync, writeFileSync } = require('fs'), { join } = require('path')
const where = process.argv[2] ?? 'http://localhost:5173', only = process.argv.slice(3)
;(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 } })
  await page.goto(`${where}/?graphics=high`)
  await page.waitForFunction(() => window.__game)
  await page.waitForTimeout(800)
  const [maps, arenas] = await page.evaluate(async () => [(await import('/tracks.js')).MAPS, (await import('/arenas.js')).ARENAS].map((all) => all.map((q) => q.id)))
  for (const id of [...maps, 'chaos'].filter((q) => !only.length || only.includes(q))) {
    const shots = await page.evaluate(async (id) => {
      window.requestAnimationFrame = () => 0
      const sm = await import('/sim.js'), C = await import('/combat.js'), R = await import('/race.js'), V = window.__game.view, out = {}
      const map = id
      if (id === 'chaos') {
        // Everything at once, which no race ever has: a crack, a meteor and the saucer.
        const { goodTrack } = await import('/maker.js'), { placed } = await import('/events.js')
        sm.setTrack(goodTrack(13))
        const w = C.newWorld({ guns: true, rivals: 3, event: 'meteor', seed: 77773 }), st = w.event, k = 300, q = placed(null, k, 0)
        w.race.count = 0
        ;[[0, -30], [-9, 60], [9, 40], [-13, -80]].forEach(([d, off], i) => {
          const p = placed(null, k + d, off)
          Object.assign(w.cars[i].s, { x: p.x, y: p.y, px: p.x, py: p.y, h: p.h, ph: p.h, aim: p.h, vx: Math.cos(p.h) * 400, vy: Math.sin(p.h) * 400, k: k + d })
        })
        st.cracks = [{ ...placed(null, k + 17, 0), s: 1, age: 3 }]
        st.rocks = [{ ...placed(null, k + 9, -88), t: 0.13, turn: 1 }]
        st.craters = [{ ...placed(null, k - 5, -100), age: 9, turn: 2 }]
        st.saucer = { ...placed(null, k - 22, 30), t: 3, turn: 0 }
        V.reset(w.cars[0].s)
        for (let i = 0; i < 2; i++) V.draw(1280, 800, { x: 0, y: 0, w: 1280, h: 800 }, w.cars[0].s, i ? 0 : 0.001, 1, { world: w, quality: 'high', hold: { x: q.x, y: q.y, z: 1.2 } })
        return { back: document.getElementById('stage').toDataURL('image/webp', 0.86) }
      }
      sm.setTrack(map)
      const w = C.newWorld({ rivals: 3, storm: true, seed: 77773 }), me = w.cars[0].s
      V.reset(me)
      const shot = (W, H, hold) => {
        for (let k = 0; k < 2; k++) V.draw(W, H, { x: 0, y: 0, w: W, h: H }, me, k ? 0 : 0.001, 1, { world: w, quality: 'high', hold })
        return document.getElementById('stage').toDataURL('image/webp', 0.86)
      }
      const { MOMENTS } = await import('/moments.js')
      const [x, y] = sm.at(id === 'palm' ? 512 : MOMENTS[id].k)
      out.mark = shot(1280, 800, { x, y, z: id === 'palm' ? 1.06 : .92 })
      // Frame the outside forks too. Several run beyond the main track bounds.
      const [cx, cy, zoom] = {
        palm: [1700, 2850, .15], picnic: [2200, 2700, .155],
        timber: [3550, 1650, .178], driftwood: [2070, 1930, .22],
        pinewood: [2150, 2410, .15], lantern: [1900, 2360, .14]
      }[id]
      out.air = shot(1280, 800, { x: cx, y: cy, z: zoom })
      return out
    }, id)
    for (const [kind, data] of Object.entries(shots)) writeFileSync(join(__dirname, '..', 'pictures', kind === 'back' ? `${id}.webp` : `${id}-${kind}.webp`), Buffer.from(data.split(',')[1], 'base64'))
    console.log(id)
  }
  if (!only.length || only.includes('cars')) {
    for (const [name, data] of Object.entries(await page.evaluate(carShots))) writeFileSync(join(__dirname, '..', 'pictures', `${name}.webp`), Buffer.from(data.split(',')[1], 'base64'))
    console.log('cars')
  }
  const skies = !only.length || only.includes('skies') ? [...maps, ...arenas] : [...maps, ...arenas].filter((id) => only.includes(`skies:${id}`))
  mkdirSync(join(__dirname, '..', 'pictures', 'sky'), { recursive: true })
  for (const id of skies) for (const name of await page.evaluate(async (id) => [...(await import('/single.js')).allPictures(), ...(await import('/single.js')).battlePictures()].filter((q) => q.startsWith(`sky/${id}-`)), id)) {
    const data = await page.evaluate(skyShot, name)
    writeFileSync(join(__dirname, '..', 'pictures', `${name}.webp`), Buffer.from(data.split(',')[1], 'base64'))
    if (name.endsWith('dry')) console.log(name)
  }
  await browser.close()
})()

/** In the page: the four cars passing a map's landmark, or going for the crown of an arena, always from the same place, so that only the hour and the sky are different. */
async function skyShot(name) {
  window.requestAnimationFrame = () => 0
  const sm = await import('/sim.js'), C = await import('/combat.js'), R = await import('/race.js'), { placed } = await import('/events.js'), { weatherOf } = await import('/single.js'), V = window.__game.view
  const [id, hour, sky] = name.slice(4).split('-'), { weather, event } = weatherOf({ hour, sky }), A = (await import('/arenas.js')).arenaOf(id)
  sm.setTrack(id)
  const { MOMENTS } = await import('/moments.js')
  const k = A ? 0 : id === 'palm' ? 507 : MOMENTS[id].k
  const w = C.newWorld({ guns: true, rivals: 3, storm: weather ?? false, event, stage: 2, hour, seed: 77773 }), spot = (d, off) => (A ? { way: null, k: 0, off: 0, x: A.crown[0] + d * 13, y: A.crown[1] + off, h: 0 } : placed(null, (k + d + sm.N) % sm.N, off))
  for (let i = 0; i < 120 * 14; i++) {
    C.stepWorld(w, A ? null : R.racer(w, w.cars[0], R.SKILL[0]), 'go', sm.KART)
    w.ev.length = 0
  }
  Object.assign(w, { shots: [], blasts: [] })
  ;[[0, -34], [-10, 64], [11, 44], [-15, -84]].forEach(([d, off], i) => {
    const q = spot(d, off), c = w.cars[i]
    Object.assign(c.s, { x: q.x, y: q.y, px: q.x, py: q.y, h: q.h, ph: q.h, aim: q.h, vx: Math.cos(q.h) * 400, vy: Math.sin(q.h) * 400, k: k + d, on: null, drift: false, boost: 0, slip: 0, yaw: 0, charge: 0 })
    Object.assign(c, { spin: 0, safe: 0, air: 0, height: 0, held: 0, stun: 0, deep: false, burn: 0, turn: 0, wake: 0, health: 120 })
  })
  if (w.event) Object.assign(w.event, {
    shake: 0,
    cracks: sky === 'quake' ? [{ ...spot(22, 0), s: 1, age: 3 }, { ...spot(-26, 0), s: -1, age: 3 }] : [],
    rocks: sky === 'meteor' ? [{ ...spot(20, -60), t: 0.13, turn: 1 }, { ...spot(-24, 80), t: 0.5, turn: 2 }] : [],
    craters: sky === 'meteor' ? [{ ...spot(5, 100), age: 9, turn: 2 }, { ...spot(-20, -90), age: 9, turn: 1 }] : [],
    saucers: sky === 'ufo' ? [{ ...spot(20, 30), t: 3, turn: 0 }, { ...spot(-26, -20), t: 3, turn: 2 }] : []
  })
  if (A) Object.assign(w.crown, { by: w.cars[2], t: 9 })
  if (w.storm) Object.assign(w.storm, { strikes: [] })
  const [x, y] = A ? A.crown : sm.at(k), to = id === 'ring' ? .42 : 0
  V.reset(w.cars[0].s)
  // A few moments, for the rain and the fog to be where they should.
  for (let i = 0; i < 14; i++) V.draw(1120, 700, { x: 0, y: 0, w: 1120, h: 700 }, w.cars[0].s, i < 13 ? 0.05 : 0, 1, { world: w, quality: 'high', hold: { x: to ? x + (A.landmark.x - x) * to : x, y: to ? y + (A.landmark.z - y) * to : y, z: A ? 0.86 : id === 'palm' ? 1.07 : .94 } })
  return document.getElementById('stage').toDataURL('image/webp', 0.7)
}

/** In the page: each car alone on nothing, and three of them on purple. */
async function carShots() {
  window.requestAnimationFrame = () => 0
  const T = await import('/vendor/three/three.module.min.js'), { createCar } = await import('/models.js'), out = {}, W = 720, H = 480
  const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  r.setSize(W, H)
  r.setClearColor(0, 0)
  const shots = [0, 1, 2, 3].map((n) => {
    const scene = new T.Scene(), sun = new T.DirectionalLight('#fff', 2.2), { group, gun } = createCar(n), camera = new T.PerspectiveCamera(20, W / H, 1, 900), c = document.createElement('canvas')
    sun.position.set(-40, 120, 60)
    group.rotation.y = 0.5
    gun.rotation.y = -0.15
    scene.add(new T.HemisphereLight('#fff7ea', '#8d86b8', 2.1), sun, group)
    camera.position.set(0, 120, 150)
    camera.lookAt(4, 17, 0)
    r.render(scene, camera)
    Object.assign(c, { width: W, height: H }).getContext('2d').drawImage(r.domElement, 0, 0)
    return c
  })
  const save = (w, h, draw) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    draw(g)
    return c.toDataURL('image/webp', 0.88)
  }
  shots.forEach((c, i) => (out[`car-${i}`] = save(360, 240, (g) => g.drawImage(c, 0, 0, 360, 240))))
  out.online = save(700, 700, (g) => {
    g.fillStyle = '#4a3f86'
    g.fillRect(0, 0, 700, 700)
    ;[1, 2, 0].forEach((n, i) => g.drawImage(shots[n], 205 - i * 42, 6 + i * 222, 372, 248))
  })
  return out
}
