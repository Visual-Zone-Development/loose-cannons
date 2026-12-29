// Races and battles with other people, for whoever decides: PushPlay's game server, which bundles this file and what it imports
// and runs it in Node, or the copy of the player who hosts where there is none. Nothing here may touch the page. `room` is
// shaped like the kit's net on a host: see PushPlay's apps/game-server/README.md.
//
// It runs the very same rules as a race alone (combat.js), and takes from the players only what they press, each press with the
// step it belongs to (online.js). Nobody's copy decides a hit, a place or a wreck.
//
// room.state:  setup  what is raced: { map, hour, sky, level, rivals } (choose())
//              game   { no, track, seed, … }: enough for every copy to make the same world; no counts the games in this room
//              seats  which car is whose: { id: car }
//              phase  'wait' until every copy has the road built, 'race', then 'over'
//              race   the world as it is now (wire.js); acts: what each car's driver does now, one after the other; early: how early each player's presses come in
//              table  how it ended: [[car, points or time]…]
import { newWorld, stepWorld, enter } from './combat.js'
import { ARENAS } from './arenas.js'
import { battler } from './battle.js'
import { goodTrack } from './maker.js'
import { LEVELS, racer, standings } from './race.js'
import { SKIES, weatherOf } from './single.js'
import { HOURS } from './storm.js'
import { MAPS, GOOD } from './tracks.js'
import { DT, setTrack } from './sim.js'
import { INPUT, packEvent, packInput, unpackInput, writeWorld } from './wire.js'

export const ONLINE = {
  seats: 4, tickRate: 60, steps: 2, // steps of the physics in one of the server's
  ready: 12, // seconds everyone waits for the slowest copy to build the road
  slow: 8, // seconds from the lights on in which nobody is taken for gone: a first picture can take a while
  gone: 0.6, // seconds without a word before the computer takes the wheel; it gives it back at the first
  after: 20, // seconds the others have once the first is in
  held: 90 // presses kept that belong to steps still to come
}
const PLACES = [...MAPS, ...ARENAS].map((q) => q.id)
/** What to race, from what a player's copy sent: anything missing or senseless becomes the default. */
export function choose(q) {
  const one = (v, list) => (list.includes(v) ? v : list[0]), rivals = Number(q?.rivals)
  return { map: q?.map === 'any' ? 'any' : one(q?.map, PLACES), hour: one(q?.hour, Object.keys(HOURS)), sky: one(q?.sky, SKIES.map((k) => k.id)), level: Object.hasOwn(LEVELS, String(q?.level)) ? q.level : 'hard', rivals: rivals >= 0 && rivals <= 3 ? Math.floor(rivals) : 3 }
}
/** The world every copy makes for a game. The track has to be on the list: a made-up one is its place in the list of good ones. */
export function worldOf(game) {
  setTrack(game.good >= 0 ? goodTrack(game.good) : game.map)
  return Object.assign(newWorld({ guns: true, people: game.people, rivals: game.rivals, storm: game.storm ?? false, event: game.event ?? null, hour: game.hour, level: game.level, seed: game.seed }), { shared: true })
}

const dice = () => 1 + Math.floor(Math.random() * 1e9)
/** Set the next game up: everyone in the room gets a car, and the computer drives the rest. */
function begin(room) {
  const { map, hour, sky, level, rivals } = (room.state.setup = choose(room.state.setup)), { weather, event } = weatherOf({ hour, sky }), people = Math.min(ONLINE.seats, room.players.length)
  const game = { no: (room.state.game?.no ?? 0) + 1, map: map === 'any' ? null : map, good: map === 'any' ? dice() % GOOD.length : -1, seed: dice(), hour, level, storm: weather, event, people, rivals: Math.min(rivals, ONLINE.seats - people) }
  // A battle, or a race, against nobody at all is none.
  if (people + game.rivals < 2) game.rivals = 1
  const w = worldOf(game), seats = {}
  room.players.slice(0, people).forEach((id, i) => (seats[id] = i))
  room.data = { w, tick: 0, wait: 0, ready: new Set(), players: Object.fromEntries(room.players.map((id) => [id, fresh()])) }
  Object.assign(room.state, { game, seats, phase: 'wait', race: {}, acts: '', early: {}, table: null })
  writeWorld(w, 0, room.state.race)
}
/** What is known of one player: presses for steps to come, the last one used, and when they were last heard. */
const fresh = () => ({ kept: new Map(), last: packInput({}), newest: -1, heard: 0, low: 99, since: 0 })

/** Take in what a player's copy says it does: { t: the last step it is for, q: that press and those before it }. */
function hear(p, input, tick) {
  const t = input?.t, q = input?.q
  if (!Number.isInteger(t) || typeof q !== 'string' || t <= p.newest || q.length > INPUT * 40) return
  const n = Math.floor(q.length / INPUT)
  for (let i = 0; i < n; i++) {
    const at = t - (n - 1 - i) * ONLINE.steps
    if (at > p.newest && at >= tick && at < tick + ONLINE.held * ONLINE.steps) p.kept.set(at, q.slice(i * INPUT, (i + 1) * INPUT))
  }
  p.newest = t
  p.heard = tick
}

export default {
  minPlayers: 2,
  maxPlayers: ONLINE.seats,
  tickRate: ONLINE.tickRate,

  create: (room) => (room.state.setup = choose(null)),
  start: begin,

  update(room, dt) {
    const { data, state } = room, { w } = data
    if (!w) return
    if (state.phase === 'wait') {
      data.wait += dt
      const here = room.players.filter((id) => !room.away?.includes(id))
      if (data.wait < ONLINE.ready && !here.every((id) => data.ready.has(id) || !(id in state.seats))) return
      state.phase = 'race'
    }
    enter(w)
    const { tick } = data, by = {}, acts = []
    for (const [id, car] of Object.entries(state.seats)) {
      const p = (data.players[id] ??= fresh())
      hear(p, room.inputs[id], tick)
      // How early they come, at the worst in the last half second: a copy runs that much further ahead or less (online.js).
      p.low = Math.min(p.low, p.newest - tick)
      if (++p.since >= 30) {
        state.early[id] = Math.max(-99, Math.min(99, p.low))
        Object.assign(p, { low: 99, since: 0 })
      }
      if (p.kept.has(tick)) p.last = p.kept.get(tick)
      for (const at of p.kept.keys()) if (at <= tick) p.kept.delete(at)
      const gone = !room.players.includes(id) || (tick * DT > ONLINE.slow && (tick - p.heard) * DT > ONLINE.gone)
      w.cars[car].bot = gone
      if (!gone) by[car] = p.last
    }
    for (let i = 0; i < ONLINE.steps; i++) stepWorld(w, (car) => {
      const press = !car.time && by[car.id]
      if (press) {
        acts[car.id] = press
        return unpackInput(press)
      }
      // The computer's own is sent too, so that every copy can guess on from it.
      const I = w.crown ? battler(w, car) : racer(w, car)
      acts[car.id] = packInput(I)
      return { I, style: 'go' }
    })
    state.acts = acts.join('')
    data.tick += ONLINE.steps
    const said = w.ev.splice(0).filter((e) => e[0] !== 'ping' && e[0] !== 'light')
    if (said.length) room.event('race', { no: state.game.no, tick: data.tick, ev: said.map(packEvent) })
    writeWorld(w, data.tick, state.race)
    if (state.phase === 'race' && finished(room)) {
      state.phase = 'over'
      state.table = standings(w).map((c) => [c.id, w.crown ? Math.floor(c.points) : Math.round((c.time || 0) * 100) / 100])
    }
  },

  event(room, { name, data, from, isLeader }) {
    const { state } = room
    if (name === 'ready' && state.game && data === state.game.no) room.data.ready?.add(from)
    // The leader picks what is next, before the first game and after each.
    if (!isLeader || state.phase === 'wait' || state.phase === 'race') return
    if (name === 'setup') state.setup = choose(data)
    if (name === 'next' && state.phase === 'over') begin(room)
  },

  /** The computer drives on for whoever left. */
  leave(room, id) {
    if (room.data.players) delete room.data.players[id]
  }
}
/** Everyone who is still here is in, or has had long enough since the first was. */
function finished(room) {
  const { w } = room.data, here = Object.entries(room.state.seats).filter(([id]) => room.players.includes(id)).map(([, car]) => w.cars[car])
  if (w.crown) return Boolean(w.over)
  const first = Math.min(...w.cars.map((c) => c.time || 1e9))
  return w.race.t > first + ONLINE.after || here.every((c) => c.time)
}
