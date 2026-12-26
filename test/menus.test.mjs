// Run with: node --test
// The menus: everything in them is on the screen, big enough, and reached by every direction, at any text size and shape.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createMenu } from '../menu.js'
import { createRaceDay } from '../menus.js'
import { openShop } from '../shop.js'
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
test('the garage fits every shape and text size: three parts, and then one button, clear of the car', () => each((look, fit, name) => {
  const parts = createMenu(openShop({ parts: { gun: 'blaster' } }).offers.map(([id]) => ({ id, label: WARES[id].name, part: id })), { style: 'console' })
  parts.place({ look: look.garage(() => ({})) })
  sound(parts, fit, `garage, ${name}`)
  assert.ok(all(parts).every((r) => r.y > fit.h * 0.6), name)
  const [a, b, c] = parts.items.map((it) => it.id)
  assert.equal(parts.selected.id, a)
  press(parts, 'right')
  assert.equal(parts.selected.id, b)
  press(parts, 'right')
  assert.equal(parts.selected.id, c)
  const done = createMenu([{ id: 'done', label: 'To the race' }], { style: 'console' })
  done.place({ look: look.garage(() => ({})) })
  sound(done, fit, `garage, done, ${name}`)
}))
test('the weapons fit every shape and text size, and each can be reached', () => each((look, fit, name) => {
  const menu = createMenu([...GUN_IDS.map((id) => ({ id, label: id, gun: id })), { id: 'back', label: 'Back' }], { style: 'console' })
  menu.place({ look: look.guns() })
  sound(menu, fit, `weapons, ${name}`)
  const seen = new Set([menu.selected.id])
  for (const way of [...Array(7).fill('right'), 'up']) press(menu, way), seen.add(menu.selected.id)
  assert.equal(seen.size, GUN_IDS.length + 1, `${name}: ${[...seen]}`)
}))
test('a race is ready to start with one press, and Surprise me is on its own, away from Start', () => each((look, fit, name) => {
  const menu = createMenu([{ id: 'start', label: 'Start race' }, { id: 'change', label: 'Change' }, { id: 'luck', label: 'Surprise me' }, { id: 'back', label: 'Back' }], { style: 'console' })
  menu.place({ look: look.ready(() => ({})) })
  sound(menu, fit, `ready, ${name}`)
  const [start, change, luck] = all(menu)
  assert.ok(luck.x - change.x - change.w >= 60 && luck.x - start.x - start.w > 300, name)
  const seen = ['right', 'right', 'up'].map((way) => (press(menu, way), menu.selected.id))
  assert.deepEqual(seen, ['change', 'luck', 'back'], name)
  menu.select('start')
  assert.equal(press(menu, 'a'), 'start')
  assert.equal(press(menu, 'b'), 'back')
}))
test('a question about a race fits every shape and text size, and left and right change the answer', () => each((look, fit, name) => {
  const it = { id: 'sky', label: 'Sky', type: 'choice', value: 0, options: [0, 1, 2].map((v) => ({ value: v, label: String(v) })) }
  const menu = createMenu([it, { id: 'ok', label: 'Next' }, { id: 'back', label: 'Back' }], { style: 'console' })
  menu.place({ look: look.ask(() => ({})) })
  sound(menu, fit, `question, ${name}`)
  press(menu, 'right')
  assert.equal(menu.value('sky'), 1)
  press(menu, 'left')
  press(menu, 'left')
  assert.equal(menu.value('sky'), 2)
}))
test('the title fits every shape and text size: a race in one press, and everything else a few directions away', () => each((look, fit, name) => {
  const card = (id) => ({ id, label: id, card: { name: id } }), base = [{ id: 'play', label: 'Race now' }, ...['cups', 'single', 'battle'].map(card), { id: 'settings', label: 'Settings' }]
  for (const items of [base, [...base, { id: 'quit', label: 'Quit' }]]) {
    const menu = createMenu([...items], { style: 'console', quitToLibrary: false }), seen = new Set(['play'])
    menu.place({ look: look.home(() => '') })
    sound(menu, fit, `title, ${name}`)
    assert.equal(menu.selected.id, 'play')
    for (const way of ['up', 'right', 'right', 'left', 'left', 'right', 'right', 'down', 'right', 'right', 'left', 'left', 'left']) press(menu, way), seen.add(menu.selected.id)
    assert.deepEqual([...seen].sort(), items.map((it) => it.id).sort(), name)
  }
}))
test('left and right run through the cups in order', () => each((look) => {
  const menu = cards(look, 4)
  for (const id of ['c1', 'c2', 'c3']) {
    press(menu, 'right')
    assert.equal(menu.selected.id, id)
  }
}))
test('every set map has its two pictures, and the garage and the Chaos cup theirs', () => {
  for (const file of [...MAPS.flatMap((q) => [`${q.id}-mark`, `${q.id}-air`]), 'garage', 'chaos']) assert.ok(existsSync(new URL(`../pictures/${file}.webp`, import.meta.url)), file)
})
