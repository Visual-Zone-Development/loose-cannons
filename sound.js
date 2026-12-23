// The car's sounds, all made in code: short ones for boosts, walls, shots, targets and laps, and an
// engine and tyre loop that is off until the player turns it on in Settings.

export function createCarSounds(audio) {
  let loop = null, sky = null
  /** What each storm sounds like: the pitch its hiss is centred on, how narrow, how loud. */
  const SKIES = { rain: [2600, 0.5, 0.075], night: [2400, 0.5, 0.075], mud: [700, 0.7, 0.09], sand: [900, 0.8, 0.1], snow: [480, 1, 0.09], fog: [260, 0.8, 0.05] }

  function build() {
    const c = audio.ctx
    const out = c.createGain()
    out.gain.value = 0
    out.connect(audio.buses.sfx)
    const osc = c.createOscillator()
    osc.type = 'sawtooth'
    const low = c.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 420
    const engine = c.createGain()
    engine.gain.value = 0.09
    osc.connect(low).connect(engine).connect(out)
    osc.start()
    const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const hiss = c.createBufferSource()
    hiss.buffer = buffer
    hiss.loop = true
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 1500
    band.Q.value = 1.6
    const tyres = c.createGain()
    tyres.gain.value = 0
    hiss.connect(band).connect(tyres).connect(out)
    hiss.start()
    return { out, osc, low, tyres }
  }

  return {
    /** Every frame: rain or wind as strong as the storm, silent without one. */
    weather(storm) {
      if (!audio.ctx || !audio.unlocked || (!sky && !storm?.amt)) return
      const c = audio.ctx, t = c.currentTime
      if (!sky) {
        const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), data = buffer.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        const hiss = c.createBufferSource(), band = c.createBiquadFilter(), out = c.createGain()
        hiss.buffer = buffer
        hiss.loop = true
        band.type = 'bandpass'
        out.gain.value = 0
        hiss.connect(band).connect(out).connect(audio.buses.sfx)
        hiss.start()
        sky = { band, out }
      }
      const [freq, q, gain] = SKIES[storm?.kind] ?? [800, 1, 0], blow = storm?.gust ?? 0
      if (gain) {
        sky.band.frequency.setTargetAtTime(freq * (1 + blow * 0.5), t, 0.2)
        sky.band.Q.setTargetAtTime(q, t, 0.2)
      }
      sky.out.gain.setTargetAtTime(gain * (storm?.amt ?? 0) * (1 + blow * 1.2), t, 0.25)
    },
    /** Every frame: s is the car while driving, null when nothing should be heard. */
    update(s, on) {
      if (!audio.ctx || !audio.unlocked) return
      if (!loop) {
        if (!on || !s) return
        loop = build()
      }
      const t = audio.ctx.currentTime
      loop.out.gain.setTargetAtTime(on && s ? 1 : 0, t, 0.05)
      if (!s) return
      const speed = Math.hypot(s.vx, s.vy)
      loop.osc.frequency.setTargetAtTime(48 + speed * 0.17, t, 0.05)
      loop.low.frequency.setTargetAtTime(300 + speed * 0.9, t, 0.05)
      const sliding = !s.grass && speed > 90 ? Math.min(1, Math.max(0, s.slip - 0.15) * 1.8) : 0
      loop.tyres.gain.setTargetAtTime(sliding * 0.1, t, 0.04)
    },
    /** far: 0 for your own car, up to 1 for something at the edge of hearing. */
    event([e, a, b, , sentBack], far = 0) {
      const near = 1 - far
      if (near <= 0) return
      if (e === 'move') audio.tone({ freq: 540, dur: 0.04, type: 'triangle', gain: 0.07 })
      if (e === 'pick') [620, 930].forEach((freq, i) => audio.tone({ freq, dur: 0.08, type: 'triangle', gain: 0.12, delay: i * 0.05 }))
      if (e === 'back') audio.tone({ freq: 460, dur: 0.08, type: 'triangle', gain: 0.1, slide: -160 })
      if (e === 'light') audio.tone({ freq: 440, dur: 0.16, type: 'triangle', gain: 0.2 })
      if (e === 'go') audio.tone({ freq: 880, dur: 0.45, type: 'triangle', gain: 0.24 })
      // Higher at each stage of a drift, so the ear knows when to let go.
      if (e === 'stage') audio.tone({ freq: [0, 520, 700, 940][a], dur: 0.09, type: 'triangle', gain: 0.15, slide: 90 })
      if (e === 'twist') [660, 520, 780].forEach((freq, i) => audio.tone({ freq, dur: 0.13, type: 'square', gain: 0.07, delay: i * 0.12 }))
      if (e === 'thunder') {
        audio.noise({ dur: 0.9, gain: 0.24 * near })
        audio.tone({ freq: 95, dur: 1.2, type: 'sine', gain: 0.26 * near, slide: -55 })
      }
      if (e === 'splash') audio.noise({ dur: 0.2, gain: 0.13 * near })
      if (e === 'struck') audio.tone({ freq: 900, dur: 0.3, type: 'sawtooth', gain: 0.12 * near, slide: -750 })
      if (e === 'gust') audio.noise({ dur: 0.7, gain: 0.09 })
      if (e === 'tyre') audio.noise({ dur: 0.18, gain: 0.26 * near })
      if (e === 'strip') audio.tone({ freq: 420, dur: 0.25, type: 'triangle', gain: 0.17 * near, slide: 620 })
      if (e === 'dent') audio.tone({ freq: 330, dur: 0.1, type: 'square', gain: 0.09 * near, slide: -90 })
      if (e === 'bale') audio.noise({ dur: 0.22, gain: 0.26 * near })
      if (e === 'empty') audio.tone({ freq: 200, dur: 0.05, type: 'square', gain: 0.05 })
      if (e === 'jump') audio.tone({ freq: 260, dur: 0.4, type: 'sine', gain: 0.16 * near, slide: 420 })
      if (e === 'land') audio.noise({ dur: 0.16, gain: 0.2 * near })
      if (e === 'finish') [523, 659, 784, 1047].forEach((freq, i) => audio.tone({ freq, dur: 0.22, type: 'triangle', gain: 0.18, delay: i * 0.11 }))
      if (e === 'hurt') audio.tone({ freq: 1200, dur: 0.16, type: 'triangle', gain: 0.18 * near, slide: -700 })
      if (e === 'out') {
        audio.noise({ dur: 0.35, gain: 0.22 * near })
        audio.tone({ freq: 420, dur: 0.5, type: 'triangle', gain: 0.2 * near, slide: -330 })
      }
      if (e === 'boom') audio.noise({ dur: 0.45, gain: 0.26 * near })
      if (e === 'ping') audio.tone({ freq: 1500, dur: 0.05, type: 'triangle', gain: 0.07 * near })
      if (e === 'bump') audio.noise({ dur: 0.08, gain: Math.min(0.18, a / 2200) * near })
      if (e === 'loaded') audio.tone({ freq: 740, dur: 0.06, type: 'triangle', gain: 0.1 })
      if (e === 'shield') audio.tone({ freq: 520, dur: 0.18, type: 'sine', gain: 0.12, slide: 400 })
      if (e === 'dry') audio.tone({ freq: 160, dur: 0.04, type: 'square', gain: 0.05 })
      if (e === 'block') {
        audio.tone({ freq: sentBack ? 1100 : 520, dur: sentBack ? 0.2 : 0.1, type: 'triangle', gain: 0.2 * near, slide: sentBack ? 500 : -120 })
        audio.noise({ dur: 0.05, gain: 0.14 * near })
      }
      if (e === 'ready') {
        audio.tone({ freq: 587, dur: 0.07, type: 'triangle', gain: 0.13 * near })
        audio.tone({ freq: 880, dur: 0.1, type: 'triangle', gain: 0.13 * near, delay: 0.06 })
      }
      // A rising whine while a shot charges, a tick as it locks: the ear gets the warning too.
      if (e === 'charge') audio.tone({ freq: 220, dur: 0.75, type: 'sawtooth', gain: 0.055 * near, slide: 520 })
      if (e === 'lock') audio.tone({ freq: 1320, dur: 0.2, type: 'square', gain: 0.07 * near })
      if (e === 'shove') audio.noise({ dur: 0.12, gain: (b ? 0.24 : 0.1) * near })
      if (e === 'trap') audio.noise({ dur: 0.3, gain: 0.2 * near })
      if (e === 'slip') audio.tone({ freq: 700, dur: 0.45, type: 'sine', gain: 0.12 * near, slide: -420 })
      if (e === 'guard') audio.tone({ freq: 300, dur: 0.07, type: 'triangle', gain: 0.1 * near, slide: 200 })
      if (e === 'perk') {
        audio.tone({ freq: 660, dur: 0.09, type: 'triangle', gain: 0.16 * near })
        audio.tone({ freq: 990, dur: 0.14, type: 'triangle', gain: 0.16 * near, delay: 0.08 })
      }
      if (e === 'saved') audio.tone({ freq: 900, dur: 0.25, type: 'sine', gain: 0.16 * near, slide: 500 })
      if (e === 'crate') audio.tone({ freq: 500, dur: 0.14, type: 'triangle', gain: 0.16, slide: 500 })
      if (e === 'wall') audio.noise({ dur: 0.12, gain: Math.min(0.25, a / 1600) })
      if (e === 'shot') {
        if (b === 'rocket') audio.noise({ dur: 0.3, gain: 0.14 * near })
        else if (b === 'power') {
          audio.noise({ dur: 0.25, gain: 0.2 * near })
          audio.tone({ freq: 300, dur: 0.3, type: 'triangle', gain: 0.2 * near, slide: -200 })
        } else if (b === 'lob') audio.tone({ freq: 260, dur: 0.35, type: 'sine', gain: 0.18 * near, slide: 380 })
        else if (b === 'scatter') audio.noise({ dur: 0.14, gain: 0.22 * near })
        else audio.tone({ freq: b === 'bouncer' ? 420 : b === 'mine' ? 240 : 620, dur: 0.07, type: 'triangle', gain: 0.1 * near, slide: b === 'bouncer' ? 260 : -160 })
      }
      if (e === 'hit') audio.tone({ freq: 880, dur: 0.12, type: 'triangle', gain: 0.16 * near, slide: 260 })
      if (e === 'boost') audio.tone({ freq: 200 + a * 60, dur: 0.22 + a * 0.06, type: 'triangle', gain: 0.18, slide: 380 })
      if (e === 'lap') {
        audio.tone({ freq: 660, dur: 0.1, type: 'triangle', gain: 0.16 })
        audio.tone({ freq: 990, dur: 0.18, type: 'triangle', gain: 0.16, delay: 0.1 })
      }
    }
  }
}
