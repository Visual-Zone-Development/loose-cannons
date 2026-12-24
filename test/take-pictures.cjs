// Takes the menus' pictures from the game itself: run it again when a map or the look changes.
//   python3 -m http.server 5401 &   then   NODE_PATH=$(npm root -g) node test/take-pictures.cjs http://localhost:5401
const { chromium } = require('playwright'), { writeFileSync } = require('fs'), { join } = require('path')
const where = process.argv[2] ?? 'http://localhost:5173', only = process.argv.slice(3)
;(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 } })
  await page.goto(`${where}/?graphics=high`)
  await page.waitForFunction(() => window.__game)
  await page.waitForTimeout(800)
  const maps = await page.evaluate(async () => (await import('/tracks.js')).MAPS.map((q) => q.id))
  for (const id of [...maps, 'title', 'garage', 'chaos'].filter((q) => !only.length || only.includes(q))) {
    const shots = await page.evaluate(async (id) => {
      window.requestAnimationFrame = () => 0
      const sm = await import('/sim.js'), C = await import('/combat.js'), R = await import('/race.js'), { MAPS } = await import('/tracks.js'), V = window.__game.view, out = {}
      const title = id === 'title', grid = id === 'garage', map = title ? 'lantern' : grid ? 'picnic' : id, mark = MAPS.find((q) => q.id === map)?.landmark
      if (id === 'chaos') {
        // Everything at once, which no race ever has: a crack, a meteor and the saucer.
        const { goodTrack } = await import('/maker.js'), { placed } = await import('/events.js')
        sm.setTrack(goodTrack(13))
        const w = C.newWorld({ rivals: 3, event: 'meteor', seed: 77773 }), st = w.event, k = 300, q = placed(null, k, 0)
        w.race.count = 0
        ;[[0, -30], [-9, 60], [9, 40], [-13, -80]].forEach(([d, off], i) => {
          const p = placed(null, k + d, off)
          Object.assign(w.cars[i].s, { x: p.x, y: p.y, px: p.x, py: p.y, h: p.h, ph: p.h, vx: Math.cos(p.h) * 400, vy: Math.sin(p.h) * 400, k: k + d })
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
      const w = C.newWorld({ rivals: title ? 0 : 3, storm: true, seed: 77773 }), me = w.cars[0].s
      V.reset(me)
      const shot = (W, H, hold) => {
        for (let k = 0; k < 2; k++) V.draw(W, H, { x: 0, y: 0, w: W, h: H }, me, k ? 0 : 0.001, 1, { world: w, quality: 'high', hold })
        return document.getElementById('stage').toDataURL('image/webp', 0.86)
      }
      if (grid) {
        // The four cars waiting, over to the right of the words.
        const c = w.cars.reduce((a, q) => [a[0] + q.s.x / 4, a[1] + q.s.y / 4], [0, 0])
        out.back = shot(1600, 1000, { x: c[0] - 70, y: c[1], z: 3 })
        return out
      }
      if (!title) {
        out.mark = shot(1280, 800, { x: mark.x, y: mark.z - 40, z: 1.35 })
        out.air = shot(1280, 800, { x: sm.W / 2, y: sm.H / 2, z: Math.min(1250 / (sm.W - 300), 760 / ((sm.H - 300) * 0.8)) })
        return out
      }
      // Round to the last lap, by the pagoda, with the headlights on and the storm at its height.
      let near = 0, best = 1e9
      for (let i = 0; i < sm.N; i++) {
        const [x, y] = sm.at(i), d = Math.hypot(x - mark.x, y - mark.z)
        if (d < best) [best, near] = [d, i]
      }
      for (let n = 0; n < 120 * 95 && w.cars[0].prog < 2 * sm.N + near; n++) {
        C.stepWorld(w, R.racer(w, w.cars[0], R.SKILL[0]), 'go', sm.KART)
        w.ev.length = 0
        if (n % 4 === 0 && w.cars[0].prog > 2 * sm.N + near - 70) V.draw(320, 200, { x: 0, y: 0, w: 320, h: 200 }, me, 1 / 30, 1, { world: w, quality: 'high' })
      }
      w.cars[0].safe = w.cars[0].shield = 0
      w.storm.strikes = []
      out.back = shot(1920, 1200, { x: me.x - 90, y: me.y + 40, z: 1.25 })
      return out
    }, id)
    for (const [kind, data] of Object.entries(shots)) writeFileSync(join(__dirname, '..', 'pictures', kind === 'back' ? `${id}.webp` : `${id}-${kind}.webp`), Buffer.from(data.split(',')[1], 'base64'))
    console.log(id)
  }
  await browser.close()
})()
