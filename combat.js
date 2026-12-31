// The world of a race or a battle, and one step of it: every car driven by sim.js's step(), with what a race (race.js), the
// guns (guns.js), a storm, an event or an arena adds round it. Nothing here draws or reads a controller, and all chance comes
// from the world's own seed.
import './maker.js' // the tracks themselves
import { CUT_HALF, along, course } from './course.js'
import { GUNS, moveArms, moveGun, raceWeapons, railCut } from './guns.js'
import { locateOn, railWay, wayAt } from './ways.js'
import { hourHere, moveStorm } from './storm.js'
import { moveEvent } from './events.js'
import { arenaHere } from './arenas.js'
import { battler, hold, moveCrown, setBattle } from './battle.js'
import { afterStep, beforeStep, lineUp, moveRace, racer } from './race.js'
import { DT, KART, LIMIT, START, TUNING, dirAt, newSim, setDetour, setLocate, setTrack, step, trackId } from './sim.js'

/** Two cars meeting: how wide each is to the other, and how much of the speed comes back. */
const BUMP = { radius: 25, bounce: 0.35 }

/** What a computer driver starts with: no plans yet, the lane each keeps to, and how far down the road it first aims. */
const DRIVER = { cut: false, miss: 0 }, LANES = [0, -46, 46, 0], AIMS = [0, 9, 9, 18]

/** Its `me` is the car this copy of the game follows. people: how many cars, from the first, are driven by somebody, 1 to 4. rivals: how many computer cars fill up behind them, 0 to 3. For the rest see lineUp() in race.js; hour is the map's own unless someone asks for another. */
export function newWorld({ rivals = 0, people = 1, round = 2, guns = false, storm = false, event = null, level = 'easy', stage = null, hour = null, seed = 7 } = {}) {
  const { traps, cut, ways } = course()
  const w = { t: 0, me: 0, track: trackId, seed, ways, cut, gate: 0, hazards: [], shots: [], ev: [], hour: hour ?? hourHere(), traps: guns ? traps.map((q) => ({ ...q, down: 0, left: GUNS.open })) : [] }
  w.cars = Array.from({ length: rivals + people }, (_, id) => ({ id, slot: 0, bot: id >= people, s: newSim(), hits: 0, ai: { ...DRIVER, lane: LANES[id], aim: dirAt(START + AIMS[id]) } }))
  lineUp(w, round, guns, storm, event, level, stage)
  if (arenaHere()) setBattle(w)
  else if (guns) w.weapons = raceWeapons(seed)
  // Where a car may leave the road: on a way of its own, and through the gate, open to all for a while and to whoever is already inside when it shuts.
  w.detour = (s, d) => {
    // In an arena the walls are battle.js's own.
    if (w.crown || s.on || wayAt(w.ways, s, 14)) return true
    if (!guns || !cut) return false
    const [t, off] = along(cut, s.x, s.y)
    return t > 0 && t < cut.long && Math.abs(off) < CUT_HALF + 12 && (w.gate > 0 || d > LIMIT + 4)
  }
  enter(w)
  return w
}
/** Put a world's own track and ways in hand, as every rule expects. Only a server, with more worlds than one, needs to ask. */
export function enter(w) {
  setTrack(w.track)
  setLocate(locateOn)
  setDetour(w.detour)
}

/** Cars push each other apart, and share the speed they meet with. */
function bump(w) {
  const { radius, bounce } = BUMP
  for (let i = 0; i < w.cars.length; i++)
    for (let j = i + 1; j < w.cars.length; j++) {
      // One in the air flies over the other.
      if (Math.abs((w.cars[i].height ?? 0) - (w.cars[j].height ?? 0)) > 24) continue
      const a = w.cars[i].s, b = w.cars[j].s, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
      if (d >= radius * 2) continue
      const nx = dx / d, ny = dy / d, push = (radius * 2 - d) / 2
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
      const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      if (v <= 0) continue
      const q = (v * (1 + bounce)) / 2
      a.vx -= nx * q
      a.vy -= ny * q
      b.vx += nx * q
      b.vy += ny * q
      if (v > 90) w.ev.push(['bump', v, (a.x + b.x) / 2, (a.y + b.y) / 2, w.cars[i], w.cars[j]])
    }
}

/**
 * One fixed step of 1/120 s for everything. I: the player's controls as sim.js takes them; null lets the computer drive the
 * player's car too, as it does once that has finished. With more people than one, a function that says for each car what whoever
 * drives it does, { I, style }, or null for the computer (online.js).
 */
export function stepWorld(w, I, style, tuning = KART) {
  w.t += DT
  moveRace(w)
  for (const car of w.cars) {
    const by = typeof I === 'function' ? I(car) : !car.bot && I && !car.time ? { I, style } : null
    const [J, C] = beforeStep(w, car, by ? by.I : w.crown ? battler(w, car) : racer(w, car), by ? tuning : KART)
    if (!(w.race.count > 0)) step(car.s, { ...J, fire: false }, by?.style ?? 'go', C)
    if (w.crown) {
      car.s.ev = car.s.ev.filter((e) => e[0] !== 'lap')
      if (!(w.race.count > 0)) hold(w, car)
    } else if (!(w.race.count > 0)) railWay(w.ways, car.s, TUNING.radius)
    if (w.guns && !(w.race.count > 0)) {
      railCut(w, car.s)
      moveGun(w, car, J)
    }
    afterStep(w, car)
    for (const e of car.s.ev) w.ev.push([e[0], ...e.slice(1), car])
    car.s.ev.length = 0
  }
  bump(w)
  if (w.storm) moveStorm(w)
  if (w.event) moveEvent(w)
  if (w.guns && !(w.race.count > 0)) moveArms(w)
  if (w.crown) moveCrown(w)
}

