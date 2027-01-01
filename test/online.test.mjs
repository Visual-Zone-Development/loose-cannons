// Run with: node --test test/online.test.mjs
// Races with other people: what goes over the line and comes off it, a copy that runs ahead on a bad line, several rooms at once,
// and players who leave, fall silent or send nonsense.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enter, newWorld, stepWorld } from '../combat.js'
import { battler } from '../battle.js'
import { racer, SKILL } from '../race.js'
import { setTrack } from '../sim.js'
import { goodTrack } from '../maker.js'
import rules, { ONLINE, choose, worldOf } from '../server-rules.js'
import { createRunner, LEAD, newRun, read, tell } from '../bossrun.js'
import { runLoadout } from '../claw.js'
import { createAhead, createDeciding } from '../online.js'
import { CLOCKS, INPUT, IS, LEFT, MOVING, RARE, packInput, readWorld, unpackEvent, unpackInput, writeWorld } from '../wire.js'

/** As the server sends it: JSON, with numbers to two places. */
const sent = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x)))
/** A good driver who shoots at whoever is near. */
function drive(w, me) {
  const I = w.crown ? battler(w, me) : racer(w, me, SKILL[0]), near = (c) => Math.hypot(c.s.x - me.s.x, c.s.y - me.s.y), foe = w.cars.filter((c) => c !== me && !(c.spin > 0)).sort((a, b) => near(a) - near(b))[0]
  if (foe && near(foe) < 400) {
    const a = Math.atan2(foe.s.y - me.s.y, foe.s.x - me.s.x)
    Object.assign(I, { ax: Math.cos(a), ay: Math.sin(a), fire: true })
  }
  return I
}
/** Rules, a room, and copies of the game at the end of lines `ms` long that wobble by `jitter`. */
function meet({ map = 'picnic', sky = 'dry', rivals = 2, people = 2, ms = 60, jitter = 30, seed = 5 } = {}) {
  let n = seed, now = 0
  const dice = () => (n = (n * 16807) % 2147483647) / 2147483647, post = [], ids = Array.from({ length: people }, (_, i) => `p${i + 1}`)
  const line = () => { let last = 0; return (f) => post.push([(last = Math.max(last, now + ms + dice() * jitter)), f]) }
  const copies = ids.map((id) => ({ id, up: line(), down: line(), own: [], others: [], ev: [], shown: [] }))
  const room = { state: {}, players: [...ids], inputs: Object.fromEntries(ids.map((id) => [id, {}])), away: [], data: {}, said: [], event: (name, d) => { const e = sent(d); room.said.push(...e.ev.map((q) => unpackEvent(room.data.w, q))); for (const c of copies) c.down(() => c.ev.push(...e.ev)) } }
  rules.create(room)
  room.state.setup = { map, sky, hour: 'day', level: 'hard', rivals }
  // The game is drawn by lot: always the same one here.
  const chance = Math.random
  Math.random = dice
  rules.start(room)
  Math.random = chance
  return {
    room, copies,
    run(seconds, { each } = {}) {
      for (const end = now + seconds * 1000; now < end;) {
        now += 1000 / ONLINE.tickRate
        for (const q of post.filter(([at]) => at <= now).sort((a, b) => a[0] - b[0])) q[1]()
        post.splice(0, post.length, ...post.filter(([at]) => at > now))
        rules.update(room, 1 / ONLINE.tickRate)
        if (Math.round(now / (1000 / 60)) % 2 === 0) { const s = sent(room.state); for (const c of copies) c.down(() => (c.state = s)) }
        for (const c of copies) {
          if (!c.state || c.off) continue
          if (!c.game) {
            c.game = createAhead(c.state.game, c.state.seats[c.id])
            c.up(() => rules.event(room, { name: 'ready', data: c.state.game.no, from: c.id }))
          }
          if (c.state.phase === 'wait') continue
          const w = c.game.world, was = w.cars.map(({ s }) => [s.x, s.y]), tick = c.game.tick
          c.game.read(c.state.race, c.state.acts, c.state.early[c.id])
          if (tick && tick === c.game.tick) w.cars.forEach(({ id, s }, i) => (id === w.me ? c.own : c.others).push(Math.hypot(s.x - was[i][0], s.y - was[i][1])))
          const says = c.game.advance(1 / 60, () => packInput(drive(w, w.cars[w.me])))
          c.shown.push(...c.game.happened(), ...c.game.told(c.ev.splice(0)))
          if (says) c.up(() => (room.inputs[c.id] = sent(says)))
        }
        each?.(now / 1000)
      }
    }
  }
}
const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor(list.length * share)]

test('everything about a car is sent, or known to need no sending', () => {
  for (const [map, more] of [['timber', { storm: 'rain' }], ['ring', {}], [goodTrack(13), { event: 'ufo' }], ['palm', { event: 'quake' }]]) {
    setTrack(map)
    const w = newWorld({ guns: true, rivals: 3, seed: 3, ...more })
    for (let i = 0; i < 120 * 30; i++) (stepWorld(w, null, 'go'), (w.ev.length = 0))
    const known = { car: new Set([...RARE.car, ...CLOCKS.left, ...CLOCKS.gone, ...IS.car, ...LEFT.car]), s: new Set([...MOVING, ...RARE.s, ...IS.s, ...LEFT.s]) }
    for (const c of w.cars) assert.deepEqual([...Object.keys(c).filter((k) => !known.car.has(k)), ...Object.keys(c.s).filter((k) => !known.s.has(k))], [], map)
  }
})
test('a world read off the line goes on as the one it was written from', () => {
  for (const [map, sky] of [['picnic', 'rain'], ['pinewood', 'snow'], ['timber', 'fog'], ['lantern', 'meteor'], ['picnic', 'quake'], ['driftwood', 'ufo'], ['ring', 'rain'], ['river', 'quake'], ['ring', 'dry']]) {
    const m = meet({ map, sky, people: 1, rivals: 3 }), from = (m.run(20), m.room.data.w), copy = Object.assign(worldOf(m.room.state.game), { guest: true })
    const { race } = sent(m.room.state)
    enter(copy)
    readWorld(copy, race)
    assert.equal(copy.shots.length, from.shots.length)
    const gap = () => Math.max(...from.cars.map((c, i) => Math.hypot(c.s.x - copy.cars[i].s.x, c.s.y - copy.cars[i].s.y)))
    assert.ok(gap() < 0.01, `${map}: ${gap()} off at once`)
    from.cars.forEach((c, i) => {
      for (const k of ['health', ...(from.crown ? [] : ['prog']), 'air', 'height', 'spin', 'held', 'load', 'chain']) assert.ok(Math.abs((c[k] ?? 0) - copy.cars[i][k]) < 0.6, `${map}: ${k} ${c[k]} and ${copy.cars[i][k]}`)
      assert.equal(copy.cars[i].s.on, c.s.on)
    })
    // The same presses in both for a quarter of a second, the longest a copy runs ahead: the same place.
    from.guest = true
    for (let i = 0; i < 30; i++) {
      const acts = from.cars.map((c) => ({ I: drive(from, c), style: 'go' }))
      for (const w of [from, copy]) (enter(w), stepWorld(w, (c) => acts[c.id]))
    }
    assert.ok(gap() < 3, `${map}, ${sky}: ${gap()} off after a quarter of a second`)
  }
})
test('presses come through as they were, in every way of steering, and nonsense is nothing pressed', () => {
  for (const style of ['go', 'steer', 'classic']) {
    const I = { mx: 0.31, my: -0.77, thr: 0.5, brake: 0.25, drift: true, ax: Math.cos(2), ay: Math.sin(2), fire: true }, back = unpackInput(packInput(I, style))
    assert.equal(back.style, style)
    for (const k of ['mx', 'my', 'ax', 'ay']) assert.ok(Math.abs(back.I[k] - I[k]) < 0.001, k)
    for (const k of ['thr', 'brake']) assert.ok(Math.abs(back.I[k] - I[k]) < 0.01, k)
    assert.ok(back.I.drift && back.I.fire)
  }
  const still = unpackInput(packInput({ mx: 0, my: 0, ax: 0, ay: 0 })).I
  assert.deepEqual([still.mx, still.my, still.ax, still.ay], [0, 0, 0, 0], 'a stick let go is let go')
  for (const bad of [null, 7, '', 'x', '!!!!!!!!!', 'A'.repeat(400), {}]) assert.equal(unpackInput(bad).I.fire, false)
})
test('on a bad line your own car goes where you steered it, and everyone sees the same race', () => {
  for (const [map, sky] of [['picnic', 'rain'], ['ring', 'dry'], ['pinewood', 'snow']]) {
    const m = meet({ map, sky })
    m.run(40)
    for (const c of m.copies) {
      assert.ok(at(c.own, 0.95) < 1, `${map}: own car put right by ${at(c.own, 0.95)}`)
      assert.ok(at(c.others, 0.95) < 12, `${map}: others put right by ${at(c.others, 0.95)}`)
      // Ahead of the news by about as long as a press takes to get there and be told of.
      assert.ok(c.game.tick - c.state.race.tick < 40, `${c.game.tick - c.state.race.tick} steps ahead`)
      assert.equal(m.room.data.w.cars[c.game.world.me].bot, false)
    }
  }
})
test('a shot is seen and heard once by whoever fires it, and by everyone else', () => {
  const m = meet({ map: 'ring', rivals: 0 })
  m.run(25)
  const count = (list, kind, id) => list.filter((e) => e[0] === kind && (id === undefined || e[1].id === id)).length
  for (const [me, c] of m.copies.entries()) {
    const theirs = count(m.room.said, 'shot', 1 - me), own = count(m.room.said, 'shot', me), heard = count(c.shown, 'shot', me)
    assert.ok(own > 10)
    assert.ok(Math.abs(count(c.shown, 'shot', 1 - me) - theirs) <= 1, 'the other car, as it was decided')
    // Your own sound at once, so now and then one that in the end was never fired: you were wrecked a moment before.
    assert.ok(heard >= own - 1 && heard <= own + Math.max(4, own * 0.15), `${own} fired, ${heard} heard`)
    assert.ok(Math.abs(count(c.shown, 'out') - count(m.room.said, 'out')) <= 1)
  }
})
test('several rooms on different maps run at once, each as it would alone', () => {
  const games = ['picnic', 'ring', 'timber'].map((map, i) => ({ map, good: -1, seed: 11 + i, hour: 'day', level: 'hard', storm: i === 2 ? 'fog' : null, event: null, people: 1, rivals: 3 }))
  const places = (w) => w.cars.map(({ s }) => [s.x, s.y])
  const alone = games.map((g) => {
    const w = worldOf(g)
    for (let i = 0; i < 120 * 12; i++) stepWorld(w, null, 'go')
    return places(w)
  })
  const all = games.map(worldOf)
  for (let i = 0; i < 120 * 12; i++) for (const w of all) (enter(w), stepWorld(w, null, 'go'))
  assert.deepEqual(all.map(places), alone)
})
test('the race waits for every copy to be ready, but not for ever', () => {
  const m = meet()
  m.copies[1].off = true
  m.run(3)
  assert.equal(m.room.state.phase, 'wait')
  m.copies[1].off = false
  m.run(2)
  assert.equal(m.room.state.phase, 'race')
  const n = meet()
  n.copies[1].off = true
  n.run(ONLINE.ready + 1)
  assert.equal(n.room.state.phase, 'race')
})
test('the computer drives for whoever falls silent or leaves, and gives the wheel back', () => {
  const m = meet({ rivals: 1 }), car = () => m.room.data.w.cars[1]
  m.run(12)
  assert.equal(car().bot, false)
  const [, b] = m.copies, from = car().prog
  b.off = true
  m.run(6)
  assert.equal(car().bot, true)
  assert.ok(car().prog > from + 80, 'it drives on')
  b.off = false
  m.run(2)
  assert.equal(car().bot, false)
  m.room.players = ['p1']
  rules.leave(m.room, 'p2')
  b.off = true
  m.run(75)
  assert.equal(m.room.state.phase, 'over')
  assert.equal(m.room.state.table.length, 3)
})
test('a race ends with everyone in, or a while after the first; then the leader, and only the leader, starts the next', () => {
  const m = meet({ sky: 'dry', rivals: 1 })
  m.run(80)
  const { state } = m.room, [first] = state.table
  assert.equal(state.phase, 'over')
  assert.ok(first[1] > 40 && first[1] < 80)
  const say = (name, data, isLeader) => rules.event(m.room, { name, data, from: isLeader ? 'p1' : 'p2', isLeader })
  say('setup', { map: 'river' }, false)
  say('next', null, false)
  assert.equal(state.game.no, 1)
  say('setup', { map: 'river', sky: 'quake', rivals: 0 }, true)
  say('next', null, true)
  assert.deepEqual([state.game.no, state.game.map, state.game.event, state.phase], [2, 'river', 'quake', 'wait'])
  m.copies.forEach((c) => (c.game = null))
  m.run(3)
  say('setup', { map: 'picnic' }, true)
  assert.equal(state.setup.map, 'river', 'nothing changes while it runs')
})
/** A room of two whose races are over as soon as they are asked to be: order is who comes in, first to last. */
function cupRoom(setup) {
  const room = { state: {}, players: ['p1', 'p2'], inputs: { p1: {}, p2: {} }, away: [], data: {}, event() {} }, event = (name, data, from = 'p1') => rules.event(room, { name, data, from, isLeader: from === room.players[0] })
  rules.create(room)
  event('setup', { game: 'cup', level: 'hard', rivals: 3, ...setup })
  rules.start(room)
  return { room, event, state: room.state, over(order) {
    for (const id of room.players) event('ready', room.state.game.no, id)
    rules.update(room, 1 / ONLINE.tickRate)
    order.forEach((id, i) => (room.data.w.cars[id].time = 40 + i))
    for (let i = 0; i < 3 && room.state.phase !== 'over'; i++) rules.update(room, 1 / ONLINE.tickRate)
    assert.equal(room.state.phase, 'over')
  } }
}
test('a cup is three races for points, on its own maps, under one sky that grows, and then the next game is chosen again', () => {
  const { state, event, over } = cupRoom({ cup: 'sunset' }), skies = []
  for (const [i, map] of ['driftwood', 'pinewood', 'lantern'].entries()) {
    assert.deepEqual([state.game.map, state.game.stage, state.cup.race], [map, i, i])
    skies.push([state.game.storm, state.game.event, state.game.hour].join())
    // Every copy makes the same storm, as strong as the race it is in.
    assert.equal(worldOf(sent(state.game)).storm.stage, i)
    over([1, 0, 2, 3])
    // Nothing can be changed in the middle of it, and only the leader goes on.
    if (i < 2) event('setup', { map: 'palm' })
    event('next', null, 'p2')
    assert.equal(state.phase, 'over')
    if (i < 2) event('next')
  }
  assert.equal(new Set(skies).size, 1)
  assert.deepEqual(state.cup.points, [21, 30, 12, 6])
  assert.deepEqual(state.cup.table.map(([id]) => id), [1, 0, 2, 3])
  assert.deepEqual(state.cup.came[0], [2, 2, 2])
  event('setup', { map: 'palm' })
  event('next')
  assert.deepEqual([state.game.map, state.game.stage, state.cup], ['palm', null, null])
})
test('a cup of new tracks has another each time, a cup of your own its three races, and Chaos one disaster', () => {
  const made = cupRoom({ cup: 'surprise' }), seen = [made.state.game.good]
  for (let i = 0; i < 2; i++) made.over([0, 1, 2, 3]), made.event('next'), seen.push(made.state.game.good)
  assert.equal(new Set(seen).size, 3)
  assert.ok(seen.every((q) => q >= 0))
  assert.ok(cupRoom({ cup: 'chaos' }).state.game.event)
  const races = [{ map: 'palm', hour: 'night', sky: 'fog' }, { map: 'timber', hour: 'day', sky: 'quake' }, { map: 'picnic', hour: 'day', sky: 'dry' }], own = cupRoom({ cup: 'mine', races })
  for (const q of races) {
    const { map, hour, storm, event } = own.state.game
    assert.deepEqual({ map, hour, sky: storm ?? event ?? 'dry' }, q)
    own.over([0, 1, 2, 3])
    own.event('next')
  }
})
test('whoever leaves in the middle of a cup leaves their car and its points to the computer, and nobody changes cars', () => {
  const { room, state, over, event } = cupRoom({ cup: 'sunny' })
  over([0, 1, 2, 3])
  room.players = ['p2']
  rules.leave(room, 'p1')
  event('next', null, 'p2')
  assert.equal(state.seats.p2, 1)
  over([1, 0, 2, 3])
  assert.equal(room.data.w.cars[0].bot, true)
  assert.equal(room.data.w.cars[1].bot, false)
  assert.deepEqual(state.cup.points, [17, 17, 8, 4])
  // Level: the better last race.
  assert.equal(state.cup.table[0][0], 1)
})
test('whatever a copy sends, the race goes on', () => {
  const m = meet({ rivals: 0 })
  m.run(3)
  m.copies.forEach((c) => (c.off = true))
  const junk = [null, 5, 'x', {}, { t: 1e9, q: 'x' }, { t: -4, q: 'A'.repeat(INPUT) }, { t: NaN, q: null }, { t: 1e6, q: 'é'.repeat(INPUT * 3) }, { t: 4000, q: '\u0000'.repeat(9) }]
  for (const q of junk) {
    m.room.inputs.p2 = q
    for (const name of ['setup', 'next', 'ready', 'what']) rules.event(m.room, { name, data: q, from: 'p2', isLeader: false })
    m.run(0.2)
  }
  assert.ok(m.room.data.w.cars.every(({ s }) => Number.isFinite(s.x) && Number.isFinite(s.vx)))
  const usual = { game: 'race', cup: 'sunny', races: null, map: 'picnic', hour: 'day', sky: 'dry', level: 'hard', rivals: 3 }
  assert.deepEqual(choose({ map: '__proto__', hour: 9, sky: [], level: 'constructor', rivals: 'lots' }), usual)
  assert.deepEqual(choose({ game: 'toString', cup: '__proto__', races: 7 }), usual)
  assert.deepEqual(choose({ game: 'cup', cup: 'mine', races: [{ map: 'x' }, null, { sky: 'nope' }, 4] }).races.map((q) => q.map).length, 3)
})
test('where there is no server, one copy decides and plays its own race as it is', () => {
  const said = [], net = { me: 'h', players: ['h', 'g'], away: [], inputs: { h: {}, g: {} }, state: {}, slot: (id) => net.players.indexOf(id), event: (name) => said.push(name) }, d = createDeciding(net)
  d.create()
  d.start()
  d.event({ name: 'ready', data: 1, from: 'h' })
  d.event({ name: 'ready', data: 1, from: 'g' })
  for (let i = 0; i < 60 * 12; i++) d.advance(1 / 60, () => packInput(drive(d.world, d.world.cars[0])))
  assert.ok(d.world.cars[0].prog > 100)
  assert.ok(d.happened().some((e) => e[0] === 'go') && said.includes('race'))
})

/** A room of two in a boss challenge; say(id, run) is what that player's copy reports. */
function bossRoom(setup = {}) {
  const c = cupRoom({ game: 'boss', boss: 'palm', ...setup }), { room, state } = c
  const ready = () => room.players.forEach((id) => c.event('ready', state.game.no, id)), run = (secs) => {
    for (let i = 0; i < secs * ONLINE.tickRate; i++) rules.update(room, 1 / ONLINE.tickRate)
  }
  const at = (more = {}) => Object.assign(newRun('palm', runLoadout(0)), more), say = (id, q) => (room.inputs[id] = { no: state.game.no, run: q })
  const won = (time) => tell(at({ time, t: time, cleared: 2 }))
  return { ...c, ready, run, at, say, won, of: (car) => read(state.runs[car]) }
}
test('a boss challenge starts for everyone at once, and the computer runs the same course against the clock', () => {
  const b = bossRoom()
  assert.deepEqual([b.state.game.boss, b.state.game.people, b.state.game.rivals, b.state.phase], ['palm', 2, 2, 'wait'])
  b.event('ready', b.state.game.no, 'p1')
  b.run(1)
  assert.equal(b.state.phase, 'wait')
  b.ready()
  b.run(LEAD - 0.1)
  assert.deepEqual([0, 1, 2, 3].map((car) => b.of(car).t), [0, 0, 0, 0])
  b.run(5)
  assert.ok(b.of(2).x > 800 && b.of(3).x > 800)
  assert.ok(Math.abs(b.of(2).t - (b.state.t - LEAD)) < 0.05)
  const w = b.at({ t: 4 })
  w.cars[0].s.x = 2000
  b.say('p2', tell(w))
  b.run(0.1)
  assert.deepEqual([b.of(1).x, b.of(0).x], [2000, b.of(0).x])
})
test('a run never goes back a stretch, and nobody is in before the clock allows it, whatever their copy says', () => {
  const b = bossRoom()
  b.ready()
  b.run(LEAD + 20)
  for (const junk of [null, 7, [], ['x'], tell(b.at()).map(() => NaN), b.won(30), b.won(0.01)]) {
    b.say('p1', junk)
    b.run(0.1)
    assert.equal(b.of(0).time, 0)
  }
  b.say('p1', tell(b.at({ cleared: 1 })))
  b.run(0.1)
  b.say('p1', tell(b.at()))
  b.run(0.1)
  assert.equal(b.of(0).leg, 2)
  // Of the game before.
  b.room.inputs.p1 = { no: b.state.game.no - 1, run: tell(b.at({ cleared: 2 })) }
  b.run(0.1)
  assert.equal(b.of(0).leg, 2)
})
test('a boss challenge is over once everyone is in, or a while after the first, and the quickest wins', () => {
  const both = bossRoom()
  both.ready()
  both.run(LEAD + 60)
  both.say('p1', both.won(58))
  both.run(1)
  assert.equal(both.state.phase, 'race')
  both.say('p2', both.won(56))
  both.run(8)
  assert.equal(both.state.phase, 'over')
  assert.deepEqual(both.state.table.slice(0, 2), [[1, 56], [0, 58]])
  assert.ok(both.state.table.slice(2).every(([, time]) => time > 58), 'the computer finished its own runs')
  both.event('next')
  assert.deepEqual([both.state.phase, both.state.game.no, both.state.table], ['wait', 2, null])

  const one = bossRoom()
  one.ready()
  one.run(LEAD + 60)
  one.say('p1', one.won(58))
  one.run(ONLINE.boss.after - 5)
  assert.equal(one.state.phase, 'race')
  one.run(12)
  assert.equal(one.state.phase, 'over')
  assert.deepEqual(one.state.table.at(-1), [1, 0])
})
test('the computer takes a run on from where whoever left was seen', () => {
  const b = bossRoom({ rivals: 0 }), r = createRunner({ course: 'palm', draw: b.state.game.draw, level: 'hard', seed: 1, car: 1 })
  b.ready()
  b.run(LEAD + 40)
  r.until(40)
  b.say('p2', r.tell())
  b.run(0.1)
  const was = b.of(1)
  b.room.players = ['p1']
  b.run(20)
  const now = b.of(1)
  assert.ok(now.leg > was.leg || now.x !== was.x || now.left !== was.left)
  b.run(20)
  b.say('p1', b.won(75))
  b.run(8)
  assert.equal(b.state.phase, 'over')
  assert.ok(b.state.table.every(([, time]) => time > 0))
})
test('a cup ends with a boss for the same points if the host asked for one, and with its third race if not', () => {
  const c = bossRoom({ game: 'cup', cup: 'sunny', finale: 'palm' })
  for (let i = 0; i < 3; i++) {
    assert.ok(!c.state.game.boss)
    c.over([0, 1, 2, 3])
    c.event('next')
  }
  assert.deepEqual([c.state.game.boss, c.state.cup.race, c.state.cup.table?.length], ['palm', 3, 4])
  assert.deepEqual(c.state.cup.points, [30, 21, 12, 6])
  c.ready()
  c.run(LEAD + 60)
  c.say('p1', c.won(58))
  c.say('p2', c.won(56))
  c.run(8)
  assert.equal(c.state.phase, 'over')
  assert.deepEqual(c.state.cup.points.slice(0, 2), [37, 31])
  c.event('next')
  assert.deepEqual([c.state.cup.race, c.state.game.boss ?? null], [0, null])
  assert.equal(choose({ game: 'cup' }).finale, 'none')
  assert.equal(choose({ game: 'cup', finale: 'constructor' }).finale, 'none')
  assert.equal(choose({ game: 'boss', boss: '__proto__' }).boss, 'pinewood')
  const none = cupRoom({ cup: 'sunny', finale: 'none' })
  assert.equal(none.state.cup.rounds, 3)
})
