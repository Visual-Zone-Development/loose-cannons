// The parts a car can have in a cup, one in each slot, and what those that touch the handling do to it. What guns
// and ammo do is in guns.js. A car with no parts drives exactly as sim.js was tuned: `tuned` hands its numbers back untouched.
import { lerp } from './sim.js'

/** The five slots, in the order the shop shows them, each with its colour. */
export const SLOTS = {
  gun: { name: 'Gun', colour: '#ff6a55' },
  ammo: { name: 'Ammo', colour: '#ffb347' },
  tyres: { name: 'Tyres', colour: '#5fd0ff' },
  engine: { name: 'Engine', colour: '#c98bff' },
  body: { name: 'Body', colour: '#86e36f' }
}
const part = (slot, name, price, good, bad) => ({ slot, name, price, good, bad })
/** Every part: what it costs, what is good about it, and the catch. */
export const PARTS = {
  scatter: part('gun', 'Scatter', 55, 'Wide blasts up close', 'Useless far away'),
  rocket: part('gun', 'Rockets', 80, 'One big bang each', 'Two shots, then a long reload'),
  clip: part('gun', 'Long clip', 35, 'Ten blaster shots, not six', 'Slower reload'),
  long: part('gun', 'Longshot', 60, 'Far, fast and hard', 'Only two shots'),
  mortar: part('gun', 'Mortar', 65, 'Lobs a bomb where you point', 'Slow to land'),
  mines: part('gun', 'Mine dropper', 50, 'Drops a row of mines behind you', 'Nothing for the car ahead'),
  boomerang: part('gun', 'Boomerang', 50, 'Comes back, and can hit twice', 'One at a time'),
  burst: part('gun', 'Burst', 55, 'Three quick shots in one', 'A pause between bursts'),
  charge: part('gun', 'Charge cannon', 65, 'Hold for one huge shot', 'Everyone sees it coming'),
  ice: part('ammo', 'Ice', 55, 'Hits slow them right down', 'Hits hurt less'),
  fire: part('ammo', 'Fire', 55, 'Hits set cars alight', 'Puddles put it out'),
  blast: part('ammo', 'Explosive', 65, 'Every hit goes off like a small bomb', 'Slower reload'),
  shock: part('ammo', 'Shock', 50, 'Hits kill their boost', 'Hits hurt less'),
  leech: part('ammo', 'Leech', 50, 'Hits mend your car', 'Hits hurt less'),
  gold: part('ammo', 'Gold', 45, 'Hits shake coins loose', 'Hits hurt less'),
  pierce: part('ammo', 'Piercing', 50, 'Straight through cars and shields', 'Hits hurt less'),
  slug: part('ammo', 'Heavy slugs', 50, 'Hits knock cars aside', 'Slower shots'),
  storm: part('tyres', 'Storm tyres', 60, 'Storms barely slow you', 'Drifts charge slower'),
  drift: part('tyres', 'Drift tyres', 60, 'Drifts charge faster', 'Slippery in storms'),
  sticky: part('tyres', 'Sticky tyres', 45, 'Tighter turns', 'Shorter slides'),
  grass: part('tyres', 'Grass tyres', 35, "Grass doesn't slow you", 'A little slower on the road'),
  blaze: part('tyres', 'Fire trail', 60, 'Your boosts leave flames behind', 'Nothing without a boost'),
  big: part('tyres', 'Big wheels', 45, 'Roll over hay, tyres, oil and puddles', 'Turn a little wider'),
  wall: part('tyres', 'Wall riders', 45, 'Barriers cost you no speed', 'A little less grip'),
  slicks: part('tyres', 'Slicks', 60, 'The fastest tyres in the dry', 'Awful in a storm'),
  longer: part('engine', 'Long boost', 55, 'Boosts last longer', 'Take longer to charge'),
  quick: part('engine', 'Quick boost', 55, 'Boosts charge fast', 'Shorter boosts'),
  launch: part('engine', 'Launcher', 35, 'A flying start, and quick back to speed', 'No faster flat out'),
  sling: part('engine', 'Slingshot', 50, 'Much faster behind other cars', 'Nothing when you lead'),
  top: part('engine', 'Top gear', 55, 'A higher top speed', 'Slower to get there'),
  wind: part('engine', 'Second wind', 35, 'Back from a wreck fast, with a boost', 'Nothing until you are wrecked'),
  over: part('engine', 'Overheater', 60, 'The strongest boosts of all', 'Each one costs some health'),
  ghost: part('engine', 'Ghost drive', 40, 'Boost straight through cars', 'You can bump nobody either'),
  tank: part('engine', 'Nitro tank', 60, 'One huge boost a lap, when you like', 'Shorter drift boosts'),
  armour: part('body', 'Armour', 55, 'Half as much health again', 'A little slower'),
  spikes: part('body', 'Spikes', 50, 'Cars that touch you get hurt', 'No help against guns'),
  ram: part('body', 'Ram', 45, 'Your bumps throw them aside', 'No help against guns'),
  magnet: part('body', 'Coin magnet', 30, 'Coins come to you', 'No help in a fight'),
  lap: part('body', 'Lap shield', 60, 'A fresh shield every lap', 'Each stops only one hit'),
  repair: part('body', 'Repair kit', 50, 'Mends you when nobody hits you', 'Too slow in a fight'),
  oil: part('body', 'Oil tank', 50, 'Big boosts drop oil behind you', 'Nothing for who is ahead'),
  mirror: part('body', 'Mirror plates', 60, 'Every fourth hit goes back', 'The other three still hurt'),
  trunk: part('body', 'Bomb trunk', 40, 'Wreck you, and you go off', 'Nothing until you are wrecked'),
  field: part('body', 'Shock field', 55, 'Cars beside you lose their boost', 'Nothing at a distance'),
  jets: part('body', 'Flame jets', 50, 'Drifting shoots flames sideways', 'Nothing on the straights'),
  piggy: part('body', 'Piggy bank', 30, 'Unspent coins grow by half', 'No help in a race')
}
export const partsIn = (slot) => Object.keys(PARTS).filter((id) => PARTS[id].slot === slot)
/** Whether a car has this part on. */
export const has = (car, id) => car.parts?.[PARTS[id].slot] === id

/** The numbers behind them. Times in seconds, the rest shares of what a car has without the part. */
export const TUNE = {
  storm: { shrugs: 0.32, stages: 1.18 },
  drift: { stages: 0.93, storm: 0.72 },
  sticky: { grip: 1.25, turn: 1.08, atTop: 1.12, slide: 1.25, stages: 1.08 },
  grass: { top: 0.985 },
  blaze: { every: 0.11, life: 2.2, most: 70, size: 30, burn: 0.9 },
  big: { turn: 0.95 },
  longer: { time: 1.4, stages: 1.2 },
  quick: { time: 0.78, stages: 0.72 },
  launch: { accel: 1.3, boost: 0.9 },
  sling: { wake: 2.3 },
  top: { top: 1.035, accel: 0.72 },
  wind: { wreck: 0.55, boost: 1.4 },
  armour: { health: 150, top: 0.985 },
  spikes: { harm: 9, again: 0.6 },
  ram: { push: 1.1, harm: 6, hard: 120 },
  magnet: { reach: 150 },
  repair: { calm: 4, each: 7 },
  oil: { stage: 2, life: 6 },
  mirror: { every: 4 },
  wall: { grip: 0.93 },
  slicks: { grip: 1.15, top: 1.02, stages: 0.95, wet: 0.62, wetTop: 0.94 },
  over: { top: 1.035, time: 1.08, harm: 5 }, // harm: for each level of the boost
  tank: { boost: 2.2, time: 0.85 },
  trunk: { r: 185, harm: 34, shove: 260 },
  field: { r: 82, jolt: 0.25 },
  jets: { from: 14, to: 100, long: 44, burn: 0.9 },
  piggy: { grows: 0.5, most: 40 }
}
export const healthOf = (car) => (has(car, 'armour') ? TUNE.armour.health : 100)

/** The handling C with this car's parts on. The same object as it was for a car without any that matter. */
export function tuned(car, C) {
  const { tyres, engine, body } = car.parts ?? {}
  if (!tyres && !engine && !body) return C
  if (car.tunedOf === C && car.tunedFor === car.parts) return car.tunedTo
  const D = { ...C, feel: { ...C.feel } }, F = D.feel, X = TUNE
  const stages = (k) => (F.stages = F.stages.map((q) => q * k)), time = (k) => (F.boostTime = F.boostTime.map((q) => q * k))
  if (tyres === 'storm' || tyres === 'drift') stages(X[tyres].stages)
  if (tyres === 'sticky') {
    D.grip *= X.sticky.grip
    D.driftGrip *= X.sticky.slide
    D.turn *= X.sticky.turn
    F.turnAtTop *= X.sticky.atTop
    stages(X.sticky.stages)
  }
  if (tyres === 'grass') Object.assign(F, { grassTop: 1, grassGrip: 1 }), (D.top *= X.grass.top)
  if (tyres === 'big') D.turn *= X.big.turn
  if (engine === 'longer' || engine === 'quick') stages(X[engine].stages), time(X[engine].time)
  if (tyres === 'wall') D.grip *= X.wall.grip
  if (tyres === 'slicks') (D.grip *= X.slicks.grip), (D.top *= X.slicks.top), stages(X.slicks.stages)
  if (engine === 'over') (F.boostTop *= X.over.top), time(X.over.time)
  if (engine === 'tank') time(X.tank.time)
  if (engine === 'launch') D.accel *= X.launch.accel
  if (engine === 'top') (D.top *= X.top.top), (D.accel *= X.top.accel)
  if (body === 'armour') D.top *= X.armour.top
  Object.assign(car, { tunedOf: C, tunedFor: car.parts, tunedTo: D })
  return D
}
/** What the tyres make of a storm: wet is the handling in it, dry without it. */
export function inStorm(car, dry, wet) {
  if (wet === dry) return wet
  if (has(car, 'storm')) {
    const f = TUNE.storm.shrugs, mix = (k) => lerp(wet[k], dry[k], f)
    return { ...wet, grip: mix('grip'), driftGrip: mix('driftGrip'), accel: mix('accel'), top: mix('top'), feel: { ...wet.feel, carry: lerp(wet.feel.carry, dry.feel.carry, f) } }
  }
  if (has(car, 'slicks')) return { ...wet, grip: wet.grip * TUNE.slicks.wet, driftGrip: wet.driftGrip * TUNE.slicks.wet, top: wet.top * TUNE.slicks.wetTop }
  return has(car, 'drift') ? { ...wet, grip: wet.grip * TUNE.drift.storm, driftGrip: wet.driftGrip * TUNE.drift.storm } : wet
}
/** Driving through others, for as long as a boost lasts. */
export const ghostly = (car) => has(car, 'ghost') && car.s.boost > 0
/** What a piggy bank adds to coins that were not spent. */
export const interest = (coins) => Math.min(TUNE.piggy.most, Math.floor(coins * TUNE.piggy.grows))
