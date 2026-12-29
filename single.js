// A race of your own making: any map, by day or night, under any sky. A single race is one of these, and your own cup is three.
// Each is { map, hour, sky }, sky being 'dry', a storm (storm.js) or an event (events.js). New maps, storms and events come in by themselves.
import { ARENAS, arenaOf } from './arenas.js'
import { EVENTS } from './events.js'
import { HOURS, STORMS } from './storm.js'
import { MAPS } from './tracks.js'

const TIPS = { dry: 'Nothing but the race', rain: 'Puddles and lightning', fog: 'Banks to hide in', snow: 'Follow the tracks', quake: 'The road breaks open', meteor: 'Watch for shadows', ufo: 'Keep out of the light' }
export const SKIES = [['dry', { name: 'Clear' }], ...Object.entries(STORMS), ...Object.entries(EVENTS)].map(([id, { name }]) => ({ id, name, tip: TIPS[id] ?? '' }))
export const RACES = 3
const has = (id) => SKIES.some((q) => q.id === id)

/** A map as it comes: its own storm, at its own hour. */
export const ownRace = (id) => (({ storm, hour = 'day' }) => ({ map: id, hour, sky: storm }))(MAPS.find((q) => q.id === id))
/** q, with anything that isn't there any more put right. */
export function mended(q, map = MAPS[0].id) {
  const own = ownRace(MAPS.some((m) => m.id === q?.map) ? q.map : map)
  return { map: own.map, hour: HOURS[q?.hour] ? q.hour : own.hour, sky: has(q?.sky) ? q.sky : own.sky }
}
/** Three races for a cup of your own: what was saved, or the first maps there are, each under another sky. */
export const mendedCup = (list) => Array.from({ length: RACES }, (_, i) => mended(Array.isArray(list) ? list[i] : null, MAPS[i % MAPS.length].id))

const pick = (list, dice) => list[Math.floor(dice() * list.length)]
/** A race by chance, never on a map in `not`, nor under a sky in `not`, as long as there are others. */
export function surprise(not = [], dice = Math.random) {
  const free = (all, key) => { const left = all.filter((id) => !not.some((q) => q[key] === id)); return left.length ? left : all }
  return { map: pick(free(MAPS.map((q) => q.id), 'map'), dice), hour: pick(Object.keys(HOURS), dice), sky: pick(free(SKIES.map((q) => q.id), 'sky'), dice) }
}
export function surpriseCup(not = [], dice = Math.random) {
  const out = []
  while (out.length < RACES) out.push(surprise([...out, ...not.slice(out.length, out.length + 1)], dice))
  return out
}

/** A battle is one game: { map, hour, sky } as for a race, map being an arena. */
const PLACES = ARENAS.map((q) => q.id)
export const mendedBattle = (q) => ({ map: PLACES.includes(q?.map) ? q.map : PLACES[0], hour: HOURS[q?.hour] ? q.hour : 'day', sky: has(q?.sky) ? q.sky : 'dry' })
export const surpriseBattle = (old, dice = Math.random) => ({ ...surprise([old], dice), map: pick(PLACES.filter((id) => id !== old?.map), dice) })

/**
 * What a whole cup has, race after race and stronger each time: one event for a cup of events, one storm for the others, of those its maps have; and day or night.
 * q: a cup of tracks.js.
 */
export function themeOf(q, dice = Math.random) {
  const maps = q.maps?.map((id) => MAPS.find((m) => m.id === id)), hour = dice() < 1 / 3 ? 'night' : 'day'
  if (q.events) return { event: pick(Object.keys(EVENTS), dice), weather: null, hour }
  // One of its maps lends the cup its weather and its hour.
  if (maps) return (({ storm, hour = 'day' }) => ({ event: null, weather: storm, hour }))(pick(maps, dice))
  return { event: null, weather: pick(Object.keys(STORMS), dice), hour }
}
/** What newWorld needs for it. */
export const weatherOf = ({ hour, sky }) => ({ hour, weather: STORMS[sky] ? sky : null, event: EVENTS[sky] ? sky : null })
/** The end of its best time's key. A map as it comes, and one in the dry, go by the names they had before there was a choice. */
export function timeKey({ map, hour, sky }) {
  const own = ownRace(map)
  if (hour === own.hour && (sky === own.sky || sky === 'dry')) return sky === 'dry' ? '' : ':storm'
  return `:${sky}:${hour}`
}
export const skyName = ({ hour, sky }) => `${SKIES.find((q) => q.id === sky).name}${sky === 'dry' ? ' skies' : ''}${hour === 'night' ? ' at night' : ''}`
/** Its picture, one of those test/take-pictures.cjs takes. */
export const pictureOf = ({ map, hour, sky }) => `sky/${map}-${hour}-${sky}`
/** Every picture there has to be, of the maps and of the arenas. */
const picturesOf = (list) => list.flatMap(({ id }) => Object.keys(HOURS).flatMap((hour) => SKIES.map((q) => pictureOf({ map: id, hour, sky: q.id }))))
export const allPictures = () => picturesOf(MAPS)
export const battlePictures = () => picturesOf(ARENAS)
/** The pictures one step away from this race, to have them ready. */
export function nextPictures(q) {
  const step = (all, now, by) => all[(all.indexOf(now) + by + all.length) % all.length], maps = arenaOf(q.map) ? PLACES : MAPS.map((m) => m.id), skies = SKIES.map((s) => s.id)
  return [{ ...q, hour: q.hour === 'day' ? 'night' : 'day' }, ...[1, -1].flatMap((by) => [{ ...q, map: step(maps, q.map, by) }, { ...q, sky: step(skies, q.sky, by) }])].map(pictureOf)
}
