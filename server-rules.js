// Races and battles with other people, for whoever decides: PushPlay's game server, which bundles this file and what it imports
// and runs it in Node, or the copy of the player who hosts where there is none. Nothing here may touch the page. `room` is
// shaped like the kit's net on a host: see PushPlay's apps/game-server/README.md.
//
// It runs the very same rules as a race alone (combat.js), and takes from the players only what they press, each press with the
// step it belongs to (online.js). Nobody's copy decides a hit, a place or a wreck.
//
// Boss Challenge is the exception. There everyone has a run of their own, in which nobody else can do a thing, so each copy drives its own and only tells
// where it stands (bossrun.js). What is decided here is when it starts, what the computer's drivers do, when it is over and who won.
//
// room.state:  setup  what is raced: { game: 'race', 'battle', 'boss' or 'cup', cup, finale ('none' or a boss), races (of a cup of the host's own), map, boss, hour, sky, level, rivals } (choose())
//              cup    in the middle of one: { id, race, rounds, finale, points and came by car, table, and what it has: maps, skies or hour, weather and event }; else null
//              game   { no, track, seed, … }: enough for every copy to make the same world; no counts the games in this room
//              seats  which car is whose: { id: car }
//              phase  'wait' until every copy has the road built, 'race', then 'over'
//              race   the world as it is now (wire.js); acts: what each car's driver does now, one after the other; early: how early each player's presses come in
//              runs   in a boss challenge, in place of race: { car: where its run stands }; t: seconds since everyone was let go
//              table  how it ended: [[car, points or time]…]
import { newWorld, stepWorld, enter } from './combat.js'
import { BOSSES, LEAD, createRunner, ranked, read, runnersFor } from './bossrun.js'
import { enterRun } from './claw.js'
import { ARENAS } from './arenas.js'
import { battler } from './battle.js'
import { goodTrack } from './maker.js'
import { LEVELS, POINTS, racer, standings } from './race.js'
import { RACES, SKIES, mendedCup, themeOf, weatherOf } from './single.js'
import { HOURS } from './storm.js'
import { CUPS, MAPS, GOOD } from './tracks.js'
import { DT, setTrack } from './sim.js'
import { INPUT, packEvent, packInput, unpackInput, writeWorld } from './wire.js'

export const ONLINE = {
  seats: 4, tickRate: 60, steps: 2, // steps of the physics in one of the server's
  ready: 12, // seconds everyone waits for the slowest copy to build the road
  slow: 8, // seconds from the lights on in which nobody is taken for gone: a first picture can take a while
  gone: 0.6, // seconds without a word before the computer takes the wheel; it gives it back at the first
  after: 20, // seconds the others have once the first is in
  boss: { after: 90, most: 600, least: 40, rush: 80 }, // the same in a boss challenge, once the first person is in; the longest one lasts; a time nobody can beat: the road alone takes longer; steps at a time the computer's drivers finish in when everyone is waiting for them
  held: 90 // presses kept that belong to steps still to come
}
const IDS = { race: MAPS.map((q) => q.id), battle: ARENAS.map((q) => q.id) }
/** What to race, from what a player's copy sent: anything missing or senseless becomes the default. */
export function choose(q) {
  const one = (v, list) => (list.includes(v) ? v : list[0]), rivals = Number(q?.rivals), battle = IDS.battle.includes(q?.map)
  const game = ['race', 'battle', 'boss', 'cup'].includes(q?.game) ? q.game : battle ? 'battle' : 'race', cup = one(q?.cup, [...Object.keys(CUPS), 'mine'])
  return {
    game, cup, ...(game === 'boss' ? { boss: one(q?.boss, Object.keys(BOSSES)) } : game === 'cup' ? { finale: one(q?.finale, ['none', ...Object.keys(BOSSES)]) } : {}), races: game === 'cup' && cup === 'mine' ? mendedCup(q?.races) : null,
    map: game !== 'battle' && q?.map === 'any' ? 'any' : one(q?.map, IDS[game] ?? IDS.race), hour: one(q?.hour, Object.keys(HOURS)), sky: one(q?.sky, SKIES.map((k) => k.id)),
    level: Object.hasOwn(LEVELS, String(q?.level)) ? q.level : 'hard', rivals: rivals >= 0 && rivals <= 3 ? Math.floor(rivals) : 3
  }
}
/** The world every copy makes for a game. The track has to be on the list: a made-up one is its place in the list of good ones. */
export function worldOf(game) {
  setTrack(game.good >= 0 ? goodTrack(game.good) : game.map)
  return Object.assign(newWorld({ guns: true, people: game.people, rivals: game.rivals, storm: game.storm ?? false, event: game.event ?? null, hour: game.hour, level: game.level, seed: game.seed, stage: game.stage ?? null, round: game.stage ?? 2 }), { shared: true })
}

const dice = () => 1 + Math.floor(Math.random() * 1e9)
/** A cup from its start: three races for points, and a boss for the same points if the host wants one, with the same people in the same cars. used: the made-up tracks it has had. */
function newCup({ cup, races, finale }) {
  const q = CUPS[cup]
  return { id: cup, race: 0, finale, rounds: RACES + (finale === 'none' ? 0 : 1), points: [0, 0, 0, 0], came: [[], [], [], []], table: null, maps: races?.map((r) => r.map) ?? q.maps, skies: races, used: [], ...(q ? themeOf(q) : {}) }
}
/** Whether the cup in hand has races to come. */
const more = ({ cup }) => Boolean(cup) && cup.race < cup.rounds - 1
/** Set the next game up: everyone in the room gets a car, and the computer drives the rest. In the middle of a cup everyone keeps theirs, and whoever left keeps their points. */
function begin(room) {
  const { state } = room, setup = (state.setup = choose(state.setup)), on = more(state), was = state.game
  const cup = (state.cup = on ? { ...state.cup, race: state.cup.race + 1 } : setup.game === 'cup' ? newCup(setup) : null)
  const people = on ? was.people : Math.min(ONLINE.seats, room.players.length), rivals = on ? was.rivals : Math.min(setup.rivals, ONLINE.seats - people)
  const boss = cup ? (cup.race === RACES ? cup.finale : null) : setup.game === 'boss' ? setup.boss : null
  const sat = () => on ? state.seats : Object.fromEntries(room.players.slice(0, people).map((id, i) => [id, i]))
  const players = () => Object.fromEntries(room.players.map((id) => [id, fresh()]))
  if (boss) {
    const game = { no: (was?.no ?? 0) + 1, boss, draw: dice() % 4096, seed: dice(), level: setup.level, people, rivals }
    const all = Array.from({ length: people + rivals }, (_, i) => i)
    room.data = { w: null, t: 0, wait: 0, ready: new Set(), players: players(), runners: new Map(runnersFor(all.slice(people), { course: boss, draw: game.draw, level: game.level, seed: game.seed })) }
    const at = newRuns(game, all)
    return Object.assign(state, { game, seats: sat(), phase: 'wait', race: {}, acts: '', early: {}, runs: at, t: 0, table: null })
  }
  const { hour, weather, event } = !cup ? weatherOf(setup) : cup.skies ? weatherOf(cup.skies[cup.race]) : cup
  const map = cup ? cup.maps?.[cup.race] ?? null : setup.map === 'any' ? null : setup.map
  let good = -1
  if (!map) do good = dice() % GOOD.length
  while (cup?.used.includes(good))
  if (cup && !map) cup.used = [...cup.used, good]
  const game = { no: (was?.no ?? 0) + 1, map, good, seed: dice(), hour, level: setup.level, storm: weather, event, stage: cup ? cup.race : null, people, rivals }
  // A battle, or a race, against nobody at all is none.
  if (people + game.rivals < 2) game.rivals = 1
  const w = worldOf(game)
  room.data = { w, tick: 0, wait: 0, ready: new Set(), players: players() }
  Object.assign(state, { game, seats: sat(), phase: 'wait', runs: null, race: {}, acts: '', early: {}, table: null })
  writeWorld(w, 0, state.race)
}
/** Everyone on the line, before anybody has said anything. */
const newRuns = (game, cars) => Object.fromEntries(cars.map((car) => [car, createRunner({ course: game.boss, draw: game.draw, car }).tell()]))

/** One step of a boss challenge: what the players' copies say of their runs, and the computer's own. */
function challenge(room, dt) {
  const { data, state } = room, { game, runs } = state
  state.t = data.t += dt
  for (const [id, car] of Object.entries(state.seats)) {
    const said = room.inputs[id], q = said?.no === game.no ? read(said.run) : null, was = read(runs[car])
    // The computer drives on from where somebody was last seen.
    if (!room.players.includes(id) && !data.runners.has(car) && !was.time) data.runners.set(car, createRunner({ course: game.boss, draw: game.draw, level: game.level, seed: game.seed + 500 + car, car, from: was }))
    // In is in, nobody goes back a stretch, and nobody is in sooner than the clock here allows, even with every bonus there is.
    if (!q || was.time || data.runners.has(car) || q.leg < was.leg) continue
    if (q.time && (q.leg !== 5 || q.time < ONLINE.boss.least || q.time < data.t - LEAD - MOST_BONUS)) continue
    runs[car] = said.run
  }
  const people = Object.entries(state.seats).filter(([id]) => room.players.includes(id)).map(([, car]) => read(runs[car]))
  const ins = people.filter((q) => q.time).map((q) => q.t), up = data.t > ONLINE.boss.most || (ins.length && data.t - LEAD > Math.min(...ins) + ONLINE.boss.after)
  // Nobody is left to wait for but the computer: its drivers finish their runs, only quicker than they look.
  const rush = up || people.every((q) => q.time)
  for (const [car, runner] of data.runners) {
    if (runner.done) continue
    enterRun(runner.world)
    rush ? runner.go(ONLINE.boss.rush) : runner.until(data.t - LEAD)
    runs[car] = runner.tell()
  }
  if (!rush || ([...data.runners.values()].some((r) => !r.done) && (data.rush = (data.rush ?? 0) + dt) < 6)) return
  state.phase = 'over'
  const all = Object.fromEntries(Object.entries(runs).map(([car, q]) => [car, read(q)])), order = ranked(all)
  if (state.cup) state.cup = score(state.cup, order.map((id) => ({ id })))
  state.table = order.map((car) => [car, all[car].time])
}
/** Seconds the flags and the ice can take off a time, and a little for the line. */
const MOST_BONUS = 13

/** A race of a cup is over: points for everyone by how they came, also for whoever was still on the road. Level on points, the better last race counts. */
function score(cup, order) {
  const points = [...cup.points], came = cup.came.map((q) => [...q])
  order.forEach((c, i) => {
    points[c.id] += POINTS[i]
    came[c.id].push(i + 1)
  })
  return { ...cup, points, came, table: [...order].sort((a, b) => points[b.id] - points[a.id]).map((c) => [c.id, points[c.id]]) }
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

  create: (room) => Object.assign(room.state, { setup: choose(null), cup: null }),
  start: begin,

  update(room, dt) {
    const { data, state } = room, { w } = data, boss = Boolean(state.game?.boss)
    if (!w && !boss) return
    if (state.phase === 'wait') {
      data.wait += dt
      const here = room.players.filter((id) => !room.away?.includes(id))
      if (data.wait < ONLINE.ready && !here.every((id) => data.ready.has(id) || !(id in state.seats))) return
      state.phase = 'race'
    }
    if (boss) return state.phase === 'race' ? challenge(room, dt) : undefined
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
      const order = standings(w)
      if (state.cup) state.cup = score(state.cup, order)
      state.table = order.map((c) => [c.id, w.crown ? Math.floor(c.points) : Math.round((c.time || 0) * 100) / 100])
    }
  },

  event(room, { name, data, from, isLeader }) {
    const { state } = room
    if (name === 'ready' && state.game && data === state.game.no) room.data.ready?.add(from)
    // The leader picks what is next, before the first game and after each, but not in the middle of a cup.
    if (!isLeader || state.phase === 'wait' || state.phase === 'race') return
    if (name === 'setup' && !more(state)) state.setup = choose(data)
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
