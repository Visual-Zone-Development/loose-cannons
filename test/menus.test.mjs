// Run with: node --test
// The menus: everything in them is on the screen, big enough, and reached by every direction, at any text size and shape.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createMenu } from '../menu.js'
import { createRaceDay } from '../menus.js'
import { openShop, stock } from '../shop.js'
import { GUN_IDS, WARES } from '../parts.js'
import { MAPS } from '../tracks.js'

const SHAPES = [[1280, 800], [1423, 800], [1867, 800], [1280, 960]]
const each = (f) => {
  for (const [w, h] of SHAPES) for (const scale of [1, 1.25, 1.5]) {
    const fit = { w, h, safe: { top: 0, right: 0, bottom: 0, left: 0 } }
    f(createRaceDay({ fit, ui: { px: (v) => Math.round(v * scale), glyph: () => 0 } }), fit, `${w}x${h} at ${scale}`)
  }
}
const all = (menu) => menu.items.map((_, i) => menu.rect(i))
const press = (menu, button) => {
  const nav = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[button] ?? [0, 0]
  return menu.update({ navX: nav[0], navY: nav[1], pressed: (b) => b === button, pointer: null, mode: 'gamepad' })
}
function sound(menu, fit, name) {
  const R = all(menu)
  R.forEach((r, i) => {
    assert.ok(r.x >= -2 && r.y >= 0 && r.x + r.w <= fit.w + 1 && r.y + r.h <= fit.h, `${name}: ${menu.items[i].id} is off the screen`)
    assert.ok(r.w >= 56 && r.h >= 50, `${name}: ${menu.items[i].id} is ${r.w | 0}x${r.h | 0}`)
    R.forEach((q, j) => assert.ok(j <= i || r.x + r.w <= q.x + 1 || q.x + q.w <= r.x + 1 || r.y + r.h <= q.y + 1 || q.y + q.h <= r.y + 1, `${name}: ${menu.items[i].id} lies over ${menu.items[j].id}`))
  })
}
const card = (id) => ({ id, label: id, card: { name: id, line: '' } })
const cards = (look, n, main) => {
  const menu = createMenu([...(main ? [{ id: 'cup', label: 'Race the cup', main: true }] : []), ...Array.from({ length: n }, (_, i) => card(`c${i}`)), { id: 'back', label: 'Back' }], { style: 'console' })
  menu.place({ look: look.cards(() => ({ title: '', foot: '' })) })
  return menu
}

test('lists, cards and the map screen fit every shape and text size', () => each((look, fit, name) => {
  for (const n of [2, 5, 6, 7]) {
    const menu = createMenu(Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: 'Row' })), { style: 'console' })
    menu.place({ look: look.rows({ from: () => 196, foot: 92 }) })
    sound(menu, fit, `${n} rows, ${name}`)
  }
  for (const [n, main] of [[4, false], [3, true], [5, false]]) sound(cards(look, n, main), fit, `${n} cards, ${name}`)
  const map = createMenu([{ id: 'start', label: 'Start race' }, { id: 'back', label: 'Back' }], { style: 'console' })
  map.place({ look: look.map(() => ({})) })
  sound(map, fit, `map, ${name}`)
}))
test('a cup is raced with one press, and its maps, and Back, are each a few directions away', () => each((look, _, name) => {
  const menu = cards(look, 3, true), seen = new Set()
  assert.equal(press(menu, 'a'), 'cup')
  for (const way of ['up', 'right', 'right', 'left', 'left', 'up', 'down', 'down']) {
    press(menu, way)
    seen.add(menu.selected.id)
  }
  assert.deepEqual([...seen].sort(), ['back', 'c0', 'c1', 'c2', 'cup'], name)
  assert.equal(press(menu, 'b'), 'back')
}))
test('the shop fits every shape and text size, and everything in it can be reached', () => each((look, fit, name) => {
  {
    const items = stock(openShop({ parts: { gun: 'blaster' } })).map((id) => ({ id, label: WARES[id].name, ware: id, group: WARES[id].group }))
    for (const it of items) {
      const all_ = items.filter((q) => q.group === it.group)
      Object.assign(it, { row: all_.indexOf(it), of: all_.length })
    }
    const menu = createMenu([...items, { id: 'done', label: 'To the race' }], { style: 'console' })
    menu.place({ look: look.shop(() => ({})) })
    sound(menu, fit, `shop, ${name}`)
    // Everything a few directions can get to, from wherever they lead.
    const seen = new Set([menu.selected.id]), queue = [menu.selected.id]
    while (queue.length) {
      const from = queue.shift()
      for (const way of ['up', 'down', 'left', 'right']) {
        menu.select(from)
        press(menu, way)
        if (!seen.has(menu.selected.id)) seen.add(menu.selected.id), queue.push(menu.selected.id)
      }
    }
    assert.equal(seen.size, items.length + 1, `${name}: ${items.length + 1 - seen.size} out of reach`)
  }
}))
test('the weapons fit every shape and text size, and each can be reached', () => each((look, fit, name) => {
  const menu = createMenu([...GUN_IDS.map((id) => ({ id, label: id, gun: id })), { id: 'back', label: 'Back' }], { style: 'console' })
  menu.place({ look: look.guns(() => []) })
  sound(menu, fit, `weapons, ${name}`)
  const seen = new Set([menu.selected.id])
  for (const way of ['right', 'right', 'right', 'down', 'left', 'left', 'left', 'up', 'up', 'down', 'right', 'right', 'right', 'up']) press(menu, way), seen.add(menu.selected.id)
  assert.equal(seen.size, GUN_IDS.length + 1, `${name}: ${[...seen]}`)
}))
test('left and right run through the cups in order', () => each((look) => {
  const menu = cards(look, 4)
  for (const id of ['c1', 'c2', 'c3']) {
    press(menu, 'right')
    assert.equal(menu.selected.id, id)
  }
}))
test('every set map has its two pictures, and the title and garage theirs', () => {
  for (const file of [...MAPS.flatMap((q) => [`${q.id}-mark`, `${q.id}-air`]), 'title', 'garage', 'chaos']) assert.ok(existsSync(new URL(`../pictures/${file}.webp`, import.meta.url)), file)
})
