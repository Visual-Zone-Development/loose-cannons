// Run with: node --test test/rooms.test.mjs
// Playing online up to the race: getting into a room, who may choose what is raced, who starts it, and what is said when it goes wrong.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mendedCup } from '../single.js'
import { createRaceDay } from '../menus.js'
import { createLine } from '../line.js'
import { createRooms } from '../rooms.js'

/** The screens with a connection that only writes down what is asked of it, and a room as the server would have it. */
function sit({ w = 1280, h = 800, scale = 1, auto = false, room = null } = {}) {
  const fit = { w, h, safe: { top: 0, right: 0, bottom: 0, left: 0 } }, ui = { px: (v) => Math.round(v * scale), glyph: () => 0 }, asked = [], on = {}, at = { screen: 'lobby' }
  const ask = (name) => (...a) => (asked.push([name, ...a]), Promise.resolve())
  const net = {
    status: 'idle', error: '', kind: 'anyone', use: (k) => (asked.push(['use', k]), (net.kind = k)), room: null, me: null, leaderId: null, players: [], minPlayers: 2, get isLeader() { return this.me !== null && this.me === this.leaderId },
    on: (type, f) => (on[type] ??= []).push(f), quickMatch: ask('quick'), host: ask('host'), join: ask('join'), start: ask('start'), disconnect: () => (asked.push(['disconnect']), Object.assign(net, { status: 'idle', room: null }))
  }
  const say = (type, e) => on[type]?.forEach((f) => f(e))
  const meeting = { setup: null, phase: null, say: (...a) => asked.push(a), leave: () => (asked.push(['leave']), Object.assign(net, { status: 'online', room: null, players: [] })) }
  const save = { data: { level: 'hard', room, mine: mendedCup(null) }, save() {} }, input = { get navX() { return now?.navX }, get navY() { return now?.navY }, pressed: (b) => Boolean(now?.pressed(b)), pointer: null, mode: 'gamepad' }
  let now = null
  const rooms = createRooms({ net, meeting, input, look: createRaceDay({ ui, fit }), ui, save, auto, here: () => at.screen === 'lobby', away: () => (at.screen = 'title'), turn: (menu, dt, by = input) => menu.update(by, dt) })
  const press = (button) => {
    const nav = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[button] ?? [0, 0]
    now = { navX: nav[0], navY: nav[1], pressed: (b) => b === button, pointer: null, mode: 'gamepad' }
    rooms.update(1 / 60)
  }
  const come = (me, players) => (Object.assign(net, { status: 'room', room: 'KWRT', me, players, leaderId: players[0] }), say('joined'))
  const enter = (me, players) => (net.status === 'idle' && press('a'), come(me, players), press())
  const friends = () => (press('right'), press('a')), code = () => (friends(), press('right'), press('a'))
  /** Everything written on the screen in hand. */
  const words = () => {
    const out = [], ctx = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (t) => out.push(t) : k === 'measureText' ? (t) => ({ width: t.length * 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true })
    rooms.draw(ctx)
    return out
  }
  rooms.open()
  return { rooms, net, meeting, save, asked, say, press, come, enter, friends, code, words, at, fit, word: () => rooms.menu.items.slice(0, 4).map((it) => it.letter).join(''), row: (id) => rooms.menu.items.find((it) => it.id === id), took: () => asked.splice(0).map((q) => q.join(' ')) }
}
const tick = () => new Promise((r) => setTimeout(r))

test('a quick race is two presses from the title, and is asked for once however often it is pressed', () => {
  const s = sit()
  s.press('a')
  s.press('a')
  assert.deepEqual(s.took(), ['use anyone', 'quick'])
  assert.equal(s.rooms.note, 'Connecting…')
})
test('no open rooms are listed: friends host one, or put its code in', () => {
  const s = sit()
  s.friends()
  assert.deepEqual(s.rooms.menu.items.map((it) => it.label), ['Host a room', 'Enter a code', 'Back'])
  s.press('a')
  assert.deepEqual(s.took(), ['use friends', 'host'])
})
test('a code goes in with the pad: up and down turn a letter, A and right go on, and Join asks for that room', () => {
  const s = sit()
  s.code()
  s.press('up')
  s.press('a')
  s.press('down')
  s.press('right')
  s.press('left')
  s.press('down')
  s.press('right')
  s.press('right')
  s.press('up')
  s.press('up')
  s.press('right')
  assert.equal(s.word(), 'BYAC')
  assert.equal(s.rooms.menu.selected.id, 'join')
  s.press('a')
  assert.deepEqual(s.took(), ['use friends', 'join BYAC'])
  // B goes back a page, and what was asked for is dropped.
  s.press('b')
  assert.equal(s.rooms.menu.items[0].id, 'host')
  s.took()
  s.come('p2', ['p1', 'p2'])
  assert.deepEqual(s.took(), ['leave', 'disconnect'])
})
test('a wrong code is said, and the letters stay to be put right', () => {
  const s = sit()
  s.code()
  for (let i = 0; i < 5; i++) s.press('a')
  s.say('error', 'not-found')
  assert.equal(s.rooms.note, 'No room has the code AAAA')
  s.press('left')
  s.press('up')
  assert.equal(s.rooms.note, '')
  s.press('right')
  s.press('a')
  assert.equal(s.took().at(-1), 'join AAAB')
})
test('whoever comes fifth into a room among friends is turned away', () => {
  const s = sit()
  s.code()
  for (let i = 0; i < 5; i++) s.press('a')
  s.took()
  s.come('p5', ['p1', 'p2', 'p3', 'p4', 'p5'])
  assert.deepEqual(s.took(), ['leave'])
  assert.equal(s.rooms.note, 'That room is full')
})
test('whoever hosts chooses, everyone sees it, and it is there again next time', () => {
  // As 0.42.0 kept it.
  const s = sit({ room: { map: 'palm', hour: 'night', sky: 'fog', level: 'easy' } })
  s.enter('p1', ['p1'])
  const [first, q] = s.asked.filter((a) => a[0] === 'setup')[0]
  assert.equal(first, 'setup')
  assert.deepEqual([q.game, q.map, q.hour, q.sky, q.level, q.rivals], ['race', 'palm', 'night', 'fog', 'easy', 3])
  s.rooms.menu.select('hour')
  s.press('right')
  assert.equal(s.asked.at(-1)[1].hour, 'day')
  assert.equal(s.save.data.room.race.hour, 'day')
})
test('the host switches between a cup, a race, a battle and a boss: the rows follow, and each keeps what it was set to', () => {
  const s = sit(), rows = () => s.rooms.menu.items.map((it) => it.label)
  s.enter('p1', ['p1', 'p2'])
  s.rooms.menu.select('map')
  s.press('right')
  const map = s.asked.at(-1)[1].map
  s.rooms.menu.select('game')
  s.press('right')
  assert.deepEqual(rows(), ['Game', 'Arena', 'Time', 'Sky', 'Difficulty', 'Start battle', 'Leave'])
  assert.equal(s.asked.at(-1)[1].map, 'ring')
  assert.equal(s.rooms.menu.selected.id, 'game')
  s.press('right')
  assert.deepEqual(rows(), ['Game', 'Boss', 'Difficulty', 'Start challenge', 'Leave'])
  assert.deepEqual([s.asked.at(-1)[1].game, s.asked.at(-1)[1].boss], ['boss', 'pinewood'])
  s.press('right')
  assert.deepEqual(rows(), ['Game', 'Cup', 'Boss finale', 'Difficulty', 'Start cup', 'Leave'])
  s.rooms.menu.select('cup')
  s.press('left')
  const q = s.asked.at(-1)[1]
  assert.deepEqual([q.game, q.cup, q.races.length], ['cup', 'mine', 3])
  s.rooms.menu.select('game')
  s.press('right')
  assert.deepEqual(rows(), ['Game', 'Map', 'Time', 'Sky', 'Difficulty', 'Start race', 'Leave'])
  assert.equal(s.asked.at(-1)[1].map, map)
})
test('a cup has no boss at its end unless the host asks for one, and what was asked is there again next time', () => {
  const s = sit({ room: { game: 'cup' } }), last = () => s.asked.at(-1)[1]
  s.enter('p1', ['p1', 'p2'])
  const row = () => s.rooms.menu.items.find((it) => it.id === 'finale')
  assert.equal(row().value, 'none')
  s.rooms.menu.select('finale')
  s.press('right')
  assert.deepEqual([last().game, last().finale], ['cup', 'pinewood'])
  s.press('right')
  assert.equal(last().finale, 'palm')
  const again = sit({ room: s.save.data.room })
  again.enter('p1', ['p1'])
  assert.equal(again.asked.filter((a) => a[0] === 'setup')[0][1].finale, 'palm')
  s.press('right')
  assert.equal(last().finale, 'none')
})
test('the code shows to friends until the game starts, and never in a quick race', () => {
  for (const [kind, status, shown] of [['friends', 'room', true], ['friends', 'playing', false], ['anyone', 'room', false]]) {
    const s = sit()
    s.enter('p1', ['p1', 'p2'])
    s.net.use(kind)
    s.net.status = status
    assert.equal(s.words().includes('KWRT'), shown, `${kind} ${status}`)
  }
})
test('a guest sees what will be raced and can change nothing, nor start it, nor leave by pressing A', () => {
  const s = sit()
  s.meeting.setup = { map: 'ring', hour: 'night', sky: 'meteor', level: 'brutal', rivals: 3 }
  s.enter('p2', ['p1', 'p2'])
  s.took()
  assert.deepEqual(['game', 'map', 'hour', 'sky', 'level'].map((id) => s.row(id).value), ['battle', 'ring', 'night', 'meteor', 'brutal'])
  for (const b of ['a', 'up', 'left', 'a', 'down', 'right']) if (s.rooms.menu.selected.id !== 'back') s.press(b)
  assert.deepEqual(s.took(), [])
  assert.equal(s.row('start').label, 'Red starts the battle')
  assert.equal(s.net.room, 'KWRT')
})
test('a race starts once there are two, and the next one when the last is over', () => {
  const s = sit()
  s.enter('p1', ['p1'])
  s.took()
  s.press('a')
  assert.deepEqual(s.took(), [])
  assert.equal(s.row('start').label, 'Waiting for players…')
  s.net.players.push('p2')
  s.press('a')
  assert.deepEqual(s.took(), ['start'])
  Object.assign(s.net, { status: 'playing' })
  s.press('a')
  assert.deepEqual(s.took(), [])
  s.meeting.phase = 'over'
  s.press('a')
  assert.deepEqual(s.took(), ['next'])
})
test('whoever takes over a room starts from what was chosen in it', () => {
  const s = sit({ room: { map: 'palm', hour: 'day', sky: 'dry', level: 'hard' } })
  s.meeting.setup = { map: 'timber', hour: 'night', sky: 'snow', level: 'hard', rivals: 3 }
  s.enter('p2', ['p1', 'p2'])
  Object.assign(s.net, { players: ['p2', 'p3'], leaderId: 'p2' })
  s.press()
  s.rooms.menu.select('sky')
  s.press('left')
  const q = s.asked.at(-1)[1]
  assert.deepEqual([q.map, q.hour], ['timber', 'night'])
  assert.notEqual(q.sky, 'snow')
})
test('what went wrong is said, and trying again is possible', async () => {
  const s = sit()
  s.net.quickMatch = async () => { s.asked.push(['quick']); Object.assign(s.net, { status: 'error', error: 'No server' }) }
  s.press('a')
  await tick()
  assert.equal(s.rooms.note, 'No server')
  s.press('a')
  assert.deepEqual(s.took().filter((q) => q === 'quick'), ['quick', 'quick'])
  // The room closed under a guest; an error that nobody asked for doesn't hide why.
  await tick()
  s.enter('p2', ['p1', 'p2'])
  Object.assign(s.net, { room: null, status: 'online', error: 'The host left the game.' })
  s.say('end')
  s.net.error = ''
  s.say('error')
  assert.equal(s.rooms.note, 'The host left the game.')
})
test('going back while it connects stays back: a room that comes later is left at once', () => {
  const s = sit()
  s.press('a')
  s.press('b')
  assert.equal(s.at.screen, 'title')
  s.took()
  s.come('p1', ['p1'])
  assert.deepEqual(s.took(), ['leave', 'disconnect'])
})
test('a quick match never lands among friends: the two ask for rooms of different sizes, and only the one in use is heard', () => {
  const made = [], line = createLine((max) => { const on = {}, net = { max, on: (t, f) => (on[t] = f), say: (t) => on[t]?.(), disconnect: () => (net.gone = true) }; made.push(net); return net }, 4), heard = []
  line.on('joined', () => heard.push(line.kind))
  assert.equal(line.max, 4)
  line.use('friends')
  assert.equal(line.max, 5)
  assert.ok(made.find((n) => n.max === 4).gone)
  made.forEach((n) => n.say('joined'))
  assert.deepEqual(heard, ['friends'])
  line.error = 'x'
  assert.equal(made.find((n) => n.max === 5).error, 'x')
})
test('every online screen fits every shape and text size', async () => {
  for (const [w, h] of [[1280, 800], [1423, 800], [1867, 800], [1280, 960]]) for (const scale of [1, 1.25, 1.5]) {
    const s = sit({ w, h, scale }), name = `${w}x${h} at ${scale}`
    const sound = (free = 0) => s.rooms.menu.items.map((it, i) => [it.id, s.rooms.menu.rect(i)]).forEach(([id, r], i, all) => {
      assert.ok(r.x >= -2 && r.y >= 0 && r.y + r.h <= h && r.x + r.w <= w + 1 - (id === 'back' ? 0 : free) && r.h >= 50, `${name}: ${id}`)
      for (const [other, q] of all.slice(i + 1)) assert.ok(r.x + r.w <= q.x + 1 || q.x + q.w <= r.x + 1 || r.y + r.h <= q.y + 1 || q.y + q.h <= r.y + 1, `${name}: ${id} over ${other}`)
    })
    sound()
    s.friends()
    sound()
    s.press('right')
    s.press('a')
    sound()
    for (let i = 0; i < 5; i++) s.press('a')
    s.come('p1', ['p1', 'p2'])
    s.press()
    // The drivers have the right side to themselves.
    sound(440)
  }
})
