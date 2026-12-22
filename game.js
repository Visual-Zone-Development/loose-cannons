// Top-Down Racer: a handling test. One track, one car, three ways to steer and the numbers behind
// the handling, all changeable from a controller. The physics is sim.js, the drawing view.js, the
// controls controls.js; this file is the screens around them.
import { input } from './input.js'
import { createMenu } from './menu.js'
import { fitCanvas } from './fit.js'
import { createAudio } from './audio.js'
import { createSave, createSettings } from './save.js'
import { createSettingsScreen } from './settings.js'
import { createTheme, createUI } from './ui.js'
import { TUNING, PRESETS, DT, clamp, newSim, step, pilot, targets } from './sim.js'
import { createView } from './view.js'
import { createCarSounds } from './sound.js'
import { STYLES, controlLine, readPad, readKeys, rumble } from './controls.js'

/** The id in pushplay.json: saves are kept under it, so it never changes. */
const ID = 'top-down-racer'
const canvas = document.getElementById('game')
const fit = fitCanvas(canvas, { w: 1280, h: 800, letterbox: '#0d0f14', fill: true })
const ctx = fit.ctx
input.attach(canvas, 1280, 800)

const settings = createSettings(ID, { rumble: true, engine: false })
const audio = createAudio({ settings })
const sounds = createCarSounds(audio)
// custom: the player's own tuning, kept beside the three presets once they change a number.
const save = createSave(ID, 1, { style: 'go', preset: 'Balanced', custom: null, best: {} })

/** The five numbers a player can change: label, lowest, highest, step. */
const RANGES = { grip: ['Grip', 1, 14, 0.5], driftGrip: ['Grip in a drift', 0.5, 5, 0.1], turn: ['Turning', 2, 6, 0.1], accel: ['Acceleration', 250, 1200, 10], top: ['Top speed', 300, 800, 10] }
const isTuning = (t) => Boolean(t) && Object.keys(RANGES).every((k) => Number.isFinite(t[k]))
if (!STYLES[save.data.style]) save.data.style = 'go'
if (!isTuning(save.data.custom)) save.data.custom = null
if (!PRESETS[save.data.preset] && !(save.data.preset === 'Custom' && save.data.custom)) save.data.preset = 'Balanced'

const theme = createTheme({ accent: '#ffcf33', onAccent: '#241c00', info: '#4db8ff' })
const ui = createUI({ fit, input, settings, theme, template: 'console', name: 'Top-Down Racer', tagline: 'A handling test: one car, one track. Find the steering that feels right.' })

const state = {
  screen: 'title', // title | playing | paused | settings
  from: 'title', // where Settings returns to
  setup: false // the Car setup panel, over the pause screen
}
let sim = newSim()
let acc = 0
let flash = ''
let flashT = 0
/** The handling changed during this lap, so its time belongs to no single setup. */
let mixedLap = false
const view = createView()
const demo = createView()
demo.reset(sim)

const bestKey = () => `${save.data.style}/${save.data.preset}`
const secs = (t) => (t ? t.toFixed(2) : '–')
const say = (text, time = 1.6) => {
  flash = text
  flashT = time
}

// --- Steering and handling: one setter each, whatever changed them (a menu, X / Y, a key) ---
const presetNames = () => [...Object.keys(PRESETS), ...(save.data.custom ? ['Custom'] : [])]
const menuItems = []
function showSetup() {
  for (const it of menuItems) {
    if (it.id === 'style') it.value = save.data.style
    else if (it.id === 'preset') {
      it.value = save.data.preset
      it.options = presetNames().map((value) => ({ value, label: value }))
    } else it.value = TUNING.car[it.id]
  }
}
function setStyle(k) {
  if (k !== save.data.style) mixedLap = true
  save.data.style = k
  save.save()
  showSetup()
}
function setPreset(k) {
  if (k !== save.data.preset) mixedLap = true
  save.data.preset = k
  Object.assign(TUNING.car, k === 'Custom' ? save.data.custom : PRESETS[k])
  save.save()
  showSetup()
}
function setNumber(k, v) {
  TUNING.car[k] = v
  save.data.preset = 'Custom'
  save.data.custom = { ...TUNING.car }
  mixedLap = true
  // Every custom tuning shares one name, so an old one's best times no longer count.
  for (const s in STYLES) delete save.data.best[`${s}/Custom`]
  save.save()
  showSetup()
}
const next = (list, now) => list[(list.indexOf(now) + 1) % list.length]
function cycleStyle() {
  setStyle(next(Object.keys(STYLES), save.data.style))
  say(`${STYLES[save.data.style]}: ${controlLine(save.data.style)}`, 4)
}
function cyclePreset() {
  setPreset(next(presetNames(), save.data.preset))
  say(`Handling: ${save.data.preset}`)
}

const styleItem = (extra) => ({ id: 'style', label: 'Steering', type: 'choice', value: save.data.style, options: Object.entries(STYLES).map(([value, label]) => ({ value, label })), onChange: setStyle, ...extra })
const presetItem = (extra) => ({ id: 'preset', label: 'Handling', type: 'choice', value: save.data.preset, options: [], onChange: setPreset, ...extra })
const PRESET_NOTES = { Grippy: 'Holds the road and turns in fast.', Balanced: 'Grips, then slides if you push it.', Slidey: 'Lets go early and drifts for longer.', Custom: 'Your own numbers, from Car setup.' }

const titleMenu = createMenu(
  [
    {
      id: 'play',
      label: 'Drive',
      verb: 'Drive',
      get description() {
        return input.mode === 'touch' ? 'Needs a controller or a keyboard.' : controlLine(save.data.style)
      }
    },
    styleItem({
      get description() {
        return controlLine(save.data.style)
      }
    }),
    presetItem({
      get description() {
        return PRESET_NOTES[save.data.preset]
      }
    }),
    { id: 'settings', label: 'Settings', secondary: true }
  ],
  { style: 'console' }
)
const pauseMenu = createMenu(
  [
    { id: 'resume', label: 'Resume' },
    { id: 'restart', label: 'Back to start line' },
    { id: 'setup', label: 'Car setup' },
    { id: 'settings', label: 'Settings', secondary: true },
    { id: 'title', label: 'Quit to title', secondary: true }
  ],
  { style: 'console' }
)
const setupMenu = createMenu(
  [
    styleItem({ secondary: true }),
    presetItem({ secondary: true }),
    ...Object.entries(RANGES).map(([id, [label, min, max, stepBy]]) => ({ id, label, type: 'range', value: TUNING.car[id], min, max, step: stepBy, secondary: true, onChange: (v) => setNumber(id, v) })),
    { id: 'back', label: 'Back', secondary: true }
  ],
  { style: 'console' }
)
menuItems.push(...[...titleMenu.items, ...setupMenu.items].filter((it) => it.type))
setPreset(save.data.preset)

const settingsScreen = createSettingsScreen({
  settings,
  audio,
  input,
  style: 'console',
  name: 'Top-Down Racer',
  extra: [
    { id: 'rumble', label: 'Rumble', type: 'toggle', value: true, section: 'Controller', description: 'A light buzz when you hit a wall or get a boost.' },
    { id: 'engine', label: 'Engine and tyre sounds', type: 'toggle', value: false, section: 'Sound', description: 'Off at first, so you judge the handling by feel alone.' }
  ]
})

// --- Screens ---
const pauseButton = () => ({ x: fit.w - fit.safe.right - 88, y: fit.safe.top + 24, w: 56, h: 56 })
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

function restart() {
  sim = newSim()
  for (const t of targets) t.down = 0
  view.reset(sim)
  acc = 0
  mixedLap = false
}
function drive() {
  restart()
  state.screen = 'playing'
  say(controlLine(save.data.style), 5)
}
function pause() {
  pauseMenu.select('resume')
  state.setup = false
  state.screen = 'paused'
  save.save()
}
function toTitle() {
  restart()
  demo.reset(sim)
  titleMenu.select('play')
  state.screen = 'title'
}
function openSettings(from) {
  state.from = from
  state.screen = 'settings'
}
input.onPause(() => {
  if (state.screen === 'playing') pause()
})

// Keys the runtime has no button for. Cycling with X and Y is for controllers, in play().
addEventListener('keydown', (e) => {
  if (state.screen !== 'playing' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
  if (i >= 0) {
    setStyle(Object.keys(STYLES)[i])
    say(`${STYLES[save.data.style]}: ${controlLine(save.data.style)}`, 4)
  }
  if (e.code === 'KeyH') cyclePreset()
  if (e.code === 'KeyR') restart()
})

/** Run the fixed steps this frame owes. */
function advance(dt, I, style, car) {
  acc += dt
  let n = 0
  while (acc >= DT && n++ < 14) {
    step(sim, I ?? pilot(sim), style, car)
    acc -= DT
  }
  if (n > 14) acc = 0
}

function finishLap(time) {
  const key = bestKey()
  const old = save.data.best[key]
  if (mixedLap) say(`Lap ${time.toFixed(2)} s, not saved: the setup changed during it`, 3)
  else if (!old || time < old) {
    save.data.best[key] = time
    save.save()
    say(`Best lap ${time.toFixed(2)} s`, 2.5)
  } else say(`Lap ${time.toFixed(2)} s`, 2.5)
  mixedLap = false
}

function play(dt) {
  const onButton = inside(input.pointer, pauseButton())
  if (input.pointer.pressed && onButton) input.requestMenu()
  if (input.pressed('menu')) return pause()
  const pads = input.pads.filter((p) => p.connected)
  if (pads.some((p) => p.pressed('y'))) cycleStyle()
  if (pads.some((p) => p.pressed('x'))) cyclePreset()
  // On letting go, so holding View with Start for the launcher's menu doesn't end the lap.
  if (pads.some((p) => p.released('select'))) restart()
  flashT -= dt
  const style = save.data.style
  const I = input.mode === 'gamepad' ? readPad(style) : readKeys(style, view.toScreen(sim.x, sim.y), onButton)
  advance(dt, I, style, TUNING.car)
  for (const e of sim.ev) {
    view.event(e)
    sounds.event(e)
    if (e[0] === 'boost') say(['', 'Boost', 'Big boost', 'Full boost'][e[1]])
    if (e[0] === 'lap') finishLap(e[1])
    if (settings.data.rumble && input.mode === 'gamepad') {
      if (e[0] === 'wall') rumble(clamp(e[1] / 700, 0.15, 0.6), 0.2, 110)
      if (e[0] === 'boost') rumble(0.1, 0.2 + e[1] * 0.12, 120 + e[1] * 40)
    }
  }
  sim.ev.length = 0
}

function update(dt) {
  switch (state.screen) {
    case 'title': {
      advance(dt, null, 'go', PRESETS.Balanced)
      for (const e of sim.ev) demo.event(e)
      sim.ev.length = 0
      const choice = titleMenu.update(input, dt)
      if (choice === 'play') drive()
      if (choice === 'settings') openSettings('title')
      return
    }
    case 'settings':
      if (settingsScreen.update(input, dt) === 'back') state.screen = state.from
      return
    case 'paused': {
      if (state.setup) {
        if (setupMenu.update(input, dt) === 'back') state.setup = false
        return
      }
      const choice = pauseMenu.update(input, dt)
      if (choice === 'resume' || choice === 'back') state.screen = 'playing'
      if (choice === 'restart') {
        restart()
        state.screen = 'playing'
      }
      if (choice === 'setup') {
        setupMenu.select('style')
        state.setup = true
      }
      if (choice === 'settings') openSettings('paused')
      if (choice === 'title') toTitle()
      return
    }
  }
  play(dt)
}

// --- Drawing ---
const drawOpts = () => ({ calm: settings.data.reducedShake, low: settings.data.quality === 'low' })

/** A dark plate with words on it, as wide as `widest` would be. Returns its right edge. */
function plate(text, x, y, { align = 'left', widest = text, size = 24 } = {}) {
  ctx.font = ui.font('body', 600, size)
  const h = ui.px(size) + 18
  const w = Math.max(ctx.measureText(widest).width, ctx.measureText(text).width) + 28
  const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  ctx.fillStyle = '#1d1f24'
  ctx.beginPath()
  ctx.roundRect(left, y, w, h, 8)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textAlign = align === 'center' ? 'center' : 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, align === 'center' ? x : left + 14, y + h / 2 + 1)
  return left + w
}

function drawHud() {
  const s = fit.safe
  const y = s.top + 32
  let x = s.left + 32
  x = plate(`Lap ${sim.lap.toFixed(2)}`, x, y, { widest: 'Lap 00.00' }) + 10
  x = plate(`Best ${secs(save.data.best[bestKey()])}`, x, y, { widest: 'Best 00.00' }) + 10
  plate(`Targets ${sim.hits}`, x, y)
  const row = y + ui.px(24) + 28
  plate(`${STYLES[save.data.style]} · ${save.data.preset}`, s.left + 32, row)
  if (flashT > 0) plate(flash, fit.w / 2, row + ui.px(24) + 34, { align: 'center' })
  ui.pauseButton(ctx, pauseButton())
}

/** Every value, big enough to read out: the one place to look when telling someone your setup. */
function drawSetup() {
  const w = Math.min(560, fit.w)
  ctx.fillStyle = 'rgba(13,15,20,0.35)'
  ctx.fillRect(0, 0, fit.w, fit.h)
  ctx.fillStyle = theme.surface
  ctx.fillRect(0, 0, w, fit.h)
  const x = fit.safe.left + 48
  let y = fit.safe.top + 32
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = ui.font('display', 700, 40)
  ctx.fillStyle = theme.text
  ctx.fillText('Car setup', x, y)
  y += ui.px(40) + 24
  setupMenu.place({ x: 0, y, width: w, padX: x })
  setupMenu.draw(ctx, { ui })
}

function draw(dt) {
  const al = clamp(acc / DT, 0, 1)
  const all = { x: 0, y: 0, w: fit.w, h: fit.h }
  // With larger text the menus need the room, so the extras around them go.
  const text = settings.data.textScale
  if (state.screen === 'title') {
    ui.title(ctx, {
      ...(text > 1 ? { subtitle: '' } : {}),
      menu: titleMenu,
      art: (c, r) => demo.draw(c, r, sim, dt, al, drawOpts()),
      status: text < 1.5 ? { tone: 'info', text: 'Needs a controller or a keyboard', detail: 'a mouse can aim' } : null
    })
  } else if (state.screen === 'settings') settingsScreen.draw(ctx, { ui })
  else {
    const playing = state.screen === 'playing'
    view.draw(ctx, all, sim, playing ? dt : 0, al, drawOpts())
    if (playing) drawHud()
    else if (state.setup) drawSetup()
    else {
      ui.pause(ctx, {
        menu: pauseMenu,
        title: 'Paused',
        label: `${STYLES[save.data.style]} · ${save.data.preset}`,
        stats: text > 1.25 ? [] : [
          { label: 'Last lap', value: secs(sim.last) },
          { label: 'Best', value: secs(save.data.best[bestKey()]), accent: true },
          { label: 'Targets', value: sim.hits }
        ]
      })
    }
  }
  canvas.style.cursor = state.screen === 'playing' ? 'crosshair' : ''
}

const debug = new URLSearchParams(location.search).has('debug')
let fps = 60
function drawDebug() {
  ctx.font = '500 16px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(8, fit.h - 60, 420, 52)
  ctx.fillStyle = '#9fe'
  ctx.fillText(`${state.screen} ${input.mode} fps ${fps.toFixed(0)} dpr ${fit.dpr}`, 16, fit.h - 54)
  ctx.fillText(`speed ${Math.hypot(sim.vx, sim.vy).toFixed(0)} slip ${sim.slip.toFixed(2)} charge ${sim.charge.toFixed(2)}`, 16, fit.h - 32)
}

// The check presses Start and expects state.screen 'paused', and finds the menus here.
window.__game = { state, TUNING, save, settings, titleMenu, pauseMenu, setupMenu, get pauseButton() { return pauseButton() }, get sim() { return sim }, targets }

let last = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05
  input.update(dt)
  update(dt)
  sounds.update(state.screen === 'playing' ? sim : null, settings.data.engine)
  draw(dt)
  if (debug) drawDebug()
}
requestAnimationFrame(frame)
