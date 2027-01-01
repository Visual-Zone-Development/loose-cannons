// Boss Challenge with others: what the drivers see of each other, and who is ahead. Every driver, a person or the computer, has a whole run of their own
// (claw.js): the same course, guns and start, and a boss each. Nothing in one run touches another. So all that is ever told of a run is where it
// stands, a dozen numbers, whether it comes from this copy or over the line. No screens here, and nothing may touch the page: the server runs it too.
import { FINISH, newChallenge, resumeChallenge, runLoadout, tickChallenge, types } from './claw.js'
import { createBossDriver } from './bossbot.js'
import { frostTypes } from './pinepass.js'
import { DT, clamp, wrap } from './sim.js'

/** The bosses there are to run for, by the course they sit on. */
export const BOSSES = {
  pinewood: { name: 'Icebreaker', place: 'Pinewood Pass', picture: 'mode-icebreaker' },
  palm: { name: 'King Claw', place: 'Palm Bay', picture: 'mode-challenge' }
}
/** Before the clock starts: the guns are shown, then three lights. The same for everybody. */
export const BEAT = 0.65, LOCKS = [0, 0.85, 1.42], REVEAL = LOCKS.at(-1) + 3.5, LEAD = REVEAL + 3 * BEAT
/** Where each car stands at the start, across the road: nobody can touch anybody, but side by side they can all be seen. */
const LANES = [0, 70, -70, 140]

// --- Where a run stands, as it is told: [x, y, heading, aim, speed x, speed y, height, leg, left, part, clock, time, out] ---
const two = (v) => Math.round((v || 0) * 100) / 100
/**
 * leg: 0 the first road, 1 the first fight, 2 road, 3 the boss, 4 the road home, 5 in. left: how much of the fight in hand is still to win, 1 to 0.
 * part: the wave or the boss's phase. time: the final one, bonuses and all, or 0. out: wrecked just now.
 */
export function tell(w) {
  const { s } = w.cars[0], q = w.enemies[0], leg = w.time ? 5 : w.cleared * 2 + (w.area ? 1 : 0)
  const swarm = w.area && !w.cleared && !w.ice, left = !w.area ? 0 : swarm ? 1 - w.kills / 12 : (q?.hp ?? 0) / (w.ice ? frostTypes[q?.kind]?.hp ?? 1 : types.king.hp)
  return [...[s.x, s.y, s.h, s.aim, s.vx, s.vy, w.cars[0].height].map(two), leg, two(clamp(left, 0, 1)), w.area ? (swarm ? w.wave + 1 : q?.phase ?? 1) : 0, two(w.t), two(w.time), w.cars[0].spin > 0 ? 1 : 0]
}
const LONG = 13
/** The same, read. Anything that isn't one is null: it may come from anybody's copy. */
export function read(q) {
  if (!Array.isArray(q) || q.length !== LONG || !q.every(Number.isFinite)) return null
  const [x, y, h, aim, vx, vy, height, leg, left, part, t, time, out] = q
  return { x: clamp(x, 0, FINISH + 900), y: clamp(y, -1500, 1500), h: wrap(h), aim: wrap(aim), vx: clamp(vx, -2000, 2000), vy: clamp(vy, -2000, 2000), height: clamp(height, 0, 300), leg: clamp(Math.floor(leg), 0, 5), left: clamp(left, 0, 1), part: clamp(Math.floor(part), 0, 3), t: Math.max(0, t), time: Math.max(0, time), out: Boolean(out) }
}
/** Whether a run is on the road, where others see its car, and not in a fight or in. */
export const driving = (q) => q.leg % 2 === 0
/** How far a run has come, in one number that only grows but for a fight begun again. */
const come = (q) => q.leg * 1e5 + (driving(q) ? q.x : (1 - q.left) * 1e4)
/** The cars in order: whoever is in by their time, then the rest by how far they have come. runs: { car: what read() gives }. */
export const ranked = (runs) => Object.keys(runs).map(Number).sort((a, b) => {
  const p = runs[a], q = runs[b]
  return p.time && q.time ? p.time - q.time || a - b : p.time ? -1 : q.time ? 1 : come(q) - come(p) || a - b
})

/** What a run is doing, in a word or two, for its card. */
export function stage(q, course) {
  const ice = course === 'pinewood'
  if (q.time) return 'Finished'
  if (q.out) return 'Down'
  return [() => 'Road 1', () => (ice ? 'Alpha' : `Wave ${q.part}`), () => 'Road 2', () => `Boss ${['I', 'I', 'II', 'III'][q.part]}`, () => 'Road 3', () => 'Finished'][q.leg]()
}

/** What was just beaten, from one word of a run to the next: null while nothing was. A word can be missed, so only the last of it counts. */
export function beaten(was, q, course) {
  if (!was || q.leg <= was.leg) return null
  const ice = course === 'pinewood'
  if (q.time) return 'Finished'
  if (q.leg >= 4 && was.leg < 4) return `${BOSSES[course].name} down`
  return q.leg >= 2 && was.leg < 2 ? (ice ? 'Alpha down' : 'Crabs cleared') : null
}

/** One of the computer's runs. from: what read() gave of somebody's, to drive on from there. */
export function createRunner({ course, draw = 0, level, seed = 1, i = 0, car = 0, from = null }) {
  const guns = runLoadout(draw), w = from ? resumeChallenge(from, guns, course) : newRun(course, guns, car), driver = createBossDriver({ level, seed, i })
  if (!from && driver.early) Object.assign(w.cars[0].s, { boost: 0.92, boostN: 2 })
  return {
    world: w,
    get done() { return Boolean(w.time) },
    /** Go on for n steps of the physics, or to the end. */
    go(n) {
      for (; n > 0 && !w.time; n--) {
        tickChallenge(w, driver.drive(w), 'go')
        w.ev.length = 0
      }
    },
    /** Go on until its clock says t. */
    until(t, most = 24) {
      this.go(Math.min(most, Math.max(0, Math.round((t - w.t) / DT))))
    },
    tell: () => tell(w)
  }
}
/** A full run as it begins for the one in this car. */
export function newRun(course, guns, car = 0) {
  const w = newChallenge('run', guns, course), { s } = w.cars[0]
  s.y = s.py = LANES[car] ?? 0
  return w
}
/** The computer's drivers for these cars, the quickest first: [[car, runner]…]. */
export const runnersFor = (cars, { course, draw, level, seed }) => cars.map((car, i) => [car, createRunner({ course, draw, level, seed: seed + i * 31, i, car })])

const GLIDE = 10, SNAP = 420, GUESS = 0.3
/**
 * The others' cars as they are drawn. Word of a run comes in jumps, and late; its car has to go on evenly, and beside yours where it was at your moment
 * of the race. So between words it drives on as it last did, and what was guessed wrong is made good little by little.
 */
export function createGhosts() {
  let shown = {}
  return {
    clear: () => (shown = {}),
    /** runs: { car: what read() gives }; now: your own clock, or null once you are in. Returns { car: a car to draw }. */
    update(dt, runs, now = null) {
      const next = {}
      for (const [car, q] of Object.entries(runs)) {
        const old = shown[car], fresh = !old || old.word !== q.t || old.leg !== q.leg, since = fresh ? 0 : old.since + dt
        const on = driving(q) ? Math.min(GUESS, now === null ? since : Math.max(since, now - q.t, 0)) : 0
        const to = { x: q.x + q.vx * on, y: q.y + q.vy * on }, near = old && Math.hypot(old.s.x - to.x, old.s.y - to.y) < SNAP && old.leg === q.leg, k = near ? 1 - Math.exp(-GLIDE * dt) : 1
        // First on at its own pace, then a little of the way to where it ought to be.
        const from = near ? { x: old.s.x + q.vx * dt, y: old.s.y + q.vy * dt, h: old.s.h, aim: old.s.aim } : { ...to, h: q.h, aim: q.aim }
        const x = from.x + (to.x - from.x) * k, y = from.y + (to.y - from.y) * k, h = from.h + wrap(q.h - from.h) * k, aim = from.aim + wrap(q.aim - from.aim) * k
        next[car] = { word: q.t, leg: q.leg, since, height: q.height, air: 0, s: { x, y, h, px: x, py: y, ph: h, vx: q.vx, vy: q.vy, aim, yaw: dt > 0 && near ? clamp(wrap(h - old.s.h) / dt, -3, 3) : 0, boost: 0 } }
      }
      return (shown = next)
    }
  }
}
