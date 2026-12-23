// Top-Down Racer: a handling and weapons test and a drift race. Five tracks, up to three rivals, three ways to steer,
// and the numbers behind the handling, all changeable from a controller. The driving is sim.js, the
// fighting combat.js, the drawing view.js, the controls controls.js; this file is the screens.
import { input } from './input.js'
import { createMenu } from './menu.js'
import { fitCanvas } from './fit.js'
import { createAudio } from './audio.js'
import { createSave, createSettings } from './save.js'
import { createSettingsScreen } from './settings.js'
import { createTheme, createUI, loadFonts } from './ui.js'
import { KART, TUNING, PRESETS, TRACKS, DT, H, S, W, clamp, noIn, setTrack, targets, trackId } from './sim.js'
import { AIMS, EXTRAS, FIGHT, MODES, PERKS, cycleExtra, newWorld, setRivals, stepWorld } from './combat.js'
import { course } from './course.js'
import { hillsHere } from './hills.js'
import { GUNS } from './guns.js'
import { goodTrack } from './maker.js'
import { CUPS, GOOD, MAPS } from './tracks.js'
import { POINTS, TWISTS, isRace, placeOf, standings } from './race.js'
import { TOOLS, TOOL_NAMES } from './tools.js'
import { stormHere } from './storm.js'
import { createView, noGraphicsChip } from './view.js'
import { WEAPON_ICONS, drawPerk } from './icons.js'
import { PAINT } from './models.js'
import { createCarSounds } from './sound.js'
import { STYLES, controlLine, controlNames, modeLine, raceLine, readPad, readKeys, rumble } from './controls.js'

/** The id in pushplay.json: saves are kept under it, so it never changes. */
const ID = 'top-down-racer'
const canvas = document.getElementById('game')
const fit = fitCanvas(canvas, { w: 1280, h: 800, letterbox: '#0d0f14', fill: true })
const ctx = fit.ctx
// The race is drawn in 3D on its own canvas; menus and the corners of the screen go on this one, over it.
const stage = document.getElementById('stage')
fitCanvas(stage, { w: 1280, h: 800, context: 'webgl', letterbox: '#0d0f14', fill: true })
input.attach(canvas, 1280, 800)

const settings = createSettings(ID, { rumble: true, engine: false })
const audio = createAudio({ settings })
const sounds = createCarSounds(audio)
// custom: the player's own tuning, kept beside the three presets once they change a number.
const save = createSave(ID, 1, { style: 'go', preset: 'Balanced', custom: null, best: {}, rivals: 3, mode: 'duel', aim: 'off', rush: true, track: 'sunny', met: '', cups: 0, won: {}, guns: true, storms: true })

/** The five numbers a player can change: label, lowest, highest, step. */
const RANGES = { grip: ['Grip', 1, 14, 0.5], driftGrip: ['Grip in a drift', 0.5, 5, 0.1], turn: ['Turning', 2, 6, 0.1], accel: ['Acceleration', 250, 1200, 10], top: ['Top speed', 300, 800, 10] }
const isTuning = (t) => Boolean(t) && Object.keys(RANGES).every((k) => Number.isFinite(t[k]))
if (!STYLES[save.data.style]) save.data.style = 'go'
if (!isTuning(save.data.custom)) save.data.custom = null
if (!PRESETS[save.data.preset] && !(save.data.preset === 'Custom' && save.data.custom)) save.data.preset = 'Balanced'
if (![0, 1, 2, 3].includes(save.data.rivals)) save.data.rivals = 3
if (!MODES[save.data.mode]) save.data.mode = 'duel'
if (!AIMS[save.data.aim]) save.data.aim = 'off'
if (typeof save.data.guns !== 'boolean') save.data.guns = true
if (typeof save.data.storms !== 'boolean') save.data.storms = true
if (typeof save.data.rush !== 'boolean') save.data.rush = true

const theme = createTheme({ accent: '#ffcf33', onAccent: '#241c00', info: '#4db8ff' })
const ui = createUI({ fit, input, settings, theme, template: 'console', name: 'Top-Down Racer', tagline: 'Drift, boost and race. A test of what feels right.' })

const state = {
  screen: 'title', // title | playing | paused | settings | gameover (the race's result)
  from: 'title', // where Settings returns to
  setup: false // the Car setup panel, over the pause screen
}
if (!CUPS[save.data.track] && !TRACKS[save.data.track]) save.data.track = 'sunny'
// The set maps are what there is to try now: show them once to whoever had another track chosen.
if (save.data.met !== 'maps') Object.assign(save.data, { met: 'maps', track: 'sunny' })
if (!save.data.won || typeof save.data.won !== 'object') save.data.won = {}
/** A cup in progress: three races, on its own maps or on made-up tracks. Points by car id. */
const CUP_RACES = 3
let cup = null
let lastTrack = -1
function newTrack() {
  const i = Math.floor(Math.random() * GOOD.length)
  lastTrack = i === lastTrack ? (i + 1) % GOOD.length : i
  setTrack(goodTrack(lastTrack))
}
/** The track for the cup's race now. */
const cupTrack = () => (cup.maps ? setTrack(cup.maps[cup.race]) : newTrack())
/** Put the chosen track in place; a cup starts afresh. */
function layTrack() {
  cup = CUPS[save.data.track] ? { ...CUPS[save.data.track], id: save.data.track, race: 0, points: [0, 0, 0, 0] } : null
  if (cup) cupTrack()
  else setTrack(save.data.track)
}
const racing = () => Boolean(CUPS[save.data.track]) || isRace(save.data.track)
const trackName = () => TRACKS[trackId].name
layTrack()
function titleWorld() {
  const w = newWorld({ mode: save.data.mode, rivals: 3, rush: save.data.rush, guns: save.data.guns })
  if (w.race) Object.assign(w.race, { count: 0.5, laps: Infinity })
  return w
}
/** The title shows the computer driving every car; Drive starts a fresh world with the player in the red one. */
let world = titleWorld()
let sim = world.cars[0].s
let acc = 0
let flash = ''
let flashT = 0
/** The handling changed during this lap, so its time belongs to no single setup. */
let mixedLap = false
let rightClick = false
/** The race: how many stages the drift in hand has charged, the wait before the result shows, and the result. */
let stageNow = 0
let overT = 0
let twistAt = -9
let result = null
// The sponsors' boards are painted with the menu's font.
await loadFonts()
// ?graphics=high draws in full anyway, for pictures taken on a machine without a graphics chip.
const bare = noGraphicsChip() && new URLSearchParams(location.search).get('graphics') !== 'high'
const quality = () => (bare ? 'bare' : settings.data.quality)
const view = createView(stage, { quality: quality() })
view.reset(sim)

/** Each track has its own best laps; laps alone, laps in traffic, with shortcuts to open and with fast straights are kept apart. */
const onTrack = () => (save.data.track === 'short' ? '' : `${save.data.track}:`)
const bestKey = () => cup ? 'cup' : isRace(save.data.track) ? `race:${save.data.track}:${save.data.style}${save.data.guns ? ':guns' : ''}${save.data.storms && stormHere(1) ? ':storm' : ''}` : `${onTrack()}${save.data.style}/${save.data.preset}${save.data.rivals ? '/rivals' : ''}${save.data.mode === 'traps' ? '/traps' : ''}${save.data.rush ? '/fast' : ''}`
const secs = (t) => (t ? t.toFixed(2) : '–')
const say = (text, time = 1.6) => {
  flash = text
  flashT = time
}

// --- Steering and handling: one setter each, whatever changed them (a menu, X / Y, a key) ---
const presetNames = () => [...Object.keys(PRESETS), ...(save.data.custom ? ['Custom'] : [])]
const menuItems = []
function showSetup() {
  const race = racing()
  for (const it of menuItems) {
    // A race has its own handling.
    if (it.id === 'preset') it.disabled = race
    if (it.id === 'style') it.value = save.data.style
    else if (it.id === 'preset') {
      it.value = race ? 'Kart' : save.data.preset
      it.options = (race ? ['Kart'] : presetNames()).map((value) => ({ value, label: value }))
    } else if (['rivals', 'mode', 'aim', 'rush', 'guns', 'storms'].includes(it.id)) it.value = save.data[it.id]
    else it.value = TUNING.car[it.id]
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
  for (const key in save.data.best) if (key.includes('/Custom')) delete save.data.best[key]
  save.save()
  showSetup()
}
function setRivalCount(n) {
  if (n !== save.data.rivals) mixedLap = true
  save.data.rivals = n
  save.save()
  // The grid is set before the lights, so a race starts again.
  if (world.race) restart()
  else setRivals(world, n)
  showSetup()
}
/** With or without guns is another race, so it starts again. */
function setGuns(on) {
  save.data.guns = on
  save.save()
  showSetup()
  restart()
}
function setStorms(on) {
  save.data.storms = on
  save.save()
  showSetup()
  restart()
}
function setRush(on) {
  if (on !== save.data.rush) mixedLap = true
  save.data.rush = world.rush = on
  save.save()
  showSetup()
}
/** Each kind of gunplay needs its own things on the track, so this starts the drive again. */
function setMode(k) {
  save.data.mode = k
  save.save()
  showSetup()
  restart()
  say(modeLine(save.data.style, k), 5)
}
/** Only from the title, where the new track shows at once with the computer driving it. */
function pickTrack(id) {
  save.data.track = id
  save.save()
  showSetup()
  // Not until the player stops on one, so running through the list is free.
  laying = { wait: 0.3, steps: null }
}
/** A new track on its way to the title: how long until it starts, and what is left to do. The last picture stays up until then. */
let laying = null
let lastPicture = null
function* layTitle() {
  layTrack()
  yield
  course()
  yield
  hillsHere()
  yield
  yield* view.prepare()
  world = titleWorld()
  sim = world.cars[0].s
  acc = 0
  view.reset(sim)
}
/** Get on with it for a few milliseconds, or all the way. */
function keepLaying(dt, all = false) {
  if (!all && (!lastPicture || (laying.wait -= dt) > 0)) return
  laying.steps ??= layTitle()
  const until = performance.now() + 7
  do if (laying.steps.next().done) return void (laying = lastPicture = null)
  while (all || performance.now() < until)
}
function setAim(k) {
  save.data.aim = k
  world.aim = k
  save.save()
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
const TRACK_NOTES = { switchback: 'The first drift track. Under half a minute a lap.', short: 'The first track. About 15 seconds a lap.', lakeside: 'Long straights and open bends. About 40 seconds.', forest: 'Two hairpins and a winding middle. About a minute.', grand: 'The long one. Close to a minute and a half.' }
const PRESET_NOTES = { Grippy: 'Holds the road and turns in fast.', Balanced: 'Grips, then slides if you push it.', Slidey: 'Lets go early and drifts for longer.', Custom: 'Your own numbers, from Car setup.' }

const titleMenu = createMenu(
  [
    {
      id: 'play',
      label: 'Drive',
      verb: 'Drive',
      get description() {
        return input.mode === 'touch' ? 'Needs a controller or a keyboard.' : controlLine(save.data.style, racing(), save.data.guns)
      }
    },
    {
      id: 'track',
      label: 'Track',
      type: 'choice',
      value: save.data.track,
      options: [...Object.entries(CUPS), ...MAPS.map((q) => [q.id, q]), ...Object.entries(TRACKS).filter(([id]) => !MAPS.some((q) => q.id === id))].map(([value, { name }]) => ({ value, label: name })),
      onChange: pickTrack,
      get description() {
        if (cup) return `${cup.note}${save.data.won[cup.id] ? ` Won: ${save.data.won[cup.id]}.` : ''}`
        const best = save.data.best[bestKey()]
        return `${MAPS.find((q) => q.id === save.data.track)?.note ?? TRACK_NOTES[save.data.track]}${best ? ` Your best: ${best.toFixed(2)} s.` : ''}`
      }
    },
    presetItem({
      get description() {
        return racing() ? 'Made for this race: it pushes wide unless you drift.' : PRESET_NOTES[save.data.preset]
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
    { id: 'rush', label: 'Straights', type: 'choice', value: save.data.rush, options: [{ value: true, label: 'Fast' }, { value: false, label: 'Normal' }], secondary: true, onChange: setRush },
    { id: 'mode', label: 'Right stick', type: 'choice', value: save.data.mode, options: Object.entries(MODES).map(([value, label]) => ({ value, label })), secondary: true, onChange: setMode },
    { id: 'aim', label: 'Aim help', type: 'choice', value: save.data.aim, options: Object.entries(AIMS).map(([value, { label }]) => ({ value, label })), secondary: true, onChange: setAim },
    { id: 'rivals', label: 'Rivals', type: 'choice', value: save.data.rivals, options: [0, 1, 2, 3].map((value) => ({ value, label: value ? String(value) : 'None' })), secondary: true, onChange: setRivalCount },
    { id: 'back', label: 'Back', secondary: true }
  ],
  { style: 'console' }
)
/** What there is to set in a race: how you steer and how many you race. */
const gunsItem = { id: 'guns', label: 'Right stick', type: 'choice', value: save.data.guns, options: [{ value: true, label: 'Guns' }, { value: false, label: 'Nothing' }], secondary: true, onChange: setGuns }
const stormsItem = { id: 'storms', label: 'Storms', type: 'choice', value: save.data.storms, options: [{ value: true, label: 'On' }, { value: false, label: 'Off' }], secondary: true, onChange: setStorms }
const raceSetupMenu = createMenu([setupMenu.items.find((it) => it.id === 'style'), gunsItem, stormsItem, setupMenu.items.find((it) => it.id === 'rivals'), { id: 'back', label: 'Back', secondary: true }], { style: 'console' })
const setupNow = () => (world.race ? raceSetupMenu : setupMenu)
const overMenu = createMenu(
  [
    // What it says depends on the race: see raceTurn().
    { id: 'again', label: 'Race again' },
    { id: 'title', label: 'Quit to title', secondary: true }
  ],
  { style: 'console' }
)
menuItems.push(...[...titleMenu.items, ...setupMenu.items, gunsItem, stormsItem].filter((it) => it.type && it.id !== 'track'))
setPreset(save.data.preset)

const settingsScreen = createSettingsScreen({
  settings,
  audio,
  input,
  style: 'console',
  name: 'Top-Down Racer',
  extra: [
    { id: 'rumble', label: 'Rumble', type: 'toggle', value: true, section: 'Controller', description: 'A light buzz for walls, boosts and hits.' },
    { id: 'engine', label: 'Engine and tyre sounds', type: 'toggle', value: false, section: 'Sound', description: 'Off at first, so you judge the handling by feel alone.' }
  ]
})

// --- Screens ---
const pauseButton = () => ({ x: fit.w - fit.safe.right - 88, y: fit.safe.top + 24, w: 56, h: 56 })
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

function restart() {
  world = newWorld({ rivals: save.data.rivals, mode: save.data.mode, aim: save.data.aim, rush: save.data.rush, round: cup?.race ?? 2, guns: save.data.guns, storm: save.data.storms, seed: 1 + Math.floor(Math.random() * 1e9) })
  sim = world.cars[0].s
  view.reset(sim)
  acc = 0
  mixedLap = false
  stageNow = 0
  overT = 0
  twistAt = -9
  result = null
}
function drive() {
  if (laying) keepLaying(0, true)
  restart()
  state.screen = 'playing'
  say(cup?.race ? `Race ${cup.race + 1} of ${CUP_RACES}: ${trackName()}` : cup ? raceLine(save.data.style, save.data.guns) : world.race ? raceLine(save.data.style, save.data.guns) : modeLine(save.data.style, save.data.mode), 6)
}
/** On from a result: the next race of the cup, a new cup, or the same race again. */
function goOn() {
  if (cup && ++cup.race < CUP_RACES) cupTrack()
  else if (cup) layTrack()
  drive()
}
function pause() {
  pauseMenu.select('resume')
  state.setup = false
  state.screen = 'paused'
  save.save()
}
function toTitle(focus = 'play') {
  laying = lastPicture = null
  layTrack()
  world = titleWorld()
  sim = world.cars[0].s
  acc = 0
  view.reset(sim)
  titleMenu.select(focus)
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
  if (e.code === 'KeyR' && state.screen === 'gameover') return goOn()
  if (state.screen !== 'playing' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
  if (i >= 0) {
    setStyle(Object.keys(STYLES)[i])
    say(`${STYLES[save.data.style]}: ${controlLine(save.data.style)}`, 4)
  }
  if (e.code === 'KeyH' && !world.race) cyclePreset()
  if (e.code === 'KeyQ' && world.mode === 'guns') cycleExtra(world.cars[0])
  if (e.code === 'KeyR') restart()
})

const mouseAim = () => {
  const [x, y] = view.toTrack(input.pointer.x, input.pointer.y)
  return [x - sim.x, y - sim.y]
}
/** Run the fixed steps this frame owes. */
function advance(dt, I, style, car) {
  acc += dt
  let n = 0
  while (acc >= DT && n++ < 14) {
    stepWorld(world, I, style, car)
    acc -= DT
  }
  if (n > 14) acc = 0
}

function finishLap(time) {
  if (world.race) return world.t - twistAt < 1.5 ? null : say(`Lap ${time.toFixed(2)} s`, 2)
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
  if (!world.race && pads.some((p) => p.pressed('x'))) cyclePreset()
  if (world.mode === 'guns') {
    if (pads.some((p) => p.pressed('right') || p.pressed('down'))) cycleExtra(world.cars[0], 1)
    if (pads.some((p) => p.pressed('left') || p.pressed('up'))) cycleExtra(world.cars[0], -1)
  }
  // On letting go, so holding View with Start for the launcher's menu doesn't end the lap.
  if (pads.some((p) => p.released('select'))) restart()
  flashT -= dt
  const style = save.data.style
  // A right click arrives for one frame only; keep it until a physics step has seen it.
  if (input.mode === 'mouse' && input.pressed('b')) rightClick = true
  const I = input.mode === 'gamepad' ? readPad(style) : readKeys(style, mouseAim(), onButton)
  if (rightClick) I.block = true
  const t = world.t
  advance(dt, I, style, world.race ? KART : TUNING.car)
  if (world.t !== t) rightClick = false
  for (const e of world.ev) playerEvent(e)
  world.ev.length = 0
  if (world.race) raceTurn(dt)
}
/** Once a frame in a race: feel each stage of the drift, and show the result a moment after the line. */
function raceTurn(dt) {
  const me = world.cars[0], stage = sim.drift ? KART.feel.stages.filter((q) => sim.charge >= q).length : 0
  if (stage > stageNow) {
    sounds.event(['stage', stage])
    buzz(0.05, 0.12 + stage * 0.1, 50)
  }
  stageNow = stage
  if (!me.time || (overT += dt) < 1.8) return
  if (cup) {
    // Whoever is still on the road scores by where they are now.
    const order = standings(world)
    order.forEach((c, i) => (cup.points[c.id] += POINTS[i]))
    result.gained = POINTS[order.indexOf(me)]
    // Level on points, the better last race wins it.
    result.table = [...order].sort((a, b) => cup.points[b.id] - cup.points[a.id]).map((c) => [c.id, cup.points[c.id]])
    result.place = order.indexOf(me) + 1
    result.last = cup.race === CUP_RACES - 1
    result.cupPlace = result.table.findIndex(([id]) => id === 0) + 1
    if (result.last && result.cupPlace === 1 && world.cars.length > 1) {
      save.data.won[cup.id] = (save.data.won[cup.id] ?? 0) + 1
      save.save()
      sounds.event(['finish'])
    }
  }
  overMenu.items.find((it) => it.id === 'again').label = !cup ? 'Race again' : result.last ? 'Cup again' : 'Next race'
  overMenu.select('again')
  state.screen = 'gameover'
}
const CAR_NAMES = ['You', 'Blue', 'Yellow', 'Purple']
const ordinal = (n) => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`
function finishRace(place) {
  const me = world.cars[0], key = bestKey(), old = save.data.best[key], best = !cup && !mixedLap && (!old || me.time < old)
  if (best) {
    save.data.best[key] = me.time
    save.save()
  }
  result = { place, time: me.time, lap: me.best, old, best }
  say(world.cars.length > 1 ? `Finished ${ordinal(place)}` : 'Finished', 3)
  buzz(0.5, 0.5, 260)
}

const buzz = (...how) => settings.data.rumble && input.mode === 'gamepad' && rumble(...how)
/** How far off something happened: 0 beside you, 1 or more out of earshot. */
const away = (x, y) => Math.hypot(x - sim.x, y - sim.y) / 1100

/** Show, sound and buzz one thing that happened, by whether it happened to the player. */
function playerEvent(e) {
  const me = world.cars[0], [kind, a, b, c] = e
  if (kind === 'twist') {
    twistAt = world.t
    sounds.event(e)
    return say(sim.laps === world.race.laps - 1 ? `Last lap: ${TWISTS[a].toLowerCase()}` : TWISTS[a], 2.6)
  }
  if (kind === 'storm') {
    twistAt = world.t
    sounds.event(['thunder'], 0.45)
    return say(a === 1 ? `${b} coming` : `${b} at full strength`, 3)
  }
  if (kind === 'gust') {
    sounds.event(e)
    return
  }
  if (kind === 'splash' || kind === 'bolt' || kind === 'struck') {
    view.event(e)
    const far = kind === 'bolt' ? away(a, b) * 0.6 : a === me ? 0 : away(a.s.x, a.s.y)
    sounds.event([kind === 'bolt' ? 'thunder' : kind], far)
    if (kind === 'bolt') buzz(clamp(0.5 - far, 0, 0.5), 0.3, 200)
    if (kind === 'struck' && a === me) say('Struck by lightning', 1.4)
    return
  }
  if (['light', 'go', 'chain', 'jump', 'land', 'finish', 'tyre', 'strip'].includes(kind)) {
    view.event(e)
    if (kind === 'light' || kind === 'go') sounds.event(e)
    else if (kind !== 'chain') {
      if (kind === 'finish' && a !== me) return
      sounds.event(e, a === me ? 0 : away(a.s.x, a.s.y))
    }
    if (kind === 'go') buzz(0.3, 0.4, 160)
    if (kind === 'tyre' && a === me) buzz(0.5, 0.3, 140)
    if (kind === 'strip' && a === me) buzz(0.1, 0.35, 150)
    if (kind === 'land' && a === me) {
      buzz(0.35, 0.3, 110)
      if (b) say('Clean landing', 1)
    }
    if (kind === 'finish') finishRace(b)
    return
  }
  if (kind === 'wall' || kind === 'boost' || kind === 'lap') {
    if (e.at(-1) !== me) return
    view.event(e)
    sounds.event(e)
    if (kind === 'boost') {
      say(`${['', 'Boost', 'Big boost', 'Full boost'][a]}${me.chain > 1 ? ` · chain ${me.chain}` : ''}`)
      buzz(0.1, 0.2 + a * 0.12, 120 + a * 40)
    }
    if (kind === 'lap') finishLap(a)
    if (kind === 'wall') buzz(clamp(a / 700, 0.15, 0.6), 0.2, 110)
    return
  }
  // The rest shows wherever it happens; its sound fades with distance.
  view.event(e)
  const who = typeof a === 'object' ? a : null
  if (['loaded', 'shield', 'dry', 'crate', 'guard', 'ready', 'empty'].includes(kind) && who !== me) return
  const [x, y] = who ? [who.s.x, who.s.y] : kind === 'bump' ? [b, c] : [a, b]
  const far = who === me ? 0 : away(x, y)
  sounds.event(kind === 'shot' ? [kind, a, b] : e, far)
  if (kind === 'boom' && far < 0.3) {
    view.shake(0.5 * (1 - far / 0.3))
    buzz(0.4, 0.3, 140)
  }
  if (kind === 'bump' && e.slice(4).includes(me)) {
    view.shake(Math.min(0.3, a / 1500))
    buzz(0.25, 0.2, 80)
  }
  if (kind === 'dry' && world.mode !== 'guns') say(`Drift for a boost to earn a ${TOOL_NAMES[world.mode].toLowerCase()}`, 2)
  if (kind === 'ready') say(`${TOOL_NAMES[world.mode]} ready`, 1.2)
  if (kind === 'dent' && c === me) say(e[4] === 1 ? 'Gate: 1 more hit' : `Gate: ${e[4]} more hits`, 1.2)
  if (kind === 'bale' && who === me) {
    view.shake(0.4)
    buzz(0.6, 0.4, 170)
  }
  if (kind === 'trap' && (c === me || e[4] === 'gate')) say({ bales: 'Hay down', tyres: 'Tyres on the track', oil: 'Oil on the track', gate: 'Shortcut open' }[e[4]])
  if (kind === 'slip' && who === me) {
    say('Oil', 1)
    buzz(0.15, 0.5, 260)
  }
  if (kind === 'shove' && (b === me || (who === me && b))) {
    view.shake(0.3)
    buzz(0.4, 0.3, 120)
  }
  if (kind === 'shot' && who === me && (b !== 'blaster' || world.race) && world.mode !== 'guns') buzz(b === 'blaster' ? 0.12 : 0.35, 0.25, b === 'blaster' ? 45 : 90)
  if (kind === 'perk' && who === me) say(b === 'ammo' && world.mode !== 'guns' ? `${TOOL_NAMES[world.mode]} ready` : PERKS[b])
  if (kind === 'shield' && world.mode !== 'guns') say(world.race ? 'Repaired' : 'Shield', 1)
  if (kind === 'block' && who === me) {
    say(e[4] ? 'Sent back' : 'Blocked', 1.1)
    buzz(e[4] ? 0.4 : 0.15, 0.5, e[4] ? 140 : 80)
  }
  if (kind === 'crate') say(world.race ? GUNS[me.gun.kind].name : EXTRAS[me.extra.kind])
  if (kind === 'out' && world.race && b === me && who !== me) say(`${CAR_NAMES[who.id]} wrecked`, 1.6)
  if (who !== me) return
  if (kind === 'hurt' && world.race) {
    // Hits are many and small: a tap, not a jolt.
    view.shake(0.14)
    buzz(0.15, 0.25, 60)
    return
  }
  if (kind === 'hurt') {
    view.shake(0.35)
    buzz(0.35, 0.4, 130)
    if (me.shield === 0) say(world.mode === 'guns' ? 'Shields down' : 'Shield gone', 1.4)
  }
  if (kind === 'out') {
    view.shake(0.8)
    buzz(0.7, 0.6, 320)
    say(world.race ? 'Wrecked' : 'Spun out')
  }
}

function update(dt) {
  switch (state.screen) {
    case 'title': {
      if (laying) keepLaying(dt)
      else {
        advance(dt, null, 'go', PRESETS.Balanced)
        for (const e of world.ev) if (e[0] !== 'wall' && e[0] !== 'boost') view.event(e)
        world.ev.length = 0
      }
      const choice = titleMenu.update(input, dt)
      if (choice === 'play') drive()
      if (choice === 'settings') openSettings('title')
      return
    }
    case 'settings':
      if (settingsScreen.update(input, dt) === 'back') state.screen = state.from
      return
    case 'gameover': {
      // The others drive on behind the result.
      advance(dt, noIn(), 'go', KART)
      world.ev.length = 0
      const choice = overMenu.update(input, dt)
      if (choice === 'again') goOn()
      if (choice === 'title' || choice === 'back') toTitle()
      return
    }
    case 'paused': {
      if (state.setup) {
        if (setupNow().update(input, dt) === 'back') state.setup = false
        return
      }
      const choice = pauseMenu.update(input, dt)
      if (choice === 'resume' || choice === 'back') state.screen = 'playing'
      if (choice === 'restart') {
        restart()
        state.screen = 'playing'
      }
      if (choice === 'setup') {
        setupNow().select('style')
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
const drawOpts = () => ({ calm: settings.data.reducedShake, quality: quality(), world })

const PLATE = '#1e1730'
/** A dark plate with words on it, as wide as `widest` would be. Returns its right edge. */
function plate(text, x, y, { align = 'left', widest = text, size = 24 } = {}) {
  ctx.font = ui.font('body', 600, size)
  const h = ui.px(size) + 18
  const w = Math.max(ctx.measureText(widest).width, ctx.measureText(text).width) + 28
  const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  ctx.fillStyle = PLATE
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
  if (world.race) return drawRaceHud(s)
  const y = s.top + 32
  let x = s.left + 32
  x = plate(`Lap ${sim.lap.toFixed(2)}`, x, y, { widest: 'Lap 00.00' }) + 10
  x = plate(`Best ${secs(save.data.best[bestKey()])}`, x, y, { widest: 'Best 00.00' }) + 10
  plate(`Hits ${world.cars[0].hits}`, x, y)
  const row = y + ui.px(24) + 28
  plate(`${TRACKS[save.data.track].name} · ${MODES[save.data.mode]}`, s.left + 32, row)
  drawWeapons()
  if (flashT > 0) plate(flash, fit.w / 2, row + ui.px(24) + 34, { align: 'center' })
  drawMap(s)
  ui.pauseButton(ctx, pauseButton())
}

/** A race's corners: place, lap and time; the drift filling up where the weapons are; the lights in the middle. */
function drawRaceHud(s) {
  const R = world.race, me = world.cars[0], all = world.cars.length, y = s.top + 32
  let x = s.left + 32, low = y
  if (all > 1) {
    const place = placeOf(world, me), size = 64
    ctx.font = ui.font('display', 700, size)
    const w = ctx.measureText('4th').width + 44, h = ui.px(size) + 26
    ctx.fillStyle = place === 1 ? '#ffcf33' : PLATE
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 12)
    ctx.fill()
    ctx.fillStyle = place === 1 ? PLATE : '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(ordinal(place), x + w / 2, y + h / 2 + 3)
    x += w + 12
    low = y + h
  }
  plate(`Lap ${Math.min(R.laps, sim.laps + 1)} of ${R.laps}`, x, y)
  const row = y + ui.px(24) + 28
  plate((me.time || R.t).toFixed(1), x, row, { widest: '000.0' })
  low = Math.max(low, row + ui.px(24) + 18)
  drawDrift(s)
  const going = R.count <= 0 && R.t < 0.8
  // Under the lights at the start, so neither covers the cars.
  if (flashT > 0) plate(flash, fit.w / 2, R.count > 0 || going ? fit.h * 0.55 : low + 14, { align: 'center' })
  if ((R.count > 0 && R.count <= 3) || going) {
    const text = going ? 'GO' : String(Math.ceil(R.count)), f = going ? R.t : 1 - (R.count % 1)
    ctx.save()
    ctx.translate(fit.w / 2, fit.h * 0.24)
    ctx.scale(1.25 - Math.min(1, f * 5) * 0.25, 1.25 - Math.min(1, f * 5) * 0.25)
    ctx.font = ui.font('display', 700, 170)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 24
    ctx.strokeStyle = PLATE
    ctx.strokeText(text, 0, 0)
    ctx.fillStyle = going ? '#ffcf33' : '#fff'
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  drawMap(s)
  ui.pauseButton(ctx, pauseButton())
}
/** The cup so far, on the results: every car, leader first, and its points. */
function drawTable(c, r) {
  const row = (r.h - 78) / 4
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.font = ui.font('body', 700, 18)
  c.fillStyle = theme.muted
  c.fillText(result.last ? 'Final points' : 'Cup points', r.x + 24, r.y + 34)
  result.table.forEach(([id, points], i) => {
    const y = r.y + 62 + row * (i + 0.5)
    if (!id) {
      c.fillStyle = 'rgba(255,207,51,0.14)'
      c.fillRect(r.x + 10, y - row / 2 + 3, r.w - 20, row - 6)
    }
    c.fillStyle = PAINT[id][0]
    c.beginPath()
    c.arc(r.x + 76, y, 13, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = theme.text
    c.font = ui.font('body', 700, 24)
    c.textAlign = 'left'
    c.fillText(String(i + 1), r.x + 28, y + 1)
    c.fillText(CAR_NAMES[id], r.x + 106, y + 1)
    c.textAlign = 'right'
    c.fillText(String(points), r.x + r.w - 28, y + 1)
  })
}
const STAGE_PAINT = ['#4db8ff', '#ffb01f', '#e05cff']
/** Bottom right: the drift button, and the boost it has charged in three steps coloured like the sparks. */
function drawDrift(s) {
  const k = ui.px(24) / 24, tag = controlNames(save.data.style).drift, { stages } = KART.feel
  ctx.font = ui.font('body', 700, 18)
  const tagW = ctx.measureText(tag).width + 18, bar = 78 * k, h = 50 * k, w = tagW + 36 * k + stages.length * (bar + 6 * k), x = fit.w - s.right - 32 - w, y = fit.h - s.bottom - 32 - h, mid = y + h / 2
  ctx.fillStyle = PLATE
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 12)
  ctx.fill()
  ctx.fillStyle = '#eef0f5'
  ctx.beginPath()
  ctx.roundRect(x + 12 * k, mid - 14 * k, tagW, 28 * k, 8)
  ctx.fill()
  ctx.fillStyle = PLATE
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(tag, x + 12 * k + tagW / 2, mid + 1)
  if (world.guns) {
    // Over it the gun, if there is one, and over that the health that is left.
    const me = world.cars[0], fire = input.mode === 'gamepad' ? controlNames(save.data.style).fire : 'F', gun = me.gun && GUNS[me.gun.kind], line = (n, draw) => {
      const top = y - n * (h + 10)
      ctx.fillStyle = PLATE
      ctx.beginPath()
      ctx.roundRect(x, top, w, h, 12)
      ctx.fill()
      draw(top + h / 2)
    }
    line(1, (at) => {
      ctx.font = ui.font('body', 700, 18)
      const fireW = Math.max(tagW, ctx.measureText(fire).width + 18)
      ctx.fillStyle = gun ? '#eef0f5' : '#8b93a3'
      ctx.beginPath()
      ctx.roundRect(x + 12 * k, at - 14 * k, fireW, 28 * k, 8)
      ctx.fill()
      ctx.fillStyle = PLATE
      ctx.textAlign = 'center'
      ctx.fillText(fire, x + 12 * k + fireW / 2, at + 1)
      ctx.textAlign = 'left'
      ctx.font = ui.font('body', 600, 22)
      ctx.fillStyle = gun ? '#fff' : '#a9b0bf'
      ctx.fillText(gun ? gun.name : 'No gun', x + fireW + 26 * k, at + 1)
      if (!gun) return
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffcf33'
      ctx.font = ui.font('body', 700, 26)
      ctx.fillText(String(me.gun.n), x + w - 18 * k, at + 1)
    })
    line(2, (at) => {
      ctx.textAlign = 'left'
      ctx.font = ui.font('body', 600, 22)
      ctx.fillStyle = '#fff'
      ctx.fillText('Health', x + 14 * k, at + 1)
      const from = x + 26 * k + ctx.measureText('Health').width, long = x + w - 16 * k - from, left = me.spin > 0 ? 0 : me.health / GUNS.health
      ctx.fillStyle = '#5a5f6a'
      ctx.beginPath()
      ctx.roundRect(from, at - 9 * k, long, 18 * k, 5)
      ctx.fill()
      if (left <= 0) return
      ctx.fillStyle = me.health <= GUNS.smoking ? '#ff5a3c' : '#6fdc5a'
      ctx.beginPath()
      ctx.roundRect(from, at - 9 * k, Math.max(8, long * left), 18 * k, 5)
      ctx.fill()
    })
  }
  stages.forEach((to, i) => {
    const from = i ? stages[i - 1] : 0, left = x + tagW + 24 * k + i * (bar + 6 * k), full = clamp((sim.charge - from) / (to - from), 0, 1)
    const part = (width, colour) => {
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.roundRect(left, mid - 9 * k, width, 18 * k, 5)
      ctx.fill()
    }
    part(bar, '#5a5f6a')
    if (full > 0) part(Math.max(8, bar * full), full < 1 ? '#c9cfdb' : STAGE_PAINT[i])
  })
}

let mapOf = null
let mapPath = null
let mapScale = 1
let mapAt = [0, 0]
/** Bottom left: the whole track and every car on it, the player's largest and on top. */
function drawMap(safe) {
  if (mapOf !== trackId) {
    mapOf = trackId
    // The ways may run outside the land the track itself takes up.
    const all = [...S, ...(course().ways ?? []).flatMap((q) => q.pts)], span = (i) => [Math.min(...all.map((p) => p[i])), Math.max(...all.map((p) => p[i]))], [[x0, x1], [y0, y1]] = [span(0), span(1)]
    mapScale = Math.min(230 / (x1 - x0), 150 / (y1 - y0))
    mapAt = [x0, y1]
    mapPath = new Path2D()
    S.forEach(([x, y], i) => mapPath[i ? 'lineTo' : 'moveTo'](x * mapScale, y * mapScale))
    mapPath.closePath()
    for (const { pts } of course().ways ?? []) pts.forEach(([x, y], i) => mapPath[i ? 'lineTo' : 'moveTo'](x * mapScale, y * mapScale))
  }
  ctx.save()
  ctx.translate(safe.left + 36 - mapAt[0] * mapScale, fit.h - safe.bottom - 36 - mapAt[1] * mapScale)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#1e1730d0'
  ctx.lineWidth = 11
  ctx.stroke(mapPath)
  ctx.strokeStyle = '#ffffffe6'
  ctx.lineWidth = 6
  ctx.stroke(mapPath)
  for (const { s, id } of [...world.cars].reverse())
    for (const [r, c] of [[id ? 6.5 : 8.5, '#ffffff'], [id ? 4.8 : 6.5, PAINT[id][0]]]) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(s.x * mapScale, s.y * mapScale, r, 0, Math.PI * 2)
      ctx.fill()
    }
  ctx.restore()
}

/** Bottom right: the block recharging, the blaster and its shots, and the extra weapon. Each says its button. */
function drawWeapons() {
  const me = world.cars[0], k = ui.px(24) / 24, names = controlNames(save.data.style)
  const tags = [names.block, input.mode === 'gamepad' ? names.fire : 'Click', names.extra]
  ctx.font = ui.font('body', 700, 18)
  const tagW = Math.max(...tags.map((t) => ctx.measureText(t).width)) + 18
  const clip = FIGHT.blaster.clip, h = 50 * k, w = tagW + 206 * k, x = fit.w - fit.safe.right - 32 - w
  const row = (i, draw) => {
    const y = fit.h - fit.safe.bottom - 32 - h - (2 - i) * (h + 10), mid = y + h / 2
    ctx.fillStyle = PLATE
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 12)
    ctx.fill()
    ctx.fillStyle = '#eef0f5'
    ctx.beginPath()
    ctx.roundRect(x + 12 * k, mid - 14 * k, tagW, 28 * k, 8)
    ctx.fill()
    ctx.fillStyle = PLATE
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = ui.font('body', 700, 18)
    ctx.fillText(tags[i], x + 12 * k + tagW / 2, mid + 1)
    draw(x + 12 * k + tagW, mid)
  }
  const icon = (name, ix, mid, tilt = -0.6) => {
    ctx.save()
    const size = name === 'rocket' ? 0.8 : 0.95
    ctx.translate(ix + 29 * k, mid)
    ctx.scale(k * size, k * size)
    ctx.rotate(tilt)
    WEAPON_ICONS[name](ctx)
    ctx.restore()
  }
  row(0, (left, mid) => {
    const ready = me.block > 0 ? me.block / FIGHT.block.time : 1 - me.blockWait / FIGHT.block.again
    ctx.save()
    ctx.translate(left + 27 * k, mid)
    ctx.scale(k * 0.85, k * 0.85)
    drawPerk(ctx, 'shield', ready >= 1 ? '#7fe3ff' : '#8b93a3')
    ctx.restore()
    ctx.fillStyle = '#5a5f6a'
    ctx.beginPath()
    ctx.roundRect(left + 56 * k, mid - 8 * k, 119 * k, 16 * k, 6)
    ctx.fill()
    ctx.fillStyle = me.block > 0 ? '#fff' : ready >= 1 ? '#7fe3ff' : '#4d93ab'
    ctx.beginPath()
    ctx.roundRect(left + 56 * k, mid - 8 * k, Math.max(8, 119 * ready) * k, 16 * k, 6)
    ctx.fill()
  })
  if (world.mode !== 'guns') {
    /** A name, and a ring that fills as it recharges; solid when there is a go in hand. */
    const gauge = (i, name, full, colour, solid) =>
      row(i, (left, mid) => {
        ctx.fillStyle = full > 0 ? '#fff' : '#a9b0bf'
        ctx.textAlign = 'left'
        ctx.font = ui.font('body', 600, 22)
        ctx.fillText(name, left + 14 * k, mid + 1)
        const cx = x + w - 28 * k
        ctx.lineWidth = 6 * k
        ctx.strokeStyle = '#5a5f6a'
        ctx.beginPath()
        ctx.arc(cx, mid, 11 * k, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(cx, mid, (solid ? 13 : 11) * k, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * full)
        if (solid) ctx.fill()
        else if (full > 0) ctx.stroke()
      })
    gauge(1, TOOL_NAMES[world.mode], me.charge > 0 ? me.charge : me.has ? 1 : 0, '#ffcf33', me.has && !(me.charge > 0))
    gauge(2, 'Shove', 1 - me.shoveWait / TOOLS.shove.again, '#7fe3ff')
    return
  }
  row(1, (left, mid) => {
    icon('blaster', left, mid)
    // While it reloads the shots fill back up, dimmed until they can be fired.
    const loading = me.reload > 0, filled = loading ? Math.floor((1 - me.reload / FIGHT.blaster.reload) * clip + 0.01) : me.ammo
    for (let i = 0; i < clip; i++) {
      ctx.fillStyle = i < filled ? (loading ? '#a58a33' : '#ffcf33') : '#5a5f6a'
      ctx.beginPath()
      ctx.roundRect(left + (56 + i * 21) * k, mid - 11 * k, 14 * k, 22 * k, 3)
      ctx.fill()
    }
  })
  row(2, (left, mid) => {
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'left'
    if (me.extra) {
      icon(me.extra.kind, left, mid, me.extra.kind === 'rocket' ? -0.6 : 0)
      ctx.fillStyle = '#fff'
      ctx.font = ui.font('body', 600, 24)
      ctx.fillText(`${EXTRAS[me.extra.kind]} ${me.extra.n}`, left + 56 * k, mid + 1)
    } else {
      ctx.fillStyle = '#c9cfdb'
      ctx.font = ui.font('body', 500, 22)
      ctx.fillText(`${input.mode === 'gamepad' ? input.dpadLabel() : 'Q'} or crate`, left + 16 * k, mid + 1)
    }
  })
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
  // The largest text needs the heading's room for the rows.
  if (settings.data.textScale < 1.5) {
    ctx.textBaseline = 'top'
    ctx.font = ui.font('display', 700, 40)
    ctx.fillStyle = theme.text
    ctx.fillText('Car setup', x, y)
    y += ui.px(40) + 24
  }
  const menu = setupNow()
  y = Math.max(0, Math.min(y, fit.h - menu.height - 8))
  menu.place({ x: 0, y, width: w, padX: x })
  menu.draw(ctx, { ui })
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
      art: (c, r) => {
        if (lastPicture) return void c.drawImage(lastPicture, r.x, r.y, r.w, r.h)
        view.draw(fit.w, fit.h, r, sim, dt, al, drawOpts())
        // Copied across while the picture is still there, so the menu's fade covers it.
        const k = stage.width / fit.w, from = [stage, r.x * k, r.y * k, r.w * k, r.h * k]
        c.drawImage(...from, r.x, r.y, r.w, r.h)
        if (!laying) return
        lastPicture = Object.assign(document.createElement('canvas'), { width: r.w * k, height: r.h * k })
        lastPicture.getContext('2d').drawImage(...from, 0, 0, r.w * k, r.h * k)
      },
      status: text < 1.5 ? { tone: 'info', text: 'Needs a controller or a keyboard', detail: 'a mouse can aim' } : null
    })
  } else if (state.screen === 'settings') settingsScreen.draw(ctx, { ui })
  else if (state.screen === 'gameover') {
    const { place, time, lap, old, best } = result, first = standings(world)[0]
    ctx.clearRect(0, 0, fit.w, fit.h)
    view.draw(fit.w, fit.h, all, sim, dt, al, drawOpts())
    ui.results(ctx, {
      menu: overMenu,
      label: cup ? `${result.last ? 'Cup finished' : `Race ${cup.race + 1} of ${CUP_RACES}`} · ${trackName()}` : `${trackName()} · ${world.race.laps} laps`,
      score: result.last ? ordinal(result.cupPlace) : world.cars.length > 1 ? ordinal(place) : time.toFixed(2),
      badge: result.last && result.cupPlace === 1 && world.cars.length > 1 ? 'Cup won' : best ? 'Best time' : '',
      ...(result.table ? { aside: drawTable } : {}),
      line: result.last ? `You came ${ordinal(place)} in the last race.` : place > 1 ? `${(time - first.time).toFixed(2)} s behind the winner.` : best && old ? `${(old - time).toFixed(2)} s quicker than before.` : '',
      stats: [
        { label: 'Time', value: time.toFixed(2) },
        { label: 'Best lap', value: lap.toFixed(2) },
        cup ? { label: 'Points', value: `+${result.gained}`, accent: true } : { label: 'Best time', value: secs(save.data.best[bestKey()]), accent: best }
      ]
    })
  }
  else {
    const playing = state.screen === 'playing'
    ctx.clearRect(0, 0, fit.w, fit.h)
    view.draw(fit.w, fit.h, all, sim, playing ? dt : 0, al, drawOpts())
    if (playing) drawHud()
    else if (state.setup) drawSetup()
    else {
      ui.pause(ctx, {
        menu: pauseMenu,
        title: 'Paused',
        label: cup ? `Race ${cup.race + 1} of ${CUP_RACES} · ${trackName()}` : world.race ? `${trackName()} · ${world.race.laps} laps` : `${TRACKS[save.data.track].name} · ${MODES[save.data.mode]} · ${save.data.preset}`,
        stats: text > 1.25 ? [] : [
          { label: 'Last lap', value: secs(sim.last) },
          cup ? { label: 'Points', value: cup.points[0], accent: true } : { label: 'Best', value: secs(save.data.best[bestKey()]), accent: true },
          ...(world.race ? [] : [{ label: 'Hits', value: world.cars[0].hits }])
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
window.__game = { state, view, TUNING, save, settings, titleMenu, pauseMenu, setupMenu, raceSetupMenu, overMenu, get cup() { return cup }, get pauseButton() { return pauseButton() }, get sim() { return sim }, get world() { return world }, targets }

let last = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05
  input.update(dt)
  update(dt)
  sounds.update(state.screen === 'playing' ? sim : null, settings.data.engine)
  sounds.weather(state.screen === 'playing' ? world.storm : null)
  draw(dt)
  if (debug) drawDebug()
}
requestAnimationFrame(frame)
