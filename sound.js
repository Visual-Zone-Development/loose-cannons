// The car's sounds: real recordings for whatever hits, shoots, breaks or lands, and air and notes made in
// code. The recordings are in sounds/race.wav, cut up by sounds/cuts.js. The music is in music.js.

import { CUTS, RATE } from './sounds/cuts.js'

/** What each storm sounds like: the rain recording, then the wind's loudness, pitch and how narrow it is. */
const SKIES = { rain: [0.75, 0.22, 420, 1.2], mud: [0.6, 0.3, 300, 1], sand: [0, 0.75, 900, 0.8], snow: [0, 0.8, 520, 1.6], fog: [0, 0.4, 240, 1] }
/** How loud each kind of sound is, so that nothing buries the rest. */
const LEVEL = { drift: 0.95, guns: 0.85, hits: 1, calls: 1, storm: 1.1, tools: 1 }
const ENGINE = 0.27, WEATHER = 0.6
/** Most sounds at once. Past it, only what happens close by is heard. */
const VOICES = 28

/** Revs from speed, up through four gears: 0 idle to about 1.2 flat out in a boost. */
export function revs(speed, { drift = false, boost = false, air = false } = {}) {
  const at = (speed / 640) * 4, gear = Math.min(3, Math.floor(at)), part = Math.min(1.12, at - gear)
  return Math.min(1.25, (gear ? 0.52 + 0.4 * part : 0.12 + 0.8 * part) + gear * 0.035 + (air ? 0.22 : 0) + (boost ? 0.1 : 0) + (drift ? 0.06 : 0))
}

export function createCarSounds(audio) {
  const ctx = audio.ctx
  if (!ctx) return { event() {}, update() {}, weather() {}, ready: Promise.resolve() }
  const bufs = {}, last = {}
  let voices = 0, near = 1, level = 1
  // One limiter over everything here, so a pile-up of sounds never crackles.
  const dest = ctx.createDynamicsCompressor()
  dest.threshold.value = -5
  dest.ratio.value = 14
  dest.attack.value = 0.002
  dest.release.value = 0.12
  dest.knee.value = 4
  dest.connect(audio.buses.sfx)

  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  noiseBuf.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1))
  // The echo off the hills behind the loudest sounds.
  const tail = ctx.createConvolver(), ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.3), ctx.sampleRate), wet = ctx.createGain()
  for (let c = 0; c < 2; c++) ir.getChannelData(c).forEach((_, i, d) => (d[i] = (Math.random() * 2 - 1) * Math.exp((-5 * i) / d.length) * 0.5))
  tail.buffer = ir
  wet.gain.value = 0.35
  tail.connect(wet).connect(dest)

  // Until the recordings are in, only what is made in code is heard.
  const ready = Promise.resolve(audio.load(new URL('./sounds/race.wav', import.meta.url).href)).then((all) => {
    if (!all) return
    const x = all.getChannelData(0), k = all.sampleRate / RATE
    for (const [name, [from, long]] of Object.entries(CUTS)) {
      const b = ctx.createBuffer(1, Math.floor(long * k), all.sampleRate), at = Math.round(from * k)
      b.getChannelData(0).set(x.subarray(at, at + b.length))
      bufs[name] = b
    }
  }).catch(() => {})

  const vary = (by) => 1 + (Math.random() * 2 - 1) * by
  const up = (k) => 2 ** (k / 12)
  const C5 = 523.25
  /** How hard a knock was, from its speed. */
  const force = (v) => Math.min(1, 0.35 + v / 700)
  /** Where a sound goes: g is its loudness, and what is far away is quieter and duller. */
  function out(g, { lp, hp, room } = {}) {
    const node = ctx.createGain()
    node.gain.value = g * near * level
    let end = node
    const cut = Math.min(lp ?? 20000, near < 1 ? 900 + 9000 * near * near : 20000)
    for (const [type, f] of [['lowpass', cut < 16000 && cut], ['highpass', hp]]) {
      if (!f) continue
      const q = filter(type, f, 1)
      end.connect(q)
      end = q
    }
    end.connect(dest)
    if (room) end.connect(tail)
    return node
  }
  function voice(src, from, stop, offset) {
    voices++
    src.onended = () => voices--
    offset === undefined ? src.start(from) : src.start(from, offset)
    if (stop) src.stop(stop)
  }
  /** A swell and a fade. */
  function shape(t, dur, attack) {
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.linearRampToValueAtTime(1, t + attack)
    env.gain.exponentialRampToValueAtTime(0.001, t + dur)
    return env
  }
  /** A recording, never at quite the same pitch twice. */
  function s(name, g, { at = 0, rate = 1, by = 0.05, ...o } = {}) {
    if (!bufs[name]) return
    const src = ctx.createBufferSource()
    src.buffer = bufs[name]
    src.playbackRate.value = rate * vary(by)
    src.connect(out(g, o))
    voice(src, ctx.currentTime + at)
  }
  /** A note, sliding from f to `to`. */
  function t(f, dur, g, { at = 0, to = f, type = 'triangle', attack = 0.003, ...o } = {}) {
    const from = ctx.currentTime + at, osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(f, from)
    if (to !== f) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), from + dur)
    osc.connect(shape(from, dur, attack)).connect(out(g, o))
    voice(osc, from, from + dur + 0.02)
  }
  /** A rush of air, through a band sliding from f to `to`. */
  function n(f, dur, g, { at = 0, to = f, q = 1, attack = 0.004, ...o } = {}) {
    const from = ctx.currentTime + at, src = ctx.createBufferSource(), band = filter('bandpass', f, q)
    src.buffer = noiseBuf
    band.frequency.setValueAtTime(f, from)
    if (to !== f) band.frequency.exponentialRampToValueAtTime(Math.max(30, to), from + dur)
    src.connect(band).connect(shape(from, dur, attack)).connect(out(g, o))
    voice(src, from, from + dur + 0.02, Math.random())
  }

  /** Every sound by name, with what the game says about it. */
  const SOUNDS = {
    drift: {
      stage: (k) => (t(300 * k + 160, 0.16, 0.1, { to: 380 * k + 260, type: 'sawtooth', lp: 1700 }), n(2600 + k * 700, 0.13, 0.2 + 0.05 * k, { q: 2 })),
      boost: (k) => (n(500, 0.5 + 0.14 * k, 0.55, { to: 3200, q: 0.8, attack: 0.03 }), t(130, 0.28, 0.42, { to: 48, type: 'sine' }), s('air', 0.2 + 0.07 * k, { rate: 0.85 }), k > 1 && s('gun', 0.35, { rate: 0.55, at: 0.02 }), k > 2 && s('blast', 0.3, { rate: 0.8 })),
      strip: () => (n(900, 0.4, 0.42, { to: 4200, attack: 0.02 }), t(210, 0.3, 0.16, { to: 640, type: 'sawtooth', lp: 1500 })),
      nitro: () => (n(400, 1.5, 0.6, { to: 3800, q: 0.7, attack: 0.05 }), s('blast', 0.45, { rate: 0.75, room: true }), t(110, 0.7, 0.5, { to: 36, type: 'sine' })),
      jump: () => (n(420, 0.6, 0.4, { to: 1500, attack: 0.09 }), s('swish', 0.3, { rate: 0.6 })),
      land: () => (s('hood', 0.5, { rate: 0.8 }), t(95, 0.2, 0.5, { to: 42, type: 'sine' }), s('spring3', 0.12, { rate: 0.8 }))
    },
    guns: {
      shot: (_, k) => ({
        blaster: () => (s('snap', 0.42, { rate: 1.12 }), t(190, 0.09, 0.3, { to: 70, type: 'sine' })),
        burst: () => (s('snap', 0.34, { rate: 1.3 }), t(210, 0.07, 0.24, { to: 80, type: 'sine' })),
        mines: () => (s('clang', 0.3, { rate: 1.3 }), s('tick', 0.3, { at: 0.12 })),
        boomerang: () => (s('swish', 0.5, { rate: 0.8 }), t(300, 0.35, 0.12, { to: 620, type: 'triangle' })),
        charge: () => (s('blast', 0.55, { rate: 1.25, room: true }), s('rifle', 0.4, { rate: 0.7 }), t(160, 0.35, 0.5, { to: 38, type: 'sine' })),
        long: () => (s('rifle', 0.6, { rate: 0.95, room: true }), t(150, 0.16, 0.42, { to: 45, type: 'sine' })),
        scatter: () => (s('shotgun', 0.62, { rate: 0.92 }), t(140, 0.18, 0.4, { to: 45, type: 'sine' }), s('clip1', 0.24, { at: 0.3, rate: 0.9 })),
        rocket: () => (s('rifle', 0.32, { rate: 0.7 }), n(1700, 0.85, 0.42, { to: 500, q: 0.7, attack: 0.04 })),
        bouncer: () => (s('rifle', 0.34, { rate: 1.35 }), s('bing', 0.12, { rate: 1.5 })),
        power: () => (s('shotgun', 0.6, { rate: 0.8 }), t(120, 0.25, 0.45, { to: 40, type: 'sine' })),
        lob: () => (s('gun', 0.6, { rate: 0.6 }), n(500, 0.35, 0.3, { to: 1400 })),
        mine: () => s('clang', 0.3, { rate: 1.3 }),
        trap: () => s('swish', 0.35, { rate: 0.7 })
      })[k]?.(),
      boom: () => (s('blast', 0.75, { room: true }), s('debris', 0.32, { at: 0.05, rate: 0.8 }), t(90, 0.45, 0.55, { to: 32, type: 'sine' })),
      caught: () => (s('clip2', 0.4, { rate: 1.2 }), s('swish', 0.25, { rate: 1.3 })),
      ping: () => s('metal1', 0.16, { rate: 1.6, by: 0.15 }),
      empty: () => s('dry', 0.6),
      loaded: () => (s('clip2', 0.55, { rate: 0.95 }), s('clip1', 0.4, { at: 0.1 }))
    },
    hits: {
      hurt: () => (s(Math.random() < 0.5 ? 'metal1' : 'metal3', 0.5, { by: 0.12 }), n(3500, 0.05, 0.2)),
      hit: () => s('metal3', 0.45),
      saved: () => (s('bing', 0.4, { rate: 0.8 }), n(2400, 0.2, 0.15)),
      out: () => (s('crash', 0.75, { rate: 0.85 }), s('blast2', 0.6, { room: true }), s('parts', 0.42, { at: 0.14 }), s('parts2', 0.3, { at: 0.42 })),
      dent: () => s('clang', 0.42, { rate: 1.1 }),
      bump: (v) => s('door', 0.5 * force(v), { rate: 1.15, by: 0.12 }),
      wall: (v) => (s('hood', 0.62 * force(v)), n(2800, 0.3, 0.16 * force(v), { to: 1400, q: 2 })),
      pop: () => (s('blast2', 0.42, { rate: 1.3 }), t(120, 0.2, 0.35, { to: 45, type: 'sine' })),
      frozen: () => (s('bing', 0.32, { rate: 2 }), n(6200, 0.4, 0.22, { to: 2600, q: 3 })),
      alight: () => (n(700, 0.7, 0.6, { to: 1900, q: 0.8, attack: 0.05 }), n(3400, 0.9, 0.16, { to: 2200, q: 0.6, at: 0.1 })),
      jolt: () => (n(4200, 0.18, 0.3, { to: 1500, q: 4 }), t(90, 0.22, 0.14, { type: 'sawtooth', lp: 2200 })),
      tyre: () => (s('slam', 0.55, { rate: 0.85, lp: 900 }), t(150, 0.12, 0.25, { to: 80, type: 'sine' }))
    },
    calls: {
      light: () => (t(440, 0.24, 0.24, { type: 'square', lp: 1500 }), s('tick', 0.2)),
      go: () => (t(880, 0.6, 0.24, { type: 'square', lp: 2600 }), t(1108, 0.6, 0.12, { type: 'square', lp: 2600 })),
      lap: () => (s('bell2', 0.5, { by: 0 }), s('bell2', 0.4, { by: 0, at: 0.13, rate: 1.26 })),
      twist: () => (t(660, 0.12, 0.17, { type: 'square', lp: 2000 }), t(880, 0.2, 0.17, { type: 'square', lp: 2000, at: 0.13 })),
      crate: () => (s('box', 0.5, { rate: 1.2 }), s('conf1', 0.34, { by: 0, at: 0.05 })),
      perk: () => s('conf1', 0.36, { by: 0 }),
      credit: () => (t(1175, 0.09, 0.1), t(1568, 0.16, 0.1, { at: 0.05 }), s('bell2', 0.4, { by: 0, rate: 1.5 })),
      sold: () => (s('bell2', 0.42, { by: 0, rate: 1.2 }), s('clip2', 0.45, { at: 0.04 }), s('conf1', 0.26, { by: 0, at: 0.1 })),
      power: () => (s('clip2', 0.6, { rate: 0.8 }), [0, 4, 7].forEach((k, i) => t(C5 * up(k) * 0.5, 0.2, 0.16, { at: 0.05 + i * 0.07, type: 'square', lp: 2200 }))),
      fitted: () => (s('clang', 0.6, { rate: 0.8 }), s('slam', 0.5, { rate: 1.1 }), t(90, 0.25, 0.5, { to: 40, type: 'sine' })),
      jet: () => (n(300, 0.8, 0.55, { to: 2600, q: 0.6, attack: 0.03 }), t(130, 0.6, 0.35, { to: 420, type: 'sine' })),
      slam: () => (s('slam', 0.8, { rate: 0.6, room: true }), s('debris', 0.35, { at: 0.05 }), t(90, 0.4, 0.6, { to: 30, type: 'sine' })),
      wound: () => (t(660, 0.1, 0.16), t(990, 0.18, 0.16, { at: 0.08 })),
      sling: () => (n(700, 0.9, 0.55, { to: 5200, q: 0.8, attack: 0.02 }), t(180, 0.5, 0.3, { to: 720, type: 'sine' })),
      big: () => (s('blast', 0.6, { rate: 0.9 }), t(150, 0.3, 0.45, { to: 50, type: 'sine' })),
      bang: () => (s('blast', 0.8, { rate: 0.6, room: true }), s('debris', 0.45, { at: 0.08 }), t(70, 0.6, 0.6, { to: 26, type: 'sine' })),
      crown: () => (t(784, 0.12, 0.2), t(988, 0.12, 0.2, { at: 0.09 }), t(1318, 0.3, 0.22, { at: 0.18 })),
      armed: () => (s('clip2', 0.6, { rate: 0.9 }), s('conf1', 0.34, { at: 0.06 })),
      home: () => (t(660, 0.16, 0.14), t(440, 0.24, 0.14, { at: 0.12 })),
      sunk: () => (s('splash1', 0.9, { rate: 0.75 }), n(500, 0.6, 0.4, { to: 160 })),
      primed: () => (s('air', 0.2, { rate: 1.3 }), t(523, 0.14, 0.13), t(784, 0.2, 0.13, { at: 0.09 })),
      shield: () => (s('toyopen', 0.45), t(420, 0.3, 0.16, { to: 840, type: 'sine' })),
      finish: () => [0, 4, 7, 12].forEach((k, i) => (t(C5 * up(k), i > 2 ? 0.8 : 0.22, 0.16, { at: i * 0.13, type: 'sawtooth', lp: 2400 }), s('bell2', 0.2, { at: i * 0.13, by: 0, rate: up(k) }))),
      move: () => s('tick', 0.42, { by: 0.02 }),
      pick: () => (s('clip2', 0.5), s('drop', 0.3, { by: 0 })),
      back: () => s('back', 0.5, { by: 0 })
    },
    storm: {
      thunder: () => s('thunder', 0.7, { rate: 0.95, by: 0.12 }),
      splash: () => s('splash1', 0.42, { rate: 1.05, by: 0.1 }),
      struck: () => (n(5200, 0.25, 0.4, { to: 900 }), s('blast2', 0.4, { rate: 1.4 })),
      quake: () => (t(46, 1.7, 0.6, { to: 30, type: 'sine', attack: 0.15 }), n(120, 1.8, 0.7, { to: 70, q: 0.8, attack: 0.2 }), s('debris', 0.4, { at: 0.7, rate: 0.6, room: true })),
      fell: () => (s('slam', 0.6, { rate: 0.7 }), s('debris', 0.4, { rate: 0.9 }), t(80, 0.3, 0.5, { to: 34, type: 'sine' })),
      impact: () => (s('blast', 0.6, { rate: 0.8, room: true }), s('debris', 0.4, { at: 0.06 }), t(70, 0.5, 0.5, { to: 28, type: 'sine' })),
      rough: () => (s('hood', 0.4, { rate: 0.7 }), n(300, 0.25, 0.3, { to: 160 })),
      crunch: (car, v) => (s('crash', 0.4 * force(v), { rate: 1.15 }), s('parts', 0.3, { at: 0.08 })),
      saucer: () => (t(520, 0.9, 0.14, { to: 880, type: 'sine' }), t(526, 0.9, 0.12, { to: 860, type: 'triangle' })),
      lifted: () => (t(260, 1.3, 0.2, { to: 1300, type: 'sine' }), t(266, 1.3, 0.12, { to: 1320, type: 'triangle' })),
      dropped: () => (t(900, 0.35, 0.14, { to: 200, type: 'sine' }), s('hood', 0.5, { at: 0.2, rate: 0.8 })),
      gust: () => n(420, 1.4, 0.4, { to: 900, q: 1.6, attack: 0.4 })
    },
    // What comes down on the road, and Practice's tools.
    tools: {
      ready: () => (s('clip2', 0.45), s('clip1', 0.35, { at: 0.1 })),
      dry: () => s('dry', 0.5),
      charge: () => t(220, 0.75, 0.05, { to: 740, type: 'sawtooth', lp: 2400 }),
      lock: () => t(1320, 0.2, 0.06, { type: 'square', lp: 4000 }),
      shove: (_, hit) => s('door', hit ? 0.5 : 0.22, { rate: 0.9 }),
      guard: () => s('toyopen', 0.4),
      block: (_, x, y, back) => (s('bing', back ? 0.45 : 0.3, { rate: back ? 1.3 : 0.9 }), n(2400, 0.12, 0.15)),
      trap: (x, y, by, what) => (what === 'gate' ? (s('clang', 0.5), s('box', 0.45)) : (s('slam', 0.45, { rate: 0.8 }), s('woodfall', 0.4, { at: 0.04 }))),
      slip: () => n(1250, 0.5, 0.5, { to: 800, q: 7 })
    }
  }
  const KIND = Object.fromEntries(Object.entries(SOUNDS).flatMap(([kind, all]) => Object.keys(all).map((e) => [e, kind])))

  // --- What keeps sounding: the engine, the tyres and the weather ---
  const glide = (p, v, by = 0.05) => p.setTargetAtTime(v, ctx.currentTime, by)
  function filter(type, f, q, to) {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    if (to) b.connect(to)
    return b
  }
  function silent(to) {
    const g = ctx.createGain()
    g.gain.value = 0
    g.connect(to)
    return g
  }
  function loop(buffer, to) {
    const src = ctx.createBufferSource(), g = silent(to)
    src.buffer = buffer
    src.loop = true
    src.connect(g)
    src.start()
    return { g: g.gain, rate: src.playbackRate }
  }
  function wave(type, f, to) {
    const o = ctx.createOscillator(), g = silent(to)
    o.type = type
    o.frequency.value = f
    o.connect(g)
    o.start()
    return { g: g.gain, f: o.frequency }
  }
  /** Three recordings of one engine, low to high, crossed over as the revs climb. */
  function buildEngine() {
    const o = silent(dest), low = filter('lowpass', 900, 0.8, o), body = filter('peaking', 760, 0.8, low), rough = ctx.createWaveShaper(), curve = new Float32Array(513)
    body.gain.value = 9
    curve.forEach((_, i) => (curve[i] = Math.tanh(2.6 * (i / 256 - 1)) / Math.tanh(2.6)))
    rough.curve = curve
    rough.connect(filter('highpass', 230, 0.8, body))
    const revving = [['eng0', 42], ['eng2', 64], ['eng5', 76]].map(([name, pitch]) => ({ ...loop(bufs[name], rough), pitch }))
    const squeal = filter('bandpass', 1050, 7, o), squeal2 = filter('bandpass', 1720, 9, o)
    wave('sine', 7, squeal.frequency).g.value = 90
    wave('sine', 5.3, squeal2.frequency).g.value = 140
    return {
      o, low, revving, whine: wave('triangle', 400, o), tyres: loop(noiseBuf, squeal), tyres2: loop(noiseBuf, squeal2),
      grass: loop(noiseBuf, filter('lowpass', 170, 0.8, o)), rush: loop(noiseBuf, filter('bandpass', 1500, 0.7, o))
    }
  }
  let engine = null, sky = null

  return {
    /** Resolves once the recordings are in. */
    ready,
    /** Every frame: s is the car while driving, null when nothing should be heard. */
    update(s, on, air = false) {
      if (!audio.unlocked || !bufs.eng0) return
      if (!engine) {
        if (!on || !s) return
        engine = buildEngine()
      }
      const E = engine
      glide(E.o.gain, on && s ? ENGINE : 0)
      if (!on || !s) return
      const speed = Math.hypot(s.vx, s.vy), boost = s.boost > 0, r = revs(speed, { drift: s.drift, boost, air }), pitch = 50 + r * 92
      E.revving.forEach((l, i) => {
        glide(l.rate, pitch / l.pitch)
        glide(l.g, Math.max(0, 1 - Math.abs(r - [0.2, 0.6, 1][i]) / 0.45) * (0.55 + 0.3 * r))
      })
      glide(E.low.frequency, 650 + r * 2600)
      glide(E.whine.f, pitch * 11)
      glide(E.whine.g, 0.012 * r)
      const sliding = !s.grass && !air && speed > 90 ? Math.min(1, Math.max(0, s.slip - 0.15) * 1.8) : 0
      glide(E.tyres.g, sliding * 1.15, 0.04)
      glide(E.tyres2.g, sliding * 0.65, 0.04)
      glide(E.grass.g, s.grass && !air ? 1 : 0)
      glide(E.rush.g, boost ? 0.3 : 0.035 * r, 0.1)
    },
    /** Every frame: rain and wind as strong as the storm, silent without one. */
    weather(storm) {
      if (!audio.unlocked || !bufs.rain || (!sky && !storm?.amt)) return
      if (!sky) {
        const o = silent(dest), band = filter('bandpass', 420, 1.2, o)
        o.gain.value = WEATHER
        sky = { rain: loop(bufs.rain, o), wind: loop(noiseBuf, band), band }
      }
      const [rain, wind, freq, q] = SKIES[storm?.kind] ?? [0, 0, 420, 1.2], amt = storm?.amt ?? 0, gust = storm?.gust ?? 0
      glide(sky.rain.g, rain * amt, 0.3)
      glide(sky.wind.g, amt * wind * (1 + gust * 1.8), 0.3)
      if (wind) {
        glide(sky.band.frequency, freq * (1 + gust * 0.5), 0.3)
        glide(sky.band.Q, q, 0.3)
      }
    },
    /** One thing that happened, as the game says it. far: 0 for your own car, up to 1 at the edge of hearing. */
    event([e, a, b, c, d], far = 0) {
      const kind = KIND[e]
      near = 1 - far
      if (!kind || near <= 0 || (voices > VOICES && far > 0.1)) return
      // The same sound at most once in 40 ms, however many things happen at once.
      const now = ctx.currentTime, key = e === 'shot' ? e + b : e
      if (now > 0 && now - (last[key] ?? -1) < 0.04) return
      last[key] = now
      level = LEVEL[kind]
      SOUNDS[kind][e](a, b, c, d)
    }
  }
}
