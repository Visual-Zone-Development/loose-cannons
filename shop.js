// Between a cup's races everyone picks one part for their car, of three. The weapon is not for sale: it grows by hitting people (guns.js).
// Nothing here draws or reads a controller; game.js runs it.
import { AMMO_IDS, CAR_IDS, GROWN, GUN_IDS, OWN, fitted, lineOf, replaces } from './parts.js'

/** How many parts are on offer. The owner found every longer list overwhelming. */
export const OFFER = 3
/** What each rival leans towards. */
const LOVES = [[], ['nitro', 'sling'], ['twin', 'last'], ['jets', 'last']]

const pick = (list, dice) => list[Math.floor(dice() * list.length)]
const shuffled = (list, dice) => list.map((id) => [dice(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id)

/**
 * Three parts the car does not have: one for speed, one for the weapon, and a wild card, which may be either. With no part of a kind left the others fill
 * in. What was offered lately (`seen`) comes up last, and so does one that would take another's place. Returns { parts, offers: [[id, kind]] }.
 */
export function openShop({ parts, seen = [], dice = Math.random }) {
  const late = (id) => (replaces(parts, id) ? 2 : 0) + seen.includes(id), may = shuffled(CAR_IDS.filter((id) => !parts[id]), dice).sort((a, b) => late(a) - late(b)), offers = []
  const add = (id, kind) => id && offers.push([id, kind])
  for (const line of ['speed', 'weapon']) add(may.find((id) => lineOf(line).includes(id)), line)
  for (const id of may) if (offers.length < OFFER && !offers.some(([q]) => q === id)) add(id, 'wild')
  return { parts, offers }
}
/** The car's parts with this one bolted on; null for one that is not on offer. */
export const take = (shop, id) => (shop.offers.some(([q]) => q === id) ? fitted(shop.parts, id) : null)
/** What a rival picks. who: 1 to 3. */
export function rivalPick(shop, who, dice = Math.random) {
  const worth = (id) => dice() + (LOVES[who]?.includes(id) ? 0.6 : 0) - (replaces(shop.parts, id) ? 9 : 0)
  return take(shop, shop.offers.map(([id]) => [worth(id), id]).sort((a, b) => b[0] - a[0])[0][1])
}
/** A cup's four cars as it begins: the player's weapon, and three others for the rivals. */
export const startCars = (gun, dice = Math.random) => [gun, ...shuffled(GUN_IDS.filter((id) => id !== gun), dice).slice(0, 3)].map((id) => ({ gun: id }))
/** For a race on its own: a weapon as grown, ammo and as many car parts as the player has, for each rival. */
export function dealParts(mine, rivals, dice = Math.random) {
  const many = CAR_IDS.filter((id) => mine[id]).length
  return [mine, ...Array.from({ length: rivals }, () => {
    let out = {}
    if (mine.gun) out.gun = pick(GUN_IDS, dice)
    if (mine.power) out.power = mine.power
    if (mine.ammo) out.ammo = mine.power >= GROWN && out.gun ? OWN[out.gun] : pick(AMMO_IDS, dice)
    for (let more = many; more > 0; more--) out = fitted(out, pick(CAR_IDS.filter((q) => !out[q] && !replaces(out, q)), dice))
    return out
  })]
}
