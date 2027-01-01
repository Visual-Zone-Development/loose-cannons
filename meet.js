// Being in a room with other people: joins the kit's connection (net.js) to the race (online.js). No screens here.
import { createAhead, createDeciding } from './online.js'

/** net: from net.js. begun: called with the world of each new game, to build its road; call built() when it stands. In a boss challenge there is no world to share, only the game: every copy makes its own (bossrun.js). */
export function createMeeting(net, { begun = () => {} } = {}) {
  let deciding = null, ahead = null, no = 0, told = false
  const heard = []
  /** The room's state: what is decided, not what is drawn (net.view is a moment behind; this copy runs ahead by itself). */
  const state = () => net.state ?? {}
  const drop = () => ((deciding = ahead = null), (no = 0), (told = false), (heard.length = 0))

  net.on('joined', () => {
    drop()
    if (!net.isHost) return
    deciding = createDeciding(net)
    deciding.create()
  })
  net.on('start', () => deciding?.start())
  net.on('leave', (id) => deciding?.leave(id))
  net.on('end', drop)
  net.on('disconnect', drop)
  // The others' events reach the copy that decides here; what it says itself comes back too, and is for the others.
  net.on('event', (e) => {
    if (deciding) return e.from !== net.me && deciding.event(e)
    if (e.name === 'race' && e.data.no === no) heard.push(...e.data.ev)
  })
  const say = (name, data) => (deciding ? deciding.event({ name, data, from: net.me }) : net.event(name, data))

  return {
    net, say,
    get race() { return deciding ?? ahead },
    get world() { return (deciding ?? ahead)?.world ?? null },
    get phase() { return state().phase ?? null },
    get table() { return state().table ?? null },
    get setup() { return state().setup ?? null },
    /** The cup the room is in the middle of, or null: see server-rules.js. */
    get cup() { return state().cup ?? null },
    get part() { return (deciding ?? ahead)?.part ?? 0 },
    /** Which car each person drives: { id: car }. */
    get seats() { return state().seats ?? {} },
    get seat() { return state().seats?.[net.me] ?? null },
    /** In a boss challenge: { game, runs by car, t: seconds since the start }; else null. */
    get boss() {
      const { game, runs, t } = state()
      return game?.boss ? { game, runs: runs ?? {}, t: t ?? 0 } : null
    },
    /** Every frame, after net.update(). press: what the player does now (wire.js's packInput); run: in a boss challenge, where their own run stands. */
    update(dt, press, run = () => null) {
      const st = state()
      if (!net.room || !st.game || !(net.me in (st.seats ?? {}))) return
      if (st.game.no !== no) {
        no = st.game.no
        told = false
        heard.length = 0
        ahead = deciding || st.game.boss ? null : createAhead(st.game, st.seats[net.me])
        begun(this.world, st.game)
      }
      if (st.game.boss) {
        const q = run(), says = q ? { no, run: q } : {}
        return deciding ? void deciding.advance(dt, () => says) : net.setInput(says)
      }
      if (deciding) deciding.advance(dt, press)
      else {
        if (st.phase !== 'wait') ahead.read(st.race, st.acts, st.early?.[net.me])
        const sent = st.phase === 'wait' ? null : ahead.advance(dt, press)
        net.setInput(sent ?? {})
      }
    },
    /** The road is built: said once a game, and nobody starts before everyone has. */
    built() {
      if (told || !no) return
      told = true
      say('ready', no)
    },
    /** What to show and sound since last asked. */
    happened() {
      const race = deciding ?? ahead
      if (!race?.world) return []
      return [...race.happened(), ...(ahead ? ahead.told(heard.splice(0)) : [])]
    },
    shown: (draw) => (deciding ?? ahead).shown(draw),
    leave() {
      net.leave()
      drop()
    }
  }
}
