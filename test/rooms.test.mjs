// Run with: node --test test/rooms.test.mjs
// Playing online up to the race: getting into a room, who may choose what is raced, who starts it, and what is said when it goes wrong.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRaceDay } from '../menus.js'
import { createRooms } from '../rooms.js'

/** The screens with a connection that only writes down what is asked of it, and a room as the server would have it. */
function sit({ w = 1280, h = 800, scale = 1, auto = false, room = null } = {}) {
  const fit = { w, h, safe: { top: 0, right: 0, bottom: 0, left: 0 } }, ui = { px: (v) => Math.round(v * scale), glyph: () => 0 }, asked = [], on = {}, at = { screen: 'lobby' }
  const ask = (name) => (...a) => (asked.push([name, ...a]), Promise.resolve())
  const net = {
    status: 'idle', error: '', room: null, me: null, leaderId: null, players: [], rooms: [], minPlayers: 2, get isLeader() { return this.me !== null && this.me === this.leaderId },
    on: (type, f) => (on[type] ??= []).push(f), connect: ask('connect'), quickMatch: ask('quick'), host: ask('host'), join: ask('join'), refresh: ask('refresh'), start: ask('start'), disconnect: () => (asked.push(['disconnect']), Object.assign(net, { status: 'idle', room: null }))
  }
  const say = (type) => on[type]?.forEach((f) => f())
  const meeting = { setup: null, phase: null, say: (...a) => asked.push(a), leave: () => (asked.push(['leave']), Object.assign(net, { status: 'online', room: null, players: [] })) }
  const save = { data: { level: 'hard', room }, save() {} }
  const rooms = createRooms({ net, meeting, look: createRaceDay({ ui, fit }), ui, save, auto, here: () => at.screen === 'lobby', away: () => (at.screen = 'title'), turn: (menu, dt) => menu.update(now, dt) })
  let now = null
  const press = (button) => {
    const nav = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[button] ?? [0, 0]
    now = { navX: nav[0], navY: nav[1], pressed: (b) => b === button, pointer: null, mode: 'gamepad' }
    rooms.update(1 / 60)
  }
  const enter = (me, players) => (Object.assign(net, { status: 'room', room: 'KWRT', me, players, leaderId: players[0] }), say('joined'), press())
  rooms.open()
  return { rooms, net, meeting, save, asked, say, press, enter, at, fit, row: (id) => rooms.menu.items.find((it) => it.id === id), took: () => asked.splice(0).map((q) => q.join(' ')) }
}
const tick = () => new Promise((r) => setTimeout(r))

test('a quick race is two presses from the title, and is asked for once however often it is pressed', () => {
  const s = sit()
  s.press('a')
  s.press('a')
  assert.deepEqual(s.took(), ['quick'])
  assert.equal(s.rooms.note, 'Connecting…')
})
test('friends open a room, or pick one from the list, which keeps the one in hand as others come and go', async () => {
  const s = sit()
  s.press('right')
  s.press('a')
  await tick()
  s.net.status = 'online'
  s.press()
  assert.deepEqual(s.took(), ['connect', 'refresh'])
  s.net.rooms = [{ id: 'KWRT', players: 1, max: 4 }, { id: 'BHMD', players: 2, max: 4 }, { id: 'FULL', players: 4, max: 4 }]
  s.press()
  assert.deepEqual(s.rooms.menu.items.map((it) => it.label), ['Open a room', 'Room KWRT', 'Room BHMD', 'Back'])
  s.press('down')
  s.press('down')
  s.net.rooms = [{ id: 'AAAA', players: 1, max: 4 }, { id: 'BHMD', players: 3, max: 4 }]
  s.press()
  assert.equal(s.rooms.menu.selected.id, 'room:BHMD')
  s.press('a')
  assert.deepEqual(s.took(), ['join BHMD'])
})
test('whoever opened the room chooses, everyone sees it, and it is there again next time', () => {
  const s = sit({ room: { map: 'palm', hour: 'night', sky: 'fog', level: 'easy' } })
  s.enter('p1', ['p1'])
  const [first, q] = s.asked.splice(0)[0]
  assert.equal(first, 'setup')
  assert.deepEqual([q.map, q.hour, q.sky, q.level, q.rivals], ['palm', 'night', 'fog', 'easy', 3])
  s.rooms.menu.select('hour')
  s.press('right')
  assert.equal(s.asked.at(-1)[1].hour, 'day')
  assert.equal(s.save.data.room.hour, 'day')
})
test('a guest sees what will be raced and can change nothing, nor start it, nor leave by pressing A', () => {
  const s = sit()
  s.meeting.setup = { map: 'ring', hour: 'night', sky: 'meteor', level: 'brutal', rivals: 3 }
  s.enter('p2', ['p1', 'p2'])
  assert.deepEqual(['map', 'hour', 'sky', 'level'].map((id) => s.row(id).value), ['ring', 'night', 'meteor', 'brutal'])
  for (const b of ['a', 'up', 'left', 'a', 'down', 'right']) if (s.rooms.menu.selected.id !== 'back') s.press(b)
  assert.deepEqual(s.took(), [])
  assert.equal(s.row('start').label, 'Red starts the race')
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
  assert.deepEqual(s.took(), ['quick', 'quick'])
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
  Object.assign(s.net, { status: 'room', room: 'KWRT', me: 'p1', players: ['p1'], leaderId: 'p1' })
  s.say('joined')
  assert.deepEqual(s.took(), ['leave', 'disconnect'])
})
test('every online screen fits every shape and text size', async () => {
  for (const [w, h] of [[1280, 800], [1423, 800], [1867, 800], [1280, 960]]) for (const scale of [1, 1.25, 1.5]) {
    const s = sit({ w, h, scale }), name = `${w}x${h} at ${scale}`
    const sound = (free = 0) => s.rooms.menu.items.map((it, i) => [it.id, s.rooms.menu.rect(i)]).forEach(([id, r], i, all) => {
      assert.ok(r.x >= -2 && r.y >= 0 && r.y + r.h <= h && r.x + r.w <= w + 1 - (id === 'back' ? 0 : free) && r.h >= 50, `${name}: ${id}`)
      for (const [other, q] of all.slice(i + 1)) assert.ok(r.x + r.w <= q.x + 1 || q.x + q.w <= r.x + 1 || r.y + r.h <= q.y + 1 || q.y + q.h <= r.y + 1, `${name}: ${id} over ${other}`)
    })
    sound()
    s.press('right')
    s.press('a')
    await tick()
    s.net.status = 'online'
    s.net.rooms = Array.from({ length: 9 }, (_, i) => ({ id: `AAA${i}`, players: 1, max: 4 }))
    s.press()
    sound()
    s.enter('p1', ['p1', 'p2'])
    // The drivers have the right side to themselves.
    sound(440)
  }
})
