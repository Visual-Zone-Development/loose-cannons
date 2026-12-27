// What every car has built in: its health, and a little of its own against what a storm or an event does. Nothing is chosen, and none of it touches the dry handling.
import { lerp } from './sim.js'

export const BODY = {
  health: 120,
  // As a share taken off: susp of holes, puddles and snow, weight of shoves, lights of the dark, seal of lightning, grip of what a storm does to the tyres.
  ease: { susp: 0.18, weight: 0.18, lights: 0.15, seal: 0.18, grip: 0.1 }
}
/** What a storm does to the handling, less what a car's own tyres make up for: wet is the handling in it, dry without it. */
export function inStorm(dry, wet) {
  if (wet === dry) return wet
  const mix = (k) => lerp(wet[k], dry[k], BODY.ease.grip)
  return { ...wet, grip: mix('grip'), driftGrip: mix('driftGrip'), accel: mix('accel'), top: mix('top'), feel: { ...wet.feel, carry: lerp(wet.feel.carry, dry.feel.carry, BODY.ease.grip) } }
}
