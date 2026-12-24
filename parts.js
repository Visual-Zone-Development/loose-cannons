// What a car can have in a cup: the weapon chosen before it, which grows as it hits people, and a part for the car before each race.
// car.parts holds it all, as { gun, power (1 to 3), xp, ammo, speed, boost, grip, armour, susp, weight, lights, seal }, the car's parts as
// levels. What guns and ammo do is in guns.js, what the parts look like in carparts.js. With nothing picked a car drives exactly as sim.js was tuned.
import { lerp } from './sim.js'

const ware = (group, name, good, more = {}) => ({ group, name, good, ...more })
export const WARES = {
  blaster: ware('gun', 'Blaster', 'Six quick shots, good at any range'),
  scatter: ware('gun', 'Scatter', 'Wide blasts up close'),
  rocket: ware('gun', 'Rockets', 'One big bang each'),
  long: ware('gun', 'Longshot', 'Far, fast and hard'),
  mines: ware('gun', 'Mine dropper', 'A row of mines behind you'),
  boomerang: ware('gun', 'Boomerang', 'Comes back, and can hit twice'),
  burst: ware('gun', 'Burst', 'Three quick shots in one'),
  charge: ware('gun', 'Charge cannon', 'Hold for one huge shot'),
  ice: ware('ammo', 'Ice ammo', 'Hits slow them right down'),
  fire: ware('ammo', 'Fire ammo', 'Hits set cars alight'),
  blast: ware('ammo', 'Explosive ammo', 'Every hit goes off'),
  shock: ware('ammo', 'Shock ammo', 'Hits kill their boost'),
  leech: ware('ammo', 'Leech ammo', 'Hits mend your car'),
  pierce: ware('ammo', 'Piercing ammo', 'Through cars and shields'),
  slug: ware('ammo', 'Heavy ammo', 'Hits knock cars aside'),
  // The car's parts, with what each of the two levels does. The last four soften what a race throws at a car.
  speed: ware('car', 'Bigger engine', ['A higher top speed', 'Adds nitro, once a lap'], { bonus: 'nitro' }),
  boost: ware('car', 'Rocket pack', ['Drifts charge faster', 'Leaves a trail of fire'], { bonus: 'trail' }),
  grip: ware('car', 'Fat tyres', ['Better turns, even in storms', 'Walls barely slow you'], { bonus: 'wall' }),
  armour: ware('car', 'Armour plates', ['Takes more hits', 'Adds spikes'], { bonus: 'spikes' }),
  susp: ware('car', 'Lift kit', ['Rolls over holes, puddles and snow', 'A bigger boost when you land'], { bonus: 'leap' }),
  weight: ware('car', 'Bull bar', ['Harder to push, lift or stop', 'A plough that rams cars aside'], { bonus: 'ram' }),
  lights: ware('car', 'Roof lights', ['See further, warned sooner', 'Dangers show on the map'], { bonus: 'spot' }),
  seal: ware('car', 'Heat shield', ['Fire, ice and shock wear off fast', 'Slowly mends your car'], { bonus: 'mend' })
}
/** The ammo each weapon has once it is fully grown. */
export const OWN = { blaster: 'fire', scatter: 'slug', rocket: 'blast', long: 'pierce', mines: 'ice', boomerang: 'leech', burst: 'ice', charge: 'shock' }
const listed = (f) => Object.keys(WARES).filter((id) => f(WARES[id]))
export const GUN_IDS = listed((q) => q.group === 'gun'), AMMO_IDS = listed((q) => q.group === 'ammo'), CAR_IDS = listed((q) => q.group === 'car')
export const levelOf = (parts, id) => parts?.[id] ?? 0
/** Levels of a car part, and of a weapon. */
export const MOST = 2, GROWN = 3
/** How grown a car's weapon is, 1 to 3. */
export const powerOf = (car) => car.parts?.power ?? 1
/** The bonus for filling a car upgrade: nitro, trail, wall or spikes. */
const FROM = Object.fromEntries(CAR_IDS.map((id) => [WARES[id].bonus, id]))
export const has = (car, bonus) => levelOf(car.parts, FROM[bonus]) >= MOST

/** How much of something an upgrade takes away from this car, 0 to 1: for susp, weight, lights and seal. */
export const ease = (car, id) => levelOf(car.parts, id) * TUNE.ease[id]

/** The numbers behind them: for each level, as a share, unless it says otherwise. Times in seconds. */
export const TUNE = {
  // For each level a weapon has grown: more harm, less loading. need: damage done to others for the second level, and then for the third.
  power: { harm: 0.22, load: 0.2, need: [150, 260] },
  speed: { top: 0.016, accel: 0.1 },
  boost: { stages: 0.07, time: 0.1 },
  grip: { grip: 0.12, turn: 0.024, storm: 0.16 },
  armour: 40, // health
  ease: { susp: 0.35, weight: 0.33, lights: 0.25, seal: 0.35 },
  leap: 1.3, // the boost for a landing
  ram: { push: 230, again: 0.6 },
  mend: { after: 3, each: 2.5 },
  nitro: { boost: 2.2 },
  trail: { every: 0.11, life: 2.2, most: 70, size: 30, burn: 0.9 },
  spikes: { harm: 9, again: 0.6 }
}
export const healthOf = (car) => 100 + TUNE.armour * levelOf(car.parts, 'armour')

/** The handling C with what this car has bought. The very same object for a car that has bought none of it. */
export function tuned(car, C) {
  const P = car.parts, speed = levelOf(P, 'speed'), boost = levelOf(P, 'boost'), grip = levelOf(P, 'grip'), T = TUNE
  if (!speed && !boost && !grip) return C
  if (car.tunedOf === C && car.tunedFor === P) return car.tunedTo
  const D = {
    ...C, top: C.top * (1 + speed * T.speed.top), accel: C.accel * (1 + speed * T.speed.accel), grip: C.grip * (1 + grip * T.grip.grip), turn: C.turn * (1 + grip * T.grip.turn),
    feel: { ...C.feel, stages: C.feel.stages.map((q) => q * (1 - boost * T.boost.stages)), boostTime: C.feel.boostTime.map((q) => q * (1 + boost * T.boost.time)) }
  }
  Object.assign(car, { tunedOf: C, tunedFor: P, tunedTo: D })
  return D
}
/** What grip makes of a storm: wet is the handling in it, dry without it. */
export function inStorm(car, dry, wet) {
  const f = levelOf(car.parts, 'grip') * TUNE.grip.storm
  if (wet === dry || !f) return wet
  const mix = (k) => lerp(wet[k], dry[k], f)
  return { ...wet, grip: mix('grip'), driftGrip: mix('driftGrip'), accel: mix('accel'), top: mix('top'), feel: { ...wet.feel, carry: lerp(wet.feel.carry, dry.feel.carry, f) } }
}
