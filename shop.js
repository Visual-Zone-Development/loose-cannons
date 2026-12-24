// Between a cup's races everyone picks one part for their car, of three. The weapon is not for sale: it grows by hitting people (guns.js).
// Nothing here draws or reads a controller; game.js runs it.
import { AMMO_IDS, CAR_IDS, GROWN, GUN_IDS, MOST, OWN, levelOf } from './parts.js'

/** How many parts are on offer. The owner found every longer list overwhelming. */
export const OFFER = 3
/** Which parts take the edge off each storm (storm.js) and event (events.js). None is for one of them alone. */
export const HELPS = {
  rain: ['grip', 'susp', 'seal'], sand: ['weight', 'lights'], mud: ['grip', 'susp'], fog: ['lights', 'grip'], snow: ['grip', 'susp'], night: ['lights', 'grip', 'susp'],
  quake: ['susp', 'armour'], meteor: ['susp', 'lights', 'armour', 'weight'], ufo: ['weight', 'lights']
}
/** What each rival leans towards. */
const LOVES = [[], ['speed', 'boost', 'grip'], ['armour', 'weight', 'seal'], ['susp', 'lights', 'speed']]

const pick = (list, dice) => list[Math.floor(dice() * list.length)]
const shuffled = (list, dice) => list.map((id) => [dice(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id)

/**
 * Three parts: one that helps with the storm or event to come (`next`), if anyone knows it; one the car has begun, to finish; and whatever else it
 * has not been offered lately (`seen`). Never one that is full. Returns { parts, offers, helps }.
 */
export function openShop({ parts, next = null, seen = [], dice = Math.random }) {
  const may = shuffled(CAR_IDS.filter((id) => levelOf(parts, id) < MOST), dice).sort((a, b) => seen.includes(a) - seen.includes(b)), helps = HELPS[next] ?? []
  const offers = new Set([may.find((id) => helps.includes(id)), may.find((id) => levelOf(parts, id))].filter(Boolean))
  for (const id of may) if (offers.size < OFFER) offers.add(id)
  return { parts, offers: CAR_IDS.filter((id) => offers.has(id)), helps }
}
/** The car's parts with this one bolted on; null for one that is not on offer. Always a new object, so that a car built with the old one notices. */
export const take = (shop, id) => (shop.offers.includes(id) ? { ...shop.parts, [id]: levelOf(shop.parts, id) + 1 } : null)
/** What a rival picks. who: 1 to 3. */
export function rivalPick(shop, who, dice = Math.random) {
  const worth = (id) => dice() + (LOVES[who]?.includes(id) ? 0.6 : 0) + levelOf(shop.parts, id) * 0.12 + (shop.helps.includes(id) ? 0.3 : 0)
  return take(shop, shop.offers.map((id) => [worth(id), id]).sort((a, b) => b[0] - a[0])[0][1])
}
/** A cup's four cars as it begins: the player's weapon, and three others for the rivals. */
export const startCars = (gun, dice = Math.random) => [gun, ...shuffled(GUN_IDS.filter((id) => id !== gun), dice).slice(0, 3)].map((id) => ({ gun: id }))
/** For a race on its own: a weapon as grown, ammo and as many car parts as the player has, for each rival. */
export function dealParts(mine, rivals, dice = Math.random) {
  const levels = CAR_IDS.reduce((n, id) => n + levelOf(mine, id), 0)
  return [mine, ...Array.from({ length: rivals }, () => {
    const out = {}
    if (mine.gun) out.gun = pick(GUN_IDS, dice)
    if (mine.power) out.power = mine.power
    if (mine.ammo) out.ammo = mine.power >= GROWN && out.gun ? OWN[out.gun] : pick(AMMO_IDS, dice)
    for (let more = levels; more > 0; more--) {
      const id = pick(CAR_IDS.filter((q) => levelOf(out, q) < MOST), dice)
      out[id] = levelOf(out, id) + 1
    }
    return out
  })]
}
