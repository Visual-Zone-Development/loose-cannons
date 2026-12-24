// What a car can have in a cup: the gun chosen before it, and what was picked in the shop since: ammo, two ways to make the
// gun better and four to make the car better. car.parts holds it all, as { gun, ammo, damage, reload, speed, boost, grip, armour },
// levels as numbers. What guns and ammo do is in guns.js. With nothing picked a car drives exactly as sim.js was tuned.
import { lerp } from './sim.js'

const ware = (group, name, good, more = {}) => ({ group, name, good, ...more })
/** The groups, each with its colour. Guns are chosen before a cup; the shop has the other two. */
export const GROUPS = {
  gun: { name: 'Your weapon', colour: '#ff6a55' },
  up: { name: 'Weapon upgrades', colour: '#ffb347' },
  car: { name: 'Car upgrades', colour: '#5fd0ff' }
}
export const WARES = {
  blaster: ware('gun', 'Blaster', 'Six quick shots, good at any range'),
  scatter: ware('gun', 'Scatter', 'Wide blasts up close'),
  rocket: ware('gun', 'Rockets', 'One big bang each'),
  long: ware('gun', 'Longshot', 'Far, fast and hard'),
  mines: ware('gun', 'Mine dropper', 'A row of mines behind you'),
  boomerang: ware('gun', 'Boomerang', 'Comes back, and can hit twice'),
  burst: ware('gun', 'Burst', 'Three quick shots in one'),
  charge: ware('gun', 'Charge cannon', 'Hold for one huge shot'),
  ice: ware('up', 'Ice ammo', 'Hits slow them right down', { ammo: true }),
  fire: ware('up', 'Fire ammo', 'Hits set cars alight', { ammo: true }),
  blast: ware('up', 'Explosive ammo', 'Every hit goes off', { ammo: true }),
  shock: ware('up', 'Shock ammo', 'Hits kill their boost', { ammo: true }),
  leech: ware('up', 'Leech ammo', 'Hits mend your car', { ammo: true }),
  pierce: ware('up', 'Piercing ammo', 'Through cars and shields', { ammo: true }),
  slug: ware('up', 'Heavy ammo', 'Hits knock cars aside', { ammo: true }),
  damage: ware('up', 'Damage', 'Every hit hurts more', { levels: 2 }),
  reload: ware('up', 'Reload', 'Ready to fire sooner', { levels: 2 }),
  speed: ware('car', 'Speed', 'A higher top speed', { levels: 2, bonus: 'nitro', adds: 'Nitro' }),
  boost: ware('car', 'Boost', 'Drifts charge faster', { levels: 2, bonus: 'trail', adds: 'Fire trail' }),
  grip: ware('car', 'Grip', 'Better turns, even in storms', { levels: 2, bonus: 'wall', adds: 'Wall riding' }),
  armour: ware('car', 'Armour', 'Takes more hits', { levels: 2, bonus: 'spikes', adds: 'Spikes' }),
  // These four soften what a race throws at a car: storms, the Chaos cup's events, and other cars' ammo.
  susp: ware('car', 'Suspension', 'Rough ground slows you less', { levels: 2, bonus: 'leap', adds: 'Bigger landings' }),
  weight: ware('car', 'Ballast', 'Harder to push or lift', { levels: 2, bonus: 'ram', adds: 'Ramming' }),
  lights: ware('car', 'Big lights', 'See further, warned sooner', { levels: 2, bonus: 'spot', adds: 'Dangers on the map' }),
  seal: ware('car', 'Insulation', 'Fire, ice and shock wear off', { levels: 2, bonus: 'mend', adds: 'Slow repairs' })
}
const listed = (f) => Object.keys(WARES).filter((id) => f(WARES[id]))
export const GUN_IDS = listed((q) => q.group === 'gun'), AMMO_IDS = listed((q) => q.ammo), LEVEL_IDS = listed((q) => q.levels), CAR_IDS = listed((q) => q.group === 'car')
export const levelOf = (parts, id) => parts?.[id] ?? 0
export const mostOf = (id) => WARES[id].levels
/** The bonus for filling a car upgrade: nitro, trail, wall or spikes. */
const FROM = Object.fromEntries(CAR_IDS.map((id) => [WARES[id].bonus, id]))
export const has = (car, bonus) => levelOf(car.parts, FROM[bonus]) >= mostOf(FROM[bonus])

/** How much of something an upgrade takes away from this car, 0 to 1: for susp, weight, lights and seal. */
export const ease = (car, id) => levelOf(car.parts, id) * TUNE.ease[id]

/** The numbers behind them: for each level, as a share, unless it says otherwise. Times in seconds. */
export const TUNE = {
  damage: 0.22, reload: 0.2,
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
