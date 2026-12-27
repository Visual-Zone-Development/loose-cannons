import { crossingHint } from './crossings.js'
import { MOMENTS } from './moments.js'
// Top-Down Racer: a handling and weapons test and a drift race. Five tracks, up to three rivals, three ways to steer,
// and the numbers behind the handling, all changeable from a controller. The driving is sim.js, the
// fighting combat.js, the drawing view.js, the controls controls.js; this file is the screens.
import { input } from './input.js'
import { QUIT_TO_LIBRARY, createMenu } from './menu.js'
import { fitCanvas } from './fit.js'
import { createAudio } from './audio.js'
import { createSave, createSettings } from './save.js'
import { createSettingsScreen } from './settings.js'
import { createTheme, createUI, loadFonts } from './ui.js'
import { KART, TUNING, PRESETS, TRACKS, DT, H, S, W, clamp, noIn, setTrack, spline, targets, trackId } from './sim.js'
import { AIMS, EXTRAS, FIGHT, MODES, PERKS, cycleExtra, newWorld, setRivals, stepWorld } from './combat.js'
import { course } from './course.js'
import { hillsHere } from './hills.js'
import { GUNS } from './guns.js'
import { BADGES, COLOURS, drawBadge, drawGrowth, drawHealth, drawRing, drawStores, drawWind } from './gunmarks.js'
import { AMMO_IDS, GROWN, GUN_IDS, OWN, TUNE as TUNED, WARES, lineOf, replaces } from './parts.js'
import { dealParts, openShop, rivalPick, startCars, take } from './shop.js'
import { goodTrack } from './maker.js'
import { CUPS as SET_CUPS, GOOD, MAPS } from './tracks.js'
import { ARENAS, wallsOf } from './arenas.js'
import { BATTLE } from './battle.js'
import { RACES, SKIES, mended, mendedBattle, mendedCup, nextPictures, ownRace, pictureOf, skyName, surprise, surpriseBattle, surpriseCup, timeKey, weatherOf } from './single.js'
import { LEVELS, POINTS, TWISTS, isRace, placeOf, standings } from './race.js'
import { TOOLS, TOOL_NAMES } from './tools.js'
import { HOURS, STORMS } from './storm.js'
import { EVENTS } from './events.js'
import { createRaceDay, loadLettering, picture } from './menus.js'
import { createView, noGraphicsChip } from './view.js'
import { WEAPON_ICONS, drawPerk } from './icons.js'
import { PAINT } from './models.js'
import { createCarSounds } from './sound.js'
import { createMusic, tuneFor } from './music.js'
import { STYLES, controlLine, controlNames, keyLine, modeLine, raceLine, readPad, readKeys, rumble } from './controls.js'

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
const music = createMusic(audio)
// custom: the player's own tuning, kept beside the three presets once they change a number.
const save = createSave(ID, 1, { style: 'go', preset: 'Balanced', custom: null, best: {}, rivals: 3, mode: 'duel', aim: 'off', rush: true, track: 'sunny', met: '', cups: 0, won: {}, guns: true, level: 'hard', storms: true, placed: {}, kit: {}, single: null, mine: null, battle: null })
/** The cups there are, and the one the player makes: three races of their own. A battle is one of a single game, in an arena. */
const CUPS = { ...SET_CUPS, mine: { name: 'Your cup', get maps() { return save.data.mine.map((q) => q.map) }, get skies() { return save.data.mine.map((q) => ({ ...q })) }, note: 'Pick three races yourself: map, day or night, and sky.' }, battle: { name: 'Battle', battle: true, get maps() { return [save.data.battle.map] }, get skies() { return [{ ...save.data.battle }] }, note: '' } }

/** The five numbers a player can change: label, lowest, highest, step. */
const RANGES = { grip: ['Grip', 1, 14, 0.5], driftGrip: ['Grip in a drift', 0.5, 5, 0.1], turn: ['Turning', 2, 6, 0.1], accel: ['Acceleration', 250, 1200, 10], top: ['Top speed', 300, 800, 10] }
const isTuning = (t) => Boolean(t) && Object.keys(RANGES).every((k) => Number.isFinite(t[k]))
if (!STYLES[save.data.style]) save.data.style = 'go'
if (!isTuning(save.data.custom)) save.data.custom = null
if (!PRESETS[save.data.preset] && !(save.data.preset === 'Custom' && save.data.custom)) save.data.preset = 'Balanced'
if (!LEVELS[save.data.level]) save.data.level = 'hard'
if (![0, 1, 2, 3].includes(save.data.rivals)) save.data.rivals = 3
if (!MODES[save.data.mode]) save.data.mode = 'duel'
if (!AIMS[save.data.aim]) save.data.aim = 'off'
if (typeof save.data.guns !== 'boolean') save.data.guns = true
if (typeof save.data.storms !== 'boolean') save.data.storms = true
if (typeof save.data.rush !== 'boolean') save.data.rush = true

loadLettering()
const theme = createTheme({ accent: '#ffcf33', onAccent: '#17132b', info: '#4db8ff', ground: '#17132b', surface: '#211b3d', raised: '#352c60', line: '#3a3160', lineStrong: '#5b4f92', muted: '#b3a9d4', display: 'Race Black', body: 'Race Text', texture: 'none' })
const ui = createUI({ fit, input, settings, theme, template: 'console', name: 'Top-Down Racer', tagline: 'Drift, boost and race.' })
const look = createRaceDay({ ui, fit })

const state = {
  screen: 'title', // title | cups | races (a cup's three) | single (a race of your own, a cup of three, or a battle) | guns (the weapon for a cup) | shop (the garage before each of its races) | map (just before a race) | garage | playing | paused | settings | gameover (the race's result)
  from: 'title', // where Settings returns to
  own: 'race', // on the single screen: setting up a 'race', a whole 'cup' or a 'battle'
  carFrom: 'single', // where the car for single races was opened from: its row there, or 'settings'
  race: 0, // which of that cup's races is in hand
  setup: false // the Car setup panel, over the pause screen
}
save.data.single = mended(save.data.single, MAPS.some((q) => q.id === save.data.track) ? save.data.track : undefined)
save.data.mine = mendedCup(save.data.mine)
save.data.battle = mendedBattle(save.data.battle)
if (!CUPS[save.data.track] && !TRACKS[save.data.track]) save.data.track = 'sunny'
// The set maps are what there is to try now: show them once to whoever had another track chosen.
if (save.data.met !== 'maps') Object.assign(save.data, { met: 'maps', track: 'sunny' })
if (!save.data.placed || typeof save.data.placed !== 'object') save.data.placed = {}
if (!save.data.won || typeof save.data.won !== 'object') save.data.won = {}
if (!save.data.kit || typeof save.data.kit !== 'object') save.data.kit = {}
{
  // Before 0.31.0 there was one choice for all the parts, by how many: it now stands for the weapon alone.
  const { gun, ammo, level, power = level, speed, extra } = save.data.kit
  save.data.kit = { gun: GUN_IDS.includes(gun) && gun !== 'blaster' ? gun : '', ammo: AMMO_IDS.includes(ammo) ? ammo : '', power: Math.min(2, power || 0), speed: lineOf('speed').includes(speed) ? speed : '', extra: lineOf('weapon').includes(extra) ? extra : '' }
}
if (!GUN_IDS.includes(save.data.gun)) save.data.gun = 'blaster'
/** What was chosen in the garage for races on their own, as car.parts has it. */
function kitParts() {
  const { gun, ammo, power, speed, extra } = save.data.kit
  return { ...(gun ? { gun } : {}), ...(power ? { power: power + 1 } : {}), ...(ammo || power > 1 ? { ammo: ammo || OWN[gun || 'blaster'] } : {}), ...(speed ? { [speed]: 1 } : {}), ...(extra ? { [extra]: 1 } : {}) }
}
/** A cup in progress: three races, on its own maps or on made-up tracks. Points, parts and how many parts each has picked, by car id; armed: weapons chosen. */
const CUP_RACES = 3
let cup = null
let lastTrack = -1
function newTrack() {
  const i = Math.floor(Math.random() * GOOD.length)
  lastTrack = i === lastTrack ? (i + 1) % GOOD.length : i
  setTrack(goodTrack(lastTrack))
}
/** Put the track for the race to come in place: the cup's next one, or the one chosen. */
function placeTrack() {
  if (!cup) setTrack(save.data.track)
  else if (cup.maps) setTrack(cup.maps[cup.race])
  else newTrack()
}
/** What a whole cup has, race after race and stronger each time: one event for the Chaos cup, one storm for the others, of those its maps have; and day or night. */
function themeOf(id) {
  const one = (list) => list[Math.floor(Math.random() * list.length)]
  const maps = CUPS[id].maps?.map((q) => MAPS.find((m) => m.id === q)), hour = Math.random() < 1 / 3 ? 'night' : 'day'
  if (CUPS[id].events) return { event: one(Object.keys(EVENTS)), weather: null, hour }
  // One of its maps lends the cup its weather and its hour.
  if (maps) return (({ storm, hour = 'day' }) => ({ event: null, weather: storm, hour }))(one(maps))
  return { event: null, weather: one(Object.keys(STORMS)), hour }
}
/** Whether what is chosen is one of the set maps on its own, under the sky chosen for it. */
const alone = () => !cup && MAPS.some((q) => q.id === save.data.track)
/** What the race to come has: { hour, weather, event }. A cup of the player's own has another for each race. */
const skyAt = (i = cup?.race) => (cup?.skies ? weatherOf(cup.skies[i]) : cup ? { hour: cup.hour, weather: save.data.storms ? cup.weather : null, event: cup.event } : alone() ? weatherOf(save.data.single) : { hour: null, weather: null, event: null })
/** A cup starts afresh; a single track has none. */
function startCup() {
  const id = save.data.track
  cup = CUPS[id] ? { ...CUPS[id], id, race: 0, points: [0, 0, 0, 0], parts: [{}, {}, {}, {}], used: [0, 0, 0, 0], seen: [], armed: false, came: [], table: null, ...(CUPS[id].skies ? {} : themeOf(id)) } : null
}
/** The cars of a cup as it begins, once the weapon for it is chosen. */
function arm(gun = save.data.gun) {
  Object.assign(cup, { armed: true, used: [0, 0, 0, 0], parts: startCars(gun) })
}
/** Whether there are guns, and how many rivals: a battle always has both. */
const withGuns = () => Boolean(cup?.battle) || save.data.guns
const rivals = () => (cup?.battle && !save.data.rivals ? 3 : save.data.rivals)
/** Which track comes next, or null when it is still to be drawn. */
const coming = () => (!cup ? save.data.track : cup.maps ? cup.maps[cup.race] : laying && !laying.placed ? null : trackId)
const racing = () => Boolean(CUPS[save.data.track]) || isRace(save.data.track)
const trackName = () => TRACKS[trackId].name
startCup()
placeTrack()
/** Built a little at a time while the menus are up, so nothing ever waits for it if it can be helped: { steps, placed }. */
let laying = null
/** What is driven, or was last. The menus don't show it. */
let world = newWorld({ rivals: 3 })
let sim = world.cars[0].s
let acc = 0
let flash = ''
let flashT = 0
/** The badge over the car, and when: { badge, t }. */
let got = null
/** The handling changed during this lap, so its time belongs to no single setup. */
let mixedLap = false
let rightClick = false
/** The race: how many stages the drift in hand has charged, the wait before the result shows, and the result. */
let stageNow = 0
let overT = 0
let twistAt = -9
/** In a battle: whether someone is close to winning. */
let nearly = false
let result = null
// The sponsors' boards are painted with the menu's font.
await loadFonts()
// ?graphics=high draws in full anyway, for pictures taken on a machine without a graphics chip.
const bare = noGraphicsChip() && new URLSearchParams(location.search).get('graphics') !== 'high'
const quality = () => (bare ? 'bare' : settings.data.quality)
const view = createView(stage, { quality: quality() })

/** Each track has its own best laps; laps alone, laps in traffic, with shortcuts to open and with fast straights are kept apart. */
const onTrack = () => (save.data.track === 'short' ? '' : `${save.data.track}:`)
const raceKey = (id, sky) => `race:${id}:${save.data.style}${save.data.guns ? ':guns' : ''}${MAPS.some((q) => q.id === id) ? timeKey(sky ?? { ...save.data.single, map: id }) : ''}${save.data.guns ? Object.values(save.data.kit).filter(Boolean).map((q) => `:${q}`).join('') : ''}`
const bestKey = () => cup ? 'cup' : isRace(save.data.track) ? raceKey(save.data.track) : `${onTrack()}${save.data.style}/${save.data.preset}${save.data.rivals ? '/rivals' : ''}${save.data.mode === 'traps' ? '/traps' : ''}${save.data.rush ? '/fast' : ''}`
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
    } else if (['rivals', 'mode', 'aim', 'rush', 'guns', 'storms', 'level'].includes(it.id)) it.value = save.data[it.id]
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
  if (world.race) again()
  else setRivals(world, n)
  showSetup()
}
/** With or without guns is another race, so it starts again. */
/** What is changed in the middle of a race starts it again; from the menus there is no race to start. */
const again = () => state.screen === 'paused' && restart()
function setGuns(on) {
  save.data.guns = on
  save.save()
  showSetup()
  again()
}
function setLevel(k) {
  save.data.level = k
  save.save()
}
function setStorms(on) {
  save.data.storms = on
  save.save()
  showSetup()
  again()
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
/** Start on the next race's track: its road first, then the 3D scene. */
function layAhead(place = null) {
  laying = { placed: !place, steps: build(place) }
}
function* build(place) {
  if (place) {
    yield
    place()
    laying.placed = true
    yield
  }
  course()
  yield
  hillsHere()
  yield
  yield* view.prepare()
}
/** What a frame costs without the building, in milliseconds, and how long the last one built for. */
let frameCost = 16, built = 0
/**
 * Get on with it for this many milliseconds, or all the way. share: at least this many times what the rest of a frame costs, so that where drawing is slow
 * the building isn't slow as well.
 */
function keepLaying(all = false, much = 10, share = 0.5) {
  const from = performance.now(), until = from + Math.max(much, Math.min(500, frameCost * share))
  try {
    return buildUntil(all, until)
  } finally {
    built = performance.now() - from
  }
}
function buildUntil(all, until) {
  do if (laying.steps.next().done) return void (laying = null)
  while (all || performance.now() < until)
}
/** Choose what to race: a cup's id or a track's. */
function pickTrack(id) {
  save.data.track = id
  save.save()
  showSetup()
  startCup()
  layAhead(placeTrack)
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

/** The title: a race at one press, three pictures for the ways to play, and Settings. */
const titleMenu = createMenu(
  [
    { id: 'play', label: 'Race now' },
    { id: 'cups', label: 'Cups', card: { name: 'Cups', picture: 'picnic-mark' } },
    { id: 'single', label: 'Race', card: { name: 'Race', get picture() { return pictureOf(save.data.single) } } },
    { id: 'battle', label: 'Battle', card: { name: 'Battle', get picture() { return pictureOf(save.data.battle) } } },
    { id: 'settings', label: 'Settings' }
  ],
  { style: 'console' }
)
{
  // The runtime adds a way back to the launcher, where there is one; there is less room for its words here.
  const quit = titleMenu.items.find((it) => it.id === QUIT_TO_LIBRARY)
  if (quit) quit.short = 'Quit'
}
/** The tracks from before the cups: flat, dry, and good for trying things. */
const PRACTICE = ['switchback', 'short', 'lakeside', 'forest', 'grand']
const wins = (n) => (n === 1 ? 'Won once' : n === 2 ? 'Won twice' : `Won ${n} times`)
const cupLine = (id) => (save.data.won[id] ? wins(save.data.won[id]) : save.data.placed[id] ? `Best: ${ordinal(save.data.placed[id])}` : 'Not raced yet')
const cupCard = (id, picture) => ({ id, label: CUPS[id].name, card: { name: CUPS[id].name, picture, get line() { return cupLine(id) } } })
const cupsMenu = createMenu([cupCard('sunny', 'picnic-mark'), cupCard('sunset', 'lantern-mark'), cupCard('surprise', 'timber-air'), cupCard('chaos', 'chaos'), { id: 'mine', label: CUPS.mine.name, card: { name: CUPS.mine.name, get picture() { return pictureOf(save.data.mine[0]) }, get line() { return cupLine('mine') } } }, { id: 'back', label: 'Back' }], { style: 'console' })
/** A practice track's outline, from its corners. */
const outlines = {}
const outline = (id) => (outlines[id] ??= spline(TRACKS[id].P, 40))
const GROUNDS = { switchback: '#6b9440', short: '#557f4a', lakeside: '#6b9440', forest: '#3f7a3f', grand: '#7fae4a' }
const trackCard = (id) => {
  const map = MAPS.find((q) => q.id === id)
  return { id, label: TRACKS[id].name, card: { name: TRACKS[id].name, get line() { const t = save.data.best[isRace(id) ? raceKey(id, map && ownRace(id)) : '']; return t ? `Best: ${t.toFixed(2)}` : map ? STORMS[map.storm].name : isRace(id) ? 'Race' : 'Drive and shoot' }, ...(map ? { picture: `${id}-mark` } : { road: outline(id), ground: GROUNDS[id] }) } }
}
const cupName = () => (cup.id === 'mine' ? 'your own cup' : `the ${cup.name}`)
/** The races of a cup, made when it is opened: all three for points, or one on its own. */
let racesMenu = null
let opened = 'sunny'
function openRaces(id) {
  opened = id
  const maps = id === 'practice' ? PRACTICE : CUPS[id].maps
  racesMenu = createMenu([...(id === 'practice' ? [] : [{ id: 'cup', label: 'Race the cup', main: true }]), ...maps.map(trackCard), { id: 'back', label: 'Back' }], { style: 'console' })
  racesMenu.place({ look: look.cards((on) => ({ title: id === 'practice' ? 'Practice' : CUPS[id].name, foot: on.id === 'back' ? '' : on.main ? 'All three in a row, for points.' : noteOf(on.id) })) })
  state.screen = 'races'
}
const noteOf = (id) => MOMENTS[id]?.note ?? MAPS.find((q) => q.id === id)?.note ?? TRACK_NOTES[id] ?? ''
const mapMenu = createMenu([{ id: 'start', label: 'Start race' }, { id: 'back', label: 'Back' }], { style: 'console' })
/**
 * The screen for a race of the player's own, for each race of their own cup, or for a battle (state.own): rows over a picture of it. Every change shows at once.
 */
const inHand = () => (state.own === 'cup' ? save.data.mine[state.race] : save.data[state.own === 'battle' ? 'battle' : 'single'])
const setRace = (key) => (v) => {
  const q = inHand(), map = q.map
  q[key] = v
  if (key === 'map' && v !== map) laySingle()
  // A cup or a battle in hand took its skies when it was made: once more, with what they are now.
  else if (CUPS[save.data.track]?.skies) startCup()
  save.save()
  showSingle()
}
const choice = (id, label, options, onChange) => ({ id, label, type: 'choice', value: options[0].value, options, onChange })
const raceItem = choice('race', 'Race', Array.from({ length: RACES }, (_, i) => ({ value: i, label: `${i + 1} of ${RACES}` })), (i) => ((state.race = i), showSingle()))
const mapItem = choice('map', 'Map', MAPS.map((q) => ({ value: q.id, label: q.name })), setRace('map'))
const arenaItem = choice('map', 'Arena', ARENAS.map((q) => ({ value: q.id, label: q.name })), setRace('map'))
const hourItem = choice('hour', 'Time', Object.entries(HOURS).map(([value, { name }]) => ({ value, label: name })), setRace('hour'))
const skyItem = choice('sky', 'Sky', SKIES.map((q) => ({ value: q.id, label: q.name })), setRace('sky'))
/** What is on the car for single races, in a few words. */
const carItem = { id: 'car', label: 'Your car', get shows() { const { gun, speed, extra } = save.data.kit; return save.data.guns ? [WARES[gun || 'blaster'], WARES[speed], WARES[extra]].filter(Boolean).map((q) => q.name).join(', ') : 'No guns' } }
const luckItem = { id: 'luck', label: 'Surprise me' }, backItem = { id: 'back', label: 'Back' }
const makeRaceMenu = () => createMenu([mapItem, hourItem, skyItem, levelItem, carItem, { id: 'start', label: 'Start race' }, luckItem, backItem], { style: 'console' })
const makeCupMenu = () => createMenu([raceItem, mapItem, hourItem, skyItem, levelItem, { id: 'start', label: 'Start cup' }, luckItem, backItem], { style: 'console' })
const makeBattleMenu = () => createMenu([arenaItem, hourItem, skyItem, levelItem, { id: 'start', label: 'Start battle' }, luckItem, backItem], { style: 'console' })
/** Put the rows and the picture in step with the race in hand. */
function showSingle() {
  const q = inHand()
  mapItem.value = arenaItem.value = q.map
  Object.assign(hourItem, { value: q.hour })
  Object.assign(skyItem, { value: q.sky })
  raceItem.value = state.race
  for (const name of nextPictures(q)) picture(name)
}
/** Lay the road that comes first, while the choosing goes on. */
function laySingle() {
  if (state.own === 'race') pickTrack(save.data.single.map)
  else if (state.own === 'battle') pickTrack('battle')
  else if (state.race === 0 || save.data.track !== 'mine') pickTrack('mine')
}
function openSingle(own = 'race') {
  Object.assign(state, { own, race: 0, screen: 'single' })
  const menu = singleMenu()
  menu.select('start')
  if (save.data.track !== ({ cup: 'mine', battle: 'battle' }[own] ?? save.data.single.map) || cup?.race) laySingle()
  showSingle()
}
function aboutSingle() {
  const q = inHand(), own = state.own, best = own === 'race' && save.data.best[raceKey(q.map, q)], chips = own === 'cup' && save.data.mine
  return {
    title: { race: 'Single race', cup: CUPS.mine.name, battle: 'Battle' }[own], picture: pictureOf(q), say: own === 'battle' && q.sky === 'dry' ? 'Nothing but the crown' : SKIES.find((s) => s.id === q.sky).tip,
    best: own === 'cup' ? 'Worse every race' : own === 'battle' ? (save.data.won.battle ? wins(save.data.won.battle) : '') : best ? `Best: ${best.toFixed(2)}` : '',
    ...(chips ? { races: chips.map((r, i) => ({ name: TRACKS[r.map].name, line: skyName(r), picture: pictureOf(r), now: i === state.race })) } : {})
  }
}
function choosingRace(dt) {
  // Surprise me has a button of its own, wherever the choice is.
  const lucky = input.pressed('y'), choice = turn(singleMenu(), dt) ?? (lucky ? 'luck' : null)
  if (lucky) sounds.event(['pick'])
  if (choice === 'back') state.screen = state.own === 'cup' ? 'cups' : 'title'
  if (choice === 'car') Object.assign(state, { screen: 'garage', carFrom: 'single' })
  if (choice === 'luck') {
    if (state.own === 'cup') save.data.mine = surpriseCup(save.data.mine)
    else if (state.own === 'battle') save.data.battle = surpriseBattle(save.data.battle)
    else save.data.single = surprise([save.data.single])
    state.race = 0
    laySingle()
    save.save()
    showSingle()
  }
  if (choice !== 'start') return
  if (state.own === 'race') return sweepTo(drive)
  if (state.own === 'battle') {
    if (save.data.track !== 'battle') pickTrack('battle')
    return sweepTo(drive)
  }
  // Afresh, with the three as they are now.
  pickTrack('mine')
  goShopping()
}
/** What the screen before a race says: where, which race of the cup, and the weather. */
function aboutRace() {
  const id = coming(), map = MAPS.find((q) => q.id === id), here = id && id === trackId && (!laying || laying.placed), road = here ? { road: S, ways: isRace() ? course().ways.map((w) => w.pts) : [] } : id && TRACKS[id].P ? { road: outline(id) } : {}
  return { name: id ? TRACKS[id].name : 'Somewhere new', picture: map ? `${id}-air` : null, ground: GROUNDS[id] ?? '#4b7a45', line: cup ? `Race ${cup.race + 1} of ${CUP_RACES}` : 'Practice', storm: cup ? strength() : '', ...road }
}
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
/** What there is to set in a race: how you steer and how many you race. A race of the player's own has its sky chosen already, so nothing to turn off. */
const gunsItem = { id: 'guns', label: 'Right stick', get disabled() { return state.screen === 'paused' && Boolean(cup?.battle) }, type: 'choice', value: save.data.guns, options: [{ value: true, label: 'Guns' }, { value: false, label: 'Nothing' }], secondary: true, onChange: setGuns }
const stormsItem = { id: 'storms', label: 'Storms in cups', get disabled() { return state.screen === 'paused' && (alone() || Boolean(cup?.skies)) }, type: 'choice', value: save.data.storms, options: [{ value: true, label: 'On' }, { value: false, label: 'Off' }], secondary: true, onChange: setStorms }
const levelItem = { id: 'level', label: 'Difficulty', type: 'choice', value: save.data.level, options: Object.entries(LEVELS).map(([value, { name }]) => ({ value, label: name })), secondary: true, onChange: setLevel }
const raceSetupMenu = createMenu([levelItem, setupMenu.items.find((it) => it.id === 'style'), gunsItem, stormsItem, setupMenu.items.find((it) => it.id === 'rivals'), { id: 'back', label: 'Back', secondary: true }], { style: 'console' })
/** The car for races on their own: free, and as many parts for each rival. */
function setKit(what, v) {
  save.data.kit[what] = v
  save.save()
}
const kitMenu = createMenu([
  { id: 'gun', label: 'Weapon', type: 'choice', value: save.data.kit.gun, secondary: true, options: [{ value: '', label: 'Blaster' }, ...GUN_IDS.filter((id) => id !== 'blaster').map((value) => ({ value, label: WARES[value].name }))], onChange: (v) => setKit('gun', v) },
  { id: 'power', label: 'Weapon level', type: 'choice', value: save.data.kit.power, secondary: true, options: ['I', 'II', 'III'].map((label, value) => ({ value, label })), onChange: (v) => setKit('power', v) },
  { id: 'ammo', label: 'Ammo', type: 'choice', value: save.data.kit.ammo, secondary: true, options: [{ value: '', label: 'Its own' }, ...AMMO_IDS.map((value) => ({ value, label: WARES[value].name }))], onChange: (v) => setKit('ammo', v) },
  ...[['speed', 'Speed part', 'speed'], ['extra', 'Weapon part', 'weapon']].map(([id, label, line]) => ({ id, label, type: 'choice', value: save.data.kit[id], secondary: true, options: [{ value: '', label: 'None' }, ...lineOf(line).map((value) => ({ value, label: WARES[value].name }))], onChange: (v) => setKit(id, v) })),
  { id: 'back', label: 'Back', secondary: true }
], { style: 'console' })
const setupNow = () => (world.race ? raceSetupMenu : setupMenu)
const changeItem = { id: 'change', label: 'Change race' }
const overMenu = createMenu(
  [
    // What it says depends on the race: see raceTurn().
    { id: 'again', label: 'Race again' },
    { id: 'title', label: 'Quit to title', secondary: true }
  ],
  { style: 'console' }
)
menuItems.push(...[...setupMenu.items, gunsItem, stormsItem, levelItem].filter((it) => it.type))
setPreset(save.data.preset)
layAhead()

// Where each menu sits and how it looks: see menus.js.
const middle = (at) => (n) => fit.safe.top + at + Math.max(0, (fit.h - 800) / 3)
titleMenu.place({ look: look.home(() => (input.mode === 'touch' ? 'Needs a controller or a keyboard' : '')) })
cupsMenu.place({ look: look.cards((on) => ({ title: 'Choose your cup', foot: on.id === 'back' ? '' : CUPS[on.id].note })) })
mapMenu.place({ look: look.map(aboutRace) })
pauseMenu.place({ look: look.rows({ from: middle(196), foot: 40, wide: 480 }) })
for (const m of [raceSetupMenu, kitMenu]) m.place({ look: look.rows({ x: 122, from: middle(196), foot: 130, wide: 760 }) })
const ownMenus = { race: makeRaceMenu(), cup: makeCupMenu(), battle: makeBattleMenu() }
const singleMenu = () => ownMenus[state.own]
for (const m of Object.values(ownMenus)) m.place({ look: look.live(aboutSingle) })
overMenu.place({ look: look.rows({ x: 30, from: (n) => fit.h - fit.safe.bottom - 40 - n * (n > 2 ? 66 : 86), foot: 40, wide: 440 }) })

/**
 * How you race, first in Settings: what the garage used to hold. These live in the game's own save, so the screen is made afresh each time it is
 * opened, with what they are now. Practice is only there from the title.
 */
const driving = () => [
  [levelItem, 'Easy waits for you. Hard races to win, walls hurt and a wreck costs you places. Brutal goes for the leader.'],
  [setupMenu.items.find((it) => it.id === 'style'), 'Point and go: the left stick steers and sets the speed. In the other two there is a trigger for it.'],
  [gunsItem, 'Guns, or just driving. A battle always has guns.'],
  [stormsItem, 'One storm for a whole cup, worse every race. Off is dry all the way.'],
  [setupMenu.items.find((it) => it.id === 'rivals'), 'Computer drivers to race against. A battle always has some.']
].map(([it, description]) => ({ id: it.id, label: it.label, type: 'choice', value: it.value, options: it.options, onChange: it.onChange, section: 'Driving', description }))
const makeSettings = (from) => {
  for (const { id, value } of driving()) settings.data[id] = value
  return createSettingsScreen({
    settings, audio, input, style: 'console', name: 'Top-Down Racer',
    extra: [
      ...driving(),
      ...(from === 'title' ? [{ id: 'car', label: 'Your car in single races', section: 'Driving', description: 'Any weapon and parts, for races on their own. Rivals get as much as you do.' }, { id: 'practice', label: 'Practice tracks', section: 'Driving', description: 'The five first tracks: no hills and no storms.' }] : []),
      { id: 'rumble', label: 'Rumble', type: 'toggle', value: true, section: 'Controller', description: 'A light buzz for walls, boosts and hits.' },
      { id: 'motor', label: 'Engine and tyre sounds', type: 'toggle', value: true, section: 'Sound', description: 'Your own engine and tyres. Turn it off to hear only the race around you.' }
    ]
  })
}
showSetup()
let settingsScreen = makeSettings('title')

// --- Screens ---
const pauseButton = () => ({ x: fit.w - fit.safe.right - 88, y: fit.safe.top + 24, w: 56, h: 56 })
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

function restart() {
  if (cup && withGuns() && !cup.armed) arm()
  // In a cup, what was picked; in a race on its own, what was chosen in the garage, and as many parts for each rival.
  const parts = cup ? cup.parts : dealParts(kitParts(), save.data.rivals)
  const { hour, weather, event } = skyAt()
  world = newWorld({ parts, rivals: rivals(), mode: save.data.mode, aim: save.data.aim, rush: save.data.rush, round: cup?.race ?? 2, guns: withGuns(), storm: weather ?? false, event, stage: cup && !cup.battle ? cup.race : null, hour, level: save.data.level, seed: 1 + Math.floor(Math.random() * 1e9) })
  sim = world.cars[0].s
  view.reset(sim)
  acc = 0
  mixedLap = false
  stageNow = 0
  overT = 0
  twistAt = -9
  result = null
  got = null
  nearly = false
}
function drive() {
  if (laying) keepLaying(true)
  restart()
  state.screen = 'playing'
  const key = ['nitro', 'jets'].find((id) => world.cars[0].parts[id])
  if (cup?.battle) {
    return say('Get the crown, or wreck whoever has it', 6)
  }
  if (world.guns && key) return say(keyLine(save.data.style, key), 6)
  say(cup?.race ? `Race ${cup.race + 1} of ${CUP_RACES}: ${trackName()}` : cup ? raceLine(save.data.style, save.data.guns) : world.race ? raceLine(save.data.style, save.data.guns) : modeLine(save.data.style, save.data.mode), 6)
}
/** On from a result: the next race of the cup, a new cup, or the same race again. */
function goOn() {
  if (!cup || cup.battle) return drive()
  if (++cup.race >= CUP_RACES) startCup()
  layAhead(placeTrack)
  goShopping()
}
/** The weapon for a whole cup, chosen before its first shop. The last one chosen is in hand already. */
const gunsMenu = createMenu([...GUN_IDS.map((id) => ({ id, label: WARES[id].name, gun: id })), { id: 'back', label: 'Back' }], { style: 'console' })
gunsMenu.place({ look: look.guns() })
/**
 * The garage before a race of a cup: three parts, one to pick. shop: what is on offer; fresh: what was just put on, to take off again with Back;
 * tried: the part on the car only because it is pointed at; change: what the picture has yet to put on or take off.
 */
let shop = null
let shopMenu = null
let fresh = null
let tried = null
let change = null
/** How many picks a car has: one for each race so far, less what it has used. Race now goes past the first garage, so the next has two. */
const picksOf = (id) => cup.race + 1 - cup.used[id]
function goShopping() {
  // There is nothing to choose for races without guns.
  if (!withGuns()) return openMap()
  if (!cup.armed) {
    gunsMenu.select(save.data.gun)
    state.screen = 'guns'
    return
  }
  fresh = null
  offer()
  state.screen = 'shop'
}
function offer() {
  shop = openShop({ parts: cup.parts[0], seen: cup.seen })
  showParts(shop.offers.map(([id]) => ({ id, label: WARES[id].name, part: id })))
}
function showParts(items) {
  shopMenu = createMenu(items, { style: 'console' })
  shopMenu.place({ look: look.garage(aboutShop) })
  tryOn()
}
/** The part pointed at shows on the car at once. */
function tryOn() {
  const id = shopMenu.selected?.part
  tried = id ?? null
  change = { parts: id ? take(shop, id) : cup.parts[0], drop: null }
}
/** What race i of the cup in hand brings: { kind, name }, kind being null in the dry. */
const brings = (i = cup.race) => {
  if (cup.skies) return { kind: cup.skies[i].sky === 'dry' ? null : cup.skies[i].sky, name: skyName(cup.skies[i]) }
  const [kind, name] = cup.event ? [cup.event, EVENTS[cup.event].name] : save.data.storms ? [cup.weather, STORMS[cup.weather].name] : [null, 'Dry all the way']
  return { kind, name: cup.hour === 'night' ? `${name} at night` : name }
}
/** How strong it is in race i. */
const MUCH = ['gentle', 'stronger', 'at its worst']
const strength = (i = cup.race) => (brings(i).kind ? `${brings(i).name}, ${MUCH[i]}` : brings(i).name)
/** The three races of the cup in hand, `next` being the one to come: what each is, or how it went. */
const cupRaces = (next = cup.race) => Array.from({ length: CUP_RACES }, (_, i) => {
  const id = cup.maps?.[i], map = MAPS.find((q) => q.id === id), done = i < next
  return { name: map ? map.name : done ? 'Track raced' : i === cup.race && coming() ? trackName() : 'Somewhere new', picture: map ? `${id}-mark` : null, now: i === next, done, line: done ? `You came ${ordinal(cup.came[i])}` : cup.skies ? brings(i).name : brings().kind ? ['Gentle', 'Stronger', 'At its worst'][i] : 'Dry' }
})
/** Everything the garage says. */
function aboutShop() {
  const id = coming(), P = cup.parts[0], { gun, power = 1, xp = 0 } = P, mine = cup.table?.findIndex(([q]) => q === 0)
  return {
    race: `Before race ${cup.race + 1} of ${CUP_RACES}`,
    standing: cup.table ? `${ordinal(mine + 1)} in the cup, ${cup.points[0]} points` : '',
    say: fresh ? `${WARES[fresh.id].name} on` : picksOf(0) > 1 ? `Pick one part, then ${picksOf(0) > 2 ? 'two' : 'one'} more` : 'Pick one part',
    next: id ? TRACKS[id].name : 'Somewhere new',
    storm: strength(),
    gun,
    power,
    growth: power >= GROWN ? 1 : xp / TUNED.power.need[power - 1],
    tell(part) {
      const gone = replaces(P, part)
      return { kind: { speed: 'Speed', weapon: 'Weapon', wild: 'Wild card' }[shop.offers.find(([q]) => q === part)[1]], line: WARES[part].good, takes: gone && WARES[gone].name }
    }
  }
}
/** Back to where the cup in hand was chosen. */
function beforeCup() {
  if (cup.skies) Object.assign(state, { own: 'cup', race: 0, screen: 'single' }), showSingle()
  else if (cup.maps) openRaces(cup.id)
  else state.screen = 'cups'
}
function choosing() {
  const was = gunsMenu.selected, choice = gunsMenu.update(input)
  if (gunsMenu.selected !== was) sounds.event(['move'])
  if (!choice) return
  if (choice === 'back') {
    sounds.event(['back'])
    beforeCup()
    return
  }
  save.data.gun = choice
  save.save()
  arm()
  sounds.event(['sold'])
  goShopping()
}
function shopping() {
  const was = shopMenu.selected, choice = shopMenu.update(input)
  if (shopMenu.selected !== was) {
    sounds.event(['move'])
    if (shopMenu.selected?.part !== tried) tryOn()
  }
  if (!choice) return
  if (choice === 'back') {
    if (fresh) {
      // Off again, and the same three to pick from.
      cup.parts[0] = fresh.before
      cup.used[0]--
      cup.seen = fresh.seen
      shop = fresh.shop
      fresh = null
      sounds.event(['back'])
      return showParts(shop.offers.map(([id]) => ({ id, label: WARES[id].name, part: id })))
    }
    // Before the first race it is the way back to the weapons; after that it does nothing, so that no press by mistake ends a cup.
    if (cup.race) return
    sounds.event(['back'])
    cup.armed = false
    return goShopping()
  }
  if (choice === 'more') {
    fresh = null
    sounds.event(['pick'])
    return offer()
  }
  if (choice === 'done') {
    for (let i = 1; i <= rivals(); i++) while (picksOf(i) > 0) {
      cup.parts[i] = rivalPick(openShop({ parts: cup.parts[i] }), i)
      cup.used[i]++
    }
    sounds.event(['pick'])
    return openMap()
  }
  // On it goes.
  const parts = take(shop, choice)
  fresh = { id: choice, before: cup.parts[0], seen: cup.seen, shop }
  cup.parts[0] = parts
  cup.used[0]++
  cup.seen = [...cup.seen, ...shop.offers.map(([id]) => id)]
  sounds.event(['sold'])
  shopMenu = createMenu([picksOf(0) > 0 ? { id: 'more', label: 'One more part' } : { id: 'done', label: 'To the race' }], { style: 'console' })
  shopMenu.place({ look: look.garage(aboutShop) })
  tried = null
  change = { parts, drop: choice }
}
function openMap() {
  mapMenu.items[1].label = cup?.race ? 'Quit cup' : 'Back'
  mapMenu.select('start')
  state.screen = 'map'
}
function pause() {
  pauseMenu.items.find((it) => it.id === 'restart').label = world.crown ? 'Start again' : 'Back to start line'
  pauseMenu.select('resume')
  state.setup = false
  state.screen = 'paused'
  save.save()
}
function toTitle(focus = 'play') {
  startCup()
  // A cup begins again from its first map.
  if (cup || trackId !== save.data.track) layAhead(placeTrack)
  titleMenu.select(focus)
  state.screen = 'title'
}
/**
 * A sweep across the screen into and out of a race; act happens while it is covered. It stays covered, and goes on moving, until the road is built, and for
 * the first pictures of it, which take the longest: starting must never stop the game. wait: how long it has been held; hold: pictures still to go.
 */
let sweep = null
function sweepTo(act) {
  sweep ??= { t: 0, act, wait: 0, hold: 2 }
}
const SWEEP = 0.24
function openSettings(from) {
  state.from = from
  showSetup()
  settingsScreen = makeSettings(from)
  state.screen = 'settings'
}
input.onPause(() => {
  if (state.screen === 'playing') pause()
})

// Keys the runtime has no button for. Cycling with X and Y is for controllers, in play().
addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && state.screen === 'gameover' && !sweep) return goOn()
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
  // Taken off the list first: one that went wrong would otherwise come back every frame, and stop the game for good.
  for (const e of world.ev.splice(0)) playerEvent(e)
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
  const first = world.crown && !nearly && world.cars.find((c) => c.points >= BATTLE.last)
  if (first) {
    nearly = true
    sounds.event(['twist'])
    say(`${first === me ? 'You need' : `${CAR_NAMES[first.id]} needs`} ${BATTLE.win - BATTLE.last} more`, 3)
  }
  if (!me.time || (overT += dt) < 1.8) return
  if (cup?.battle) {
    // One game, and its points are the seconds with the crown.
    result.table = standings(world).map((c) => [c.id, Math.floor(c.points)])
    if (world.over === me) {
      save.data.won.battle = (save.data.won.battle ?? 0) + 1
      save.save()
    }
  } else if (cup) {
    // Whoever is still on the road scores by where they are now.
    const order = standings(world)
    order.forEach((c, i) => (cup.points[c.id] += POINTS[i]))
    result.gained = POINTS[order.indexOf(me)]
    // Level on points, the better last race wins it.
    result.table = [...order].sort((a, b) => cup.points[b.id] - cup.points[a.id]).map((c) => [c.id, cup.points[c.id]])
    result.place = order.indexOf(me) + 1
    cup.came.push(result.place)
    cup.table = result.table
    // Everyone keeps what their weapon has grown to.
    for (const c of world.cars) cup.parts[c.id] = { ...c.parts, xp: c.xp }
    result.last = cup.race === CUP_RACES - 1
    result.cupPlace = result.table.findIndex(([id]) => id === 0) + 1
    if (result.last && world.cars.length > 1) save.data.placed[cup.id] = Math.min(save.data.placed[cup.id] ?? 9, result.cupPlace)
    if (result.last) save.save()
    if (result.last && result.cupPlace === 1 && world.cars.length > 1) {
      save.data.won[cup.id] = (save.data.won[cup.id] ?? 0) + 1
      save.save()
      sounds.event(['finish'])
    }
  }
  overMenu.items.find((it) => it.id === 'again').label = !cup ? 'Race again' : cup.battle ? 'Battle again' : result.last ? 'Cup again' : withGuns() ? 'Pick a part' : 'Next race'
  changeItem.label = cup ? 'Change battle' : 'Change race'
  // After a single race or a battle, back to choosing is one press away.
  const i = overMenu.items.indexOf(changeItem)
  if (i >= 0) overMenu.items.splice(i, 1)
  if (alone() || cup?.battle) overMenu.items.splice(1, 0, changeItem)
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
    if (typeof e[5] === 'number') return say(`${b}, ${MUCH[e[5]]}.${e[5] && e[4] ? ` ${e[4]}.` : ''}`, 4.5)
    return say(a === 1 ? `${b} coming${e[4] ? `. ${e[4]}.` : ''}` : `${b} at full strength`, e[4] ? 4.5 : 3)
  }
  if (kind === 'event') {
    twistAt = world.t
    sounds.event(['twist'])
    return say(b, 4.5)
  }
  if (kind === 'quake') buzz(0.5, 0.6, 1300)
  if (kind === 'gust' || kind === 'quake') {
    sounds.event(e)
    return
  }
  if (['impact', 'fell', 'rough', 'crunch', 'saucer', 'lifted', 'dropped'].includes(kind)) {
    view.event(e)
    const mine = a === me, far = mine ? 0 : typeof a === 'object' ? away(a.s.x, a.s.y) : away(a, b)
    sounds.event(e, far)
    if (kind === 'impact') buzz(clamp(0.5 - far, 0, 0.5), 0.3, 160)
    if (!mine) return
    buzz(kind === 'rough' ? 0.25 : 0.6, 0.4, 200)
    if (kind === 'lifted') say('Caught by a saucer', 1.4)
    if (kind === 'fell') say('Into the crack', 1.2)
    return
  }
  if (kind === 'splash' || kind === 'bolt' || kind === 'struck') {
    view.event(e)
    const far = kind === 'bolt' ? away(a, b) * 0.6 : a === me ? 0 : away(a.s.x, a.s.y)
    sounds.event([kind === 'bolt' ? 'thunder' : kind], far)
    if (kind === 'bolt') buzz(clamp(0.5 - far, 0, 0.5), 0.3, 200)
    if (kind === 'struck' && a === me) say(b === 'rock' ? 'Hit by a meteor' : 'Struck by lightning', 1.4)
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
  if (kind === 'power') {
    view.event(e)
    if (a !== me) return
    const gun = me.parts.gun ?? 'blaster'
    got = { badge: { text: `${WARES[gun].name} ${'I'.repeat(b)}${b >= GROWN ? `: ${WARES[me.parts.ammo].name.toLowerCase()}` : ''}`, icon: gun, colour: COLOURS.blaster }, t: world.t }
    buzz(0.3, 0.5, 240)
    return sounds.event(e)
  }
  if (kind === 'credit') {
    if (a !== me) return
    got = { badge: BADGES[b], t: world.t }
    return sounds.event(e)
  }
  if (kind === 'crown') {
    say(a === me ? (b ? `You took the crown from ${CAR_NAMES[b.id]}` : 'You have the crown. Run!') : b === me ? `${CAR_NAMES[a.id]} took your crown` : `${CAR_NAMES[a.id]} has the crown`, 2.2)
    if (a === me) buzz(0.3, 0.6, 260)
  }
  if (kind === 'armed') {
    view.event(e)
    if (a === me) {
      got = { badge: { text: WARES[b].name, icon: b, colour: COLOURS[b] }, t: world.t }
      buzz(0.2, 0.5, 140)
    }
    return sounds.event(e, a === me ? 0 : away(a.s.x, a.s.y))
  }
  if (kind === 'home') say('The crown is back where it began', 2.2)
  if (kind === 'sunk' && a === me) {
    say('Into the river', 1.6)
    buzz(0.6, 0.4, 260)
  }
  // The rest shows wherever it happens; its sound fades with distance.
  view.event(e)
  const who = typeof a === 'object' ? a : null
  if (['loaded', 'shield', 'primed', 'wound', 'caught', 'dry', 'crate', 'guard', 'ready', 'empty'].includes(kind) && who !== me) return
  const [x, y] = who ? [who.s.x, who.s.y] : kind === 'bump' ? [b, c] : [a, b]
  const far = who === me ? 0 : away(x, y)
  sounds.event(e, far)
  if ((kind === 'out' || kind === 'boom') && far < 0.35) music.duck()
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
  if (kind === 'trap' && (c === me || e[4] === 'gate')) say({ tyres: 'Tyres on the track', oil: 'Oil on the track', gate: 'Shortcut open' }[e[4]])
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
  if (['nitro', 'sling', 'jet'].includes(kind) && who === me) buzz(0.5, 0.7, 320)
  if (kind === 'slam' && who === me) buzz(0.8, 0.5, 220)
  if (kind === 'big' && who === me) buzz(0.6, 0.5, 140)
  if (kind === 'bang' && far < 0.35) {
    music.duck()
    buzz(0.5, 0.4, 200)
  }
  if (kind === 'crate') say(EXTRAS[me.extra.kind])
  if (who === me && BADGES[kind]) got = { badge: BADGES[kind], t: world.t }
  if (kind === 'out' && world.race && b === me && who !== me) say(`${CAR_NAMES[who.id]} wrecked`, 1.6)
  if (kind === 'saved' && who === me) {
    say('Shield gone', 1.2)
    buzz(0.2, 0.5, 90)
  }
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

/** The title's first moment takes no stick: one already leaning as the game opens would move off Race now.
 * One that leans on after that counts once it has been let go. */
let opening = 1.6
const calmInput = Object.create(input, { navX: { value: 0 }, navY: { value: 0 }, pressed: { value: (b) => b === 'a' && input.pressed(b) } })
const still = (dt) => {
  // The D-pad and the arrow keys are meant.
  if (['up', 'down', 'left', 'right'].some((b) => input.pressed(b))) opening = 0
  if (opening > 0 && (opening -= dt) <= 0 && Math.hypot(input.x, input.y) > 0.3) opening = 1e-6
  return opening > 0
}
/** One frame of a menu, with a tick as the choice moves and a note as one is made. */
function turn(menu, dt, by = input) {
  const was = menu.selected, choice = menu.update(by, dt)
  if (menu.selected !== was) sounds.event(['move'])
  if (choice) sounds.event([choice === 'back' ? 'back' : 'pick'])
  return choice
}
function update(dt) {
  if (sweep) {
    sweep.t += dt
    if (sweep.act && sweep.t >= SWEEP) {
      sweep.t = SWEEP
      sweep.wait += dt
      if (laying) return keepLaying(false, 24, 3)
      sweep.act()
      sweep.act = null
    } else if (!sweep.act && sweep.hold-- > 0) sweep.t = SWEEP
    if (sweep.t >= SWEEP * 2) sweep = null
    if (sweep?.act) {
      // Not a moment lost on the way there.
      if (laying) keepLaying()
      return
    }
  }
  if (laying && state.screen !== 'playing' && state.screen !== 'paused') keepLaying()
  switch (state.screen) {
    case 'title': {
      const choice = turn(titleMenu, dt, still(dt) ? calmInput : input)
      if (choice === 'play') sweepTo(drive)
      if (choice === 'cups') state.screen = 'cups'
      if (choice === 'single') openSingle()
      if (choice === 'battle') openSingle('battle')
      if (choice === 'settings') openSettings('title')
      return
    }
    case 'cups': {
      const choice = turn(cupsMenu, dt)
      if (choice === 'back') state.screen = 'title'
      else if (choice === 'mine') openSingle('cup')
      else if (CUPS[choice]?.maps === null) {
        pickTrack(choice)
        goShopping()
      } else if (choice) openRaces(choice)
      return
    }
    case 'single':
      choosingRace(dt)
      return
    case 'races': {
      const choice = turn(racesMenu, dt)
      if (choice === 'back') opened === 'practice' ? openSettings('title') : (state.screen = 'cups')
      else if (MAPS.some((q) => q.id === choice)) {
        // A map of a cup on its own: as it comes, with everything still to change.
        save.data.single = ownRace(choice)
        openSingle()
      } else if (choice) {
        pickTrack(choice === 'cup' ? opened : choice)
        cup ? goShopping() : openMap()
      }
      return
    }
    case 'map': {
      const choice = turn(mapMenu, dt)
      if (choice === 'start') sweepTo(drive)
      if (choice === 'back') {
        if (cup?.race) toTitle()
        else if (cup) beforeCup()
        else state.screen = 'races'
      }
      return
    }
    case 'guns':
      choosing()
      return
    case 'shop':
      shopping()
      return
    case 'garage':
      if (turn(kitMenu, dt) === 'back') state.carFrom === 'settings' ? openSettings('title') : (state.screen = 'single')
      return
    case 'settings': {
      const choice = settingsScreen.update(input, dt)
      if (choice === 'practice') openRaces('practice')
      if (choice === 'car') Object.assign(state, { screen: 'garage', carFrom: 'settings' })
      if (choice === 'back') state.screen = state.from
      return
    }
    case 'gameover': {
      // The others drive on behind the result.
      advance(dt, noIn(), 'go', KART)
      world.ev.length = 0
      const choice = turn(overMenu, dt)
      if (choice === 'again') cup && !cup.battle ? goOn() : sweepTo(goOn)
      if (choice === 'change') openSingle(cup ? 'battle' : 'race')
      if (choice === 'title' || choice === 'back') toTitle()
      return
    }
    case 'paused': {
      if (state.setup) {
        if (turn(setupNow(), dt) === 'back') state.setup = false
        return
      }
      const choice = turn(pauseMenu, dt)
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

/** Fire at the edges of the screen, for as long as your own car burns. */
function drawHeat() {
  const f = settings.data.reducedShake ? 0.8 : 0.8 + 0.2 * Math.sin(world.t * 15), g = ctx.createRadialGradient(fit.w / 2, fit.h / 2, fit.h * 0.42, fit.w / 2, fit.h / 2, Math.hypot(fit.w, fit.h) * 0.52)
  g.addColorStop(0, 'rgba(255,90,20,0)')
  g.addColorStop(0.55, `rgba(255,96,20,${0.34 * f})`)
  g.addColorStop(1, `rgba(255,70,10,${0.85 * f})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, fit.w, fit.h)
}
/** A race's corners: place, lap and time; the lights in the middle. The gun and your health show at the car. */
function drawRaceHud(s) {
  const R = world.race, me = world.cars[0], all = world.cars.length, y = s.top + 32
  if (world.storm?.gusts && !me.time) drawWind(ctx, world.storm, Math.atan2(sim.vy, sim.vx), view.carAt(0), settings.data.reducedShake)
  if (me.burn > 0 && !me.time) drawHeat()
  if (world.guns) {
    // First, so that the corners stay on top.
    const at = view.carAt(0)
    drawRing(ctx, me, at)
    if (!me.time) {
      drawStores(ctx, me, at)
      drawGrowth(ctx, me, at)
      drawHealth(ctx, me, at, world.t, settings.data.reducedShake)
    }
    if (got && !me.time) drawBadge(ctx, got.badge, world.t - got.t, at, { font: (px) => `700 ${px}px ${ui.family('display')}`, scale: ui.px(24) / 24, calm: settings.data.reducedShake, box: { x: s.left + 16, y: s.top + 16, w: fit.w - s.left - s.right - 32, h: fit.h } })
  }
  let x = s.left + 32, low = y
  if (world.crown) low = drawPoints(y)
  else if (all > 1) {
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
  if (!world.crown) {
    plate(`Lap ${Math.min(R.laps, sim.laps + 1)} of ${R.laps}`, x, y)
    const row = y + ui.px(24) + 28
    plate((me.time || R.t).toFixed(1), x, row, { widest: '000.0' })
    low = Math.max(low, row + ui.px(24) + 18)
  } else if (!me.time) drawPointer(low)
  const going = R.count <= 0 && R.t < 0.8
  // Under the lights at the start, so neither covers the cars.
  if (flashT > 0) plate(flash, fit.w / 2, R.count > 0 || going ? fit.h * (world.crown ? 0.82 : 0.55) : low + 14, { align: 'center' })
  const section = MOMENTS[trackId], warning = crossingHint(R.crossing, sim)
  if (warning && !me.time && flashT <= 0) plate(warning, fit.w / 2, low + 14, { align: 'center', size: 21 })
  else if (section?.hint && !me.time && !sim.on && !going && R.count <= 0 && flashT <= 0 &&
      sim.k >= section.k - section.span - 55 && sim.k <= section.k + section.span) {
    const gates = me.gateLap === sim.laps ? me.gates : 0
    const hint = section.surface === 4 && gates ? (gates === 7 ? 'All three! Boost' : 'Gates ' + gates.toString(2).replaceAll('0', '').length + '/3') : section.hint
    plate(hint, fit.w / 2, low + 14, { align: 'center', size: 21 })
  }
  if ((R.count > 0 && R.count <= 3) || going) {
    const text = going ? 'GO' : String(Math.ceil(R.count)), f = going ? R.t : 1 - (R.count % 1)
    ctx.save()
    // Clear of the points in a battle.
    ctx.translate(fit.w / 2, world.crown ? Math.max(fit.h * 0.24, low + 92) : fit.h * 0.24)
    ctx.scale(1.25 - Math.min(1, f * 5) * 0.25, 1.25 - Math.min(1, f * 5) * 0.25)
    ctx.font = world.crown ? `700 170px ${ui.family('display')}` : ui.font('display', 700, 170)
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
/** In a battle, along the top: everyone's points, always in the same order, with a gold edge round whoever has the crown. Returns where it ends. */
function drawPoints(y) {
  const n = world.cars.length, gap = 12, room = fit.w - fit.safe.left - fit.safe.right - 260, w = Math.min(118 + ui.px(24) * 1.9, (room - gap * (n - 1)) / n), h = ui.px(24) + 40, x0 = fit.w / 2 - (w * n + gap * (n - 1)) / 2
  world.cars.forEach((c, i) => {
    const x = x0 + i * (w + gap)
    if (world.crown.by === c) {
      ctx.fillStyle = '#ffcf33'
      ctx.fillRect(x - 5, y - 5, w + 10, h + 10)
    }
    ctx.fillStyle = PLATE
    ctx.fillRect(x, y, w, h)
    look.write(ctx, CAR_NAMES[i], x + 12, y + (h - 14) / 2 + 2, { size: 24, max: w - 24 - ui.px(26) * 1.5 })
    look.write(ctx, String(Math.floor(c.points)), x + w - 12, y + (h - 14) / 2 + 2, { face: 'Race Black', size: 26, align: 'right' })
    ctx.fillStyle = '#4a3f86'
    ctx.fillRect(x + 8, y + h - 16, w - 16, 9)
    ctx.fillStyle = PAINT[i][0]
    ctx.fillRect(x + 8, y + h - 16, ((w - 16) * c.points) / BATTLE.win, 9)
  })
  return y + h
}
/** A small crown, its middle here. */
function crownMark(x, y, k) {
  ctx.beginPath()
  ;[[-1, 0.7], [-1.1, -0.55], [-0.5, 0], [0, -0.85], [0.5, 0], [1.1, -0.55], [1, 0.7]].forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](x + a * k, y + b * k))
  ctx.closePath()
}
/** At the edge of the screen, which way the crown is, when it isn't to be seen: in the colour of whoever has it. */
function drawPointer(low) {
  const q = world.crown, at = q.by?.s ?? q, box = { x0: fit.safe.left + 62, x1: fit.w - fit.safe.right - 62, y0: low + 78, y1: fit.h - fit.safe.bottom - 62 }
  if (q.by === world.cars[0]) return
  const c = view.carAt(0), to = view.towards(at.x, at.y)
  if (!to.far && to.x > box.x0 - 40 && to.x < box.x1 + 40 && to.y > fit.safe.top + 60 && to.y < box.y1 + 40 && (to.y > low + 20 || Math.abs(to.x - fit.w / 2) > fit.w * 0.3)) return
  const [dx, dy] = to.way, f = Math.min(dx > 0 ? (box.x1 - c.x) / dx : dx < 0 ? (box.x0 - c.x) / dx : 1e9, dy > 0 ? (box.y1 - c.y) / dy : dy < 0 ? (box.y0 - c.y) / dy : 1e9), x = c.x + dx * f, y = c.y + dy * f
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(dy, dx))
  ctx.fillStyle = q.by ? PAINT[q.by.id][0] : '#fff'
  ctx.strokeStyle = PLATE
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(54, 0)
  ctx.lineTo(26, -24)
  ctx.lineTo(26, 24)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = PLATE
  ctx.strokeStyle = q.by ? PAINT[q.by.id][0] : '#fff'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(x, y, 29, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffcf33'
  crownMark(x, y, 15)
  ctx.fill()
}
let mapOf = null
let mapPath = null
let mapScale = 1
let mapAt = [0, 0]
/** Bottom left: the whole track and every car on it, the player's largest and on top. An arena shows its walls, its water and the crown. */
function drawMap(safe) {
  const A = TRACKS[trackId].arena
  if (mapOf !== trackId && A) {
    mapOf = trackId
    mapScale = Math.min(230 / A.size[0], 150 / A.size[1])
    mapAt = [A.cx - A.size[0] / 2, A.cy + A.size[1] / 2]
    mapPath = new Path2D()
    for (const wall of wallsOf(A)) {
      wall.forEach(([x, y], i) => mapPath[i ? 'lineTo' : 'moveTo'](x * mapScale, y * mapScale))
      mapPath.closePath()
    }
  } else if (mapOf !== trackId) {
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
  if (A) {
    ctx.fillStyle = '#1e1730c8'
    ctx.fill(mapPath, 'evenodd')
    ctx.fillStyle = '#4fb4e6'
    for (const [x, y, w, h] of A.water) ctx.fillRect((x - w) * mapScale, (y - h) * mapScale, w * 2 * mapScale, h * 2 * mapScale)
  }
  ctx.strokeStyle = '#1e1730d0'
  ctx.lineWidth = A ? 7 : 11
  ctx.stroke(mapPath)
  ctx.strokeStyle = '#ffffffe6'
  ctx.lineWidth = A ? 3 : 6
  ctx.stroke(mapPath)
  for (const { s, id } of [...world.cars].reverse())
    for (const [r, c] of [[id ? 6.5 : 8.5, '#ffffff'], [id ? 4.8 : 6.5, PAINT[id][0]]]) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(s.x * mapScale, s.y * mapScale, r, 0, Math.PI * 2)
      ctx.fill()
    }
  if (world.crown) {
    const q = world.crown.by?.s ?? world.crown
    crownMark(q.x * mapScale, q.y * mapScale - (world.crown.by ? 13 : 0), 8)
    ctx.strokeStyle = PLATE
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#ffcf33'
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

/** Every value, big enough to read out: the one place to look when telling someone your setup. For the practice tracks, which have more to set. */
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
    look.write(ctx, 'CAR SETUP', x, y + ui.px(40) / 2, { face: 'Race Black', size: 40 })
    y += ui.px(40) + 24
  }
  const menu = setupNow()
  y = Math.max(0, Math.min(y, fit.h - menu.height - 8))
  menu.place({ x: 0, y, width: w, padX: x })
  menu.draw(ctx, { ui })
}
const SETUP_NOTES = {
  style: () => controlLine(save.data.style, true, save.data.guns),
  guns: () => (gunsItem.disabled ? 'A battle always has guns.' : save.data.guns ? 'A gun that reloads by itself. In a cup you choose it first, and it grows as you hit people.' : 'No guns or shortcuts: just drive.'),
  storms: () => (stormsItem.disabled ? 'You chose the sky for this race yourself.' : save.data.storms ? 'One storm for a whole cup, worse every race.' : 'Dry all the way.'),
  level: () => `${LEVELS[save.data.level].line}${state.screen === 'paused' ? ' From the next race.' : ''}`,
  rivals: () => (save.data.rivals ? 'Computer drivers to race against.' : cup?.battle ? 'A battle needs rivals, so it has three.' : 'Just you and the clock.')
}
function drawGarage() {
  if (state.screen === 'garage') look.fill(ctx, 'garage', 0, 0, fit.w, fit.h)
  const mine = state.screen === 'garage', menu = mine ? kitMenu : raceSetupMenu
  look.side(ctx, mine ? 'Your car' : 'Car setup')
  menu.draw(ctx, { ui })
  const on = menu.selected?.id, chosen = WARES[save.data.kit[on]]
  const note = !mine ? SETUP_NOTES[on]?.() : chosen ? `${chosen.good}.` : on === 'power' ? 'In a race it grows as you hit people. At III it has ammo of its own.' : 'Free, for races on their own. Rivals get as much as you do.'
  if (note) look.lines(ctx, note, fit.safe.left + 40, fit.h - fit.safe.bottom - 100, fit.w * 0.7, { size: 26, colour: '#e9e4f7', tall: 84 })
}

/** The result: how you came, big; the times; the cup's points down the right. */
function drawResult() {
  const { place, time, lap, old, best } = result, me = world.cars[0], battle = Boolean(world.crown), points = (c) => Math.floor(c.points), first = standings(world)[0], many = world.cars.length > 1, x = fit.safe.left + 134, right = fit.w - fit.safe.right
  look.side(ctx, cup && !battle ? (result.last ? cup.name : `Race ${cup.race + 1} of ${CUP_RACES}`) : trackName(), { size: 60, back: 0.86 })
  const main = result.last ? ordinal(result.cupPlace) : many ? ordinal(place) : time.toFixed(2), won = (result.last ? result.cupPlace : place) === 1 && many
  look.write(ctx, main.toUpperCase(), x - 22, fit.safe.top + 254, { face: 'Race Black', size: 190, fixed: true, colour: won ? '#ffcf33' : '#fff', max: 560 })
  const badge = battle && place === 1 ? 'You won' : result.last && result.cupPlace === 1 && many ? 'Cup won' : best ? 'Best time' : ''
  const words = result.last ? `You came ${ordinal(place)} in the last race.` : battle ? (place > 1 ? `${points(first) - points(me)} points behind ${CAR_NAMES[first.id]}.` : `First to ${BATTLE.win} points.`) : place > 1 ? `${(time - first.time).toFixed(2)} s behind the winner.` : best && old ? `${(old - time).toFixed(2)} s quicker than before.` : ''
  let y = fit.safe.top + 356
  if (badge) {
    look.slab(ctx, x - 42, y, 230, 54, '#f03d2e')
    look.write(ctx, badge, x - 10, y + 29, { size: 28, max: 180 })
    y += 60
  }
  if (words) y = look.lines(ctx, words, x - 56, y, 560, { size: 27, colour: '#e9e4f7', tall: 40 }) + 6
  const facts = battle ? [['Longest hold', `${me.kept.toFixed(0)} s`], ['Wrecks', String(me.wrecked)]] : [['Time', time.toFixed(2)], ['Best lap', lap.toFixed(2)], ...(!cup ? [['Best time', secs(save.data.best[bestKey()])]] : [])]
  facts.forEach(([label, value], i) => {
    const at = x - 64 + i * 190
    // Larger text only grows these as far as there is room above the buttons.
    const grow = Math.min(1.15, settings.data.textScale)
    look.write(ctx, label, at, y + 18, { face: 'Race Text', size: 24 * grow, fixed: true, colour: '#cfc6ea', max: 176 })
    look.write(ctx, value, at - 6, y + 20 + 36 * grow, { size: 36 * grow, fixed: true, max: 176 })
  })
  if (result.table) {
    const w = 460, h = 84, top = fit.safe.top + 150, at = right - w - 130
    look.write(ctx, battle ? 'Points' : result.last ? 'Final points' : 'Cup points', at + 4 * h * 0.2126 + 40, top - 34, { size: 30, max: w })
    result.table.forEach(([id, points], i) => {
      const ty = top + i * (h + 12), tx = at + (3 - i) * (h + 12) * 0.2126, mine = id === 0, colour = mine ? '#17132b' : '#fff'
      look.slab(ctx, tx, ty, w, h, mine ? '#ffcf33' : '#17132be8')
      look.write(ctx, String(i + 1), tx + 40, ty + h / 2 + 2, { face: 'Race Black', size: 40, colour, max: 40 })
      look.slab(ctx, tx + 92, ty + 24, 26, 36, PAINT[id][0])
      look.write(ctx, CAR_NAMES[id], tx + 146, ty + h / 2 + 2, { size: 32, colour, max: 190 })
      look.write(ctx, String(points), tx + w - 14, ty + h / 2 + 2, { face: 'Race Black', size: 38, colour, align: 'right', max: 90 })
    })
  }
  // What the rest of the cup has in store.
  if (cup && !battle && !result.last) look.races(ctx, cupRaces(cup.race + 1), fit.safe.left + 500, fit.h - fit.safe.bottom - 120, fit.w - fit.safe.left - fit.safe.right - 540, 80)
  overMenu.draw(ctx, { ui })
}
function drawPause() {
  look.side(ctx, 'Paused', { back: 0.8 })
  pauseMenu.draw(ctx, { ui })
  const w = 470, x = fit.w - fit.safe.right - w - 110, y = fit.safe.top + 210
  const facts = world.crown ? [['Points', String(Math.floor(world.cars[0].points))]] : [['Last lap', secs(sim.last)], cup ? ['Points', String(cup.points[0])] : ['Best', secs(save.data.best[bestKey()])], ...(world.race ? [] : [['Hits', String(world.cars[0].hits)]])]
  look.slab(ctx, x + 62, y, w - 20, 74, '#f03d2e')
  look.write(ctx, trackName(), x + 104, y + 39, { size: 34, max: w - 90 })
  look.lines(ctx, world.crown ? `First to ${BATTLE.win} points` : cup ? `Race ${cup.race + 1} of ${CUP_RACES} in ${cupName()}` : world.race ? `${world.race.laps} laps` : `${MODES[save.data.mode]}, ${save.data.preset}`, x + 70, y + 88, w - 60, { size: 25, tall: 76 })
  facts.forEach(([label, value], i) => {
    look.write(ctx, label, x + 46 - i * 20, y + 210 + i * 92, { face: 'Race Text', size: 26, colour: '#e9e4f7', max: 190 })
    look.write(ctx, value, x + w - 10 - i * 20, y + 210 + i * 92, { face: 'Race Black', size: 46, align: 'right', max: 230 })
  })
}

function draw(dt) {
  const al = clamp(acc / DT, 0, 1), all = { x: 0, y: 0, w: fit.w, h: fit.h }
  ctx.clearRect(0, 0, fit.w, fit.h)
  /** The race itself, under whatever goes over it. */
  const race = (t) => view.draw(fit.w, fit.h, all, sim, t, al, drawOpts())
  switch (state.screen) {
    case 'title':
      titleMenu.draw(ctx, { ui })
      break
    case 'cups':
      cupsMenu.draw(ctx, { ui })
      break
    case 'single':
      singleMenu().draw(ctx, { ui })
      break
    case 'races':
      racesMenu.draw(ctx, { ui })
      break
    case 'map':
      mapMenu.draw(ctx, { ui })
      break
    case 'guns':
      gunsMenu.draw(ctx, { ui })
      break
    case 'shop': {
      const landed = view.garage(fit.w, fit.h, dt, { quality: quality(), calm: settings.data.reducedShake, show: change })
      change = null
      if (landed) {
        sounds.event(['fitted'])
        buzz(0.5, 0.3, 120)
      }
      shopMenu.draw(ctx, { ui })
      break
    }
    case 'garage':
      drawGarage()
      break
    case 'settings':
      settingsScreen.draw(ctx, { ui })
      break
    case 'gameover':
      race(dt)
      drawResult()
      break
    case 'paused':
      race(0)
      if (!state.setup) drawPause()
      else if (world.race) drawGarage()
      else drawSetup()
      break
    default:
      race(dt)
      drawHud()
  }
  if (sweep) look.wipe(ctx, clamp(sweep.t / (SWEEP * 2), 0, 1))
  if (sweep?.wait > 0.12 && sweep.t === SWEEP) look.wait(ctx, 'Get ready', sweep.wait)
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
window.__game = { get shop() { return shop }, get shopMenu() { return shopMenu }, state, view, TUNING, save, settings, titleMenu, pauseMenu, setupMenu, raceSetupMenu, overMenu, cupsMenu, mapMenu, get singleMenu() { return singleMenu() }, gunsMenu, get settingsScreen() { return settingsScreen }, get racesMenu() { return racesMenu }, get laying() { return laying }, get sweep() { return sweep }, get cup() { return cup }, get pauseButton() { return pauseButton() }, get sim() { return sim }, get world() { return world }, targets }

/**
 * Something went wrong: the game goes on if it can, and back to the title if it can't, never a picture that stands still. What it was shows for a
 * while, short enough to pass on.
 */
let failing = 0
const upset = { text: '', t: 0 }
function trouble(e, text = `Something went wrong: ${e?.message ?? e}`) {
  if (upset.text !== text || !(upset.t > 0)) console.error(e)
  Object.assign(upset, { text, t: 12 })
  // Whatever the drawing was in the middle of.
  ctx.reset?.()
  ctx.setTransform(canvas.width / fit.w, 0, 0, canvas.height / fit.h, 0, 0)
  if (++failing < 20 || state.screen === 'title') return
  failing = 0
  sweep = null
  toTitle()
}
function drawUpset() {
  plate(upset.text.slice(0, 110), fit.w / 2, fit.h - fit.safe.bottom - 70, { align: 'center', size: 20 })
}
stage.addEventListener('webglcontextlost', (e) => trouble(e, 'The graphics stopped. If the picture stays still, go back to the library and start the game again'))

let last = performance.now()
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  frameCost += (Math.max(0, now - last - built) - frameCost) * 0.4
  built = 0
  last = now
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05
  try {
    input.update(dt)
    update(dt)
    sounds.update(state.screen === 'playing' ? sim : null, settings.data.motor, world.cars[0].air > 0)
    sounds.weather(state.screen === 'playing' ? world.storm : null)
    music.play(tuneFor(state.screen, world.crown ? nearly : Boolean(world.race) && sim.laps >= world.race.laps - 1), world)
    draw(dt)
    failing = 0
  } catch (e) {
    trouble(e)
  }
  if (upset.t > 0 && (upset.t -= dt) > 0) drawUpset()
  if (debug) drawDebug()
}
requestAnimationFrame(frame)
