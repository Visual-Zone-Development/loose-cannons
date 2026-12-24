// The shop between the races of a cup: one shelf for everyone, one of each part on it. Last place picks first, then it
// goes round again, up to three picks each. Nothing here draws or reads a controller; game.js runs the turns.
import { PARTS, SLOTS, partsIn } from './parts.js'

export const SHOP = { picks: 3, first: 100, shelf: 15, tall: 4 }
/** How many parts of each slot a cup puts on the shelf. A cup without a list gets a mix of its own each time. */
export const STOCK = {
  sunny: { gun: 2, ammo: 2, tyres: 4, engine: 4, body: 3 },
  sunset: { gun: 4, ammo: 4, tyres: 2, engine: 2, body: 3 }
}
/** What each rival is fond of. */
const LOVES = [{}, { gun: 1.6, ammo: 1.4, body: 0.6 }, { engine: 1.6, tyres: 1.3, ammo: 0.3 }, { body: 1.6, gun: 0.9, tyres: 0.6 }]

const shuffle = (list, dice) => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(dice() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
function mix(dice) {
  const out = Object.fromEntries(Object.keys(SLOTS).map((s) => [s, 2])), names = Object.keys(SLOTS)
  for (let left = SHOP.shelf - names.length * 2; left; ) {
    const s = names[Math.floor(dice() * names.length)]
    if (out[s] < SHOP.tall) out[s]++, left--
  }
  return out
}

/**
 * Open it. cup: its id, for what it stocks. order: car ids, who picks first in front. coins and parts: by car id, and
 * changed as things are bought. stormy: whether the next race has a storm, which the rivals mind.
 */
export function openShop({ cup, order, coins, parts, stormy = true, dice = Math.random }) {
  const owned = new Set(parts.flatMap((q) => Object.values(q))), stock = STOCK[cup] ?? mix(dice), shelf = {}
  for (const slot in SLOTS) shelf[slot] = shuffle(partsIn(slot).filter((id) => !owned.has(id)), dice).slice(0, stock[slot])
  const shop = { shelf, order, coins, parts, stormy, dice, sold: {}, at: -1, picks: Object.fromEntries(order.map((i) => [i, 0])), out: {}, news: null }
  next(shop)
  return shop
}
export const onShelf = (shop) => Object.values(shop.shelf).flat()
/** Whose turn it is, or null once everyone has finished. */
export const turnOf = (shop) => (shop.at < 0 ? null : shop.order[shop.at])
export const canBuy = (shop, i, id) => onShelf(shop).includes(id) && shop.sold[id] === undefined && PARTS[id].price <= shop.coins[i]

/** On to whoever is next and can still buy something. */
function next(shop) {
  for (const i of shop.order) if (shop.picks[i] >= SHOP.picks || !onShelf(shop).some((id) => canBuy(shop, i, id))) shop.out[i] = true
  if (shop.order.every((i) => shop.out[i])) return void (shop.at = -1)
  do shop.at = (shop.at + 1) % shop.order.length
  while (shop.out[turnOf(shop)])
}
/** Whoever's turn it is buys a part. One it takes the place of goes back on the shelf, if it came off this one. */
export function buy(shop, id) {
  const i = turnOf(shop)
  if (i === null || !canBuy(shop, i, id)) return false
  const { slot, price } = PARTS[id], old = shop.parts[i][slot]
  if (old) delete shop.sold[old]
  shop.coins[i] -= price
  shop.sold[id] = i
  // A new object, so that a car already driving with the old set notices.
  shop.parts[i] = { ...shop.parts[i], [slot]: id }
  shop.picks[i]++
  shop.news = { who: i, id }
  next(shop)
  return true
}
/** Whoever's turn it is has finished shopping. */
export function finish(shop) {
  const i = turnOf(shop)
  if (i === null) return
  shop.out[i] = true
  shop.news = { who: i, id: null }
  next(shop)
}

/** A rival's turn: something it is fond of for a slot that is still empty, or nothing more. */
export function rivalShops(shop) {
  const i = turnOf(shop), mine = shop.parts[i], fond = LOVES[i] ?? {}
  const worth = (id) => {
    const { slot, price } = PARTS[id]
    let v = (fond[slot] ?? 0.8) + shop.dice() * 1.5 + price / 90
    if (id === 'storm') v += shop.stormy ? 0.9 : -9
    if (id === 'drift' && shop.stormy) v -= 0.3
    if (id === 'slicks' && shop.stormy) v -= 0.8
    // They spend what they have, so it would do nothing for them.
    if (id === 'piggy') v -= 9
    if (slot === 'ammo' && mine.gun) v += 0.4
    return v
  }
  const may = onShelf(shop).filter((id) => canBuy(shop, i, id) && !mine[PARTS[id].slot]).map((id) => [worth(id), id]).sort((a, b) => b[0] - a[0])
  return may.length ? buy(shop, may[0][1]) : finish(shop)
}
/** For a race on its own: as many parts for each rival as the player has, dealt so that no two cars share one. */
export function dealParts(mine, rivals, dice = Math.random) {
  const used = new Set(Object.values(mine)), n = used.size
  return [mine, ...Array.from({ length: rivals }, () => {
    const out = {}
    for (const slot of shuffle(Object.keys(SLOTS), dice).slice(0, n)) {
      const id = shuffle(partsIn(slot).filter((q) => !used.has(q)), dice)[0]
      used.add((out[slot] = id))
    }
    return out
  })]
}
