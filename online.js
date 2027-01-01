// A race with other people, as one player's copy has it. Whoever decides (server-rules.js) is always a moment behind on what you
// press, and a moment ahead of the news you get. So this copy keeps a world of its own, made from the same setup, and runs it a
// little ahead with your presses at once: your car answers as it does in a race alone. When news comes, it puts the world back
// to what was decided, then goes through the moments since again with what you pressed. What others will do in those moments it
// guesses, as what they did last; where a guess was wrong their car glides to where it should be.
import { stepWorld, enter } from './combat.js'
import { DT, clamp, wrap } from './sim.js'
import rules, { ONLINE, worldOf } from './server-rules.js'
import { INPUT, packInput, readWorld, unpackEvent, unpackInput } from './wire.js'

export const TUNE = {
  early: 5, // steps a press should be there before it is needed, at the worst
  hurry: 0.004, most: 0.03, // how much faster or slower this copy runs for each step off, and at most
  jump: 14, wait: 0.7, // further off than this it jumps, but not again within this many seconds
  first: 24, // steps ahead to begin with
  sent: 14, // presses in every message: what a hiccup swallowed comes with the next
  glide: 9, snap: 260 // how fast a wrong guess is made good (a share a second), and from how far off a car is simply put there
}
const { steps } = ONLINE
/** What this copy shows as soon as its own car does it, or as the clock says; everything else is shown when it was decided. */
const OWN = new Set(['shot', 'empty', 'loaded', 'wall', 'boost', 'chain', 'jump', 'land', 'strip', 'splash', 'slip', 'lap', 'crunch', 'rough', 'tyre', 'struck', 'fell', 'lifted', 'dropped']), CLOCK = new Set(['light', 'go', 'bolt', 'impact', 'ping'])
/** The car an event is about: the last one named for what the driving says, the first otherwise. */
const about = (e) => e.slice(1).find((v) => v && typeof v === 'object' && v.s)
const first = (e, me) => CLOCK.has(e[0]) || (OWN.has(e[0]) && about(e) === me) || (e[0] === 'hurt' && e[2] === me) || (e[0] === 'bump' && (e[4] === me || e[5] === me))

/** One game on a copy that doesn't decide. game, seat: from the room's state. */
export function createAhead(game, seat) {
  const w = Object.assign(worldOf(game), { guest: true, me: seat }), me = w.cars[seat], pressed = new Map(), off = w.cars.map(() => ({ x: 0, y: 0, h: 0 })), out = []
  let tick = 0, news = -1, early = null, acts = '', acc = 0, last = packInput({}), jumped = 0
  const drives = (at) => (car) => unpackInput(car === me && !car.time ? pressed.get(at - (at % steps)) ?? last : acts.slice(car.id * INPUT, (car.id + 1) * INPUT))
  function go(again) {
    w.again = again
    stepWorld(w, drives(tick))
    tick++
    for (const e of w.ev.splice(0)) if (!again && first(e, me)) out.push(e)
  }
  return {
    world: w,
    get tick() { return tick },
    /** The newest from whoever decides: race, acts and early out of the room's state. */
    read(race, does, soon) {
      if (!(race?.tick > news)) return
      enter(w)
      const was = w.cars.map((c, i) => [c.s.x + off[i].x, c.s.y + off[i].y, c.s.h + off[i].h]), now = tick
      news = race.tick
      acts = does ?? ''
      // Half a second of news about it at a time: the same news again says nothing new.
      if (soon !== undefined && soon !== early) early = soon
      readWorld(w, race)
      tick = news
      if (now <= news) while (tick < news + TUNE.first) go(false)
      else while (tick < now) go(true)
      w.again = false
      for (const at of pressed.keys()) if (at < news - steps) pressed.delete(at)
      w.cars.forEach((c, i) => {
        const [x, y, h] = was[i], dx = x - c.s.x, dy = y - c.s.y
        off[i] = news && Math.hypot(dx, dy) < TUNE.snap ? { x: dx, y: dy, h: wrap(h - c.s.h) } : { x: 0, y: 0, h: 0 }
      })
    },
    /** Run on. press: what the player does now, asked for once for every step of whoever decides. Returns what to send, or null. */
    advance(dt, press) {
      if (news < 0) return null
      enter(w)
      jumped -= dt
      let pace = 1, fresh = false
      if (early !== null) {
        const more = TUNE.early - early
        pace += clamp(more * TUNE.hurry, -TUNE.most, TUNE.most)
        if (Math.abs(more) > TUNE.jump && jumped <= 0) {
          jumped = TUNE.wait
          acc += Math.max(-24, Math.min(60, more)) * DT
        }
      }
      acc = Math.min(acc + dt * pace, 72 * DT)
      while (acc >= DT) {
        if (tick % steps === 0) {
          pressed.set(tick, (last = press()))
          fresh = true
        }
        go(false)
        acc -= DT
      }
      const keep = Math.exp(-TUNE.glide * dt)
      for (const q of off) for (const k in q) q[k] *= keep
      if (!fresh) return null
      const at = tick - 1 - ((tick - 1) % steps), q = []
      for (let i = TUNE.sent - 1; i >= 0; i--) if (pressed.has(at - i * steps)) q.push(pressed.get(at - i * steps))
      return { t: at, q: q.join('') }
    },
    /** How far into the next step it is, 0 to 1. */
    get part() { return clamp(acc / DT, 0, 1) },
    /** What happened that is this copy's own to show; and what the news says, less what it has shown already. */
    happened: () => out.splice(0),
    told: (list) => list.map((e) => unpackEvent(w, e)).filter((e) => !first(e, me)),
    /** Draw with every car where the eye expects it, while a wrong guess is made good. */
    shown(draw) {
      const kept = w.cars.map(({ s }) => [s.x, s.y, s.h, s.px, s.py, s.ph])
      w.cars.forEach(({ s }, i) => {
        const { x, y, h } = off[i]
        Object.assign(s, { x: s.x + x, y: s.y + y, h: s.h + h, px: s.px + x, py: s.py + y, ph: s.ph + h })
      })
      try {
        return draw()
      } finally {
        w.cars.forEach(({ s }, i) => ([s.x, s.y, s.h, s.px, s.py, s.ph] = kept[i]))
      }
    }
  }
}

/** The copy that decides, where there is no server: it runs the rules, and what it shows is what is so. `net` as in net.js. */
export function createDeciding(net) {
  const told = [], room = {
    data: {}, isHost: true,
    get state() { return net.state }, get players() { return net.players }, get inputs() { return net.inputs }, get away() { return net.away },
    slot: (id) => net.slot(id),
    event(name, data) {
      if (name === 'race') told.push(...data.ev)
      net.event(name, data)
    }
  }
  let acc = 0
  const long = 1 / ONLINE.tickRate
  return {
    room,
    create: () => rules.create(room), start: () => rules.start(room), event: (e) => rules.event(room, { ...e, isLeader: e.from === net.me }), leave: (id) => rules.leave(room, id),
    get world() { return room.data.w }, get tick() { return room.data.tick ?? 0 },
    advance(dt, press) {
      acc = Math.min(acc + dt, 0.1)
      while (acc >= long) {
        const from = room.data.w?.cars.map(({ s }) => [s.x, s.y, s.h])
        const q = press()
        net.inputs[net.me] = typeof q === 'string' ? { t: room.data.tick ?? 0, q } : q ?? {}
        rules.update(room, long)
        // Two steps at once: drawn as one, from where it began.
        room.data.w?.cars.forEach(({ s }, i) => {
          if (from?.[i] && Math.hypot(from[i][0] - s.x, from[i][1] - s.y) < 60) [s.px, s.py, s.ph] = from[i]
        })
        acc -= long
      }
      return null
    },
    get part() { return clamp(acc / long, 0, 1) },
    happened: () => told.splice(0).map((e) => unpackEvent(room.data.w, e)),
    shown: (draw) => draw()
  }
}
