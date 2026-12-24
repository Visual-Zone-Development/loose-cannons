// What a car can have bought in a cup: a gun, ammo for it, two ways to make it better, and four to make the car
// better. car.parts holds it all, as { gun, ammo, damage, reload, speed, boost, grip, armour }, levels as numbers.
// What guns and ammo do is in guns.js. With nothing bought a car drives exactly as sim.js was tuned.
import { lerp } from './sim.js'

const ware = (group, name, price, good, more = {}) => ({ group, name, price, good, ...more })
/** The shop's three groups, in order, each with its colour. */
export const GROUPS = {
  gun: { name: 'Weapon', colour: '#ff6a55' },
  up: { name: 'Weapon upgrades', colour: '#ffb347' },
  car: { name: 'Car upgrades', colour: '#5fd0ff' }
}
/** What each level costs, and how many there are. */
const CAR = [20, 30, 45, 60], GUN = [20, 30, 45]
export const WARES = {
  scatter: ware('gun', 'Scatter', 45, 'Wide blasts up close'),
  rocket: ware('gun', 'Rockets', 60, 'One big bang each'),
  clip: ware('gun', 'Long clip', 30, 'Ten blaster shots, not six'),
  long: ware('gun', 'Longshot', 50, 'Far, fast and hard'),
  mortar: ware('gun', 'Mortar', 55, 'Bombs the car you point at'),
  mines: ware('gun', 'Mine dropper', 45, 'A row of mines behind you'),
  boomerang: ware('gun', 'Boomerang', 45, 'Comes back, and can hit twice'),
  burst: ware('gun', 'Burst', 45, 'Three quick shots in one'),
  charge: ware('gun', 'Charge cannon', 55, 'Hold for one huge shot'),
  ice: ware('up', 'Ice ammo', 45, 'Hits slow them right down', { ammo: true }),
  fire: ware('up', 'Fire ammo', 45, 'Hits set cars alight', { ammo: true }),
  blast: ware('up', 'Explosive ammo', 55, 'Every hit goes off', { ammo: true }),
  shock: ware('up', 'Shock ammo', 40, 'Hits kill their boost', { ammo: true }),
  leech: ware('up', 'Leech ammo', 40, 'Hits mend your car', { ammo: true }),
  gold: ware('up', 'Gold ammo', 40, 'Hits earn more coins', { ammo: true }),
  pierce: ware('up', 'Piercing ammo', 45, 'Through cars and shields', { ammo: true }),
  slug: ware('up', 'Heavy ammo', 40, 'Hits knock cars aside', { ammo: true }),
  damage: ware('up', 'Damage', GUN, 'Every hit hurts more'),
  reload: ware('up', 'Reload', GUN, 'Ready to fire sooner'),
  speed: ware('car', 'Speed', CAR, 'A higher top speed', { bonus: 'nitro', adds: 'Nitro' }),
  boost: ware('car', 'Boost', CAR, 'Drifts charge faster', { bonus: 'trail', adds: 'Fire trail' }),
  grip: ware('car', 'Grip', CAR, 'Better turns, even in storms', { bonus: 'wall', adds: 'Wall riding' }),
  armour: ware('car', 'Armour', CAR, 'Takes more hits', { bonus: 'spikes', adds: 'Spikes' })
}
const listed = (f) => Object.keys(WARES).filter((id) => f(WARES[id]))
export const GUN_IDS = listed((q) => q.group === 'gun'), AMMO_IDS = listed((q) => q.ammo), LEVEL_IDS = listed((q) => Array.isArray(q.price)), CAR_IDS = listed((q) => q.group === 'car')
export const levelOf = (parts, id) => parts?.[id] ?? 0
export const mostOf = (id) => WARES[id].price.length
/** The bonus for filling a car upgrade: nitro, trail, wall or spikes. */
const FROM = Object.fromEntries(CAR_IDS.map((id) => [WARES[id].bonus, id]))
export const has = (car, bonus) => levelOf(car.parts, FROM[bonus]) >= mostOf(FROM[bonus])

/** The numbers behind them: for each level, as a share, unless it says otherwise. Times in seconds. */
export const TUNE = {
  damage: 0.15, reload: 0.13,
  speed: { top: 0.008, accel: 0.05 },
  boost: { stages: 0.035, time: 0.05 },
  grip: { grip: 0.06, turn: 0.012, storm: 0.08 },
  armour: 20, // health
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
