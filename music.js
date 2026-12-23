// The music: one tune in the menus, one in a race, and that one's faster version on the last lap. Each file
// is fetched when it is first wanted, and a pause holds the tune where it is.

const FILES = { menu: './music/menu.ogg', race: './music/race.ogg', last: './music/last-lap.ogg' }
const LOUD = 0.48

/** What should be playing on this screen: menu, race, last, or null for silence. */
export const tuneFor = (screen, lastLap = false) => (screen === 'paused' ? null : screen === 'playing' ? (lastLap ? 'last' : 'race') : 'menu')

export function createMusic(audio) {
  const ctx = audio.ctx
  if (!ctx) return { play() {}, duck() {} }
  const all = ctx.createGain(), bufs = {}
  all.gain.value = LOUD
  all.connect(audio.buses.music)
  let now = null, held = null
  const fetchTune = (name) => (bufs[name] ??= Promise.resolve(audio.load(new URL(FILES[name], import.meta.url).href)).catch(() => null))
  function stop() {
    if (!now) return
    const { src, g, t0, from } = now, t = ctx.currentTime
    if (src) {
      g.gain.setTargetAtTime(0, t, 0.05)
      src.stop(t + 0.3)
    }
    held = src ? { name: now.name, race: now.race, at: from + t - t0 } : { name: now.name, race: now.race, at: from }
    now = null
  }
  async function start(name, race, from) {
    const mine = (now = { name, race, from, t0: 0, src: null })
    const buffer = await fetchTune(name)
    if (now !== mine || !buffer) return
    const src = ctx.createBufferSource(), g = ctx.createGain()
    src.buffer = buffer
    src.loop = true
    src.connect(g).connect(all)
    src.start(0, from % buffer.duration)
    Object.assign(mine, { src, g, t0: ctx.currentTime })
    // The last lap's tune is ready long before it is wanted.
    if (name === 'race') fetchTune('last')
  }
  return {
    /** Every frame: the tune that should be playing, and which race it belongs to, as a new race starts its tune again. */
    play(name, race = null) {
      if (!audio.unlocked) return
      if (!name) return stop()
      if (name === 'menu') race = null
      if (now?.name === name && now.race === race) return
      stop()
      start(name, race, held?.name === name && held.race === race ? held.at : 0)
    },
    /** Out of the way of a wreck or an explosion for a moment. */
    duck() {
      const t = ctx.currentTime
      all.gain.cancelScheduledValues(t)
      all.gain.setTargetAtTime(LOUD * 0.45, t, 0.02)
      all.gain.setTargetAtTime(LOUD, t + 0.4, 0.2)
    }
  }
}
