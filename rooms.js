// Playing online, up to the race: how you get into a room, and the room, where whoever opened it chooses what to race. The
// connection is net.js, being in a room meet.js. All of it is one screen to the rest of the game ('lobby').
import { createMenu } from './menu.js'
import { picture } from './menus.js'
import { ARENAS, arenaOf } from './arenas.js'
import { LEVELS } from './race.js'
import { choose } from './server-rules.js'
import { SKIES, nextPictures, pictureOf } from './single.js'
import { HOURS } from './storm.js'
import { MAPS } from './tracks.js'

/** The cars' colours, by car. The first in a room drives the red one. */
export const COLOURS = ['Red', 'Blue', 'Yellow', 'Purple']
/** The most rooms listed at once, and how often the list is asked for, in seconds. */
const LISTED = 5, AGAIN = 2

/**
 * net, meeting: from net.js and meet.js. save: remembers what was raced last, in save.data.room. turn(menu, dt): one frame of a menu. here(): whether this
 * is what the player is looking at. away(): back to the title. auto: the kit's check plays two copies with nobody at the controls.
 */
export function createRooms({ net, meeting, look, ui, save, turn, here, away, auto = false }) {
  /** Outside a room: 'ways' in, or the rooms of 'friends'. */
  let page = 'ways'
  /** Something was asked of the server and has not come yet; what went wrong last; until the list is asked for again. */
  let busy = false, note = '', wait = 0
  /** What the leader has chosen, ahead of the server's word for it. */
  let pick = null

  const back = (label = 'Back') => ({ id: 'back', label })
  const ways = createMenu([
    { id: 'quick', label: 'Quick race', card: { name: 'Quick race', line: 'Whoever is around', picture: 'sky/timber-day-dry' } },
    { id: 'friends', label: 'With friends', card: { name: 'With friends', line: 'Open a room or join one', picture: 'sky/palm-night-rain' } },
    back()
  ], { style: 'console' })
  ways.place({ look: look.cards(() => ({ title: 'Play online', foot: word() }), { wide: 560 }) })

  const open = { id: 'open', label: 'Open a room' }
  const friends = createMenu([open, back()], { style: 'console' })
  friends.place({ look: look.live(() => ({ title: 'With friends', picture: 'sky/palm-night-rain', say: word() || (net.status === 'online' && !net.rooms.length ? 'No open rooms right now' : '') })) })

  const row = (id, label, options) => ({ id, label, type: 'choice', value: options[0].value, options, onChange: (v) => change(id, v) })
  const rows = [
    row('map', 'Map', [...MAPS.map((q) => ({ value: q.id, label: q.name })), ...ARENAS.map((q) => ({ value: q.id, label: `Battle: ${q.name}` }))]),
    row('hour', 'Time', Object.entries(HOURS).map(([value, { name }]) => ({ value, label: name }))),
    row('sky', 'Sky', SKIES.map((q) => ({ value: q.id, label: q.name }))),
    row('level', 'Difficulty', Object.entries(LEVELS).map(([value, { name }]) => ({ value, label: name })))
  ]
  const start = { id: 'start', label: 'Start race' }
  const room = createMenu([...rows, start, back('Leave')], { style: 'console' })
  room.place({ look: look.live(() => ({ title: `Room ${net.room}`, picture: pictureOf(setup()), drivers: drivers() })) })

  const word = () => (busy || net.status === 'connecting' ? 'Connecting…' : note)
  /** What is raced next. A copy that doesn't choose shows the server's, put right if there is anything odd in it. */
  function setup() {
    const q = pick ?? choose(meeting.setup)
    return q.map === 'any' ? { ...q, map: MAPS[0].id } : q
  }
  const tell = () => meeting.say('setup', { ...pick, rivals: COLOURS.length - 1 })
  function change(id, v) {
    if (!pick) return
    pick[id] = v
    save.data.room = { ...pick }
    save.save()
    tell()
    for (const name of nextPictures(pick)) picture(name)
  }
  /** Who drives what: the people in the order they came, and the computer. */
  const drivers = () => COLOURS.map((name, i) => {
    const id = net.players[i]
    return { name: !id ? 'Computer' : id === net.me ? 'You' : name, picture: `car-${i}`, dim: !id }
  })
  /** Between races, or before the first with someone to race. */
  const ready = () => (net.status === 'playing' ? meeting.phase === 'over' : net.players.length >= net.minPlayers)
  /** Rows only the leader can change, and what the last one says. */
  function showRoom() {
    if (net.isLeader) pick ??= setup()
    const q = setup(), mine = net.isLeader && ready()
    for (const it of rows) Object.assign(it, { value: q[it.id], disabled: !net.isLeader, plain: !net.isLeader })
    start.quiet = !mine
    start.label = mine ? (arenaOf(q.map) ? 'Start battle' : 'Start race') : net.status === 'reconnecting' ? 'Reconnecting…' : net.status === 'playing' && !ready() ? 'Starting…' : net.isLeader ? 'Waiting for players…' : `${COLOURS[Math.max(0, net.players.indexOf(net.leaderId))]} starts the race`
    if (room.selected.disabled) room.select('start')
  }

  /** Ask the server for a room; the answer comes as 'joined' or 'error', or as no connection at all. */
  async function ask(what) {
    if (busy) return
    busy = true
    note = ''
    await what()
    if (net.status !== 'error') return
    busy = false
    note = net.error
  }
  function list() {
    page = 'friends'
    note = ''
    wait = 0
    friends.select('open')
    // Only the connection: the list is asked for once it stands.
    ask(net.connect).then(() => (busy = false))
  }
  /** The open rooms as rows, in the same order as long as they are there. */
  function showRooms() {
    const now = net.rooms.filter((r) => r.players < r.max).slice(0, LISTED).map((r) => ({ id: `room:${r.id}`, label: `Room ${r.id}`, note: `${r.players} of ${r.max}` }))
    const were = friends.items.slice(1, -1)
    if (now.length === were.length && now.every((q, i) => q.id === were[i].id && q.note === were[i].note)) return
    const on = friends.selected.id
    friends.items.splice(1, were.length, ...now)
    friends.select(friends.items.some((it) => it.id === on) ? on : 'open')
  }

  net.on('joined', () => {
    busy = false
    // It came after the player had gone back.
    if (!here()) return hangUp()
    pick = null
    if (net.isLeader) {
      pick = choose(save.data.room ?? { level: save.data.level })
      tell()
    }
    room.select('start')
  })
  net.on('error', () => {
    // Said of a press that was still on its way as the room closed: nobody asked anything.
    if (!busy) return
    busy = false
    note = net.error || 'Something went wrong. Try again'
  })
  const lost = () => {
    busy = false
    note = net.error
    page = 'ways'
  }
  net.on('end', lost)
  net.on('disconnect', lost)
  function hangUp() {
    meeting.leave()
    net.disconnect()
    busy = false
    page = 'ways'
  }

  return {
    get menu() { return net.room ? room : page === 'friends' ? friends : ways },
    get note() { return word() },
    open() {
      ways.select('quick')
      page = 'ways'
      if (auto) ask(net.quickMatch)
    },
    leave() {
      meeting.leave()
      page = 'ways'
      note = ''
    },
    update(dt) {
      if (net.room) {
        showRoom()
        const choice = turn(room, dt)
        if (choice === 'back') return this.leave()
        if ((choice === 'start' || (auto && net.status === 'room')) && net.isLeader && ready()) net.status === 'playing' ? meeting.say('next') : net.start()
        return
      }
      if (page === 'friends') {
        if ((wait -= dt) <= 0 && net.status === 'online') {
          wait = AGAIN
          net.refresh()
        }
        showRooms()
        const choice = turn(friends, dt)
        if (choice === 'back') page = 'ways'
        if (choice === 'open') ask(net.host)
        if (choice?.startsWith('room:')) ask(() => net.join(choice.slice(5)))
        return
      }
      const choice = turn(ways, dt)
      if (choice === 'quick') ask(net.quickMatch)
      if (choice === 'friends') list()
      if (choice === 'back') {
        hangUp()
        note = ''
        away()
      }
    },
    draw(ctx) {
      if (net.room) showRoom()
      this.menu.draw(ctx, { ui })
    }
  }
}
