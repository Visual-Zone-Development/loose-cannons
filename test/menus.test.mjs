// Run with: node --test
// The menus: everything in them is on the screen, big enough, and reached by every direction, at any text size and shape.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createMenu } from '../menu.js'
import { createRaceDay } from '../menus.js'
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
  for (const [n, main] of [[2, false], [4, false], [3, true], [5, false]]) sound(cards(look, n, main), fit, `${n} cards, ${name}`)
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
test('setting up a race, a cup or a battle fits every shape and text size, starts with one press, and its rows change with left and right', () => each((look, fit, name) => {
  for (const rows of [['race', 'map', 'hour', 'sky', 'level'], ['map', 'hour', 'sky', 'level']]) {
    const row = (id) => ({ id, label: id, type: 'choice', value: 0, options: [0, 1, 2].map((v) => ({ value: v, label: String(v) })) })
    const menu = createMenu([...rows.map(row), { id: 'start', label: 'Start race' }, { id: 'luck', label: 'Surprise me' }, { id: 'back', label: 'Back' }], { style: 'console' })
    menu.place({ look: look.live(() => ({})) })
    sound(menu, fit, `${rows}, ${name}`)
    menu.select('start')
    assert.equal(press(menu, 'a'), 'start')
    // Surprise me is away from the list, in a corner of its own.
    press(menu, 'down')
    assert.equal(menu.selected.id, 'luck')
    const [start, luck] = ['start', 'luck'].map((id) => menu.rect(menu.items.findIndex((it) => it.id === id)))
    assert.ok(luck.x > start.x + start.w + 60, name)
    press(menu, 'up')
    press(menu, 'up')
    assert.equal(menu.selected.id, rows.at(-1))
    menu.select('sky')
    press(menu, 'right')
    assert.equal(menu.value('sky'), 1)
    assert.equal(press(menu, 'b'), 'back')
  }
}))
test('the title fits every shape and text size: Boss Challenge in one press, and everything else a few directions away', () => each((look, fit, name) => {
  const card = (id) => ({ id, label: id, card: { name: id } }), base = [...['challenge', 'cups', 'single', 'battle', 'online'].map(card), { id: 'palm', label: 'Palm Bay • King Claw' }, { id: 'play', label: 'Quick Race' }, { id: 'settings', label: 'Settings' }]
  for (const items of [base, [...base, { id: 'quit', label: 'Quit' }]]) {
    const menu = createMenu([...items], { style: 'console', quitToLibrary: false }), seen = new Set(['challenge'])
    menu.place({ look: look.home(() => '') })
    sound(menu, fit, `title, ${name}`)
    assert.equal(menu.selected.id, 'challenge')
    assert.ok(menu.rect(0).w > menu.rect(1).w && menu.rect(0).h > 2 * menu.rect(1).h)
    // Explore every direction from each reachable button, including the wider layouts
    // where pressing down on the last card skips straight to Quit.
    for (const id of seen) for (const way of ['up', 'down', 'left', 'right']) {
      menu.select(id)
      press(menu, way)
      seen.add(menu.selected.id)
    }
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
test('every set map has its two pictures, and the Chaos cup its own', () => {
  for (const file of [...MAPS.flatMap((q) => [`${q.id}-mark`, `${q.id}-air`]), 'chaos', 'online', 'car-0', 'car-1', 'car-2', 'car-3']) assert.ok(existsSync(new URL(`../pictures/${file}.webp`, import.meta.url)), file)
})
test('each mode has its own cover, independent of saved track choices', () => {
  const covers = ['challenge', 'icebreaker', 'cups', 'race', 'battle', 'online'].map((id) => readFileSync(new URL(`../pictures/mode-${id}.webp`, import.meta.url), 'base64'))
  assert.equal(new Set(covers).size, covers.length)
})
