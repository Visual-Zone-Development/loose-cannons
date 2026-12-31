// A local time trial. Only the draw counter persists across runs.
import { throatMultiplier, finThreshold, cutBonus, inRing, frostTypes, lakes, lakeSize, throat } from './pinepass.js'
import { DT, clamp } from './sim.js'
import { createMenu } from './menu.js'
import { readKeys, readPad, controlLine } from './controls.js'
import { drawHealth } from './gunmarks.js'
import {
  COVE,
  LAGOON,
  JUMP,
  FINISH,
  WEAPONS,
  runLoadout,
  GATE_BONUS,
  GATE_RADIUS,
  gateProgress,
  STUN,
  ESCAPE_DAMAGE,
  disarmed,
  partAt,
  CLAW_HP,
  types,
  newChallenge,
  tickChallenge,
  coastFinish
} from './claw.js'

const ink = '#1b1533',
  gold = '#ffce27',
  green = '#5bffcb',
  white = '#fff9ec'
const time = (t) => {
  const hundredths = Math.round(t * 100)
  return Math.floor(hundredths / 6000) + ':' + ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')
}
const beat = 0.65
const lockAt = [0, 0.85, 1.42]
const revealTime = lockAt.at(-1) + 3.5
const label = { run: 'Full run', swarm: 'Swarm practice', boss: 'Boss practice' }
const tips = {
  run: 'Shoot bullseyes and drive through the posts to earn rapid fire for the next fight.',
  swarm: 'Clear three waves. Shoot down coconuts and dodge charges.',
  boss: 'King Claw calls in three crabs. Shoot them or take down the King to end the fight.'
}
const feedback = {
  breakClaw: 'Claw broken!',
  escapeGrip: 'Grip broken!',
  fling: 'Thrown!',
  lightGate: 'Target hit! Drive between the flags',
  missGate: 'Gate missed',
  dodge: 'Close call!',
  shatter: 'Ice shattered!',
  frenzy: 'Phase 3 • Frenzy!',
  unlocked: 'Clear! Boost through the gate',
  reinforce: 'Snapping crab incoming!',
  jump: 'Boardwalk jump!'
}
export function createChallengeScreen({
  fit,
  ctx,
  view,
  input,
  look,
  ui,
  settings,
  quality,
  save,
  sounds,
  turn,
  buzz,
  pauseButton,
  leave,
  onPage
}) {
  let course = 'palm',
    picking
  let w, page, menu, elapsed, acc, delay, notice, until, cam, frozen
  const { slab, write } = look
  let countdown = 0,
    lastLight = 0,
    held = false,
    perfect = false,
    rewards = []
  let revealing = false,
    weapon = 0,
    hits = [],
    chip = 0
  function show(next) {
    page = next
    onPage?.(page)
  }
  function modeLabel() {
    if (w.mode === 'preview') return 'Choose your boss'
    return w.ice && w.mode === 'swarm' ? 'Alpha hunt' : label[w.mode]
  }
  function equip(index) {
    const guns = w.challenge.loadout
    weapon = (index + guns.length) % guns.length
    w.challenge.gun = guns[weapon]
    sounds.event(['loaded', w.cars[0]])
  }
  function buttons(options) {
    menu = createMenu(
      options.map(([id, label]) =>
        id === 'weapon'
          ? {
              id,
              label: 'Weapon',
              type: 'choice',
              value: weapon,
              options: w.challenge.loadout.map(({ label }, value) => ({ label, value })),
              onChange: equip
            }
          : { id, label }
      ),
      { style: 'console', quitToLibrary: false }
    )
    menu.place({ look: look.rows({ x: 78, from: () => fit.h * 0.45, wide: 493, foot: 90 }) })
  }
  function reset(mode, retrying = false, draw = 0) {
    w = newChallenge(mode, retrying ? w.challenge.loadout : runLoadout(draw), course)
    if (!retrying) weapon = 0
    w.challenge.gun = w.challenge.loadout[weapon]
    chip = w.ice ? frostTypes.serpent.hp : types.king.hp
    hits = []
    rewards = []
    view.reset(w.cars[0].s)
    const s = w.cars[0].s
    cam = { x: s.x + 240, y: 0, z: mode === 'run' ? 1 : 0.87 }
    elapsed = acc = delay = until = 0
    notice = ''
  }
  function pick() {
    if (!w) course = 'pinewood'
    // Selecting a course never consumes a weapon draw.
    reset('run')
    w.mode = 'preview'
    show('pick')
    menu = createMenu(
      [
        { id: 'pinewood', label: 'Icebreaker', card: { name: 'Icebreaker', picture: 'mode-icebreaker', line: 'Pinewood Pass' } },
        { id: 'palm', label: 'King Claw', card: { name: 'King Claw', picture: 'mode-challenge', line: 'Palm Bay' } },
        { id: 'back', label: 'Back' }
      ],
      { style: 'console', quitToLibrary: false }
    )
    menu.place({
      look: look.cards(
        (on) => ({
          title: 'Choose your boss',
          foot: {
            pinewood: 'Race the slalom, hunt the Alpha and lure Icebreaker into a crystal pillar.',
            palm: 'Shoot through gates, clear Crab Cove and break King Claw’s pincers.'
          }[on.id]
        }),
        { wide: 520 }
      )
    })
    menu.select(course)
  }
  function open(where = course) {
    course = where
    reset('boss')
    show('choose')
    w.mode = 'preview'
    const boss = w.enemies[0]
    Object.assign(boss, { age: 3, state: 'walk', h: w.ice ? 2.78 : 2.38 })
    if (w.ice) w.pillars = []
    cam = w.ice ? { x: boss.x - 191, y: -81, z: 1.19 } : { x: boss.x - 162, y: -26, z: 1.64 }
    buttons([
      ['run', label.run],
      ['swarm', w.ice ? 'Alpha hunt practice' : label.swarm],
      ['boss', label.boss],
      ['pick', 'Switch boss'],
      ['back', 'Back to title']
    ])
  }
  function start(mode, retrying = false, where = course) {
    course = where
    const count = save.data.clawRun
    const draw = Number.isSafeInteger(count) && count >= 0 ? count : 0
    reset(mode, retrying, draw)
    if (!retrying) {
      save.data.clawRun = draw + 1
      save.save()
    }
    revealing = !retrying
    show('drive')
    countdown = mode === 'run' ? 3 * beat : 0
    delay = revealing ? revealTime : countdown ? 0 : 0.55
    held = perfect = false
    lastLight = 0
    frozen = input.pointer.down
  }
  function pause() {
    if (page === 'pick') {
      picking = menu
      show('pause')
      buttons([
        ['resume', 'Resume'],
        ['title', 'Back to title']
      ])
      return
    }
    if (page !== 'drive' || w.time) return
    show('pause')
    buttons([
      ['resume', 'Resume'],
      ['weapon'],
      ['retry', 'Retry same weapons'],
      [w.mode, 'New run • Redraw'],
      ['choose', 'Practice or full run'],
      ['title', 'Back to title']
    ])
  }
  function retry() {
    if (w.mode !== 'preview') start(w.mode, true)
  }
  function update(dt) {
    if (page === 'pick') {
      if (input.pressed('menu')) return pause()
      const id = turn(menu, dt)
      if (id === 'back') leave()
      else if (id) start('run', false, id)
      return
    }
    if (page === 'choose') w.enemies[0].age += dt * 0.48
    if ((page === 'drive' || page === 'result') && input.pads.some((q) => q.connected && q.released('select'))) return retry()
    if (page !== 'drive') {
      const id = turn(menu, dt)
      if (!id) return
      if ((id === 'back' && page === 'pause') || id === 'resume') {
        if (w.mode === 'preview') {
          menu = picking
          return show('pick')
        }
        show('drive')
        frozen = input.pointer.down
      } else if ((id === 'back' && page === 'choose') || id === 'title') leave()
      else if (id === 'back' || id === 'choose') open()
      else if (id === 'pick') pick()
      else if (id === 'retry') retry()
      else if (Object.hasOwn(label, id)) start(id)
      return
    }
    const p = input.pointer,
      b = pauseButton()
    const blocked = p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
    if (input.pressed('menu') || (blocked && p.pressed)) return pause()
    if (!p.down) frozen = false
    if (!w.time) {
      if (input.mode === 'gamepad') {
        if (input.pads.some((p) => p.connected && p.pressed('y'))) equip(weapon + 1)
      } else if (input.pressed('lb')) equip(weapon - 1)
      else if (input.pressed('rb')) equip(weapon + 1)
    }
    if (delay > 0) {
      const before = revealTime - delay
      delay -= dt
      if (revealing && lockAt.some((at) => before < at && revealTime - delay >= at)) {
        sounds.event(['loaded', w.cars[0]])
        buzz(0.1, 0.15, 55)
      }
      if (delay <= 0) {
        revealing = false
        if (!countdown) sounds.event(['go'])
      }
      return
    }
    if (countdown > 0) {
      const light = Math.ceil(countdown / beat - 1e-8)
      if (light !== lastLight) {
        lastLight = light
        sounds.event(['light'])
        buzz(0.08, 0.1, 45)
      }
      const style = save.data.style
      const controls = input.mode === 'gamepad' ? readPad(style) : readKeys(style, [0, 0], true)
      const throttle = style === 'go' ? controls.mx > 0.35 : controls.thr > 0.35
      if (!throttle) perfect = false
      else if (!held) perfect = countdown <= 0.24
      held = throttle
      const s = w.cars[0].s
      s.gridRev = 0.18 + (1 - countdown / (3 * beat)) * 0.42 + (held ? 0.26 : 0)
      countdown = Math.max(0, countdown - dt)
      if (countdown < 1e-8) {
        countdown = 0
        s.gridRev = 0
        sounds.event(['go'])
        if (perfect) {
          s.boost = 0.92
          s.boostN = 2
          sounds.event(['boost', 2])
          buzz(0.32, 0.22, 140)
        }
      }
      return
    }
    if (w.time) {
      elapsed += dt
      if (w.mode === 'run') {
        coastFinish(w, dt)
        const s = w.cars[0].s
        const blend = 1 - Math.exp(-dt * 4)
        cam.x += (s.x - 144 - cam.x) * blend
        cam.y += (s.y * 0.6 - cam.y) * blend
      }
      if (elapsed > 1.35) {
        show('result')
        buttons([
          [w.mode, 'New run • Redraw'],
          ['retry', 'Retry same weapons'],
          ['choose', 'Practice or full run'],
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
    const king = w.enemies[0]
    if (king?.boss) chip = king.state === 'rise' ? king.hp : Math.max(king.hp, chip - dt * 245)
    rewards = rewards.filter((r) => w.t - r.start < 1.28)
    hits = hits.filter((h) => w.t - h.t < 0.6)
    for (const event of w.ev.splice(0)) {
      const [kind] = event
      view.event(event)
      const hit = event[3]
      if (hit?.damage) {
        const last = hits.find((h) => h.pull === hit.pull && h.multiplier === hit.multiplier)
        if (last) last.damage += hit.damage
        else {
          hits.push({ ...hit, x: event[1], y: event[2], t: w.t })
          sounds.event(event)
          if (hit.multiplier > 1) buzz(0.18, 0.24, 60)
        }
      } else sounds.event(event)
      if (kind === 'shot' && event[2] !== 'twin' && event[2] !== 'vulcan') {
        view.shake(event[2] === 'harpoon' ? 0.18 : 0.11)
        buzz(0.13, 0.2, 54)
      }
      if (['collapse', 'breakClaw', 'slam', 'out', 'hurt', 'grip', 'fling'].includes(kind)) {
        view.shake(kind === 'collapse' ? 0.85 : 0.42)
        buzz(0.48, 0.3, 125)
      }
      if (kind === 'scoreGate' || kind === 'cut') {
        const cut = kind === 'cut',
          leg = event[3],
          timed = cut || leg === 2
        const full = !cut && w.scores[leg] === 5
        rewards.unshift({
          start: w.t,
          timed,
          full,
          x: event[1],
          y: event[2],
          text: cut ? '−' + cutBonus + 's ICE CUT' : timed ? '−' + GATE_BONUS + 's TIME' : '+' + GATE_BONUS + 's RAPID FIRE'
        })
        if (full) sounds.event(['lap'])
        buzz(full ? 0.26 : 0.12, 0.18, 65)
        until = 0
      } else if (feedback[kind]) {
        notice = feedback[kind]
        if (kind === 'breakClaw') notice = event[4] < 0 ? 'Grab disabled • Left side open' : 'Sweep disabled • Right side open'
        if (kind === 'frenzy' && event[3] === 2) notice = 'Phase 2 • Double volleys'
        if (kind === 'reinforce' && event[3] === 'lob') notice = 'Ranged crab incoming!'
        if (w.ice && kind === 'jump') notice = 'Glacier leap!'
        if (kind === 'missGate') notice = event[3] ? 'Missed the flags' : 'Shoot the bullseye first'
        until = w.t + 1.35
      }
    }
    // Keep the rear target and car inside the playable space between the
    // health panel and the tip. Ease back in more slowly after a long dive.
    if (king?.boss || king?.kind === 'leader') {
      const aspect = fit.w / fit.h
      const height = Math.sqrt((1250 * 700) / aspect)
      const wide = Math.abs(king.x - s.x) + 440
      const high = Math.abs(king.y - s.y) * 0.8 + 350
      const zoom = Math.min(settings.data.reducedShake ? 0.54 : 0.74, (height * 0.71) / high, (height * aspect * 0.87) / wide)
      const blend = 1 - Math.exp(-dt * 6)
      cam.x += (s.x * 0.44 + king.x * 0.56 - cam.x) * blend
      cam.y += (s.y * 0.42 + king.y * 0.58 - 20 - cam.y) * blend
      cam.z += (zoom - cam.z) * (1 - Math.exp(-dt * (zoom < cam.z ? 9 : 2.6)))
    } else {
      const blend = 1 - Math.exp(-dt * 5)
      const arena = w.area || (w.time && w.mode !== 'run')
      const tx = arena ? s.x * 0.55 + (w.area || s.x) * 0.45 : s.x + (w.ice ? 236 : 188)
      const ty = arena ? s.y * 0.55 : w.route.middle(s.x + 240) * 0.5 + s.y * 0.5
      cam.x += (tx - cam.x) * blend
      cam.y += (ty - cam.y) * blend
      cam.z += ((arena ? 0.74 : w.ice ? 0.81 : 0.89) - cam.z) * blend
    }
  }
  const text = (str, x, y, size, colour = white, align = 'left', max = 540) =>
    write(ctx, str, x, y, { size, colour, align, max, face: 'Race Black', fixed: true })
  function bar(x, y, wide, h, ratio, colour) {
    slab(ctx, x - 3, y - 3, wide + 6, h + 6, ink)
    slab(ctx, x, y, wide, h, '#544568')
    if (ratio > 0) slab(ctx, x, y, wide * ratio, h, colour)
  }
  // Zoom into the next stretch rather than flattening 3.4 km into a straight line.
  // In an arena the map switches to the entire basin and shows flanking threats.
  function minimap(car) {
    const { middle, widthAt, pads, rocks, sections } = w.route
    const { w: width, h, safe } = fit
    const s = car.s,
      arena = w.area
    const wide = arena ? 183 : 272,
      high = arena ? 136 : 137
    const left = width - safe.right - wide - 22,
      top = h - safe.bottom - high - 22
    const start = arena ? arena - 910 : clamp(s.x - 620, 0, FINISH - 3400)
    const end = start + (arena ? 1820 : 3400)
    const scale = (wide - 16) / (end - start)
    const X = (x) => left + 8 + (x - start) * scale,
      Y = (y) => top + high * 0.5 + y * scale
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(left, top, wide, high, 14)
    ctx.fillStyle = ink + 'ed'
    ctx.fill()
    ctx.clip()
    ctx.beginPath()
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 88; i++) {
        const x = start + ((end - start) * (sign === -1 ? i : 88 - i)) / 88
        ctx.lineTo(X(x), Y(middle(x) + sign * widthAt(x)))
      }
    }
    ctx.closePath()
    ctx.fillStyle = w.ice ? '#357897' : '#795c58'
    ctx.fill()
    ctx.lineWidth = 1.7
    ctx.strokeStyle = w.ice ? '#a7edff' : '#ffcd90'
    ctx.stroke()
    function dot(p, r, colour) {
      ctx.beginPath()
      ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2)
      ctx.fillStyle = colour
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = ink
      ctx.stroke()
    }
    if (w.fracture) {
      const limits = lakeSize(w)
      ctx.strokeStyle = gold
      ctx.strokeRect(X(arena - limits.x), Y(-limits.y), limits.x * 2 * scale, limits.y * 2 * scale)
    }
    for (const p of [...w.pillars, ...rocks]) if (p.x > start && p.x < end) dot(p, p.r * scale, '#c5a4ba')
    for (const p of w.blocks) if (p.hp && p.x > start && p.x < end) dot(p, 4, '#66faff')
    for (const pad of pads) if (!w.used.has(pad) && pad.x > start && pad.x < end) dot(pad, 4, '#ff9326')
    if (!arena) {
      for (const g of w.targets) {
        if (g.done || g.x < start || g.x > end) continue
        ctx.save()
        ctx.translate(X(g.x), Y(g.y))
        ctx.rotate(g.h)
        const half = GATE_RADIUS * scale
        ctx.fillStyle = ink
        ctx.fillRect(-3, -half - 1, 6, 2 * half + 2)
        ctx.fillStyle = g.colour ?? (g.lit ? green : gold)
        ctx.fillRect(-1.75, -half, 3.5, 2 * half)
        ctx.restore()
      }
      for (const x of [COVE - 680, LAGOON - 680, FINISH])
        if (x >= start && x <= end) {
          ctx.fillStyle = white
          ctx.fillRect(X(x) - 2, Y(-210), 4, 420 * scale)
        }
    }
    for (const q of w.enemies) dot(q, q.boss || q.kind === 'leader' ? 9 : 5, q.kind === 'leader' ? gold : '#ff394c')
    ctx.translate(X(s.x), Y(s.y))
    ctx.rotate(s.h)
    ctx.beginPath()
    ctx.moveTo(10, 0)
    ctx.lineTo(-7, 7)
    ctx.lineTo(-4, 0)
    ctx.lineTo(-7, -7)
    ctx.closePath()
    ctx.fillStyle = green
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    if (!arena) {
      const name = sections.find(([x]) => x >= s.x)?.[1] ?? 'FINISH'
      slab(ctx, left + 8, top - 21, wide - 16, 26, ink)
      text(name, left + wide / 2, top - 8, 15, white, 'center')
      ctx.fillStyle = '#655677'
      ctx.fillRect(left + 12, top + high - 9, wide - 24, 4)
      ctx.fillStyle = green
      ctx.fillRect(left + 12, top + high - 9, (wide - 24) * Math.min(1, s.x / FINISH), 4)
    }
  }
  function aimMarker(q) {
    if (q.state === 'rise') return
    const stun = q.state === 'stunned'
    const calm = settings.data.reducedShake
    const rear = w.ice ? throat(q) : partAt(q, 0)
    const p = view.towards(rear.x, rear.y, (w.ice ? 78 : 43) + (q.height || 0))
    const r = (stun ? 34 : 21) + (calm ? 0 : 2 * Math.sin(w.t * 9) + (q.weak ?? 0) * 27)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(calm ? 0 : 0.26 * Math.sin(w.t * 4))
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.beginPath()
      ctx.arc(0, 0, r, -0.47, 0.47)
      ctx.lineWidth = stun ? 9 : 6
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.strokeStyle = q.weak ? white : gold
      ctx.lineWidth = stun ? 5 : 3
      ctx.stroke()
    }
    ctx.restore()
    if (w.ice) {
      slab(ctx, p.x - 38, p.y - 67, 76, 24, gold)
      text('×' + throatMultiplier(w.challenge.gun.id), p.x, p.y - 55, 19, ink, 'center')
      return
    }
    if (!stun && q.weak) {
      slab(ctx, p.x - 24, p.y - 50, 48, 24, ink)
      text(disarmed(q) ? '×3' : '×2', p.x, p.y - 38, 18, gold, 'center')
    }
    if (stun) {
      const center = view.towards(q.x + 42 * Math.cos(q.h), q.y + 42 * Math.sin(q.h), 84)
      for (let i = 0; i < 3; i++) {
        const a = (calm ? 0 : w.t * 3.5) + (i * Math.PI * 2) / 3
        ctx.beginPath()
        for (let n = 0; n < 10; n++) {
          const radius = n % 2 ? 5 : 12,
            phi = (n * Math.PI) / 5 + a
          ctx.lineTo(center.x + Math.cos(a) * 46 + radius * Math.cos(phi), center.y - 7 + Math.sin(a) * 14 + radius * Math.sin(phi))
        }
        ctx.closePath()
        ctx.strokeStyle = ink
        ctx.lineWidth = 4
        ctx.stroke()
        ctx.fillStyle = gold
        ctx.fill()
      }
      const direction = rear.y < q.y ? -1 : 1
      slab(ctx, p.x - 29, p.y + direction * 56 - 13, 58, 26, gold)
      text('×4', p.x, p.y + direction * 56 + 1, 20, ink, 'center')
    }
  }
  function damageNumbers() {
    for (const hit of hits) {
      const age = (w.t - hit.t) / 0.6
      const critical = hit.multiplier > 1
      const at = view.towards(hit.x, hit.y, 75)
      const x = at.x + hit.side * (critical ? 62 : 33),
        y = at.y - 122 * age
      ctx.save()
      ctx.globalAlpha = Math.min(1, (1 - age) * 4)
      const str = Math.round(hit.damage) + (critical ? '!' : '')
      const size = (critical ? 27 : 18) * (1 + 0.22 * Math.max(0, 1 - age * 6))
      ctx.font = size + 'px "Race Black",sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = ink
      ctx.lineWidth = 5
      ctx.strokeText(str, x, y)
      ctx.fillStyle = critical ? gold : white
      ctx.fillText(str, x, y)
      ctx.restore()
    }
  }
  // The same silhouettes appear on the rolling cards and on the in-race HUD.
  function gunIcon(gun, x, y, scale) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.rotate(-0.22)
    ctx.lineJoin = 'round'
    ctx.strokeStyle = ink
    ctx.lineWidth = 4
    const plate = (x, y, w, h, colour) => {
      ctx.fillStyle = colour
      ctx.fillRect(x, y, w, h)
      ctx.strokeRect(x, y, w, h)
      ctx.fillStyle = '#ffffff75'
      ctx.fillRect(x + 2, y + 2, w - 4, 3)
    }
    const steel = '#96a8c7'
    const { id, tint } = gun
    if (id === 'harpoon') {
      plate(-22, -6, 80, 12, white)
      ctx.beginPath()
      ctx.moveTo(78, 0)
      ctx.lineTo(43, -17)
      ctx.lineTo(50, 0)
      ctx.lineTo(43, 17)
      ctx.closePath()
      ctx.fillStyle = tint
      ctx.fill()
      ctx.stroke()
    } else if (id === 'flak') {
      plate(-20, -21, 73, 42, steel)
      plate(22, -24, 36, 48, tint)
      plate(49, -20, 15, 40, white)
    } else {
      const n = id === 'twin' ? 2 : 3
      const length = id === 'scatter' ? 57 : 82
      for (let j = 0; j < n; j++) {
        const y = (j - (n - 1) / 2) * (n === 2 ? 24 : 15)
        plate(-25, y - 7, length, 14, steel)
        plate(length - 39, y - 9, 21, 18, tint)
      }
      if (id === 'vulcan') plate(20, -26, 19, 52, white)
    }
    plate(-66, -16, 24, 34, steel)
    plate(-54, -26, 56, 52, tint)
    plate(-13, -29, 17, 58, white)
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = ink
      ctx.fillRect(-45 + 9 * j, -12, 5, 24)
    }
    ctx.restore()
  }
  function drawReveal(t, key) {
    const { w: width, h, safe } = fit
    const calm = settings.data.reducedShake
    const scale = Math.min((width - safe.left - safe.right - 36) / 970, (h - safe.top - safe.bottom - 60) / 430, 1.18)
    ctx.save()
    ctx.globalAlpha = clamp(Math.min(t / 0.16, delay / 0.26), 0, 1)
    ctx.fillStyle = '#19132f9e'
    ctx.fillRect(0, 0, width, h)
    ctx.translate((width + safe.left - safe.right) / 2, (h + safe.top - safe.bottom) / 2)
    ctx.scale(scale, scale)
    const center = (str, y, size, colour = white, max = 250) => text(str, 0, y, size, colour, 'center', max)
    center((w.ice ? 'PINEWOOD PASS   /   ' : 'PALM BAY   /   ') + modeLabel().toUpperCase(), -186, 18, gold, 600)
    center('YOUR LOADOUT', -139, 51, white, 700)
    w.challenge.loadout.forEach((gun, i) => {
      const since = t - lockAt[i]
      const locked = since >= 0
      const pop = calm || !locked ? 0 : Math.max(0, 1 - since / 0.26)
      const accent = locked ? gun.tint : '#766a99'
      ctx.save()
      ctx.translate((i - 1) * 289, 12)
      ctx.scale(1 + 0.05 * pop, 1 + 0.05 * pop)
      slab(ctx, -163, -104, 276, 231, '#100b24af')
      slab(ctx, -163, -112, 276, 229, weapon === i ? white : ink)
      slab(ctx, -158, -107, 267, 219, ink)
      slab(ctx, -120, -108, 266, 32, accent)
      text(['ALWAYS AVAILABLE', 'CROWD CONTROL', 'BOSS WEAPON'][i], 15, -91, 16, locked ? ink : white, 'center')
      // Roll the artwork through a clipped window and ease onto the actual pick.
      ctx.save()
      ctx.beginPath()
      ctx.rect(-118, -74, 241, 112)
      ctx.clip()
      if (locked) {
        gunIcon(gun, 4, -17, 1.27)
      } else if (calm) {
        center('?', -17, 65)
      } else {
        const travel = -since * 3 + since * since * 3
        const pool = WEAPONS.slice(1)
        const index = pool.findIndex((g) => g.id === gun.id)
        for (const n of [Math.floor(travel), Math.ceil(travel)]) {
          gunIcon(pool[(index + n) % pool.length], 4, -17 + (n - travel) * 114, 1.27)
        }
      }
      ctx.restore()
      ctx.translate(-14, 0)
      center(locked ? (i ? gun.label.toUpperCase() : 'TWIN BLASTER') : 'ROLLING', 56, 28, locked ? white : '#c4bcd8', 234)
      center(locked ? gun.role : '•••', 88, 18, locked ? accent : white)
      if (pop > 0) slab(ctx, -145, 104, 255, 6, white)
      ctx.restore()
    })
    slab(ctx, -198, 158, 388, 46, gold)
    center(key + '    SWITCH WEAPON', 182, 21, ink, 355)
    ctx.restore()
  }
  function startLights() {
    const calm = settings.data.reducedShake
    const n = Math.ceil(countdown / beat - 1e-8)
    const age = n ? beat * n - countdown : w.t
    const tint = [green, '#ffdc34', '#ff9830', '#ff4351'][n]
    const pop = calm ? 1 : 1 + 0.19 * Math.max(0, 1 - age / 0.2)
    ctx.save()
    ctx.translate(fit.w / 2, fit.h * 0.39)
    ctx.scale(pop, pop)
    if (!n) ctx.globalAlpha = clamp((0.65 - age) * 5, 0, 1)
    slab(ctx, -114, -62, 210, 124, ink + 'f2')
    text(n ? String(n) : 'GO!', 0, -9, n ? 92 : 74, tint, 'center', 180)
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i <= 3 - n ? tint : '#534966'
      ctx.beginPath()
      ctx.arc((i - 1) * 32, 41, 9, 0, Math.PI * 2)
      ctx.fill()
    }
    if (!n && perfect) {
      slab(ctx, -126, 67, 242, 36, gold)
      text('PERFECT START!', 0, 85, 21, ink, 'center')
    }
    ctx.restore()
  }
  function perk(at, reward, index) {
    const t = w.t - reward.start,
      calm = settings.data.reducedShake
    const colour = reward.timed ? gold : green
    const pop = calm ? 1 : 1 + 0.14 * Math.sin(Math.PI * clamp(t / 0.23, 0, 1))
    const x = clamp(at.x, fit.safe.left + 150, fit.w - fit.safe.right - 150)
    const y = Math.max(fit.safe.top + 165, at.y - 1.35 * at.k - 48 - index * 52 - (calm ? 0 : t * 24))
    ctx.save()
    ctx.globalAlpha = clamp((1.28 - t) * 4, 0, 1)
    if (!calm && t < 0.46) {
      const origin = view.towards(reward.x, reward.y, 32)
      for (let i = 0; i < 10; i++) {
        const d = i % 2 ? 1 : -1
        const u = clamp((t - i * 0.013) / 0.33, 0, 1)
        const sx = origin.x + (x - origin.x) * u + d * (1 - u) * (58 + i * 5)
        const sy = origin.y + (y - origin.y) * u - 25 * Math.sin(u * Math.PI)
        ctx.fillStyle = i % 3 ? gold : white
        ctx.fillRect(sx, sy, 9 * (1 - u), 6 * (1 - u))
      }
    }
    ctx.translate(x, y)
    ctx.scale(pop, pop)
    slab(ctx, -129, -21, 248, 42, ink)
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.moveTo(-9, 19)
    ctx.lineTo(9, 19)
    ctx.lineTo(0, 29)
    ctx.fill()
    ctx.fillStyle = colour
    if (reward.timed) {
      ctx.beginPath()
      ctx.arc(-97, 0, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = ink
      ctx.fillRect(-99, -8, 3, 10)
      ctx.fillRect(-98, -1, 8, 3)
    } else {
      ctx.fillStyle = gold
      ctx.fill(new Path2D('M-100 -14 H-87 L-97 -2 H-88 L-105 15 L-100 3 H-109Z'))
    }
    text(reward.text, 14, 1, 20, colour, 'center', 185)
    if (reward.full) {
      slab(ctx, -103, -50, 198, 29, gold)
      text('PERFECT SECTION!', 0, -35, 16, ink, 'center')
    }
    ctx.restore()
  }
  function hud() {
    const { w: width, h, safe } = fit,
      mid = width / 2,
      top = safe.top + 24
    const key = input.mode === 'gamepad' ? input.label('y') : 'Q / E'
    if (revealing) {
      drawReveal(revealTime - delay, key)
      ui.pauseButton(ctx, pauseButton())
      return
    }
    const car = w.cars[0],
      at = view.carAt(0)
    minimap(car)
    drawHealth(ctx, car, at)
    rewards.forEach((reward, i) => perk(at, reward, i))
    if (w.mode === 'run' && (countdown > 0 || w.t < 0.65)) startLights()
    ui.pauseButton(ctx, pauseButton())
    slab(ctx, safe.left + 24, top, 218, 78, ink)
    text(modeLabel().toUpperCase(), safe.left + 50, top + 20, 16, gold)
    text(time(w.time ?? w.t), safe.left + 43, top + 53, 33)
    const boss = w.enemies[0]
    slab(ctx, safe.left + 24, top + 78, 142, 29, gold)
    text(input.mode === 'gamepad' ? 'Select to retry' : 'R to retry', safe.left + 40, top + 93, 15, ink)
    if (w.cutTime && !w.time) {
      slab(ctx, safe.left + 24, top + 107, 142, 27, ink)
      text('ICE CUTS  −' + w.cutTime + 's', safe.left + 38, top + 121, 15, green)
    }
    const gx = safe.left + 24,
      gy = h - safe.bottom - 78
    slab(ctx, gx, gy, 226, 52, ink)
    text(key, gx + 18, gy + 27, 16, gold, 'left', 59)
    text(w.challenge.gun.label.toUpperCase(), gx + 88, gy + 27, 22, white, 'left', 127)
    const strip = gy - (w.overdrive > 0 ? 69 : 37)
    w.challenge.loadout.forEach((gun, i) => {
      const x = gx + 12 + i * 74
      slab(ctx, x, strip, 69, 33, i === weapon ? gun.tint : ink)
      gunIcon(gun, x + 38, strip + 16, 0.29)
    })
    // Keep the best use for a weapon visible without covering attack warnings.
    if (w.area) {
      const [, crowd, precision] = w.challenge.loadout
      const threats = w.enemies.some((q) => !q.boss && q.state !== 'rise')
      let hint = w.challenge.gun
      if (boss?.boss && boss.state === 'stunned') hint = precision.id === 'harpoon' ? precision : w.challenge.loadout[0]
      else if (boss?.boss && boss.state === 'grip') hint = precision.id === 'vulcan' ? precision : w.challenge.loadout[0]
      else if ((crowd.id === 'flak' && w.fire.length >= 4) || (crowd.id === 'scatter' && threats)) hint = crowd
      else if (boss?.boss && (w.ice ? boss.state === 'burrow' : !disarmed(boss)) && precision.id === 'vulcan') hint = precision
      const line = hint === w.challenge.gun ? hint.role : hint.label + ' • ' + hint.role
      const wide = line === hint.role ? 215 : 310
      slab(ctx, gx + 20, strip - 32, wide, 30, ink)
      text(line.toUpperCase(), gx + 23 + wide / 2, strip - 16, 15, hint.tint, 'center', wide - 12)
    }
    if (w.overdrive > 0) {
      slab(ctx, gx + 8, gy - 32, 211, 32, green)
      text('RAPID FIRE  ' + w.overdrive.toFixed(1) + 's', gx + 112, gy - 15, 18, ink, 'center')
      bar(gx + 11, gy - 3, 202, 5, w.overdrive / (5 * GATE_BONUS), green)
    }
    if (boss?.kind === 'leader') {
      const close = inRing(car.s, boss)
      const title = boss.state === 'howl' ? 'STOP THE HOWL' : boss.state === 'stunned' ? 'STUNNED' : 'HUNT THE ALPHA'
      slab(ctx, mid - 190, top, 380, 68, ink)
      text(title, mid - 49, top + 23, 21, gold, 'center', 221)
      text(close ? '×2 DMG' : '×1 DMG', mid + 120, top + 23, 18, close ? green : white, 'center')
      bar(mid - 167, top + 41, 334, 13, boss.hp / frostTypes.leader.hp, close ? green : '#ff475e')
      if (boss.state === 'howl') bar(mid - 165, top + 68, 330, 6, boss.left / boss.duration, gold)
    } else if (w.ice && boss?.boss) {
      const stunned = boss.state === 'stunned'
      if (stunned) aimMarker(boss)
      const pack = w.enemies.length - 1
      if (pack) {
        const x = width - safe.right - 196
        slab(ctx, x, h - safe.bottom - 193, 165, 31, ink)
        text('WOLVES  ×' + pack, x + 84, h - safe.bottom - 176, 17, gold, 'center')
      }
      slab(ctx, mid - 201, top, 402, 67, ink)
      text('ICEBREAKER   /   ' + ['', 'I', 'II', 'III'][boss.phase], mid, top + 22, 24, gold, 'center')
      bar(mid - 176, top + 40, 352, 13, chip / frostTypes.serpent.hp, gold)
      slab(ctx, mid - 176, top + 40, (352 * boss.hp) / frostTypes.serpent.hp, 13, '#ff4351')
      if (stunned || boss.state === 'burrow') {
        slab(ctx, mid - 179, top + 68, 358, 42, stunned ? gold : '#ff475e')
        text(
          stunned ? 'GOLD THROAT    ' + boss.left.toFixed(1) + 's' : 'BREACH    ' + boss.left.toFixed(1) + 's',
          mid,
          top + 88,
          21,
          stunned ? ink : white,
          'center'
        )
        bar(mid - 173, top + 104, 346, 5, boss.left / boss.duration, white)
        if (!stunned) {
          const fin = view.towards(boss.x, boss.y, 122)
          bar(fin.x - 37, fin.y - 14, 74, 6, 1 - boss.stagger / finThreshold, gold)
        }
      }
    } else if (w.area === LAGOON && boss) {
      const helpers = w.enemies.length - 1
      if (helpers && !car.spin) {
        const x = width - safe.right - 197
        slab(ctx, x, h - safe.bottom - 193, 165, 31, ink)
        text('CRABS  ×' + helpers, x + 84, h - safe.bottom - 176, 17, gold, 'center')
      }
      aimMarker(boss)
      slab(ctx, mid - 213, top, 410, 82, ink)
      text(
        disarmed(boss) ? 'KING CLAW   /   LAST STAND' : 'KING CLAW   /   ' + ['', 'I', 'II', 'III'][boss.phase],
        mid,
        top + 20,
        24,
        gold,
        'center'
      )
      bar(mid - 180, top + 38, 360, 13, chip / types.king.hp, gold)
      slab(ctx, mid - 180, top + 38, (360 * boss.hp) / types.king.hp, 13, '#ff442e')
      if (boss.state === 'grip') {
        slab(ctx, mid - 189, top + 82, 364, 43, '#d52a39')
        text('GRABBED!   HOLD FIRE   ' + boss.left.toFixed(1) + 's', mid, top + 101, 19, white, 'center')
        bar(mid - 171, top + 120, 342, 6, boss.stagger / ESCAPE_DAMAGE, gold)
      } else if (boss.state === 'stunned') {
        slab(ctx, mid - 189, top + 82, 364, 40, gold)
        text('STUNNED  ' + boss.left.toFixed(1) + 's    /    REAR ×4', mid, top + 101, 20, ink, 'center')
        bar(mid - 171, top + 118, 342, 6, boss.left / STUN, white)
      }
      for (let i = 0; i < 2; i++) {
        const hp = boss.parts[i],
          x = mid - 178 + i * 197
        const active =
          boss.side === (i ? 1 : -1) &&
          ['grab', 'slam', 'sweep'].includes(boss.attack) &&
          ['warn', 'reach', 'grip', 'sweep'].includes(boss.state)
        const attack = i ? 'SWEEP' : 'GRAB'
        if (hp) {
          text(attack, x, top + 67, 13, active ? gold : white)
          bar(x + 65, top + 63, 89, 7, hp / CLAW_HP, gold)
        } else {
          const bonus = disarmed(boss) ? '×2' : '×1.5'
          text(attack + ' OFF', x, top + 67, 12, green)
          text((i ? 'RIGHT ' : 'LEFT ') + bonus, x + 168, top + 67, 12, green, 'right')
        }
      }
    } else if (w.area === COVE) {
      slab(ctx, mid - 198, top, 380, 61, ink)
      text('WAVE ' + (w.wave + 1) + '/3', mid - 156, top + 32, 23, gold)
      text(w.kills + ' / 12 CRABS', mid + 9, top + 32, 22)
    } else if (w.time) {
      slab(ctx, mid - 146, top, 282, 62, gold)
      text('FINISHED!', mid, top + 32, 34, ink, 'center')
    } else {
      const x = [COVE - 680, LAGOON - 680, FINISH][w.cleared]
      slab(ctx, mid - 175, top, 339, 78, ink)
      const n = w.scores[w.cleared]
      text(
        (w.ice ? 'FLAGS  ' : 'GATES  ') +
          n +
          '/5    ' +
          (w.cleared === 2 ? (n ? '−' : '') + (n * GATE_BONUS).toFixed(1) + 's TIME' : '+' + (n * GATE_BONUS).toFixed(1) + 's RAPID FIRE'),
        mid,
        top + 57,
        16,
        green,
        'center'
      )
      text(
        (w.ice ? ['WOLF HOLLOW', 'ICEBREAKER', 'FINISH'] : ['CRAB COVE', 'KING CLAW', 'FINISH'])[w.cleared] +
          '   ›   ' +
          Math.ceil(Math.max(0, x - car.s.x) / 10) +
          ' m',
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
      } else if (q.kind === 'leader') {
        const yTag = Math.max(top + 94, y - 93)
        slab(ctx, x - 43, yTag - 14, 86, 26, gold)
        text('ALPHA', x, yTag, 16, ink, 'center')
      } else if (!q.boss && q.state !== 'rise') bar(x - 25, y - 46, 50, 5, q.hp / (w.ice ? frostTypes : types)[q.kind].hp, '#ff5236')
    }
    damageNumbers()
    const warning =
      boss?.boss &&
      ['warn', 'leap', 'spin', 'sweep', 'guard', 'reach', 'grip', 'embedded'].includes(boss.state) &&
      {
        breach: 'Dive! Escape the red circle',
        spin: 'Pearl spiral! Hit his shell to stop it',
        grab: boss.state === 'grip' ? 'Fire into the claw before he throws you!' : 'Grab! Dodge across the red lane',
        sweep: 'Sweep! Get behind him or leave the arc',
        guard: 'Guard! Break a claw or flank him',
        slam: boss.state === 'embedded' ? 'Shoot a gap in the shockwave!' : 'Pound! Shoot the raised claw',
        barrage: 'Volley! Shoot the pearls',
        burst: boss.phase > 1 ? 'Double ring! Shoot a gap' : 'Pearl ring! Shoot a gap',
        charge: 'Charge! Dodge sideways'
      }[boss.attack]
    let tip = ''
    if (car.spin)
      tip =
        w.area === COVE
          ? w.ice
            ? 'Wrecked • Restarting the hunt'
            : 'Wrecked • Restarting wave ' + (w.wave + 1)
          : w.ice
            ? 'Wrecked • Restarting Icebreaker'
            : 'Wrecked • Restarting King Claw'
    else if (w.time) tip = w.mode === 'run' ? '' : 'Clear!  ' + time(w.time)
    else if (countdown > 0) tip = 'Accelerate just before GO for a boost'
    else if (delay > 0) tip = 'Get ready!'
    else if (w.ice && boss?.boss) {
      tip = {
        track: 'Line up a direct hit on a crystal',
        feint: 'Feint! Watch the next lane',
        glance: 'Glancing hit • Aim for the centre',
        warn: 'Charge locked • Dodge sideways!',
        charge: 'Stay clear of the head!',
        stunned: boss.finBroken ? 'Fin broken! Shoot the gold throat' : 'Direct hit! Shoot the gold throat',
        howl: 'Ice volley • Shoot a gap',
        burrow: boss.doubleDive ? 'Double breach! Shoot the fin or dodge twice' : 'Shoot the fin or escape the red circle',
        breach: 'Keep moving!'
      }[boss.state]
      if (w.fire.some((b) => b.orbit !== undefined)) tip = 'Shoot through the ice shield before it bursts!'
      if (boss.phase === 3 && w.fracture < 2 && w.crackAt - w.t < 1.5) tip = 'Cracking ice! Get inside the orange lines'
    } else if (boss?.kind === 'leader') {
      if (boss.snap > 0) tip = 'Bite! Stay inside the ring but clear of the Alpha'
      else if (boss.state === 'howl') tip = 'Shoot the Alpha to stop its volley!'
      else if (boss.state === 'stunned') tip = 'Volley stopped! Close in and fire'
      else tip = inRing(car.s, boss) ? 'Double damage! Take down the Alpha' : 'Chase the Alpha • Inside the ring deals ×2'
    } else if (boss?.boss && boss.state === 'stunned')
      tip = until > w.t && notice.includes('disabled') ? notice : 'Get behind him • Shoot the gold target!'
    else if (warning) tip = warning
    else if (w.ice && !w.area && w.blocks.some((b) => b.hp && b.x > car.s.x + 40 && b.x < car.s.x + 1620))
      tip = 'Shoot a gap for −' + cutBonus + 's • Flags after the lake'
    else if (until > w.t) tip = notice
    else if (boss?.boss && disarmed(boss)) tip = 'Shell exposed • Body ×2 • Rear ×3'
    else if (w.area === LAGOON) tip = 'Left claw grabs • Right claw sweeps'
    else if (w.area) tip = 'Clear the swarm • Shoot incoming coconuts'
    else if (w.targets.some((g) => !g.done && g.leg === w.cleared && Math.abs(g.x - car.s.x) < 950 && gateProgress(g, car.s.x, car.s.y) < 0))
      tip = w.ice ? 'Slalom • Drive between the flags' : 'Shoot the target • Drive through the flags'
    else if (car.s.x > JUMP - 930 && car.s.x < JUMP) tip = w.ice ? 'Glacier leap ahead' : 'Boardwalk jump ahead'
    else if (w.ice && lakes.some(([a, b]) => car.s.x > a - 620 && car.s.x < b - 180)) tip = 'Blue ice • Shorter but slippery'
    if (tip) {
      const wide = Math.min(width - 2 * safe.right - (w.area ? 440 : 630), Math.max(226, tip.length * 13 + 54))
      slab(ctx, mid - wide / 2, h - 76 - safe.bottom, wide, 49, ink + 'ea')
      text(tip, mid, h - 50 - safe.bottom, 21, gold, 'center', wide - 34)
    }
  }
  function draw(dt) {
    const { w: width, h, safe } = fit
    if (page === 'pick') return menu.draw(ctx, { ui })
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
    slab(ctx, x, top, 314, 43, '#f0324b')
    text(w.ice ? 'PINEWOOD   /   CHALLENGE' : 'PALM BAY   /   CHALLENGE', x + 19, top + 23, 18)
    if (page === 'choose') {
      text(w.ice ? 'PINEWOOD' : 'KING CLAW’S', x, top + 105, 64)
      text(w.ice ? 'ICEBREAKER' : 'REVENGE', x, top + 173, 72, gold)
      const guide = w.ice
        ? {
            run: 'Drive between the flags for rapid fire. Shoot a shortcut through the ice.',
            swarm: 'Bring down the Alpha. Drive inside its ring for double damage.',
            boss: 'Bait a charge into a crystal. Shoot the exposed gold throat.'
          }
        : tips
      look.lines(
        ctx,
        menu.selected.id === 'pick' ? 'Choose King Claw or Icebreaker.' : guide[menu.selected.id] || 'Return to Loose Cannons.',
        x,
        top + 225,
        495,
        { size: 23, tall: 60 }
      )
    } else {
      text(page === 'pause' ? 'PAUSED' : 'CLEARED!', x, top + 97, 58)
      text(time(w.time ?? w.t), x, top + 162, 55, gold)
      if (w.wrecks) text('WRECKS  ' + w.wrecks, x + 290, top + 162, 17, white)
      const times = Object.entries(w.splits).map(
        ([name, t]) => (w.ice && name === 'swarm' ? 'HUNT' : name.toUpperCase()) + ' ' + t.toFixed(2) + 's'
      )
      text(menu.selected.id === 'weapon' ? w.challenge.gun.detail : times.join('   /   ') || modeLabel(), x, top + 229, 20, green, 'left', 510)
    }
    menu.draw(ctx, { ui })
    const controls = w.mode === 'preview' ? controlLine(save.data.style, true) : 'R or Select to retry with the same weapons'
    slab(ctx, x - 12, h - safe.bottom - 62, Math.min(width - 2 * x, controls.length * 11 + 36), 44, ink + 'df')
    text(controls, x, h - safe.bottom - 40, 18, white, 'left', width - 2 * x)
  }
  return {
    open,
    pick,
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
