import { test } from 'node:test'
import assert from 'node:assert/strict'

// The input runtime installs browser listeners when controls.js loads.
globalThis.addEventListener = () => {}
globalThis.document = { addEventListener }
const { createChallengeScreen } = await import('../clawplay.js')

function trial(save = { data: { style: 'go' }, save() {} }) {
  let button
  const events = [], pages = []
  const input = {
    pads: [],
    pointer: { x: 0, y: 0, down: false },
    pressed: (key) => key === button,
    mode: 'keyboard'
  }
  const screen = createChallengeScreen({
    input,
    onPage: (page) => pages.push(page),
    look: { rows: () => ({}) },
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
  advance(70)
  assert.equal(screen.world.t, 0)
  advance(20)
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
    advance(42)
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
  advance(200)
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
  assert.ok(screen.world.enemies.every((q) => q.kind === 'wolf'))
  screen.start('run', false, 'palm')
  assert.equal(screen.world.track, 'claw')
  assert.equal(screen.world.ice, false)
})
