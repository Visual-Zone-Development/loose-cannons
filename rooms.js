// Playing online, up to the race: how you get into a room, and the room, where whoever opened it chooses what to race. The
// connection is net.js, being in a room meet.js. All of it is one screen to the rest of the game ('lobby').
import { createMenu } from './menu.js'
import { picture } from './menus.js'
import { ARENAS } from './arenas.js'
import { BOSSES } from './bossrun.js'
import { LEVELS } from './race.js'
import { choose } from './server-rules.js'
import { SKIES, mended, mendedBattle, nextPictures, pictureOf } from './single.js'
import { HOURS } from './storm.js'
import { CUPS, MAPS } from './tracks.js'

/** The cars' colours, by car. The first in a room drives the red one. */
export const COLOURS = ['Red', 'Blue', 'Yellow', 'Purple']
/** What a code is made of: no I or O, as on the servers. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', LONG = 4
const CUP_PICTURES = { sunny: 'picnic-mark', sunset: 'lantern-mark', surprise: 'timber-air', chaos: 'chaos' }

/** What a room can play, and what each is called where the room says it starts. */
const GAMES = { cup: 'Cup', race: 'Race', battle: 'Battle', boss: 'Boss Challenge' }, CALLED = { cup: 'cup', race: 'race', battle: 'battle', boss: 'challenge' }
/** What the leader last chose, put right: which game, and for each kind what it was last set to. In 0.42.0 it was a single race or battle. */
export function mendedRoom(q, level) {
  const old = q?.map && !q.race ? q : null, battle = ARENAS.some((a) => a.id === old?.map)
  return {
    boss: Object.hasOwn(BOSSES, String(q?.boss)) ? q.boss : Object.keys(BOSSES)[0], finale: Object.hasOwn(BOSSES, String(q?.finale)) ? q.finale : 'none',
    game: Object.hasOwn(GAMES, String(q?.game)) ? q.game : battle ? 'battle' : 'race', cup: q?.cup === 'mine' || Object.hasOwn(CUPS, String(q?.cup)) ? q.cup : 'sunny',
    level: Object.hasOwn(LEVELS, String(q?.level)) ? q.level : level, race: mended(q?.race ?? old), battle: mendedBattle(q?.battle ?? old)
  }
}

/**
 * net: from line.js; meeting: from meet.js. save: remembers what was raced last, in save.data.room. turn(menu, dt): one frame of a menu. here(): whether this
 * is what the player is looking at. away(): back to the title. auto: the kit's check plays two copies with nobody at the controls.
 */
export function createRooms({ net, meeting, input, look, ui, save, turn, here, away, auto = false }) {
  /** Outside a room: 'ways' in, 'friends' (host a room or put a code in), or that 'code'. */
  let page = 'ways'
  /** Something was asked of the server and has not come yet; what went wrong last. */
  let busy = false, note = ''
  /** What the leader has chosen, ahead of the server's word for it. */
  let pick = null

  const back = (label = 'Back') => ({ id: 'back', label })
  const ways = createMenu([
    { id: 'quick', label: 'Quick race', card: { name: 'Quick race', line: 'Whoever is around', picture: 'sky/timber-day-dry' } },
    { id: 'friends', label: 'With friends', card: { name: 'With friends', line: 'Host a room or join one', picture: 'sky/palm-night-rain' } },
    back()
  ], { style: 'console' })
  ways.place({ look: look.cards(() => ({ title: 'Play online', foot: word() }), { wide: 560 }) })

  const friends = createMenu([
    { id: 'host', label: 'Host a room', card: { name: 'Host a room', line: 'Get a code to share', picture: 'sky/palm-day-dry' } },
    { id: 'code', label: 'Enter a code', card: { name: 'Enter a code', line: "Join a friend's room", picture: 'sky/lantern-night-snow' } },
    back()
  ], { style: 'console' })
  friends.place({ look: look.cards(() => ({ title: 'With friends', foot: word() }), { wide: 560 }) })

  const letters = Array.from({ length: LONG }, (_, i) => ({ id: `l${i}`, label: 'Letter', letter: LETTERS[0] }))
  const code = createMenu([...letters, { id: 'join', label: 'Join' }, back()], { style: 'console' })
  code.place({ look: look.letters(() => ({ title: 'Enter the code', foot: word() })) })

  const row = (id, label, options) => ({ id, label, type: 'choice', value: options[0].value, options, onChange: (v) => change(id, v) })
  const named = (all) => Object.entries(all).map(([value, { name }]) => ({ value, label: name })), listed = (all) => all.map((q) => ({ value: q.id, label: q.name }))
  const own = { value: 'mine', label: '' }, gameRow = row('game', 'Game', Object.entries(GAMES).map(([value, label]) => ({ value, label }))), levelRow = row('level', 'Difficulty', named(LEVELS))
  const hourRow = row('hour', 'Time', named(HOURS)), skyRow = row('sky', 'Sky', listed(SKIES))
  /** The rows of each kind of game. */
  const ROWS = {
    cup: [gameRow, row('cup', 'Cup', [...['sunny', 'sunset', 'surprise', 'chaos'].map((value) => ({ value, label: CUPS[value].name })), own]), row('finale', 'Boss finale', [{ value: 'none', label: 'None' }, ...named(BOSSES)]), levelRow],
    race: [gameRow, row('map', 'Map', listed(MAPS)), hourRow, skyRow, levelRow],
    battle: [gameRow, row('map', 'Arena', listed(ARENAS)), hourRow, skyRow, levelRow],
    boss: [gameRow, row('boss', 'Boss', named(BOSSES)), levelRow]
  }
  const start = { id: 'start', label: 'Start race' }
  const room = createMenu([...ROWS.race, start, back('Leave')], { style: 'console' })
  room.place({ look: look.live(() => ({ title: title(), picture: shot(setup()), drivers: drivers(), code: net.kind === 'friends' && net.status === 'room' ? net.room : null })) })
  const title = () => (net.kind !== 'friends' ? 'Quick race' : net.isLeader ? 'Your room' : `${COLOURS[Math.max(0, net.players.indexOf(net.leaderId))]}'s room`)
  const shot = (q) => (q.game === 'boss' ? BOSSES[q.boss].picture : q.game !== 'cup' ? pictureOf(q) : q.cup === 'mine' ? pictureOf(q.races[0]) : CUP_PICTURES[q.cup])

  const word = () => (busy || net.status === 'connecting' ? 'Connecting…' : note)
  /** What is raced next. A copy that doesn't choose shows the server's, put right if there is anything odd in it. */
  function setup() {
    const q = choose(pick ? { ...pick, ...(pick.game === 'battle' ? pick.battle : pick.race), races: save.data.mine, rivals: COLOURS.length - 1 } : meeting.setup)
    return q.map === 'any' ? { ...q, map: MAPS[0].id } : q
  }
  const tell = () => meeting.say('setup', setup())
  function change(id, v) {
    if (!pick) return
    if (id === 'map' || id === 'hour' || id === 'sky') pick[pick.game][id] = v
    else pick[id] = v
    save.data.room = structuredClone(pick)
    save.save()
    tell()
    showRoom()
    if (pick.game === 'race' || pick.game === 'battle') for (const name of nextPictures(setup())) picture(name)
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
    // Whoever takes over goes on from what the one before had chosen.
    if (net.isLeader && !pick) {
      const q = choose(meeting.setup)
      pick = mendedRoom({ ...mendedRoom(save.data.room, q.level), game: q.game, level: q.level, ...(q.game === 'cup' ? { cup: q.cup, finale: q.finale } : q.game === 'boss' ? { boss: q.boss } : { [q.game]: q }) })
    }
    const q = setup(), mine = net.isLeader && ready(), rows = ROWS[q.game], on = room.selected.id
    own.label = net.isLeader ? 'Your cup' : "Host's cup"
    if (rows.some((it, i) => room.items[i] !== it)) {
      room.items.splice(0, room.items.indexOf(start), ...rows)
      room.select(room.items.some((it) => it.id === on) ? on : 'start')
    }
    for (const it of rows) Object.assign(it, { value: q[it.id], disabled: !net.isLeader, plain: !net.isLeader })
    start.quiet = !mine
    start.label = mine ? `Start ${CALLED[q.game]}` : net.status === 'reconnecting' ? 'Reconnecting…' : net.status === 'playing' && !ready() ? 'Starting…' : net.isLeader ? 'Waiting for players…' : `${COLOURS[Math.max(0, net.players.indexOf(net.leaderId))]} starts the ${CALLED[q.game]}`
    if (room.selected.disabled) room.select('start')
  }

  /** Ask the server for a room; the answer comes as 'joined' or 'error', or as no connection at all. */
  async function ask(kind, what) {
    if (busy) return
    net.use(kind)
    busy = true
    note = ''
    await what()
    if (net.status !== 'error') return
    busy = false
    note = net.error
  }
  /** To another of the pages outside a room. */
  function to(next, on) {
    page = next
    note = ''
    menuOf(next).select(on)
  }
  const menuOf = (p) => ({ ways, friends, code })[p]
  const word4 = () => letters.map((it) => it.letter).join('')
  /** Another letter: what was wrong with the code before is no longer so. */
  const put = (it, letter) => ((it.letter = letter), (note = ''))
  const spin = (it, by) => put(it, LETTERS[(LETTERS.indexOf(it.letter) + by + LETTERS.length) % LETTERS.length])
  /** Directions on the code screen: up and down turn the letter in hand, left and right go along the letters to Join. A goes on to the next. */
  const quiet = Object.create(input ?? null, { navX: { value: 0 }, navY: { value: 0 }, pressed: { value: (b) => (b === 'a' || b === 'b' || b === 'menu') && input.pressed(b) } })
  function coding(dt) {
    const at = code.items.indexOf(code.selected), go = (i) => code.select(code.items[Math.max(0, Math.min(LONG + 1, i))].id)
    if (input.navX) go(at + input.navX)
    else if (input.navY && at < LONG) spin(letters[at], -input.navY)
    else if (input.navY) go(input.navY < 0 ? LONG + 1 : LONG)
    const choice = turn(code, dt, quiet), i = letters.findIndex((it) => it.id === choice)
    if (choice === 'back') {
      drop()
      to('friends', 'code')
    }
    // A click turns the letter it lands on.
    if (i >= 0) input.mode === 'mouse' ? spin(letters[i], 1) : go(i + 1)
    if (choice === 'join') ask('friends', () => net.join(word4()))
  }
  /** On a keyboard the letters are simply typed. Taken before the game's own keys, of which many are letters. */
  function type(e) {
    if (!here() || net.room || page !== 'code' || e.ctrlKey || e.metaKey || e.altKey) return
    const c = e.key.toUpperCase(), at = letters.indexOf(code.selected), long = c.length === 1 && c >= 'A' && c <= 'Z'
    if (!long && !(c === 'BACKSPACE' && at !== 0)) return
    e.stopImmediatePropagation()
    e.preventDefault()
    if (!long) return void code.select(`l${at < 0 ? LONG - 1 : at - 1}`)
    if (!LETTERS.includes(c)) return
    const i = Math.max(0, at)
    put(letters[i], c)
    code.select(i === LONG - 1 ? 'join' : `l${i + 1}`)
  }
  if (typeof window !== 'undefined') window.addEventListener('keydown', type, true)

  net.on('joined', () => {
    // It came after the player had gone back.
    if (!here() || !busy) return hangUp()
    busy = false
    // A room among friends has a place more than there are cars: see line.js.
    if (net.players.length > COLOURS.length) {
      meeting.leave()
      note = 'That room is full'
      return
    }
    pick = null
    if (net.isLeader) {
      pick = mendedRoom(save.data.room, save.data.level)
      tell()
    }
    room.select('start')
  })
  net.on('error', (why) => {
    // Said of a press that was still on its way as the room closed: nobody asked anything.
    if (!busy) return
    busy = false
    note = why === 'not-found' ? `No room has the code ${word4()}` : net.error || 'Something went wrong. Try again'
  })
  const lost = () => {
    busy = false
    note = net.error
  }
  net.on('end', lost)
  net.on('disconnect', lost)
  function hangUp() {
    meeting.leave()
    net.disconnect()
    busy = false
  }
  /** Back out of what was asked for. */
  function drop() {
    if (busy) hangUp()
  }

  return {
    get menu() { return net.room ? room : menuOf(page) },
    get note() { return word() },
    open() {
      to('ways', 'quick')
      if (auto) ask('anyone', () => net.quickMatch())
    },
    leave() {
      meeting.leave()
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
      if (page === 'code') return coding(dt)
      if (page === 'friends') {
        const choice = turn(friends, dt)
        if (choice === 'back') {
          drop()
          to('ways', 'friends')
        }
        if (choice === 'host') ask('friends', () => net.host())
        if (choice === 'code') to('code', 'l0')
        return
      }
      const choice = turn(ways, dt)
      if (choice === 'quick') ask('anyone', () => net.quickMatch())
      if (choice === 'friends') to('friends', 'host')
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
