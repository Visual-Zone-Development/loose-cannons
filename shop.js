// The shop before each race of a cup. Everyone has their own: three guns to choose from, three ways to make the gun
// better and four to make the car better. Nothing here draws or reads a controller; game.js runs it.
import { AMMO_IDS, CAR_IDS, GUN_IDS, LEVEL_IDS, WARES, levelOf, mostOf } from './parts.js'

export const SHOP = { first: 100, guns: 3 }
/** The car upgrade each cup sells at half price. A cup without one gets one by chance. */
export const SALES = { sunny: 'boost', sunset: 'armour' }
/** What each rival likes to spend on: how much more it wants each group. */
const LOVES = [{}, { gun: 1.5, up: 1.3, car: 0.7 }, { gun: 0.7, up: 0.6, car: 1.5 }, { gun: 1, up: 1, car: 1 }]

const pick = (list, dice) => list[Math.floor(dice() * list.length)]
function some(list, n, dice) {
  const left = [...list], out = []
  while (out.length < n && left.length) out.push(...left.splice(Math.floor(dice() * left.length), 1))
  return out
}

/** parts and coins: what the car has now. sale: the car upgrade at half price. seen: guns offered at earlier visits, which come up last. */
export function openShop({ parts, coins, sale = null, seen = [], dice = Math.random }) {
  const may = GUN_IDS.filter((id) => id !== parts.gun), fresh = may.filter((id) => !seen.includes(id)), first = some(fresh, SHOP.guns, dice)
  const guns = [...first, ...some(may.filter((id) => !first.includes(id)), SHOP.guns - first.length, dice)]
  return { parts, coins, sale, guns: GUN_IDS.filter((id) => guns.includes(id)), ammo: pick(AMMO_IDS.filter((id) => id !== parts.ammo), dice), past: [] }
}
/** What it sells, in the order of the screen. */
export const stock = (shop) => [...shop.guns, 'damage', 'reload', shop.ammo, ...CAR_IDS]
export const owned = (shop, id) => shop.parts.gun === id || shop.parts.ammo === id
export const full = (shop, id) => LEVEL_IDS.includes(id) && levelOf(shop.parts, id) >= mostOf(id)
/** What it costs now; null once there is no more of it to have. */
export function priceOf(shop, id) {
  const { price } = WARES[id]
  if (owned(shop, id) || full(shop, id)) return null
  const now = Array.isArray(price) ? price[levelOf(shop.parts, id)] : price
  return id === shop.sale ? Math.ceil(now / 2) : now
}
export const canBuy = (shop, id) => stock(shop).includes(id) && priceOf(shop, id) !== null && priceOf(shop, id) <= shop.coins

export function buy(shop, id) {
  if (!canBuy(shop, id)) return false
  shop.past.push({ parts: shop.parts, coins: shop.coins })
  shop.coins -= priceOf(shop, id)
  // A new object each time, so that a car built with the old one notices.
  shop.parts = { ...shop.parts, ...(LEVEL_IDS.includes(id) ? { [id]: levelOf(shop.parts, id) + 1 } : { [WARES[id].ammo ? 'ammo' : 'gun']: id }) }
  return true
}
/** Take back the last thing bought at this visit. */
export function undo(shop) {
  const was = shop.past.pop()
  if (was) Object.assign(shop, was)
  return Boolean(was)
}
/** A rival's whole visit: what it likes, until nothing more is in reach or it keeps the rest. who: 1 to 3. */
export function rivalShops(shop, who, dice = Math.random) {
  const fond = LOVES[who] ?? {}
  for (let i = 0; i < 9; i++) {
    const may = stock(shop).filter((id) => canBuy(shop, id) && !(WARES[id].group === 'gun' && shop.parts.gun) && !(WARES[id].ammo && shop.parts.ammo))
    if (!may.length || (i > 1 && dice() < 0.15)) break
    const worth = (id) => (fond[WARES[id].group] ?? 1) * (0.5 + dice()) + (WARES[id].group === 'gun' ? 0.4 : 0) + (id === shop.sale ? 0.2 : 0)
    buy(shop, may.map((id) => [worth(id), id]).sort((a, b) => b[0] - a[0])[0][1])
  }
  return shop
}
/** For a race on its own: a gun, ammo and as many levels as the player has, for each rival. */
export function dealParts(mine, rivals, dice = Math.random) {
  const levels = LEVEL_IDS.reduce((n, id) => n + levelOf(mine, id), 0)
  return [mine, ...Array.from({ length: rivals }, () => {
    const out = {}
    if (mine.gun) out.gun = pick(GUN_IDS, dice)
    if (mine.ammo) out.ammo = pick(AMMO_IDS, dice)
    for (let left = levels; left > 0; left--) {
      const id = pick(LEVEL_IDS.filter((q) => levelOf(out, q) < mostOf(q)), dice)
      out[id] = levelOf(out, id) + 1
    }
    return out
  })]
}
