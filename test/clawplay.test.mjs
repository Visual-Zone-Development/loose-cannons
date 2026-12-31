import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FINISH } from '../claw.js'

// The input runtime installs browser listeners when controls.js loads.
const listeners = {}
globalThis.addEventListener = (event, fn) => (listeners[event] ??= []).push(fn)
globalThis.document = { addEventListener }
const { createChallengeScreen } = await import('../clawplay.js')

function trial(save = { data: { style: 'go' }, save() {} }) {
  let button
  const events = [],
    pages = []
  const input = {
    pads: [],
    pointer: { x: 0, y: 0, down: false },
    pressed: (key) => key === button,
    mode: 'keyboard'
  }
  const screen = createChallengeScreen({
    input,
    onPage: (page) => pages.push(page),
    look: { rows: () => ({}), cards: () => ({}) },
    view: { reset() {}, toTrack: () => [0, 0], event() {} },
    sounds: { event: ([kind]) => events.push(kind) },
    buzz() {},
    save,
    settings: { data: {} },
    pauseButton: () => ({ x: 100, y: 0, w: 40, h: 40 }),
    fit: { w: 1280, h: 800 },
    turn: () => button
  })
  const advance = (frames, key) => {
    button = key
    for (let i = 0; i < frames; i++) screen.update(1 / 60)
    button = undefined
  }
  return { screen, input, events, advance, pages }
}

test('Both draws lock before the timer starts and pause freezes the reveal', () => {
  const { screen, events, advance } = trial()
  screen.start('run')
  const { challenge } = screen.world
  advance(60)
  assert.deepEqual(events, ['loaded'])
  screen.pause()
  advance(300)
  assert.deepEqual(events, ['loaded'])
  advance(1, 'resume')
  advance(45)
  assert.deepEqual(events, ['loaded', 'loaded'])
  advance(1, 'rb')
  assert.equal(challenge.gun, challenge.loadout[1])
  // Almost 3.5 seconds after the last lock the full hand is still visible.
  advance(183)
  assert.equal(screen.world.t, 0)
  advance(20)
  assert.equal(screen.world.t, 0)
  assert.equal(events.filter((kind) => kind === 'light').length, 1)
  screen.pause()
  advance(170)
  advance(1, 'resume')
  advance(112)
  assert.equal(events.filter((kind) => kind === 'light').length, 3)
  assert.ok(screen.world.t > 0)
  assert.equal(events.filter((kind) => kind === 'go').length, 1)
})

test('Keyboard, controller and pause offer the same three choices and retries retain them', () => {
  const { screen, input, advance } = trial()
  for (const mode of ['run', 'boss', 'swarm']) {
    screen.start(mode)
    const { challenge } = screen.world
    const guns = challenge.loadout
    assert.equal(challenge.gun.id, 'twin')
    advance(20)
    advance(1, 'lb')
    assert.equal(challenge.gun, guns[2])
    input.mode = 'gamepad'
    input.pads = [{ connected: true, pressed: (key) => key === 'y', released: () => false }]
    advance(1)
    assert.equal(challenge.gun.id, 'twin')
    input.mode = 'keyboard'
    advance(1, 'rb')
    screen.pause()
    const picker = screen.menu.items.find((item) => item.id === 'weapon')
    assert.deepEqual(
      picker.options.map((o) => o.label),
      guns.map((g) => g.label)
    )
    screen.retry()
    assert.equal(screen.world.challenge.loadout, guns)
    assert.equal(screen.world.challenge.gun, guns[1])
    advance(mode === 'run' ? 125 : 42)
    assert.ok(screen.world.t > 0)
  }
})

test('Previews and retries keep the draw. New runs, including after relaunch, advance it', () => {
  const save = { data: { style: 'go' }, save() {} }
  const { screen, advance } = trial(save)
  screen.open()
  assert.equal(save.data.clawRun, undefined)
  screen.start('run')
  const first = screen.world.challenge.loadout
  screen.retry()
  assert.deepEqual(screen.world.challenge.loadout, first)
  assert.equal(save.data.clawRun, 1)
  screen.pause()
  advance(1, 'run')
  const second = screen.world.challenge.loadout
  assert.notDeepEqual(second, first)
  advance(425)
  screen.world.time = 10
  advance(85)
  assert.equal(screen.page, 'result')
  assert.equal(screen.menu.items[0].id, 'run')
  advance(1, 'run')
  const third = screen.world.challenge.loadout
  const other = trial(save).screen
  other.start('boss')
  assert.equal(new Set([first, second, third, other.world.challenge.loadout].map((guns) => guns.map((g) => g.id).join(','))).size, 4)
  assert.equal(save.data.clawRun, 4)
})

test('The full run pauses during the draw, with access to practice and resume', () => {
  const { screen, pages, advance } = trial()
  screen.start('run')
  advance(1, 'menu')
  advance(1, 'resume')
  advance(1, 'menu')
  advance(1, 'choose')
  advance(1, 'boss')
  assert.deepEqual(pages, ['drive', 'pause', 'drive', 'pause', 'choose', 'drive'])
  assert.equal(screen.world.mode, 'boss')
})

test('Pinewood practice and retry stay on the selected course and preserve the draw', () => {
  const { screen, advance } = trial()
  screen.start('run', false, 'pinewood')
  assert.equal(screen.world.track, 'icebreaker')
  advance(1, 'menu')
  advance(1, 'choose')
  advance(1, 'swarm')
  const draw = screen.world.challenge.loadout
  advance(1, 'rb')
  screen.retry()
  assert.deepEqual(screen.world.challenge.loadout, draw)
  assert.equal(screen.world.challenge.gun.id, draw[1].id)
  assert.deepEqual(
    screen.world.enemies.map((q) => q.kind),
    ['leader', 'wolf', 'wolf']
  )
  screen.start('run', false, 'palm')
  assert.equal(screen.world.track, 'claw')
  assert.equal(screen.world.ice, false)
})

test('Boss cards start either full run without drawing during selection, pause or switching', () => {
  const save = { data: { style: 'go' }, save() {} }
  const { screen, advance } = trial(save)
  screen.pick()
  assert.deepEqual(
    screen.menu.items.map((q) => q.id),
    ['pinewood', 'palm', 'back']
  )
  screen.menu.select('palm')
  screen.retry()
  advance(1, 'menu')
  advance(1, 'resume')
  assert.equal(screen.menu.selected.id, 'palm')
  assert.equal(save.data.clawRun, undefined)
  advance(1, 'palm')
  assert.equal(screen.world.track, 'claw')
  assert.equal(screen.world.mode, 'run')
  advance(1, 'menu')
  advance(1, 'choose')
  advance(1, 'pick')
  assert.equal(save.data.clawRun, 1)
  advance(1, 'pinewood')
  assert.equal(save.data.clawRun, 2)
  assert.equal(screen.world.track, 'icebreaker')
  assert.equal(screen.world.mode, 'run')
})

test('The car moves past the finish before results, while practice clears stay in the arena', () => {
  for (const course of ['palm', 'pinewood']) {
    const { screen, advance } = trial()
    screen.start('run', false, course)
    screen.retry()
    const w = screen.world,
      s = w.cars[0].s
    Object.assign(w, { cleared: 2, t: 90, splits: { swarm: 12, boss: 24 } })
    Object.assign(s, { x: FINISH - 1, vx: 580 })
    advance(120)
    const time = w.time
    assert.ok(time > 90)
    advance(45)
    assert.equal(screen.page, 'drive')
    assert.ok(s.x > FINISH + 150)
    assert.equal(w.time, time)
    advance(40)
    assert.equal(screen.page, 'result')
    assert.equal(w.time, time)
    screen.start('boss')
    screen.retry()
    const practice = screen.world
    practice.time = 10
    practice.cars[0].s.vx = 400
    const x = practice.cars[0].s.x
    advance(120)
    assert.equal(screen.page, 'result')
    assert.equal(practice.cars[0].s.x, x)
  }
})

test('Only accelerating in the launch window gives a boost. No movement before go', () => {
  const { screen, advance, events } = trial()
  const throttle = (down) => listeners[down ? 'keydown' : 'keyup'].forEach((fn) => fn({ code: 'KeyD', preventDefault() {} }))
  for (const timed of [false, true]) {
    screen.start('run')
    screen.retry()
    if (!timed) throttle(true)
    advance(110)
    if (timed) throttle(true)
    advance(6)
    assert.equal(screen.world.t, 0)
    assert.equal(screen.world.cars[0].s.x, 200)
    advance(4)
    assert.equal(screen.world.cars[0].s.boost > 0, timed)
    throttle(false)
  }
  assert.equal(events.filter((k) => k === 'boost').length, 1)
})
