import { test } from 'node:test'
import assert from 'node:assert/strict'

// The input runtime installs browser listeners when controls.js loads.
globalThis.addEventListener = () => {}
globalThis.document = { addEventListener }
const { createChallengeScreen } = await import('../clawplay.js')

function trial() {
  let button
  const events = []
  const input = {
    pads: [],
    pointer: { x: 0, y: 0, down: false },
    pressed: (key) => key === button,
    mode: 'keyboard'
  }
  const screen = createChallengeScreen({
    input,
    look: { rows: () => ({}) },
    view: { reset() {}, toTrack: () => [0, 0], event() {} },
    sounds: { event: ([kind]) => events.push(kind) },
    buzz() {},
    save: { data: { style: 'go' } },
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
  return { screen, input, events, advance }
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
