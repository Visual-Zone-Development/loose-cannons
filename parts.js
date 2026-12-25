// What a car can have in a cup: the weapon chosen before it, which grows as it hits people, and a part for the car before each race.
// car.parts holds it all, as { gun, power (1 to 3), xp, ammo, nitro, sling, jets, twin, last }, the last five being 1 for a part that is on.
// What guns and ammo do is in guns.js, what the parts look like in carparts.js. No part changes the handling: each is something to do.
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
  // The car's parts, each at full strength as soon as it is on. line: what it is for. key: it is used by holding or pressing one button, which only one part can have.
  nitro: ware('car', 'Nitro', 'Hold for speed. Drifting refills it', { line: 'speed', key: true }),
  sling: ware('car', 'Slingshot', 'Sit behind a car, pull out, fly past', { line: 'speed' }),
  jets: ware('car', 'Jump jets', 'Leap over all. The landing shoves', { line: 'speed', key: true }),
  twin: ware('car', 'Twin guns', 'Two shots for every one', { line: 'weapon' }),
  last: ware('car', 'Big last shot', 'The last of a clip throws cars', { line: 'weapon' })
}
/** The ammo each weapon has once it is fully grown. */
export const OWN = { blaster: 'fire', scatter: 'slug', rocket: 'blast', long: 'pierce', mines: 'ice', boomerang: 'leech', burst: 'ice', charge: 'shock' }
const listed = (f) => Object.keys(WARES).filter((id) => f(WARES[id]))
export const GUN_IDS = listed((q) => q.group === 'gun'), AMMO_IDS = listed((q) => q.group === 'ammo'), CAR_IDS = listed((q) => q.group === 'car')
/** The parts for one line: 'speed' or 'weapon'. */
export const lineOf = (line) => CAR_IDS.filter((id) => WARES[id].line === line)
export const has = (car, id) => Boolean(car.parts?.[id])
/** Levels of a weapon. */
export const GROWN = 3
/** parts with this one on. The button has room for one part: the new one takes the other's place. Always a new object, so that a car built with the old one notices. */
export function fitted(parts, id) {
  const out = { ...parts, [id]: 1 }
  if (WARES[id].key) for (const q of CAR_IDS) if (q !== id && WARES[q].key) delete out[q]
  return out
}
/** The part that would have to go for this one, if any. */
export const replaces = (parts, id) => (WARES[id].key ? CAR_IDS.find((q) => q !== id && WARES[q].key && parts[q]) : undefined)
/** How grown a car's weapon is, 1 to 3. */
export const powerOf = (car) => car.parts?.power ?? 1

/** The numbers behind them. Times in seconds. */
export const TUNE = {
  // For each level a weapon has grown: more harm, less loading. need: damage done to others for the second level, and then for the third.
  power: { harm: 0.22, load: 0.2, need: [150, 260] },
  // What every car has built in, a little of what the armour, tyres and other parts of 0.29.0 did. As a share taken off: susp of holes, puddles and
  // snow, weight of shoves and wind, lights of the dark, seal of fire and shock, grip of what a storm does to the tyres. Never the dry handling.
  health: 120, ease: { susp: 0.18, weight: 0.18, lights: 0.15, seal: 0.18, grip: 0.1 },
  // lasts: a full tank held down. fill: seconds of drifting for a full one. least: too little to start on. more: top speed over a boost's own.
  nitro: { lasts: 2, fill: 1.8, least: 0.12, more: 0.2 },
  // wind: seconds behind a car. boost: how long the fling lasts.
  sling: { wind: 1.2, fade: 1.2, boost: 1.4, more: 0.1 },
  jets: { fill: 2.4, time: 0.95, high: 105, reach: 180, push: 460, harm: 14 },
  twin: 11, // how far each barrel is from the middle
  // harm on top of the shot's own, for a clip of six; near: for whoever is beside it. again: seconds before the same car can be thrown again.
  last: { size: 12, harm: 26, near: 10, r: 120, shove: 330, time: 0.75, high: 78, again: 4, least: 0.35 }
}
export const healthOf = () => TUNE.health
/** What a storm does to the handling, less what a car's own tyres make up for: wet is the handling in it, dry without it. */
export function inStorm(dry, wet) {
  if (wet === dry) return wet
  const mix = (k) => lerp(wet[k], dry[k], TUNE.ease.grip)
  return { ...wet, grip: mix('grip'), driftGrip: mix('driftGrip'), accel: mix('accel'), top: mix('top'), feel: { ...wet.feel, carry: lerp(wet.feel.carry, dry.feel.carry, TUNE.ease.grip) } }
}
