// A local time trial. The main race and its save remain untouched.
import { DT, clamp } from './sim.js'
import { createMenu } from './menu.js'
import { readKeys, readPad, controlLine } from './controls.js'
import { drawRing, drawHealth } from './gunmarks.js'
import { COVE, LAGOON, JUMP, FINISH, middle, newChallenge, tickChallenge } from './claw.js'

const ink = '#1b1533',
  gold = '#ffce27',
  green = '#5bffcb',
  white = '#fff9ec'
const time = (t) => {
  const hundredths = Math.round(t * 100)
  return Math.floor(hundredths / 6000) + ':' + ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')
}
const label = { run: 'Full run', swarm: 'Swarm practice', boss: 'Boss practice' }
const tips = {
  run: 'Race the beach. Clear both arenas. Beat the clock.',
  swarm: 'Defeat 12 crabs. Shoot coconuts in flight.',
  boss: 'Shoot raised claws. Drift behind him for double damage.'
}
const feedback = {
  breakClaw: 'Claw broken!',
  stagger: 'Stunned! Aim for the key',
  critical: 'Key hit ×2',
  dodge: 'Close call!',
  frenzy: 'Frenzy!',
  unlocked: 'Clear! Boost through the gate',
  jump: 'Boardwalk jump!'
}
export function createChallengeScreen({ fit, ctx, view, input, look, ui, settings, quality, save, sounds, turn, buzz, pauseButton, leave }) {
  let w, page, menu, elapsed, acc, delay, notice, until, cam, frozen
  const { slab, write } = look
  function buttons(options) {
    menu = createMenu(
      options.map(([id, label]) => ({ id, label })),
      { style: 'console', quitToLibrary: false }
    )
    menu.place({ look: look.rows({ x: 78, from: () => fit.h * 0.45, wide: 442, foot: 90 }) })
  }
  function reset(mode) {
    w = newChallenge(mode)
    view.reset(w.cars[0].s)
    const s = w.cars[0].s
    cam = { x: s.x + 240, y: 0, z: mode === 'run' ? 1 : 0.87 }
    elapsed = acc = delay = until = 0
    notice = ''
  }
  function open() {
    reset('boss')
    page = 'choose'
    const crab = w.enemies[0]
    Object.assign(crab, { age: 3, state: 'walk', h: 2.38 })
    cam = { x: crab.x - 151, y: -24, z: 1.92 }
    buttons([...Object.entries(label), ['back', 'Back to title']])
  }
  function start(mode) {
    reset(mode)
    page = 'drive'
    delay = mode === 'run' ? 1.3 : 0.55
    frozen = input.pointer.down
  }
  function pause() {
    if (page !== 'drive' || w.time) return
    page = 'pause'
    buttons([
      ['resume', 'Resume'],
      ['retry', 'Restart ' + label[w.mode].toLowerCase()],
      ['choose', 'Choose a run'],
      ['title', 'Back to title']
    ])
  }
  function retry() {
    if (page !== 'choose') start(w.mode)
  }
  function update(dt) {
    if (page === 'choose') w.enemies[0].age += dt * 0.48
    if ((page === 'drive' || page === 'result') && input.pads.some((q) => q.connected && q.released('select'))) return retry()
    if (page !== 'drive') {
      const id = turn(menu, dt)
      if (!id) return
      if ((id === 'back' && page === 'pause') || id === 'resume') {
        page = 'drive'
        frozen = input.pointer.down
      } else if ((id === 'back' && page === 'choose') || id === 'title') leave()
      else if (id === 'back' || id === 'choose') open()
      else if (id === 'retry') retry()
      else if (Object.hasOwn(label, id)) start(id)
      return
    }
    const p = input.pointer,
      b = pauseButton()
    const blocked = p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
    if (input.pressed('menu') || (blocked && p.pressed)) return pause()
    if (!p.down) frozen = false
    if (delay > 0) {
      delay -= dt
      if (delay <= 0) sounds.event(['go'])
      return
    }
    if (w.time) {
      elapsed += dt
      if (elapsed > 1.35) {
        page = 'result'
        buttons([
          ['retry', 'Try again'],
          ['choose', 'Choose a run'],
          ['title', 'Back to title']
        ])
      }
      return
    }
    const s = w.cars[0].s,
      style = save.data.style
    const [x, y] = view.toTrack(p.x, p.y)
    const I = input.mode === 'gamepad' ? readPad(style) : readKeys(style, [x - s.x, y - s.y], blocked || frozen)
    acc += dt
    while (acc >= DT) {
      tickChallenge(w, I, style)
      acc -= DT
    }
    for (const event of w.ev.splice(0)) {
      const [kind] = event
      view.event(event)
      sounds.event(event)
      if (['collapse', 'breakClaw', 'slam', 'out', 'hurt'].includes(kind)) {
        view.shake(kind === 'collapse' ? 0.85 : 0.42)
        buzz(0.48, 0.3, 125)
      }
      if (feedback[kind] && !(kind === 'stagger' && (w.area !== LAGOON || (notice === feedback.breakClaw && w.t < until)))) {
        notice = feedback[kind]
        until = w.t + (kind === 'critical' ? 0.5 : 1.35)
      }
    }
    const blend = 1 - Math.exp(-dt * 5)
    const arena = w.area || (w.time && w.mode !== 'run')
    const tx = arena ? s.x * 0.69 + (w.area || s.x) * 0.31 : s.x + 210
    const ty = arena ? s.y * 0.69 : middle(s.x + 165) * 0.54 + s.y * 0.46
    cam.x += (tx - cam.x) * blend
    cam.y += (ty - cam.y) * blend
    cam.z += ((arena ? 0.83 : 1) - cam.z) * blend
  }
  const text = (str, x, y, size, colour = white, align = 'left', max = 540) =>
    write(ctx, str, x, y, { size, colour, align, max, face: 'Race Black', fixed: true })
  function bar(x, y, wide, h, ratio, colour) {
    slab(ctx, x - 3, y - 3, wide + 6, h + 6, ink)
    slab(ctx, x, y, wide, h, '#544568')
    if (ratio > 0) slab(ctx, x, y, wide * ratio, h, colour)
  }
  function hud() {
    const { w: width, h, safe } = fit,
      mid = width / 2,
      top = safe.top + 24
    const car = w.cars[0],
      at = view.carAt(0)
    drawRing(ctx, car, at)
    drawHealth(ctx, car, at)
    ui.pauseButton(ctx, pauseButton())
    slab(ctx, safe.left + 24, top, 218, 78, ink)
    text(label[w.mode].toUpperCase(), safe.left + 50, top + 20, 16, gold)
    text(time(w.t), safe.left + 43, top + 53, 33)
    const boss = w.enemies[0]
    slab(ctx, safe.left + 24, top + 78, 142, 29, gold)
    text(input.mode === 'gamepad' ? 'Select to retry' : 'R to retry', safe.left + 40, top + 93, 15, ink)
    if (w.area === LAGOON && boss) {
      slab(ctx, mid - 213, top, 410, 82, ink)
      text('KING CLAW', mid, top + 20, 24, gold, 'center')
      bar(mid - 180, top + 38, 360, 13, boss.hp / 640, '#ff442e')
      for (let i = 0; i < 2; i++) {
        const hp = boss.parts[i],
          x = mid - 178 + i * 197
        text(!hp ? 'BROKEN' : i ? 'RIGHT' : 'LEFT', x, top + 67, 13, hp ? white : green)
        bar(x + 65, top + 63, 89, 7, hp / 96, gold)
      }
    } else if (w.area === COVE) {
      slab(ctx, mid - 198, top, 380, 61, ink)
      text('WAVE ' + (w.wave + 1) + '/3', mid - 156, top + 32, 23, gold)
      text(w.kills + ' / 12 CRABS', mid + 9, top + 32, 22)
    } else {
      const x = [COVE - 680, LAGOON - 680, FINISH][w.cleared]
      slab(ctx, mid - 162, top, 312, 52, ink)
      text(
        w.time ? 'FINISHED' : ['CRAB COVE', 'KING CLAW', 'FINISH'][w.cleared] + '   ›   ' + Math.ceil(Math.max(0, x - car.s.x) / 10) + ' m',
        mid,
        top + 27,
        21,
        white,
        'center'
      )
    }
    for (const q of w.enemies) {
      const p = view.towards(q.x, q.y)
      const x = clamp(p.x, 36, width - 36),
        y = clamp(p.y, 130, h - 66)
      if (x !== p.x || y !== p.y) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(Math.atan2(p.y - y, p.x - x))
        ctx.beginPath()
        ctx.moveTo(15, 0)
        ctx.lineTo(-10, 11)
        ctx.lineTo(-10, -11)
        ctx.closePath()
        ctx.lineWidth = 5
        ctx.strokeStyle = ink
        ctx.stroke()
        ctx.fillStyle = gold
        ctx.fill()
        ctx.restore()
      } else if (!q.boss && q.age >= 0) bar(x - 25, y - 46, 50, 5, q.hp / { snap: 32, lob: 48, shell: 64 }[q.kind], '#ff5236')
    }
    const warning =
      boss?.boss &&
      boss.state === 'warn' &&
      {
        slam: 'Slam! Shoot the raised claw',
        barrage: 'Volley! Shoot the coconuts',
        charge: 'Charge! Dodge sideways'
      }[boss.attack]
    let tip = ''
    if (car.spin) tip = 'Rebuilding…'
    else if (w.time) tip = 'Clear!  ' + time(w.time)
    else if (delay > 0) tip = 'Get ready!'
    else if (warning) tip = warning
    else if (until > w.t) tip = notice
    else if (w.area === LAGOON) tip = 'Break the claws or flank the gold key'
    else if (w.area) tip = 'Clear the swarm • Shoot incoming coconuts'
    else if (w.t < 4) tip = controlLine(save.data.style, true)
    else if (car.s.x > JUMP - 930 && car.s.x < JUMP) tip = 'Boardwalk jump ahead'
    if (tip) {
      const wide = Math.min(width - 80, Math.max(226, tip.length * 13 + 54))
      slab(ctx, mid - wide / 2, h - 76 - safe.bottom, wide, 49, ink + 'ea')
      text(tip, mid, h - 50 - safe.bottom, 21, gold, 'center', wide - 34)
    }
  }
  function draw(dt) {
    const { w: width, h, safe } = fit
    view.draw(width, h, { x: 0, y: 0, w: width, h }, w.cars[0].s, page === 'pause' || page === 'result' ? 0 : dt, acc / DT, {
      world: w,
      quality: quality(),
      calm: settings.data.reducedShake,
      hold: cam
    })
    if (page === 'drive') return hud()
    const x = safe.left + 64
    const bg = ctx.createLinearGradient(0, 0, width * 0.68, 0)
    bg.addColorStop(0, ink)
    bg.addColorStop(0.58, ink + 'ec')
    bg.addColorStop(1, ink + '00')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, h)
    const top = Math.max(10, h * 0.45 - 290)
    slab(ctx, x, top, 282, 43, '#f0324b')
    text('PALM BAY   /   CHALLENGE', x + 19, top + 23, 18)
    if (page === 'choose') {
      text('KING CLAW’S', x, top + 105, 64)
      text('REVENGE', x, top + 173, 72, gold)
      look.lines(ctx, tips[menu.selected.id] || 'Return to Loose Cannons.', x, top + 225, 495, { size: 23, tall: 60 })
    } else {
      text(page === 'pause' ? 'PAUSED' : 'CLEARED!', x, top + 97, 58)
      text(time(w.t), x, top + 162, 55, gold)
      const times = Object.entries(w.splits).map(([name, t]) => name.toUpperCase() + ' ' + t.toFixed(2) + 's')
      text(times.join('   /   ') || label[w.mode], x, top + 229, 20, green, 'left', 510)
    }
    menu.draw(ctx, { ui })
    text(page === 'choose' ? controlLine(save.data.style, true) : 'R or Select to restart', x, h - safe.bottom - 40, 18, white, 'left', width - 2 * x)
  }
  return {
    open,
    start,
    pause,
    retry,
    update,
    draw,
    get page() {
      return page
    },
    get world() {
      return w
    },
    get menu() {
      return menu
    }
  }
}
