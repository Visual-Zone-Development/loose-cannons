import { createChallengeScreen } from './clawplay.js'
import { FLEET } from './pursuit.js'
import { crossingHint } from './crossings.js'
import { MOMENTS } from './moments.js'
// Loose Cannons: the screens, from the title to the result, and what the player sees and hears of a race. The driving is
// sim.js, a race's rules race.js, the drawing view.js and the controls controls.js.
import { input } from './input.js'
import { QUIT_TO_LIBRARY, createMenu } from './menu.js'
import { fitCanvas } from './fit.js'
import { createAudio } from './audio.js'
import { createSave, createSettings } from './save.js'
import { createSettingsScreen } from './settings.js'
import { createTheme, createUI, loadFonts } from './ui.js'
import { KART, TRACKS, DT, S, clamp, noIn, setTrack, trackId } from './sim.js'
import { newWorld, stepWorld } from './combat.js'
import { unlocked } from './guns.js'
import { course } from './course.js'
import { hillsHere } from './hills.js'
import { BADGES, drawBadge, drawHealth, drawRing } from './gunmarks.js'
import { goodTrack } from './maker.js'
import { CUPS as SET_CUPS, GOOD, MAPS } from './tracks.js'
import { ARENAS, wallsOf } from './arenas.js'
import { BATTLE } from './battle.js'
import { RACES, SKIES, mended, mendedBattle, mendedCup, nextPictures, ownRace, pictureOf, skyName, surprise, surpriseBattle, surpriseCup, themeOf, timeKey, weatherOf } from './single.js'
import { LEVELS, POINTS, TWISTS, placeOf, standings } from './race.js'
import { HOURS, STORMS } from './storm.js'
import { EVENTS } from './events.js'
import { createRaceDay, loadLettering, picture } from './menus.js'
import { createView, noGraphicsChip } from './view.js'
import { PAINT } from './models.js'
import { createCarSounds } from './sound.js'
import { createMusic, tuneFor } from './music.js'
import { createMeeting } from './meet.js'
import { createLine } from './line.js'
import { createNet } from './net.js'
import { COLOURS, createRooms } from './rooms.js'
import { packInput } from './wire.js'
import { BOSSES } from './bossrun.js'
import { STYLES, controlLine, raceLine, readPad, readKeys, rumble } from './controls.js'

/** The id in pushplay.json: saves are kept under it, so changing it starts everyone afresh. It was top-down-racer until 0.45.0. */
const ID = 'loose-cannons'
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
const save = createSave(ID, 1, { style: 'go', best: {}, rivals: 3, track: 'sunny', met: '', cups: 0, won: {}, guns: true, level: 'hard', storms: true, placed: {}, single: null, mine: null, battle: null, room: null })
/** The cups there are, and the one the player makes: three races of their own. A battle is one of a single game, in an arena. */
const CUPS = { ...SET_CUPS, mine: { name: 'Your cup', get maps() { return save.data.mine.map((q) => q.map) }, get skies() { return save.data.mine.map((q) => ({ ...q })) }, note: 'Pick three races yourself: map, day or night, and sky.' }, battle: { name: 'Battle', battle: true, get maps() { return [save.data.battle.map] }, get skies() { return [{ ...save.data.battle }] }, note: '' } }

if (!STYLES[save.data.style]) save.data.style = 'go'
if (!LEVELS[save.data.level]) save.data.level = 'hard'
if (![0, 1, 2, 3].includes(save.data.rivals)) save.data.rivals = 3
if (typeof save.data.guns !== 'boolean') save.data.guns = true
if (typeof save.data.storms !== 'boolean') save.data.storms = true

loadLettering()
const theme = createTheme({ accent: '#ffcf33', onAccent: '#17132b', info: '#4db8ff', ground: '#17132b', surface: '#211b3d', raised: '#352c60', line: '#3a3160', lineStrong: '#5b4f92', muted: '#b3a9d4', display: 'Race Black', body: 'Race Text', texture: 'none' })
const ui = createUI({ fit, input, settings, theme, template: 'console', name: 'Loose Cannons', tagline: 'Drift, boost and race.' })
const look = createRaceDay({ ui, fit })

const state = {
  challenge: false,
  screen: 'title', // title | cups | races (a cup's three) | single (a race of your own, a cup of three, or a battle) | map (just before a race) | lobby (online, up to the race) | playing | paused | settings | gameover (the race's result)
  from: 'title', // where Settings returns to
  own: 'race', // on the single screen: setting up a 'race', a whole 'cup' or a 'battle'
  race: 0, // which of that cup's races is in hand
  setup: false // the Car setup panel, over the pause screen
}
save.data.single = mended(save.data.single, MAPS.some((q) => q.id === save.data.track) ? save.data.track : undefined)
save.data.mine = mendedCup(save.data.mine)
save.data.battle = mendedBattle(save.data.battle)
// The practice tracks went in 0.41.0; whoever had one chosen starts with the first cup.
if (!CUPS[save.data.track] && !MAPS.some((q) => q.id === save.data.track)) save.data.track = 'sunny'
// The set maps are what there is to try now: show them once to whoever had another track chosen.
if (save.data.met !== 'maps') Object.assign(save.data, { met: 'maps', track: 'sunny' })
if (!save.data.placed || typeof save.data.placed !== 'object') save.data.placed = {}
if (!save.data.won || typeof save.data.won !== 'object') save.data.won = {}
if (!save.data.calm) {
  // Since 0.39.0 Palm Bay and Timber Valley come with another storm of their own, so their best times in the old ones no longer compare.
  for (const key in save.data.best) if (/^race:(palm|timber):.*:storm/.test(key)) delete save.data.best[key]
  save.data.calm = true
}
/** A cup in progress: three races, on its own maps or on made-up tracks. Points by car id. */
const CUP_RACES = 3
/** How many the cup in hand has: one more with a boss to end it, which only a room's can have. */
const rounds = () => cup?.rounds ?? CUP_RACES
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
/** Whether what is chosen is one of the set maps on its own, under the sky chosen for it. */
const alone = () => !cup && MAPS.some((q) => q.id === save.data.track)
/** What the race to come has: { hour, weather, event }. A cup of the player's own has another for each race. */
const skyAt = (i = cup?.race) => (cup?.skies ? weatherOf(cup.skies[i]) : cup ? { hour: cup.hour, weather: save.data.storms ? cup.weather : null, event: cup.event } : alone() ? weatherOf(save.data.single) : { hour: null, weather: null, event: null })
/** A cup starts afresh; a single track has none. */
function startCup() {
  const id = save.data.track
  cup = CUPS[id] ? { ...CUPS[id], id, race: 0, points: [0, 0, 0, 0], came: [], table: null, ...(CUPS[id].skies ? {} : themeOf(CUPS[id])) } : null
}
/** Whether there are guns, and how many rivals: a battle always has both. */
const withGuns = () => Boolean(cup?.battle) || save.data.guns
const rivals = () => (cup?.battle && !save.data.rivals ? 3 : save.data.rivals)
/** Which track comes next, or null when it is still to be drawn. */
const coming = () => (!cup ? save.data.track : cup.maps ? cup.maps[cup.race] : laying && !laying.placed ? null : trackId)
const trackName = () => TRACKS[trackId].name
startCup()
placeTrack()
/** Built a little at a time while the menus are up, so nothing ever waits for it if it can be helped: { steps, placed }. */
let laying = null
/** What is driven, or was last. The menus don't show it. */
let world = newWorld({ rivals: 3 })
/** The car that is yours. */
const mine = () => world.cars[world.me]
let sim = mine().s
let raceSlot = 0
let acc = 0
let flash = ''
let flashT = 0
/** The badge over the car, and when: { badge, t }. */
let got = null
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

const raceKey = (id, sky) => `race:${id}:${save.data.style}${save.data.guns ? ':guns' : ''}${timeKey(sky ?? { ...save.data.single, map: id })}`
const bestKey = () => (cup ? 'cup' : raceKey(save.data.track))
const secs = (t) => (t ? t.toFixed(2) : '–')
const say = (text, time = 1.6) => {
  flash = text
  flashT = time
}

// --- How you race: one setter each, whatever changed it (a menu, Y, a key) ---
const menuItems = []
function showSetup() {
  for (const it of menuItems) it.value = save.data[it.id]
}
function setStyle(k) {
  save.data.style = k
  save.save()
  showSetup()
}
function setRivalCount(n) {
  save.data.rivals = n
  save.save()
  showSetup()
  again()
}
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
const next = (list, now) => list[(list.indexOf(now) + 1) % list.length]
function cycleStyle() {
  setStyle(next(Object.keys(STYLES), save.data.style))
  say(`${STYLES[save.data.style]}: ${controlLine(save.data.style, withGuns())}`, 4)
}

const styleItem = { id: 'style', label: 'Steering', type: 'choice', value: save.data.style, options: Object.entries(STYLES).map(([value, label]) => ({ value, label })), secondary: true, onChange: setStyle }

/** Boss Challenge leads the mode grid. Quick Race still uses the last setup. */
const titleMenu = createMenu(
  [
    { id: 'challenge', label: 'Boss Challenge', card: { picture: 'mode-icebreaker', line: 'Choose your boss  /  Icebreaker or King Claw' } },
    { id: 'cups', label: 'Cup Series', card: { picture: 'mode-cups' } },
    { id: 'single', label: 'Single Race', card: { picture: 'mode-race' } },
    { id: 'battle', label: 'Crown Battle', card: { picture: 'mode-battle' } },
    { id: 'online', label: 'Online', card: { picture: 'mode-online' } },
    { id: 'play', get label() { return save.data.track === 'battle' ? 'Quick Battle' : 'Quick Race' } },
    { id: 'settings', label: 'Settings' }
  ],
  { style: 'console' }
)
{
  // The runtime adds a way back to the launcher, where there is one; there is less room for its words here.
  const quit = titleMenu.items.find((it) => it.id === QUIT_TO_LIBRARY)
  if (quit) quit.short = 'Quit'
}
const wins = (n) => (n === 1 ? 'Won once' : n === 2 ? 'Won twice' : `Won ${n} times`)
const cupLine = (id) => (save.data.won[id] ? wins(save.data.won[id]) : save.data.placed[id] ? `Best: ${ordinal(save.data.placed[id])}` : 'Not raced yet')
const cupCard = (id, picture) => ({ id, label: CUPS[id].name, card: { name: CUPS[id].name, picture, get line() { return cupLine(id) } } })
const cupsMenu = createMenu([cupCard('sunny', 'picnic-mark'), cupCard('sunset', 'lantern-mark'), cupCard('surprise', 'timber-air'), cupCard('chaos', 'chaos'), { id: 'mine', label: CUPS.mine.name, card: { name: CUPS.mine.name, get picture() { return pictureOf(save.data.mine[0]) }, get line() { return cupLine('mine') } } }, { id: 'back', label: 'Back' }], { style: 'console' })
const trackCard = (id) => {
  const map = MAPS.find((q) => q.id === id)
  return { id, label: map.name, card: { name: map.name, get line() { const t = save.data.best[raceKey(id, ownRace(id))]; return t ? `Best: ${t.toFixed(2)}` : STORMS[map.storm].name }, picture: `${id}-mark` } }
}
const cupName = () => (cup.id === 'mine' && !cup.shared ? 'your own cup' : `the ${cup.name}`)
/** The races of a cup, made when it is opened: all three for points, or one on its own. */
let racesMenu = null
let opened = 'sunny'
function openRaces(id) {
  opened = id
  racesMenu = createMenu([{ id: 'cup', label: 'Race the cup', main: true }, ...CUPS[id].maps.map(trackCard), { id: 'back', label: 'Back' }], { style: 'console' })
  racesMenu.place({ look: look.cards((on) => ({ title: CUPS[id].name, foot: on.id === 'back' ? '' : on.main ? 'All three in a row, for points.' : noteOf(on.id) })) })
  state.screen = 'races'
}
const noteOf = (id) => MOMENTS[id].note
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
const luckItem = { id: 'luck', label: 'Surprise me' }, backItem = { id: 'back', label: 'Back' }
const makeRaceMenu = () => createMenu([mapItem, hourItem, skyItem, levelItem, { id: 'start', label: 'Start race' }, luckItem, backItem], { style: 'console' })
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
  openMap()
}
/** What the screen before a race says: where, which race of the cup, and the weather. */
function aboutRace() {
  const id = coming(), map = MAPS.find((q) => q.id === id), here = id && id === trackId && (!laying || laying.placed)
  return { name: id ? TRACKS[id].name : 'Somewhere new', picture: map ? `${id}-air` : null, ground: '#4b7a45', line: `Race ${cup.race + 1} of ${CUP_RACES}`, storm: strength(), ...(here ? { road: S, ways: course().ways.map((w) => w.pts) } : {}) }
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
/** What there is to set in a race: how you steer and how many you race. A race of the player's own has its sky chosen already, so nothing to turn off. */
const gunsItem = { id: 'guns', label: 'Right stick', get disabled() { return state.screen === 'paused' && Boolean(cup?.battle) }, type: 'choice', value: save.data.guns, options: [{ value: true, label: 'Guns' }, { value: false, label: 'Nothing' }], secondary: true, onChange: setGuns }
const stormsItem = { id: 'storms', label: 'Storms in cups', get disabled() { return state.screen === 'paused' && (alone() || Boolean(cup?.skies)) }, type: 'choice', value: save.data.storms, options: [{ value: true, label: 'On' }, { value: false, label: 'Off' }], secondary: true, onChange: setStorms }
const rivalsItem = { id: 'rivals', label: 'Rivals', type: 'choice', value: save.data.rivals, options: [0, 1, 2, 3].map((value) => ({ value, label: value ? String(value) : 'None' })), secondary: true, onChange: setRivalCount }
const levelItem = { id: 'level', label: 'Difficulty', type: 'choice', value: save.data.level, options: Object.entries(LEVELS).map(([value, { name }]) => ({ value, label: name })), secondary: true, onChange: setLevel }
const raceSetupMenu = createMenu([levelItem, styleItem, gunsItem, stormsItem, rivalsItem, { id: 'back', label: 'Back', secondary: true }], { style: 'console' })
const changeItem = { id: 'change', label: 'Change race' }
const overMenu = createMenu(
  [
    // What it says depends on the race: see raceTurn().
    { id: 'again', label: 'Race again' },
    { id: 'title', label: 'Quit to title', secondary: true }
  ],
  { style: 'console' }
)
menuItems.push(levelItem, styleItem, gunsItem, stormsItem, rivalsItem)
layAhead()

// Where each menu sits and how it looks: see menus.js.
const middle = (at) => (n) => fit.safe.top + at + Math.max(0, (fit.h - 800) / 3)
titleMenu.place({ look: look.home(() => (input.mode === 'touch' ? 'Needs a controller or a keyboard' : '')) })
cupsMenu.place({ look: look.cards((on) => ({ title: 'Choose your cup', foot: on.id === 'back' ? '' : CUPS[on.id].note })) })
mapMenu.place({ look: look.map(aboutRace) })
pauseMenu.place({ look: look.rows({ from: middle(196), foot: 40, wide: 480 }) })
raceSetupMenu.place({ look: look.rows({ x: 122, from: middle(196), foot: 130, wide: 760 }) })
const ownMenus = { race: makeRaceMenu(), cup: makeCupMenu(), battle: makeBattleMenu() }
const singleMenu = () => ownMenus[state.own]
for (const m of Object.values(ownMenus)) m.place({ look: look.live(aboutSingle) })
overMenu.place({ look: look.rows({ x: 30, from: (n) => fit.h - fit.safe.bottom - 40 - n * (n > 2 ? 66 : 86), foot: 40, wide: 440 }) })

/**
 * How you race, first in Settings. These live in the game's own save, so the screen is made afresh each time it is
 * opened, with what they are now.
 */
const driving = () => [
  [levelItem, 'Easy waits for you. Hard races to win, walls hurt and a wreck costs you places. Brutal goes for the leader.'],
  [styleItem, 'Point and go: the left stick steers and sets the speed. In the other two there is a trigger for it.'],
  [gunsItem, 'Guns, or just driving. A battle always has guns.'],
  [stormsItem, 'One storm for a whole cup, worse every race. Off is dry all the way.'],
  [rivalsItem, 'Computer drivers to race against. A battle always has some.']
].map(([it, description]) => ({ id: it.id, label: it.label, type: 'choice', value: it.value, options: it.options, onChange: it.onChange, section: 'Driving', description }))
const makeSettings = () => {
  for (const { id, value } of driving()) settings.data[id] = value
  return createSettingsScreen({
    settings, audio, input, style: 'console', name: 'Loose Cannons',
    extra: [
      ...driving(),
      { id: 'rumble', label: 'Rumble', type: 'toggle', value: true, section: 'Controller', description: 'A light buzz for walls, boosts and hits.' },
      { id: 'motor', label: 'Engine and tyre sounds', type: 'toggle', value: true, section: 'Sound', description: 'Your own engine and tyres. Turn it off to hear only the race around you.' }
    ]
  })
}
showSetup()
let settingsScreen = makeSettings()

// --- Screens ---
const pauseButton = () => ({ x: fit.w - fit.safe.right - 88, y: fit.safe.top + 24, w: 56, h: 56 })
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

function restart() {
  const { hour, weather, event } = skyAt()
  world = newWorld({ rivals: rivals(), round: cup?.race ?? 2, guns: withGuns(), storm: weather ?? false, event, stage: cup && !cup.battle ? cup.race : null, hour, level: save.data.level, seed: 1 + Math.floor(Math.random() * 1e9) })
  fresh(world)
}
/** Another world in hand, from its start. */
function fresh(next) {
  world = next
  sim = mine().s
  raceSlot = mine().slot
  view.reset(sim)
  acc = 0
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
  if (cup?.battle) {
    return say('Get the crown, or wreck whoever has it', 6)
  }
  say(cup?.race ? `Race ${cup.race + 1} of ${CUP_RACES}: ${trackName()}` : raceLine(save.data.style, save.data.guns), 6)
}
/** On from a result: the next race of the cup, a new cup, or the same race again. */
function goOn() {
  if (!cup || cup.battle) return drive()
  if (++cup.race >= CUP_RACES) startCup()
  layAhead(placeTrack)
  openMap()
}
/** What race i of the cup in hand brings: { kind, name }, kind being null in the dry. */
const brings = (i = cup.race) => {
  if (cup.skies) return { kind: cup.skies[i].sky === 'dry' ? null : cup.skies[i].sky, name: skyName(cup.skies[i]) }
  const [kind, name] = cup.event ? [cup.event, EVENTS[cup.event].name] : cup.shared || save.data.storms ? [cup.weather, STORMS[cup.weather].name] : [null, 'Dry all the way']
  return { kind, name: cup.hour === 'night' ? `${name} at night` : name }
}
/** How strong it is in race i. */
const MUCH = ['gentle', 'stronger', 'at its worst']
const strength = (i = cup.race) => (brings(i).kind ? `${brings(i).name}, ${MUCH[i]}` : brings(i).name)
/** The three races of the cup in hand, `next` being the one to come: what each is, or how it went. */
const cupRaces = (next = cup.race) => Array.from({ length: rounds() }, (_, i) => {
  if (i === CUP_RACES) return { name: BOSSES[cup.finale].name, picture: BOSSES[cup.finale].picture, now: i === next, done: false, line: 'Boss finale' }
  const id = cup.maps?.[i], map = MAPS.find((q) => q.id === id), done = i < next
  return { name: map ? map.name : done ? 'Track raced' : i === cup.race && coming() ? trackName() : 'Somewhere new', picture: map ? `${id}-mark` : null, now: i === next, done, line: done ? `You came ${ordinal(cup.came[i])}` : cup.skies ? brings(i).name : brings().kind ? ['Gentle', 'Stronger', 'At its worst'][i] : 'Dry' }
})
/** Back to where the cup in hand was chosen. */
function beforeCup() {
  if (cup.skies) Object.assign(state, { own: 'cup', race: 0, screen: 'single' }), showSingle()
  else if (cup.maps) openRaces(cup.id)
  else state.screen = 'cups'
}
function openMap() {
  mapMenu.items[1].label = cup?.race ? 'Quit cup' : 'Back'
  mapMenu.select('start')
  state.screen = 'map'
}
function pause() {
  // Nobody starts a race again for everyone.
  for (const id of ['restart', 'setup']) pauseMenu.items.find((it) => it.id === id).disabled = Boolean(world.shared)
  pauseMenu.items.find((it) => it.id === 'title').label = world.shared ? 'Leave' : 'Quit to title'
  pauseMenu.items.find((it) => it.id === 'restart').label = world.crown ? 'Start again' : 'Back to start line'
  pauseMenu.select('resume')
  state.setup = false
  state.screen = 'paused'
  save.save()
}
function toTitle(focus = 'challenge') {
  state.challenge = false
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
// --- With other people ---
const net = createLine((maxPlayers) => createNet({ minPlayers: 2, maxPlayers }), 4)
/** The kit's check plays two copies against each other: it presses the title's first button, and nothing after that. */
const CHECKED = Boolean(window.__kitNetTest)
if (CHECKED) titleMenu.select('online')
/** In a room: see meet.js. Its races take the place of `world` while they last. */
const meeting = createMeeting(net, {
  begun(next, game) {
    cup = sharedCup()
    sweep = { t: SWEEP, act: () => meeting.built(), wait: 0, hold: 2 }
    state.challenge = Boolean(game.boss)
    if (game.boss) {
      challenge.join(team(game))
      laying = { placed: true, steps: view.prepare() }
      sweep.act = () => {
        challenge.ready()
        meeting.built()
      }
      return
    }
    fresh(next)
    state.screen = 'playing'
    layAhead()
    if (cup) say(`Race ${cup.race + 1} of ${rounds()}: ${trackName()}`, 6)
    else if (game.map === null) say(trackName(), 4)
  }
})
/** The cup the room is in the middle of, as this player has it, or null. */
function sharedCup() {
  const q = meeting.cup
  return q && { ...(SET_CUPS[q.id] ?? { name: "Host's cup" }), ...q, came: q.came[meeting.seat], shared: true }
}
/** A boss challenge the room is in the middle of, as the challenge screen wants it: see join() in clawplay.js. */
const team = (game) => ({
  course: game.boss, draw: game.draw, seat: meeting.seat, cup: Boolean(meeting.cup),
  phase: () => meeting.phase, clock: () => meeting.boss?.t ?? 0, runs: () => meeting.boss?.runs ?? {}, table: () => meeting.table, points: () => meeting.cup?.table ?? null,
  people: () => net.players.map((id) => meeting.seats[id]).filter((car) => car !== undefined),
  again() {
    toTitle('online')
    state.screen = 'lobby'
  },
  leave: () => leaveRoom()
})
/** Whether the race in hand is one with other people. */
const together = () => Boolean(meeting.race) && meeting.world === world
const rooms = createRooms({ net, meeting, input, look, ui, save, turn, here: () => state.screen === 'lobby', away: () => toTitle('online'), auto: CHECKED })
function openLobby() {
  state.screen = 'lobby'
  rooms.open()
}
/** Out of a race with others, which may still be going on, to where rooms are found. */
function apart() {
  if (state.challenge && challenge.shared) {
    toTitle('online')
    state.screen = 'lobby'
    return
  }
  if (!world.shared || !(['playing', 'paused', 'gameover'].includes(state.screen) || (state.screen === 'settings' && state.from === 'paused'))) return
  toTitle('online')
  state.screen = 'lobby'
}
net.on('end', apart)
net.on('disconnect', apart)
function raceInput(style, blocked) {
  const axes = state.screen !== 'playing' ? noIn() : input.mode === 'gamepad' ? readPad(style) : readKeys(style, mouseAim(), blocked)
  return { ...axes, slot: raceSlot }
}
const press = () => packInput(raceInput(save.data.style, inside(input.pointer, pauseButton())), save.data.style)
function leaveRoom() {
  rooms.leave()
  apart()
}
/** Every frame in a room, whatever is on the screen: nobody's pause stops the others. */
function goTogether(dt) {
  net.update()
  if (!net.room) return
  meeting.update(dt, press, challenge.report)
  if (!together()) return
  acc = 0
  for (const e of meeting.happened()) if (state.screen === 'playing' || e[0] === 'finish') playerEvent(e)
}
function sweepTo(act) {
  sweep ??= { t: 0, act, wait: 0, hold: 2 }
}
const SWEEP = 0.24
function openSettings(from) {
  state.from = from
  showSetup()
  settingsScreen = makeSettings()
  state.screen = 'settings'
}
input.onPause(() => {
  if (state.challenge) return challenge.pause()
  if (state.screen === 'playing') pause()
})

// Keys the runtime has no button for. Changing the steering with Y is for controllers, in play().
addEventListener('keydown', (e) => {
  if (state.challenge) {
    if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey) challenge.retry()
    return
  }
  if (e.code === 'KeyR' && world.shared) return
  if (e.code === 'KeyR' && state.screen === 'gameover' && !sweep) return goOn()
  if (state.screen !== 'playing' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
  if (i >= 0) {
    setStyle(Object.keys(STYLES)[i])
    say(`${STYLES[save.data.style]}: ${controlLine(save.data.style, withGuns())}`, 4)
  }
  if (e.code === 'KeyR') restart()
})

const mouseAim = () => {
  const [x, y] = view.toTrack(input.pointer.x, input.pointer.y)
  return [x - sim.x, y - sim.y]
}
/** Run the fixed steps this frame owes. */
function advance(dt, I, style) {
  acc += dt
  let n = 0
  while (acc >= DT && n++ < 14) {
    stepWorld(world, I, style)
    acc -= DT
  }
  if (n > 14) acc = 0
}

function play(dt) {
  const onButton = inside(input.pointer, pauseButton())
  if (input.pointer.pressed && onButton) input.requestMenu()
  if (input.pressed('menu')) return pause()
  const pads = input.pads.filter((p) => p.connected)
  if (pads.some((p) => p.pressed('y'))) cycleStyle()
  if (world.weapons && !mine().time) {
    const count = unlocked(world, mine())
    const delta = input.mode === 'gamepad' ? Number(pads.some((p) => p.pressed('x'))) : Number(input.pressed('rb')) - Number(input.pressed('lb'))
    raceSlot = (raceSlot + count + delta) % count
  }
  // On letting go, so holding View with Start for the launcher's menu doesn't end the lap.
  if (pads.some((p) => p.released('select')) && !together()) restart()
  flashT -= dt
  const style = save.data.style
  if (!together()) advance(dt, raceInput(style, onButton), style)
  // Taken off the list first: one that went wrong would otherwise come back every frame, and stop the game for good.
  for (const e of world.ev.splice(0)) playerEvent(e)
  raceTurn(dt)
}
/** What the first button of a shared result says: the next race of a cup is the leader's to start, and who that is can change. */
function showNext() {
  const wait = cup && !result.last && !net.isLeader
  Object.assign(overMenu.items.find((it) => it.id === 'again'), { label: !cup || result.last ? 'Back to the room' : wait ? `${COLOURS[meeting.seats[net.leaderId]] ?? 'Host'} starts the next` : cup.race + 1 === CUP_RACES ? `Face ${BOSSES[cup.finale].name}` : 'Next race', disabled: false, quiet: Boolean(wait) })
}
/** In a race with others: once whoever decides says it is over, what the result shows. */
function overTogether(dt) {
  if (meeting.phase !== 'over' || (overT += dt) < 1.8) return
  const me = mine(), table = meeting.table, place = table.findIndex(([id]) => id === world.me) + 1
  result = { place, time: me.time, lap: me.best, table: world.crown ? table : table.map(([id, time]) => [id, time ? time.toFixed(2) : '–']) }
  if (cup) {
    // As it is with this race's points in it.
    cup = sharedCup()
    Object.assign(result, { table: cup.table, last: cup.race === rounds() - 1, cupPlace: cup.table.findIndex(([id]) => id === world.me) + 1 })
  }
  showNext()
  const i = overMenu.items.indexOf(changeItem)
  if (i >= 0) overMenu.items.splice(i, 1)
  overMenu.items.find((it) => it.id === 'title').label = 'Leave'
  overMenu.select('again')
  state.screen = 'gameover'
}
/** Once a frame in a race: feel each stage of the drift, and show the result a moment after the line. */
function raceTurn(dt) {
  const me = mine(), stage = sim.drift ? KART.feel.stages.filter((q) => sim.charge >= q).length : 0
  if (stage > stageNow) {
    sounds.event(['stage', stage])
    buzz(0.05, 0.12 + stage * 0.1, 50)
  }
  stageNow = stage
  const first = world.crown && !nearly && world.cars.find((c) => c.points >= BATTLE.last)
  if (first) {
    nearly = true
    sounds.event(['twist'])
    say(`${first === me ? 'You need' : `${nameOf(first.id)} needs`} ${BATTLE.win - BATTLE.last} more`, 3)
  }
  if (world.shared) return overTogether(dt)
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
    result.last = cup.race === CUP_RACES - 1
    result.cupPlace = result.table.findIndex(([id]) => id === world.me) + 1
    if (result.last && world.cars.length > 1) save.data.placed[cup.id] = Math.min(save.data.placed[cup.id] ?? 9, result.cupPlace)
    if (result.last) save.save()
    if (result.last && result.cupPlace === 1 && world.cars.length > 1) {
      save.data.won[cup.id] = (save.data.won[cup.id] ?? 0) + 1
      save.save()
      sounds.event(['finish'])
    }
  }
  overMenu.items.find((it) => it.id === 'title').label = 'Quit to title'
  Object.assign(overMenu.items.find((it) => it.id === 'again'), { disabled: false, quiet: false })
  overMenu.items.find((it) => it.id === 'again').label = !cup ? 'Race again' : cup.battle ? 'Battle again' : result.last ? 'Cup again' : 'Next race'
  changeItem.label = cup ? 'Change battle' : 'Change race'
  // After a single race or a battle, back to choosing is one press away.
  const i = overMenu.items.indexOf(changeItem)
  if (i >= 0) overMenu.items.splice(i, 1)
  if (alone() || cup?.battle) overMenu.items.splice(1, 0, changeItem)
  overMenu.select('again')
  state.screen = 'gameover'
}
/** A car by its colour, or You. */
const nameOf = (id) => (id === world.me ? 'You' : COLOURS[id])
const ordinal = (n) => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`
function finishRace(place) {
  if (world.shared) {
    say(`Finished ${ordinal(place)}`, 3)
    return buzz(0.5, 0.5, 260)
  }
  const me = mine(), key = bestKey(), old = save.data.best[key], best = !cup && (!old || me.time < old)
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
  const me = mine(), [kind, a, b, c] = e
  if (kind === 'wanted') {
    if (a === me) {
      sounds.event(e)
      say((c === 3 ? 'Ambush' : FLEET[b].name) + ' · Shoot or dodge', 1.5)
    }
    return
  }
  if (kind === 'takedown' && c === me) {
    say(FLEET[e[4]].name + ' down! Boost', 1.1)
    buzz(.25, .4, 110)
  }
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
    if (kind === 'lap' && world.t - twistAt >= 1.5) say(`Lap ${a.toFixed(2)} s`, 2)
    if (kind === 'wall') buzz(clamp(a / 700, 0.15, 0.6), 0.2, 110)
    return
  }
  if (kind === 'credit') {
    if (a !== me) return
    got = { badge: BADGES[b], t: world.t }
    return sounds.event(e)
  }
  if (kind === 'crown') {
    say(a === me ? (b ? `You took the crown from ${nameOf(b.id)}` : 'You have the crown. Run!') : b === me ? `${nameOf(a.id)} took your crown` : `${nameOf(a.id)} has the crown`, 2.2)
    if (a === me) buzz(0.3, 0.6, 260)
  }
  if (kind === 'home') say('The crown is back where it began', 2.2)
  if (kind === 'sunk' && a === me) {
    say('Into the river', 1.6)
    buzz(0.6, 0.4, 260)
  }
  // The rest shows wherever it happens; its sound fades with distance.
  view.event(e)
  const who = typeof a === 'object' ? a : null
  if (['loaded', 'empty'].includes(kind) && who !== me) return
  const [x, y] = who ? [who.s.x, who.s.y] : kind === 'bump' ? [b, c] : [a, b]
  const far = who === me ? 0 : away(x, y)
  sounds.event(e, far)
  if (kind === 'out' && far < 0.35) music.duck()
  if (kind === 'bump' && e.slice(4).includes(me)) {
    view.shake(Math.min(0.3, a / 1500))
    buzz(0.25, 0.2, 80)
  }
  if (kind === 'dent' && c === me) say(e[4] === 1 ? 'Gate: 1 more hit' : `Gate: ${e[4]} more hits`, 1.2)
  if (kind === 'trap') say('Shortcut open')
  if (kind === 'slip' && who === me) {
    say('Oil', 1)
    buzz(0.15, 0.5, 260)
  }
  if (kind === 'shot' && who === me) buzz(0.12, 0.25, 45)
  if (kind === 'out' && b === me && who !== me) say(`${nameOf(who.id)} wrecked`, 1.6)
  if (who !== me) return
  if (kind === 'hurt') {
    // Hits are many and small: a tap, not a jolt.
    view.shake(0.14)
    buzz(0.15, 0.25, 60)
  }
  if (kind === 'out') {
    view.shake(0.8)
    buzz(0.7, 0.6, 320)
    say('Wrecked')
  }
}

/** The title's first moment takes no stick: one already leaning as the game opens would move off Boss Challenge.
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
  if (net.status !== 'idle') goTogether(dt)
  if (sweep) {
    sweep.t += dt
    if (sweep.act && sweep.t >= SWEEP) {
      sweep.t = SWEEP
      sweep.wait += dt
      if (laying) return keepLaying(false, 24, 3)
      sweep.act()
      sweep.act = null
    } else if (!sweep.act && (sweep.hold-- > 0 || (view.settling() && sweep.hold > -60))) {
      // Counted too, or a slow machine with its road already built would show nothing but red.
      sweep.t = SWEEP
      sweep.wait += dt
    }
    if (sweep.t >= SWEEP * 2) sweep = null
    if (sweep?.act) {
      // Not a moment lost on the way there.
      if (laying) keepLaying()
      return
    }
  }
  if (laying && state.screen !== 'playing' && state.screen !== 'paused') keepLaying()
  if (state.challenge) return challenge.update(dt)
  switch (state.screen) {
    case 'title': {
      const choice = turn(titleMenu, dt, still(dt) ? calmInput : input)
      if (choice === 'online') openLobby()
      else if (choice === 'play') sweepTo(drive)
      if (choice === 'cups') state.screen = 'cups'
      if (choice === 'single') openSingle()
      if (choice === 'battle') openSingle('battle')
      if (choice === 'challenge') enterChallenge('pick')
      if (choice === 'settings') openSettings('title')
      return
    }
    case 'lobby':
      rooms.update(dt)
      return
    case 'cups': {
      const choice = turn(cupsMenu, dt)
      if (choice === 'back') state.screen = 'title'
      else if (choice === 'mine') openSingle('cup')
      else if (CUPS[choice]?.maps === null) {
        pickTrack(choice)
        openMap()
      } else if (choice) openRaces(choice)
      return
    }
    case 'single':
      choosingRace(dt)
      return
    case 'races': {
      const choice = turn(racesMenu, dt)
      if (choice === 'back') state.screen = 'cups'
      else if (MAPS.some((q) => q.id === choice)) {
        // A map of a cup on its own: as it comes, with everything still to change.
        save.data.single = ownRace(choice)
        openSingle()
      } else if (choice) {
        pickTrack(opened)
        openMap()
      }
      return
    }
    case 'map': {
      const choice = turn(mapMenu, dt)
      if (choice === 'start') sweepTo(drive)
      if (choice === 'back') {
        if (cup?.race) toTitle()
        else beforeCup()
      }
      return
    }
    case 'settings': {
      const choice = settingsScreen.update(input, dt)
      if (choice === 'back') state.screen = state.from
      return
    }
    case 'gameover': {
      // The others drive on behind the result.
      if (!world.shared) advance(dt, noIn(), 'go')
      world.ev.length = 0
      if (world.shared) showNext()
      const choice = turn(overMenu, dt)
      if (world.shared) {
        if (choice === 'again' && (!cup || result.last)) state.screen = 'lobby'
        else if (choice === 'again' && net.isLeader) meeting.say('next')
        if (choice === 'title') leaveRoom()
        return
      }
      if (choice === 'again') cup && !cup.battle ? goOn() : sweepTo(goOn)
      if (choice === 'change') openSingle(cup ? 'battle' : 'race')
      if (choice === 'title' || choice === 'back') toTitle()
      return
    }
    case 'paused': {
      if (state.setup) {
        if (turn(raceSetupMenu, dt) === 'back') state.setup = false
        return
      }
      const choice = turn(pauseMenu, dt)
      if (choice === 'resume' || choice === 'back') state.screen = 'playing'
      if (choice === 'restart') {
        restart()
        state.screen = 'playing'
      }
      if (choice === 'setup') {
        raceSetupMenu.select('style')
        state.setup = true
      }
      if (choice === 'settings') openSettings('paused')
      if (choice === 'title') world.shared ? leaveRoom() : toTitle()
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

/** A race's corners: place, lap and time; the lights in the middle. The gun and your health show at the car. */
function drawHud() {
  const s = fit.safe, R = world.race, me = mine(), all = world.cars.length, y = s.top + 32
  if (world.guns) {
    // First, so that the corners stay on top.
    const at = view.carAt(world.me)
    drawRing(ctx, me, at)
    if (!me.time) drawHealth(ctx, me, at)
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
  if (world.hunt?.target === me.id && !me.time) {
    const rank = world.hunt.rank, left = s.left + 32
    const end = plate('MOST WANTED', left, low + 10, { size: 18 })
    // Four cut-out stars, legible even if the font has no star glyph.
    ctx.save()
    ctx.translate(end + 14, low + 19 + ui.px(18) / 2)
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      for (let j = 0; j < 10; j++) {
        const a = Math.PI * (.2 * j - .5), r = j % 2 ? 5 : 11
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.closePath()
      ctx.lineWidth = 4
      ctx.strokeStyle = PLATE
      ctx.stroke()
      ctx.fillStyle = i < rank ? '#ffb31a' : '#837a9a'
      ctx.fill()
      ctx.translate(25, 0)
    }
    ctx.restore()
  }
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
  if (world.weapons && !me.time) drawWeapons(s, me)
  ui.pauseButton(ctx, pauseButton())
}
// The order stays visible so a driver can plan ahead without stopping to pick.
function drawWeapons(safe, car) {
  const count = unlocked(world, car), slot = raceSlot < count ? raceSlot : car.slot
  const gun = world.weapons[slot], fresh = world.weapons[count - 1]
  const key = input.mode === 'gamepad' ? input.label('x') : 'Q / E'
  const w = Math.min(458, fit.w * .42), h = ui.px(22) + 16
  const x = fit.w - safe.right - w - 40, y = fit.h - safe.bottom - h * 2 - 32
  look.slab(ctx, x, y, w, h * 2, PLATE)
  look.write(ctx, gun.role, x + 26, y + h / 2, { size: 21, colour: gun.tint, max: w * .5 })
  look.write(ctx, key + '  Switch', x + w - 8, y + h / 2, { size: 19, align: 'right', max: w * .4 })
  const width = w / world.weapons.length
  world.weapons.forEach((g, i) => {
    if (slot === i) look.slab(ctx, x + i * width, y + h, width, h, gun.tint)
    look.write(ctx, i < count ? g.label : 'Lap ' + i, x + (i + .5) * width + 4, y + h * 1.5, {
      size: 21, align: 'center', max: width - 12, colour: slot === i ? '#171328' : i < count ? '#fff' : '#ada7c4'
    })
  })
  const age = car.s.laps ? car.s.lap : world.race.t
  if (age < 3 && car.s.laps + 2 === count) {
    const slide = settings.data.reducedShake ? 0 : Math.max(0, .22 - age) * 100
    look.slab(ctx, x + 10 + slide, y - h - 5, w, h, fresh.tint)
    look.write(ctx, fresh.label + ' unlocked  •  ' + fresh.role, x + 22 + w / 2 + slide, y - h / 2 - 5, {
      size: 22, align: 'center', colour: '#171328', max: w - 28
    })
  }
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
    look.write(ctx, nameOf(i), x + 12, y + (h - 14) / 2 + 2, { size: 24, max: w - 24 - ui.px(26) * 1.5 })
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
  if (q.by === mine()) return
  const c = view.carAt(world.me), to = view.towards(at.x, at.y)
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
    for (const [r, c] of [[id !== world.me ? 6.5 : 8.5, '#ffffff'], [id !== world.me ? 4.8 : 6.5, PAINT[id][0]]]) {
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

const SETUP_NOTES = {
  style: () => controlLine(save.data.style, save.data.guns),
  guns: () => (gunsItem.disabled ? 'A battle always has guns.' : save.data.guns ? 'Start with Twin and one extra gun. Unlock another each lap. All guns share one clip.' : 'No guns or shortcuts: just drive.'),
  storms: () => (stormsItem.disabled ? 'You chose the sky for this race yourself.' : save.data.storms ? 'One storm for a whole cup, worse every race.' : 'Dry all the way.'),
  level: () => `${LEVELS[save.data.level].line}${state.screen === 'paused' ? ' From the next race.' : ''}`,
  rivals: () => (save.data.rivals ? 'Computer drivers to race against.' : cup?.battle ? 'A battle needs rivals, so it has three.' : 'Just you and the clock.')
}
function drawRaceSetup() {
  look.side(ctx, 'Car setup')
  raceSetupMenu.draw(ctx, { ui })
  const note = SETUP_NOTES[raceSetupMenu.selected?.id]?.()
  if (note) look.lines(ctx, note, fit.safe.left + 40, fit.h - fit.safe.bottom - 100, fit.w * 0.7, { size: 26, colour: '#e9e4f7', tall: 84 })
}

/** The result: how you came, big; the times; the cup's points down the right. */
function drawResult() {
  const { place, time, lap, old, best } = result, me = mine(), battle = Boolean(world.crown), points = (c) => Math.floor(c.points), first = standings(world)[0], many = world.cars.length > 1, x = fit.safe.left + 134, right = fit.w - fit.safe.right
  look.side(ctx, cup && !battle ? (result.last ? cup.name : `Race ${cup.race + 1} of ${rounds()}`) : trackName(), { size: 60, back: 0.86 })
  const main = result.last ? ordinal(result.cupPlace) : many ? ordinal(place) : time.toFixed(2), won = (result.last ? result.cupPlace : place) === 1 && many
  look.write(ctx, main.toUpperCase(), x - 22, fit.safe.top + 254, { face: 'Race Black', size: 190, fixed: true, colour: won ? '#ffcf33' : '#fff', max: 560 })
  const badge = battle && place === 1 ? 'You won' : result.last && result.cupPlace === 1 && many ? 'Cup won' : best ? 'Best time' : ''
  const words = !battle && world.shared && !time ? 'You ran out of time.' : result.last ? `You came ${ordinal(place)} in the last race.` : battle ? (place > 1 ? `${points(first) - points(me)} points behind ${nameOf(first.id)}.` : `First to ${BATTLE.win} points.`) : place > 1 ? `${(time - first.time).toFixed(2)} s behind the winner.` : best && old ? `${(old - time).toFixed(2)} s quicker than before.` : ''
  let y = fit.safe.top + 356
  if (badge) {
    look.slab(ctx, x - 42, y, 230, 54, '#f03d2e')
    look.write(ctx, badge, x - 10, y + 29, { size: 28, max: 180 })
    y += 60
  }
  if (words) y = look.lines(ctx, words, x - 56, y, 560, { size: 27, colour: '#e9e4f7', tall: 40 }) + 6
  const facts = battle ? [['Longest hold', `${me.kept.toFixed(0)} s`], ['Wrecks', String(me.wrecked)]] : [['Time', secs(time)], ['Best lap', secs(lap)], ...(!cup && !world.shared ? [['Best time', secs(save.data.best[bestKey()])]] : [])]
  facts.forEach(([label, value], i) => {
    const at = x - 64 + i * 190
    // Larger text only grows these as far as there is room above the buttons.
    const grow = Math.min(1.15, settings.data.textScale)
    look.write(ctx, label, at, y + 18, { face: 'Race Text', size: 24 * grow, fixed: true, colour: '#cfc6ea', max: 176 })
    look.write(ctx, value, at - 6, y + 20 + 36 * grow, { size: 36 * grow, fixed: true, max: 176 })
  })
  if (result.table) look.board(ctx, battle ? 'Points' : world.shared && !cup ? 'Times' : result.last ? 'Final points' : 'Cup points', result.table.map(([id, points]) => ({ name: nameOf(id), paint: PAINT[id][0], value: String(points), own: id === world.me })))
  // What the rest of the cup has in store.
  if (cup && !battle && !result.last) look.races(ctx, cupRaces(cup.race + 1), fit.safe.left + 500, fit.h - fit.safe.bottom - 120, fit.w - fit.safe.left - fit.safe.right - 540, 80)
  overMenu.draw(ctx, { ui })
}
/** In a race with others, when it stands still or goes on without you: why. */
function drawLine() {
  const text = net.status === 'reconnecting' ? 'Reconnecting…' : !net.hostedByServer && net.away.includes(net.hostId) ? `Waiting for ${COLOURS[meeting.seats[net.hostId]]}…` : ''
  if (text) plate(text, fit.w / 2, fit.h - fit.safe.bottom - 70, { align: 'center' })
}
function drawPause() {
  look.side(ctx, 'Paused', { back: 0.8 })
  pauseMenu.draw(ctx, { ui })
  const w = 470, x = fit.w - fit.safe.right - w - 110, y = fit.safe.top + 210
  const facts = world.crown ? [['Points', String(Math.floor(mine().points))]] : [['Last lap', secs(sim.last)], cup ? ['Points', String(cup.points[world.me])] : ['Best', world.shared ? secs(mine().best) : secs(save.data.best[bestKey()])]]
  look.slab(ctx, x + 62, y, w - 20, 74, '#f03d2e')
  look.write(ctx, trackName(), x + 104, y + 39, { size: 34, max: w - 90 })
  look.lines(ctx, world.crown ? `First to ${BATTLE.win} points` : cup ? `Race ${cup.race + 1} of ${rounds()} in ${cupName()}` : `${world.race.laps} laps`, x + 70, y + 88, w - 60, { size: 25, tall: 76 })
  facts.forEach(([label, value], i) => {
    look.write(ctx, label, x + 46 - i * 20, y + 210 + i * 92, { face: 'Race Text', size: 26, colour: '#e9e4f7', max: 190 })
    look.write(ctx, value, x + w - 10 - i * 20, y + 210 + i * 92, { face: 'Race Black', size: 46, align: 'right', max: 230 })
  })
}

function draw(dt) {
  const al = clamp(acc / DT, 0, 1), all = { x: 0, y: 0, w: fit.w, h: fit.h }
  ctx.clearRect(0, 0, fit.w, fit.h)
  /** The race itself, under whatever goes over it. */
  const race = (t) => (together() ? meeting.shown(() => view.draw(fit.w, fit.h, all, sim, dt, meeting.part, drawOpts())) : view.draw(fit.w, fit.h, all, sim, t, al, drawOpts()))
  switch (state.challenge ? 'challenge' : state.screen) {
    case 'challenge':
      // Nothing to see of a course that isn't built, and drawing it would build it all at once.
      if (!(sweep?.act && laying)) challenge.draw(dt)
      break
    case 'title':
      titleMenu.draw(ctx, { ui })
      break
    case 'cups':
      cupsMenu.draw(ctx, { ui })
      break
    case 'lobby':
      rooms.draw(ctx)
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
      else drawRaceSetup()
      break
    default:
      race(dt)
      drawHud()
  }
  if ((together() || (state.challenge && challenge.shared)) && state.screen !== 'lobby') drawLine()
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
const challenge = createChallengeScreen({
  fit, ctx, view, input, look, ui, settings, quality, save, sounds, turn, buzz, pauseButton,
  onPage(page) {
    state.screen = { pick: 'lobby', drive: 'playing', pause: 'paused', choose: 'challenge', result: 'gameover' }[page]
  },
  leave: () => toTitle('challenge')
})
function enterChallenge(mode = 'run', course = 'palm') {
  laying = null
  state.challenge = true
  if (mode === 'pick') challenge.pick()
  else if (mode === 'menu') challenge.open(course)
  else challenge.start(mode, false, course)
}
const trial = new URLSearchParams(location.search).get('challenge')
if (['run', 'swarm', 'boss', 'menu'].includes(trial)) {
  enterChallenge(trial, new URLSearchParams(location.search).get('course') === 'pinewood' ? 'pinewood' : 'palm')
}
window.__game = { challenge, state, net, meeting, openLobby, view, save, settings, rooms, titleMenu, get pauseMenu() { return state.challenge ? challenge.menu : pauseMenu }, raceSetupMenu, overMenu, cupsMenu, mapMenu, get singleMenu() { return singleMenu() }, get settingsScreen() { return settingsScreen }, get racesMenu() { return racesMenu }, get laying() { return laying }, get sweep() { return sweep }, get cup() { return cup }, get pauseButton() { return pauseButton() }, get sim() { return state.challenge ? challenge.world.cars[0].s : sim }, get world() { return state.challenge ? challenge.world : world } }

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
    const trial = state.challenge && state.screen === 'playing' && challenge.world
    sounds.update(trial ? trial.cars[0].s : state.screen === 'playing' ? sim : null, settings.data.motor, (trial ? trial.cars[0] : mine()).air > 0)
    sounds.weather(!state.challenge && state.screen === 'playing' ? world.storm : null)
    if (state.challenge) music.play(tuneFor(trial ? 'playing' : challenge.page === 'pause' ? 'paused' : 'title', trial && trial.cleared === 1), challenge.world)
    else music.play(tuneFor(state.screen, world.crown ? nearly : sim.laps >= world.race.laps - 1), world)
    draw(dt)
    failing = 0
  } catch (e) {
    trouble(e)
  }
  if (upset.t > 0 && (upset.t -= dt) > 0) drawUpset()
  if (debug) drawDebug()
}
requestAnimationFrame(frame)
