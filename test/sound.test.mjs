// The sounds and the music, played into an audio system that only takes notes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { CUTS, RATE } from '../sounds/cuts.js'
import { createCarSounds, revs } from '../sound.js'
import { createMusic, tuneFor } from '../music.js'
import { GUNS } from '../guns.js'
import { newWorld, stepWorld } from '../combat.js'
import { KART, setTrack } from '../sim.js'
import { racer } from '../race.js'
import '../maker.js'

const at = (file) => new URL(`../${file}`, import.meta.url)

/** An audio system that keeps a list of what was started, and every gain it handed out. */
function deaf() {
  const started = [], gains = []
  // As a browser does: anything but a number is refused.
  const param = (value = 0) => ({ get value() { return value }, set value(v) { if (!Number.isFinite(v)) throw new TypeError(`not a number: ${v}`); value = v }, setValueAtTime(v) { this.value = v }, setTargetAtTime(v) { this.value = v }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} })
  const node = (more = {}) => ({ connect: (to) => to, ...more })
  const source = (type) => () => {
    const q = node({ type, playbackRate: param(1), frequency: param(), start(when, from) { started.push({ q, type, from }) }, stop() { q.stopped = true } })
    return q
  }
  const buffer = (channels, length, sampleRate) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] }
  }
  const ctx = {
    currentTime: 1, sampleRate: 8000, createBuffer: buffer, createOscillator: source('note'), createBufferSource: source('buffer'),
    createGain: () => { const g = node({ gain: param(1) }); gains.push(g); return g },
    createBiquadFilter: () => node({ frequency: param(), Q: param(), gain: param() }), createConvolver: () => node(), createWaveShaper: () => node(),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), attack: param(), release: param(), knee: param() })
  }
  const total = Math.max(...Object.values(CUTS).map(([from, long]) => from + long))
  const loaded = []
  return { ctx, started, gains, loaded, unlocked: true, buses: { sfx: node(), music: node() }, load: async (url) => (loaded.push(url.split('/').pop()), url.endsWith('.wav') ? buffer(1, total, RATE) : buffer(2, 8000 * 60, 8000)) }
}
const settle = () => new Promise((r) => setTimeout(r, 0))

/** Everything the game can say happened, from the code that says it. */
const HAPPENS = new Set(['sim', 'combat', 'tools', 'guns', 'race', 'storm', 'events', 'battle'].flatMap((f) => [...readFileSync(at(`${f}.js`), 'utf8').matchAll(/ev\.push\(\['([a-z]+)'/g)].map((m) => m[1])))

test('everything that happens in a race can be heard', async () => {
  // Said another way on screen or by another sound: a chain is a boost, an event is announced like a twist, a bolt is thunder, a storm is thunder far off.
  for (const quiet of ['chain', 'bolt', 'storm', 'event']) HAPPENS.delete(quiet)
  const audio = deaf(), sounds = createCarSounds(audio)
  await sounds.ready
  assert.ok(HAPPENS.size > 25)
  for (const e of [...HAPPENS, 'stage', 'thunder', 'move', 'pick', 'back', 'sold']) {
    const before = audio.started.length
    sounds.event(e === 'shot' ? [e, {}, 'blaster'] : e === 'crunch' ? [e, {}, 300] : [e, 300, {}, 0, 'tyres'])
    assert.ok(audio.started.length > before, e)
  }
})

test('what whole races say, just as they say it, never trips the sound up', async () => {
  const audio = deaf(), sounds = createCarSounds(audio), heard = new Set()
  await sounds.ready
  for (const event of ['quake', 'meteor', 'ufo']) {
    setTrack('picnic')
    const w = newWorld({ guns: true, rivals: 3, event, stage: 2, seed: 3, level: 'hard' })
    while (!w.cars[0].time && w.t < 150) {
      stepWorld(w, racer(w, w.cars[0]), 'go', KART)
      audio.ctx.currentTime = 1 + w.t
      for (const e of w.ev.splice(0)) (heard.add(e[0]), sounds.event(e))
    }
  }
  for (const e of ['crunch', 'fell', 'lifted', 'impact', 'hurt', 'out']) assert.ok(heard.has(e), e)
})
test('a crash into a barrier is louder the harder it is', async () => {
  const loudest = async (speed) => {
    const audio = deaf(), sounds = createCarSounds(audio)
    await sounds.ready
    const from = audio.gains.length
    sounds.event(['crunch', { id: 0 }, speed])
    return Math.max(...audio.gains.slice(from).map((g) => g.gain.value))
  }
  assert.ok((await loudest(420)) > (await loudest(240)))
})

test('every gun has a shot of its own', async () => {
  const audio = deaf(), sounds = createCarSounds(audio)
  await sounds.ready
  for (const kind of ['blaster', 'scatter', 'rocket', 'long', 'mines', 'boomerang', 'burst', 'charge', 'power', 'lob', 'mine', 'trap']) {
    const before = audio.started.length
    sounds.event(['shot', {}, kind])
    assert.ok(audio.started.length > before, kind)
  }
  for (const kind of ['blaster', 'scatter', 'rocket', 'mines', 'boomerang', 'burst', 'charge']) assert.ok(GUNS[kind], kind)
})

test('what is out of earshot makes no sound, and the same sound never doubles up', async () => {
  const audio = deaf(), sounds = createCarSounds(audio)
  await sounds.ready
  sounds.event(['hurt'], 1)
  assert.equal(audio.started.length, 0)
  sounds.event(['hurt'], 0.3)
  const once = audio.started.length
  sounds.event(['hurt'], 0.3)
  assert.equal(audio.started.length, once)
  audio.ctx.currentTime += 0.1
  sounds.event(['hurt'], 0.3)
  assert.equal(audio.started.length, once * 2)
})

test('the recordings that failed to load leave the game quiet, not broken', async () => {
  const audio = deaf()
  audio.load = async () => { throw new Error('no file') }
  const sounds = createCarSounds(audio), music = createMusic(audio)
  await sounds.ready
  sounds.event(['out'])
  sounds.update({ vx: 300, vy: 0, slip: 0 }, true)
  sounds.weather({ kind: 'rain', amt: 1 })
  music.play('race', {})
  await settle()
  music.play(null)
})

test('the engine climbs with speed, drops at each change of gear, and is silent when switched off or stopped', async () => {
  assert.ok(revs(100) > revs(0) && revs(140) > revs(170), 'first gear, then a change up')
  assert.ok(revs(600, { boost: true }) > revs(600))
  const audio = deaf(), sounds = createCarSounds(audio), s = { vx: 400, vy: 0, slip: 0, boost: 0 }
  await sounds.ready
  sounds.update(s, false)
  assert.equal(audio.started.length, 0, 'switched off')
  const had = audio.gains.length
  sounds.update(s, true)
  const engine = audio.gains[had]
  assert.ok(engine.gain.value > 0)
  sounds.update(null, true)
  assert.equal(engine.gain.value, 0)
})

test('every storm is heard, and fades with the storm', async () => {
  for (const kind of ['rain', 'mud', 'sand', 'snow', 'fog']) {
    const audio = deaf(), sounds = createCarSounds(audio)
    await sounds.ready
    sounds.weather(null)
    assert.equal(audio.started.length, 0)
    const had = audio.gains.length
    sounds.weather({ kind, amt: 1, gust: 0 })
    const loops = audio.gains.slice(had + 1)
    assert.ok(loops.some((g) => g.gain.value > 0.1), kind)
    sounds.weather(null)
    assert.ok(loops.every((g) => g.gain.value === 0), kind)
  }
})

test('the music follows the game: menus, race, last lap, and silence in a pause', async () => {
  assert.deepEqual(['title', 'cups', 'map', 'garage', 'gameover'].map((q) => tuneFor(q)), Array(5).fill('menu'))
  assert.equal(tuneFor('playing'), 'race')
  assert.equal(tuneFor('playing', true), 'last')
  assert.equal(tuneFor('paused', true), null)
  const audio = deaf(), music = createMusic(audio), race = {}
  music.play('race', race)
  await settle()
  music.play('race', race)
  assert.equal(audio.started.length, 1, 'started once, however many frames ask for it')
  audio.ctx.currentTime += 12
  music.play(null)
  assert.ok(audio.started[0].q.stopped)
  audio.ctx.currentTime += 50
  music.play('race', race)
  await settle()
  assert.equal(audio.started[1].from, 12, 'goes on from where the pause left it')
  music.play('race', {})
  await settle()
  assert.equal(audio.started[2].from, 0, 'a new race starts its tune again')
  assert.ok(audio.loaded.includes('last-lap.ogg'), 'the last lap is ready before it is wanted')
})

test('every sound file is there, small enough to load quickly, and credited', () => {
  const wav = readFileSync(at('sounds/race.wav')), samples = (wav.length - 44) / 2
  assert.equal(wav.readUInt32LE(24), RATE)
  for (const [name, [from, long]] of Object.entries(CUTS)) assert.ok(from + long <= samples, name)
  assert.ok(wav.length < 2.5e6)
  for (const file of ['menu', 'race', 'last-lap']) assert.ok(existsSync(at(`music/${file}.ogg`)), file)
  assert.equal(readdirSync(at('music')).length, 3)
  const credits = readFileSync(at('CREDITS.md'), 'utf8')
  for (const word of ['sounds/race.wav', 'race.ogg', 'last-lap.ogg', 'menu.ogg']) assert.ok(credits.includes(word), word)
})
