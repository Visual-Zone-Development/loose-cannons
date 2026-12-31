// Regenerate the title covers with the same meshes as the game.
// Run with Node and Playwright. Serve only this checkout to the renderer.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage()
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      const file = path.join(root, url.pathname)
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Mode covers</title>' })
      return file.startsWith(root + '/') && fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort()
    })
    await page.goto('http://127.0.0.1:5455/')
    const images = await page.evaluate(render)
    for (const [name, data] of Object.entries(images))
      fs.writeFileSync(path.join(root, 'pictures', 'mode-' + name + '.webp'), Buffer.from(data.split(',')[1], 'base64'))
  } finally {
    await browser.close()
  }
})()

async function render() {
  const T = await import('/vendor/three/three.module.min.js')
  const { createCar, createCrown } = await import('/models.js')
  const { createCrab } = await import('/crabmodels.js')
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(1200, 1200)
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d'),
    out = {}
  let seed = 31
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const polygon = (colour, ...xy) => {
    ctx.fillStyle = colour
    ctx.beginPath()
    for (let i = 0; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1])
    ctx.closePath()
    ctx.fill()
  }
  const disk = (x, y, r, c) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  function base(top, bottom, h = 520) {
    canvas.width = 1000
    canvas.height = h
    const gradient = ctx.createLinearGradient(100, 0, 260, h)
    gradient.addColorStop(0, top)
    gradient.addColorStop(1, bottom)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1000, h)
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16
      polygon(
        '#ffffff13',
        515,
        200,
        515 + 1200 * Math.cos(a),
        200 + 1200 * Math.sin(a),
        515 + 1200 * Math.cos(a + 0.077),
        200 + 1200 * Math.sin(a + 0.077)
      )
    }
  }
  const save = (name) => (out[name] = canvas.toDataURL('image/webp', 0.92))
  function mesh(model, x, y, size, span, pitch = 0.55, tilt = 0) {
    const scene = new T.Scene()
    const sun = new T.DirectionalLight('#fff5e1', 2.25)
    sun.position.set(-80, 120, 96)
    scene.add(sun, new T.HemisphereLight('#fffcf2', '#9685c0', 2), model)
    const camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 1, 3000)
    const centre = new T.Box3().setFromObject(model).getCenter(new T.Vector3())
    camera.position.set(centre.x, centre.y + 1000 * Math.sin(pitch), centre.z + 1000 * Math.cos(pitch))
    camera.lookAt(centre)
    renderer.render(scene, camera)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    ctx.shadowColor = '#17132b90'
    ctx.shadowOffsetY = 14
    ctx.shadowBlur = 12
    ctx.drawImage(renderer.domElement, -size / 2, -size / 2, size, size)
    ctx.restore()
  }
  function car(i, x, y, size, turn, tilt = 0) {
    const { group, gun } = createCar(i)
    group.rotation.y = turn
    gun.rotation.y = -0.1
    mesh(group, x, y, size, 84, 0.46, tilt)
  }
  function streaks() {
    for (let i = 0; i < 42; i++) {
      const x = rnd() * 1200 - 100,
        y = rnd() * 550,
        w = rnd() * 330
      polygon('#ffffff50', x, y, x + w, y - w * 0.24, x, y + 1 + rnd() * 7)
    }
  }
  base('#0565ba', '#4df9ef', 780)
  disk(600, 188, 166, '#fff294')
  for (let j = 0; j < 9; j++) polygon('#ffffff58', 0, 207 + j * 14, 980, 200 + j * 14, 0, 211 + j * 14)
  polygon('#fffde2', 0, 390, 318, 308, 1000, 252, 1000, 800, 0, 800)
  polygon('#ffc063', 0, 423, 300, 329, 1000, 266, 1000, 800, 0, 800)
  for (let i = 0; i < 300; i++) disk(rnd() * 1000, 405 + rnd() * 360, rnd() * 5, '#e1773099')
  for (const [x, y, a] of [
    [78, 113, 0.28],
    [927, 86, -0.38],
    [850, 194, 0.3]
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    polygon('#613f39', -10, 0, 10, 0, 25, 320, -7, 320)
    for (let i = 0; i < 7; i++) {
      const v = i * 0.7 - 2.1
      ctx.save()
      ctx.rotate(v)
      polygon('#05624e', 0, 0, 20, -92, 115, -128, 166, -100, 110, -96, 40, -60)
      polygon('#19b957', 0, 0, 45, -79, 117, -105, 166, -100, 112, -85, 78, -48, 80, -62, 21, 2)
      ctx.restore()
    }
    ctx.restore()
  }
  const king = createCrab('king')
  king.pose({ age: 2, x: 0, y: 0, h: 1.96, state: 'walk', hit: 0, parts: [280, 280], phase: 1 }, true)
  mesh(king.root, 564, 273, 812, 544, 0.34, 0.09)
  for (let i = 0; i < 26; i++) disk(130 + rnd() * 290, 480 + rnd() * 90, 2 + rnd() * 24, '#fff0bf')
  car(0, 358, 485, 380, -0.78, -0.18)
  save('challenge')

  base('#ff8025', '#872939')
  for (let i = 0; i < 86; i++) {
    const x = rnd() * 1000,
      y = rnd() * 440
    polygon(['#8effee', '#fff092', '#fff8dd'][i % 3], x, y, x + 15, y - 8, x + 10, y + 11, x - 4, y + 16)
  }
  const trophy = new T.Group()
  const part = (geometry, colour, x, y, z) => {
    const model = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: colour, roughness: 0.34, metalness: 0.24, flatShading: true }))
    model.position.set(x, y, z)
    trophy.add(model)
    return model
  }
  const gold = '#ffbb14'
  part(new T.CylinderGeometry(51, 12, 66, 24), gold, 0, 22, 0)
  part(new T.CylinderGeometry(54, 54, 8, 24), '#ffdb50', 0, 56, 0)
  part(new T.CylinderGeometry(10, 16, 24, 16), gold, 0, -22, 0)
  part(new T.CylinderGeometry(17, 37, 13, 20), gold, 0, -38, 0)
  part(new T.BoxGeometry(87, 20, 66), '#2b2443', 0, -52, 0)
  part(new T.BoxGeometry(49, 10, 3), '#ffdb50', 0, -51, 34)
  for (const side of [-1, 1]) part(new T.TorusGeometry(29, 6, 8, 24), '#ffc325', side * 42, 20, 0)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 10 : 21
    star[i ? 'lineTo' : 'moveTo'](r * Math.sin(a), r * Math.cos(a))
  }
  star.closePath()
  part(new T.ExtrudeGeometry(star, { depth: 3, bevelThickness: 1, bevelSize: 1 }), '#fff5aa', 0, 28, 38).rotation.x = -0.52
  trophy.rotation.z = -0.12
  mesh(trophy, 500, 211, 655, 218, 0.21)
  save('cups')

  base('#13995e', '#04344b')
  for (let y = -2; y < 10; y++)
    for (let i = 0; i < 18; i++)
      if ((y + i) % 2 === 0) {
        const x = i * 72 - y * 18,
          top = y * 72 - i * 10
        polygon('#efffc858', x, top, x + 72, top - 10, x + 54, top + 62, x - 18, top + 72)
      }
  streaks()
  car(0, 509, 207, 658, -0.66, -0.14)
  save('race')

  base('#ba2470', '#431571')
  streaks()
  for (let i = 0; i < 16; i++) {
    const x = rnd() * 1000,
      y = rnd() * 465
    polygon('#ffbc28', x, y, x + 99, y - 43, x + 101, y - 33)
  }
  car(1, 187, 265, 402, -0.65, -0.08)
  car(2, 812, 265, 402, -2.39, 0.06)
  mesh(createCrown(), 499, 172, 476, 56, 0.4, -0.14)
  save('battle')

  base('#2567d7', '#132055')
  const sphere = new T.Group()
  sphere.add(new T.Mesh(new T.SphereGeometry(42, 32, 20), new T.MeshStandardMaterial({ color: '#287bfb' })))
  sphere.add(new T.Mesh(new T.SphereGeometry(43, 14, 9), new T.MeshBasicMaterial({ color: '#acf7ff', wireframe: true })))
  sphere.rotation.z = 0.32
  mesh(sphere, 499, 202, 477, 106, 0.16)
  car(3, 277, 200, 313, -0.58, -0.2)
  car(2, 689, 246, 367, -2.69, 0.16)
  save('online')
  const { serpentModel, wolfModel } = await import('/frostmodels.js')
  base('#32246f', '#28c6ef', 780)
  disk(386, 198, 144, '#bafffb')
  for (let i = 0; i < 11; i++) {
    const x = i * 110 - 60,
      y = 55 + rnd() * 170
    polygon('#4f76bd', x - 170, 355, x, y, x + 199, 355)
    polygon('#cdecfe', x - 62, y + 110, x, y, x + 66, y + 105, x + 18, y + 66, x + 5, y + 90)
  }
  polygon('#78e7ff', 0, 336, 1000, 283, 1000, 800, 0, 800)
  for (let i = 0; i < 100; i++) disk(rnd() * 1000, rnd() * 610, rnd() * 4, '#ffffffba')
  for (let i = 0; i < 12; i++) {
    const x = rnd() * 1000
    polygon('#2687ce', x, 362, x - 133, 438, x - 77, 438, x - 257, 543, x - 39, 421, x - 93, 420)
  }
  const dragon = serpentModel()
  dragon.pose({ x: 0, y: 0, height: 0, h: 2.27, age: 1.1, state: 'howl' }, true)
  mesh(dragon.root, 634, 280, 760, 461, 0.35, 0.1)
  const wolf = wolfModel(false)
  wolf.pose({ x: 0, y: 0, height: 0, h: 0.6, age: 1.2, state: 'lunge' }, true)
  mesh(wolf.root, 164, 315, 255, 129, 0.4, 0.14)
  car(0, 330, 500, 412, -0.84, -0.23)
  save('icebreaker')
  return out
}
