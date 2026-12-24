// The shop before each race of a cup. Everyone has their own, and picks one thing in it: three visits, three picks. Nothing
// here draws or reads a controller; game.js runs it.
import { AMMO_IDS, CAR_IDS, GUN_IDS, LEVEL_IDS, WARES, levelOf, mostOf } from './parts.js'

export const SHOP = { ammo: 2, cars: 4 }
/** Which car upgrades take the edge off each storm (storm.js) and event (events.js). Every one of them helps with several. */
export const HELPS = {
  rain: ['grip', 'susp', 'seal'], sand: ['weight', 'lights'], mud: ['grip', 'susp'], fog: ['lights', 'grip'], snow: ['grip', 'susp'], night: ['lights', 'grip', 'susp'],
  quake: ['susp', 'armour'], meteor: ['susp', 'lights', 'armour', 'weight'], wave: ['weight'], ufo: ['weight', 'lights']
}
/** What sets a cup apart: everyone starts it with one level of this. A cup without one gets one of `any` by chance. */
export const GIFTS = { sunny: 'boost', sunset: 'armour', chaos: 'susp', any: ['speed', 'boost', 'grip', 'armour'] }
/** What each rival leans towards: how much more it wants each group. */
const LOVES = [{}, { up: 1.6, car: 0.7 }, { up: 0.6, car: 1.5 }, { up: 1, car: 1 }]

const pick = (list, dice) => list[Math.floor(dice() * list.length)]

/** parts: what the car has now. picks: how many things may be taken. seen: ammo offered at earlier visits, which comes up last.
 * next: the storm or event of the race to come, if anyone knows. Of the car upgrades it shows four: what is begun and not full, one or more that
helps with what comes next, and the rest by chance. */
export function openShop({ parts, picks = 1, seen = [], next = null, dice = Math.random }) {
  const rank = (id) => (levelOf(parts, id) >= mostOf(id) ? 3 : levelOf(parts, id) ? 0 : 2) + dice(), help = HELPS[next] ?? [], useful = CAR_IDS.filter((id) => help.includes(id) && levelOf(parts, id) < mostOf(id)).map((id) => [dice(), id]).sort((a, b) => a[0] - b[0])[0]?.[1]
  const cars = CAR_IDS.map((id) => [id === useful ? -1 : rank(id), id]).sort((a, b) => a[0] - b[0]).slice(0, SHOP.cars).map(([, id]) => id)
  const left = AMMO_IDS.filter((id) => id !== parts.ammo).map((id) => [seen.includes(id) ? 1 + dice() : dice(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id), ammo = left.slice(0, SHOP.ammo)
  return { from: parts, parts, picks, taken: [], ammo: AMMO_IDS.filter((id) => ammo.includes(id)), cars: CAR_IDS.filter((id) => cars.includes(id)), helps: help }
}
/** What there is, in the order of the screen. */
export const stock = (shop) => ['damage', 'reload', ...shop.ammo, ...shop.cars]
/** Nothing more of it to have. */
export const full = (shop, id) => LEVEL_IDS.includes(id) && levelOf(shop.from, id) >= mostOf(id)
export const taken = (shop, id) => shop.taken.includes(id)
export const left = (shop) => shop.picks - shop.taken.length

/** Take something, or put it back if it was taken. With no picks left it takes the place of the first one. False when there is no more of it. */
export function choose(shop, id) {
  if (!stock(shop).includes(id) || full(shop, id)) return false
  if (taken(shop, id)) shop.taken = shop.taken.filter((q) => q !== id)
  else {
    // One kind of ammo at a time.
    const kept = WARES[id].ammo ? shop.taken.filter((q) => !WARES[q].ammo) : shop.taken
    shop.taken = [...kept, id].slice(-shop.picks)
  }
  // A new object each time, so that a car built with the old one notices.
  shop.parts = shop.taken.reduce((parts, q) => ({ ...parts, ...(WARES[q].ammo ? { ammo: q } : { [q]: levelOf(parts, q) + 1 }) }), shop.from)
  return true
}
/** A rival's whole visit. who: 1 to 3. */
export function rivalShops(shop, who, dice = Math.random) {
  const fond = LOVES[who] ?? {}
  while (left(shop) > 0) {
    const may = stock(shop).filter((id) => !full(shop, id) && !taken(shop, id) && !(WARES[id].ammo && (shop.parts.ammo || shop.taken.some((q) => WARES[q].ammo))))
    // Glad to finish what it has begun.
    const worth = (id) => (fond[WARES[id].group] ?? 1) * (0.4 + dice()) + levelOf(shop.from, id) * 0.25 + (shop.helps.includes(id) ? 0.2 : 0)
    choose(shop, may.map((id) => [worth(id), id]).sort((a, b) => b[0] - a[0])[0][1])
  }
  return shop
}
/** A cup's four cars as it begins: the player's gun, three others for the rivals, and what the cup gives everyone. */
export function startCars(gun, gift, dice = Math.random) {
  const others = GUN_IDS.filter((id) => id !== gun).map((id) => [dice(), id]).sort((a, b) => a[0] - b[0])
  return [gun, ...others.slice(0, 3).map(([, id]) => id)].map((id) => ({ gun: id, [gift]: 1 }))
}
/** For a race on its own: a gun, ammo and as many levels as the player has, for each rival. */
export function dealParts(mine, rivals, dice = Math.random) {
  const levels = LEVEL_IDS.reduce((n, id) => n + levelOf(mine, id), 0)
  return [mine, ...Array.from({ length: rivals }, () => {
    const out = {}
    if (mine.gun) out.gun = pick(GUN_IDS, dice)
    if (mine.ammo) out.ammo = pick(AMMO_IDS, dice)
    for (let more = levels; more > 0; more--) {
      const id = pick(LEVEL_IDS.filter((q) => levelOf(out, q) < mostOf(q)), dice)
      out[id] = levelOf(out, id) + 1
    }
    return out
  })]
}
