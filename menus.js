// The menus' look, "Race day": slanted panels, big italic letters, pictures from the game. Every menu is still a
// menu.js menu, which does all the input; what is here says where its items sit and draws them.

import { drawPart } from './icons.js'
import { GUNS } from './guns.js'
import { WARES } from './parts.js'

export const INK = '#17132b', RED = '#f03d2e', GOLD = '#ffcf33', BLUE = '#5fd0ff', AMBER = '#e8a23a'
/** How far a panel leans: this much to the right for each unit up. */
const LEAN = 0.2126

const FACES = { 'Race Black': 'race-black-italic', 'Race Bold': 'race-bold-italic', 'Race Text': 'race-text' }
export function loadLettering() {
  if (typeof FontFace === 'undefined') return
  for (const [name, file] of Object.entries(FACES)) {
    const face = new FontFace(name, `url(./vendor/archivo/${file}.woff2)`, { weight: '100 900' })
    document.fonts.add(face)
    face.load().catch(() => null)
  }
}

const shown = new Map()
/** A picture by name, or null until it has arrived. */
export function picture(name) {
  if (typeof Image === 'undefined') return null
  if (!shown.has(name)) {
    const img = new Image()
    img.src = `./pictures/${name}.webp`
    shown.set(name, img)
  }
  const img = shown.get(name)
  return img.complete && img.naturalWidth ? img : null
}

/** ui: from createUI, for Text size and button pictures. fit: the space there is. */
export function createRaceDay({ ui, fit }) {
  const left = () => fit.safe.left, right = () => fit.w - fit.safe.right, top = () => fit.safe.top, bottom = () => fit.h - fit.safe.bottom

  function slab(ctx, x, y, w, h, colour) {
    const d = h * LEAN
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(x + d, y)
    ctx.lineTo(x + w + d, y)
    ctx.lineTo(x + w, y + h)
    ctx.lineTo(x, y + h)
    ctx.closePath()
    ctx.fill()
  }
  /** Words, no wider than max: they shrink to fit, but never too small to read. y is their middle. Returns how wide they came out. */
  function write(ctx, words, x, y, { face = 'Race Bold', size = 28, colour = '#fff', align = 'left', max = Infinity, fixed = false } = {}) {
    let px = fixed ? size : ui.px(size)
    const set = () => (ctx.font = `${px}px "${face}", system-ui, sans-serif`)
    set()
    const wide = ctx.measureText(words).width
    if (wide > max) {
      px = Math.max(16, Math.floor((px * max) / wide))
      set()
    }
    ctx.fillStyle = colour
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(words, x, y)
    return Math.min(wide, max)
  }
  /** Words over as many lines as they need, from y down, smaller if they would be taller than `tall`. Returns where they end. */
  function lines(ctx, words, x, y, max, { size = 26, colour = '#fff', face = 'Race Text', tall = Infinity, px = ui.px(size) } = {}) {
    ctx.font = `${px}px "${face}", system-ui, sans-serif`
    const step = px * 1.32, out = []
    let line = ''
    for (const word of words.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > max) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
    if (step * out.length > tall && px > 17) return lines(ctx, words, x, y, max, { colour, face, tall, px: px - 1 })
    out.forEach((l, i) => write(ctx, l, x, y + step * (i + 0.5), { face, size: px, fixed: true, colour, max }))
    return y + step * out.length
  }
  /** A picture filling a box, cut at the sides or the top and bottom to fit. at: which part to keep, 0 to 1 across. */
  function fill(ctx, name, x, y, w, h, at = 0.5, colour = '#2a2350') {
    const img = picture(name)
    if (!img) {
      ctx.fillStyle = colour
      return ctx.fillRect(x, y, w, h)
    }
    const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k
    ctx.drawImage(img, (img.width - sw) * at, (img.height - sh) / 2, sw, sh, x, y, w, h)
  }
  /** A track's outline in a box: its road and its other ways. */
  function route(ctx, { road, ways = [] }, x, y, w, h, { colour = '#fff', edge = INK, wide = 9 } = {}) {
    const all = [road, ...ways].flat(), x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]))
    const k = Math.min((w - wide * 2) / (x1 - x0), (h - wide * 2) / (y1 - y0)), ox = x + (w - (x1 - x0) * k) / 2, oy = y + (h - (y1 - y0) * k) / 2
    const path = new Path2D()
    const line = (pts, closed) => {
      pts.forEach((p, i) => (i % 5 === 0 || i === pts.length - 1) && path[i ? 'lineTo' : 'moveTo'](ox + (p[0] - x0) * k, oy + (p[1] - y0) * k))
      if (closed) path.closePath()
    }
    ways.forEach((q) => line(q, false))
    line(road, true)
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const [c, t] of [[edge, wide * 2], [colour, wide]]) {
      ctx.strokeStyle = c
      ctx.lineWidth = t
      ctx.stroke(path)
    }
  }
  /** The red and gold bands down the left edge. */
  function bands(ctx) {
    slab(ctx, left() + 118 - fit.h * LEAN - 400, 0, 400, fit.h, RED)
    slab(ctx, left() + 132 - fit.h * LEAN, 0, 14, fit.h, GOLD)
  }
  /** A button on its own: gold when it is the one in hand. key: a controller button that presses it from anywhere on the screen. */
  function button(ctx, r, label, on, hover, { size = 34, dark = INK, key = null } = {}) {
    const d = r.h * LEAN
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366c' : dark)
    const press = on ? 'a' : key, glyph = press ? ui.glyph(ctx, press, -9999, -9999) || 0 : 0
    write(ctx, label, r.x + d + 22, r.y + r.h / 2 + 2, { size, colour: on ? INK : '#fff', max: r.w - d * 2 - 44 - (glyph ? glyph + 10 : 0) })
    if (glyph) ui.glyph(ctx, press, r.x + r.w - d - glyph - 18, r.y + r.h / 2, on ? { bg: INK, fg: GOLD } : { bg: '#fff', fg: INK })
  }
  const BACK = () => ({ x: right() - 236, y: top() + 32, w: 196, h: 66 })

  /** One row of a list: its name, and what it is set to between two arrows. */
  function rowItem(ctx, it, r, on, hover, display) {
    const d = r.h * LEAN, colour = on ? INK : '#fff', mid = r.y + r.h / 2 + 2, size = Math.min(ui.px(38), r.h * 0.6)
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366cee' : `${INK}d8`)
    ctx.globalAlpha = it.disabled ? 0.4 : 1
    const value = it.type ? display(it) : ''
    const glyph = on && !value ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
    const room = r.w - d * 2 - 56
    write(ctx, it.label, r.x + d + 24, mid, { size, colour, fixed: true, max: value ? room * 0.46 : room - (glyph ? glyph + 12 : 0) })
    if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 20, mid - 2, { bg: INK, fg: GOLD })
    if (value) {
      // The arrows stay put whatever the words between them.
      const a = r.x + d + 24 + room * 0.5, b = r.x + r.w - d - 26
      if (it.type) {
        write(ctx, '‹', a, mid - 3, { size: size * 1.1, colour, fixed: true })
        write(ctx, '›', b, mid - 3, { size: size * 1.1, colour, fixed: true, align: 'right' })
      }
      write(ctx, value, (a + b) / 2, mid, { size: size * 0.86, colour, fixed: true, align: 'center', max: b - a - (it.type ? 56 : 8) })
    }
    ctx.globalAlpha = 1
  }
  /** A list down the left, each row a little further left than the one above, so it follows the lean. from: where it starts; foot: what it leaves free under it. */
  function rows({ x = 122, from, foot = 40, wide = 440, tall = 86 }) {
    const step = (n) => Math.min(tall, (bottom() - foot - from(n)) / n)
    return {
      nav: 'list',
      rect: (i, { items }) => ({ x: left() + x - i * step(items.length) * LEAN, y: from(items.length) + i * step(items.length), w: wide, h: step(items.length) - Math.min(14, step(items.length) * 0.16) }),
      draw(ctx, { menu, hovered, rect, display }) {
        menu.items.forEach((it, i) => rowItem(ctx, it, rect(i), it === menu.selected, hovered === i, display))
      }
    }
  }

  // Until a new picture has arrived the last one stays.
  let last = null
  /** The picture of a race being set up, dark at the foot, and for a cup its three races along the top. */
  function scene(ctx, m) {
    if (picture(m.picture)) last = m.picture
    fill(ctx, last ?? m.picture, 0, 0, fit.w, fit.h, 0.5, INK)
    shade(ctx)
    if (m.races) races(ctx, m.races, left() + 40, top() + 32, right() - 276 - left() - 40, 80)
  }
  /** A race, cup or battle ready to start: items `start`, `change`, `luck` in a corner of its own, and `back`. about(): { name, line, picture } and, for a cup, { races }. */
  function ready(about) {
    return {
      nav: 'row',
      rect(i, { items }) {
        const y = bottom() - 130
        return { start: { x: left() + 60, y, w: 440, h: 88 }, change: { x: left() + 514, y, w: 280, h: 88 }, luck: { x: right() - 420, y: y + 9, w: 380, h: 70 }, back: BACK() }[items[i].id]
      },
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), y = bottom() - 160 - ui.px(36) / 2
        scene(ctx, m)
        write(ctx, m.line, left() + 76, y, { size: 36, colour: GOLD, max: right() - left() - 140 })
        write(ctx, m.name.toUpperCase(), left() + 66, y - ui.px(36) / 2 - 58, { face: 'Race Black', size: 96, fixed: true, max: right() - left() - 130 })
        menu.items.forEach((it, i) => button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: it.id === 'back' || it.id === 'luck' ? 28 : 38, key: it.id === 'luck' && 'y' }))
      }
    }
  }
  /** One question about it at a time: what is asked, the answer large, and an arrow at each side. Items are the choice itself, `ok` and `back`. */
  function ask(about) {
    return {
      nav: 'list',
      rect: (i, { items }) => (items[i].id === 'back' ? BACK() : items[i].id === 'ok' ? { x: right() - 340, y: bottom() - 130, w: 300, h: 88 } : { x: left() + 20, y: fit.h * 0.36, w: right() - left() - 40, h: 110 }),
      draw(ctx, { menu, hovered, rect, display }) {
        scene(ctx, about())
        menu.items.forEach((it, i) => {
          const r = rect(i)
          if (it.type) {
            for (const [x, sign] of [[r.x, '‹'], [r.x + r.w - 110, '›']]) {
              slab(ctx, x, r.y, 86, r.h, hovered === i ? '#40366ce6' : `${INK}d8`)
              write(ctx, sign, x + 55, r.y + r.h / 2 - 4, { size: 74, fixed: true, align: 'center' })
            }
            write(ctx, it.label, left() + 76, bottom() - 176, { size: 34, colour: GOLD, max: 500 })
            write(ctx, display(it).toUpperCase(), left() + 66, bottom() - 88, { face: 'Race Black', size: 84, fixed: true, max: right() - left() - 440 })
          } else button(ctx, r, it.label, it.id === 'ok', hovered === i, { size: it.id === 'ok' ? 38 : 28 })
        })
      }
    }
  }

  /** A picture that leans, its name on a band under it and, if it has one, a line under that. card: { name, line, picture or road }. */
  function leaning(ctx, r, card, on, hover) {
    const d = r.h * LEAN, x = r.x - d / 2, band = card.line === undefined ? ui.px(40) + 56 : Math.min(r.h * 0.42, ui.px(38) + ui.px(24) + 52)
    ctx.save()
    if (on) slab(ctx, x - 9 - 9 * LEAN, r.y - 9, r.w + 18, r.h + 18, GOLD)
    ctx.beginPath()
    ctx.moveTo(x + d, r.y)
    ctx.lineTo(x + r.w + d, r.y)
    ctx.lineTo(x + r.w, r.y + r.h)
    ctx.lineTo(x, r.y + r.h)
    ctx.closePath()
    ctx.clip()
    if (card.picture) fill(ctx, card.picture, x, r.y, r.w + d, r.h - band + 4)
    else {
      ctx.fillStyle = card.ground ?? '#4b7a45'
      ctx.fillRect(x, r.y, r.w + d, r.h)
      // In the middle of what shows, half way up the lean.
      route(ctx, card, x + d / 2 + band * LEAN * 0.5 + 8, r.y + 20, r.w - 16, r.h - band - 40, { wide: 5 })
    }
    if (!on) {
      ctx.fillStyle = hover ? `${INK}40` : `${INK}78`
      ctx.fillRect(x, r.y, r.w + d, r.h)
    }
    ctx.fillStyle = on ? GOLD : '#2c2550'
    ctx.fillRect(x, r.y + r.h - band, r.w + d, band)
    const colour = on ? INK : '#fff', edge = x + band * LEAN + 16, room = r.w - band * LEAN - 26
    if (card.line === undefined) write(ctx, card.name, edge, r.y + r.h - band / 2 + 2, { face: 'Race Black', size: 40, colour, max: room })
    else {
      write(ctx, card.name.toUpperCase(), edge, r.y + r.h - band * 0.64, { face: 'Race Black', size: 34, colour, max: room })
      write(ctx, card.line, edge - band * 0.36 * LEAN, r.y + r.h - band * 0.26, { face: 'Race Text', size: 24, colour, max: room })
    }
    ctx.restore()
  }

  /**
   * Pictures side by side under a red band. A card item has { card: { name, line, picture or road } }; an item with
   * `main` is the button under them, and `back` sits at the top right. words(): { title, foot }.
   */
  function cards(words) {
    const area = (items) => {
      const n = items.filter((it) => it.card).length, y = top() + 168, h = bottom() - 142 - y, lean = h * LEAN, gap = 20, w = Math.min(430, (right() - left() - 120 - lean - gap * (n - 1)) / n)
      return { y, h, w, gap, x: left() + (right() - left() - (w * n + gap * (n - 1) + lean)) / 2 }
    }
    return {
      nav: 'row',
      rect(i, { items }) {
        const it = items[i]
        if (it.id === 'back') return BACK()
        if (it.main) return { x: left() + 60, y: bottom() - 108, w: 470, h: 76 }
        const a = area(items), n = items.slice(0, i).filter((q) => q.card).length
        // Its box is the middle of the leaning card, so clicks between two cards go to the nearer.
        return { x: a.x + n * (a.w + a.gap) + (a.h * LEAN) / 2, y: a.y, w: a.w, h: a.h }
      },
      draw(ctx, { menu, hovered, rect }) {
        const { title, foot } = words(menu.selected)
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        ctx.fillStyle = RED
        ctx.fillRect(0, 0, fit.w, top() + 130)
        write(ctx, title.toUpperCase(), left() + 60, top() + 68, { face: 'Race Black', size: 68, fixed: true, max: right() - left() - 340 })
        let main = false
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (it.id === 'back') return button(ctx, r, it.label, on, hovered === i, { size: 28 })
          if (it.main) {
            main = true
            return button(ctx, r, it.label, on, hovered === i, { dark: '#2c2550' })
          }
          leaning(ctx, r, it.card, on, hovered === i)
        })
        if (foot) lines(ctx, foot, left() + (main ? 570 : 60), bottom() - 104, right() - left() - (main ? 630 : 120), { size: 26, colour: '#e9e4f7', tall: 84 })
      }
    }
  }

  /** Just before a race, and only what matters: where, what the weather is, and a button. about(): { name, picture, ground, line, storm, road, ways }. */
  function map(about) {
    return {
      nav: 'row',
      rect: (i, { items }) => (items[i].id === 'back' ? BACK() : { x: right() - 460, y: bottom() - 134, w: 420, h: 92 }),
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), low = bottom() - 60
        if (m.picture) fill(ctx, m.picture, 0, 0, fit.w, fit.h)
        else {
          ctx.fillStyle = m.ground
          ctx.fillRect(0, 0, fit.w, fit.h)
          if (m.road) route(ctx, m, left() + 80, top() + 40, right() - left() - 340, fit.h * 0.6, { colour: '#6d6285', edge: '#f4e6d4', wide: 26 })
        }
        shade(ctx)
        write(ctx, m.line, left() + 76, low - 190 - ui.px(32) / 2, { size: 32, max: 700 })
        write(ctx, m.name.toUpperCase(), left() + 66, low - 116, { face: 'Race Black', size: 96, fixed: true, max: right() - left() - 130 })
        if (m.storm) write(ctx, m.storm, left() + 76, low - 14, { size: 36, colour: GOLD, max: right() - left() - 580 })
        menu.items.forEach((it, i) => button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: it.id === 'back' ? 28 : 38 }))
      }
    }
  }
  /** Dark from the foot of the screen up, for words over a picture. */
  function shade(ctx) {
    const g = ctx.createLinearGradient(0, fit.h, 0, fit.h * 0.36)
    g.addColorStop(0, `${INK}f4`)
    g.addColorStop(0.45, `${INK}b0`)
    g.addColorStop(1, `${INK}00`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, fit.w, fit.h)
  }

  /** A box to choose, gold round it when it is in hand. */
  function box(ctx, r, on, hover, picked = false) {
    if (on) {
      ctx.fillStyle = GOLD
      ctx.fillRect(r.x - 6, r.y - 6, r.w + 12, r.h + 12)
    }
    ctx.fillStyle = picked ? '#5a4bb0' : on ? '#4a3f86' : hover ? '#40366c' : '#2a2350'
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }

  /** The races of a cup side by side: { name, line, picture, now, done } each. The one to come has a gold edge; those behind are dimmed. */
  function races(ctx, list, x, y, w, h) {
    const gap = 10, each = (w - gap * (list.length - 1)) / list.length
    list.forEach(({ name, line, picture, now, done }, i) => {
      const at = x + i * (each + gap)
      if (now) {
        ctx.fillStyle = GOLD
        ctx.fillRect(at - 4, y - 4, each + 8, h + 8)
      }
      ctx.fillStyle = '#2a2350'
      ctx.fillRect(at, y, each, h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(at, y, each, h)
      ctx.clip()
      if (picture) fill(ctx, picture, at, y, each, h)
      const g = ctx.createLinearGradient(at, 0, at + each, 0)
      g.addColorStop(0, `${INK}f2`)
      g.addColorStop(1, `${INK}${done ? 'd0' : '80'}`)
      ctx.fillStyle = g
      ctx.fillRect(at, y, each, h)
      ctx.restore()
      ctx.globalAlpha = done ? 0.7 : 1
      write(ctx, `${i + 1}  ${name}`, at + 14, y + h * 0.31, { size: 21, max: each - 24 })
      write(ctx, line, at + 14, y + h * 0.71, { face: 'Race Text', size: 19, colour: done ? '#cfc6ea' : '#ffc069', max: each - 24 })
      ctx.globalAlpha = 1
    })
  }
  /** The weapon for a cup: the one in hand, large, with what it does; all eight as plain symbols along the foot. Items are { id, gun } and `back`. */
  function guns() {
    return {
      nav: 'row',
      rect(i, { items }) {
        const it = items[i], n = items.filter((q) => q.gun).length, gap = 15, w = Math.min(150, (right() - left() - 136 - gap * (n - 1)) / n), x = (left() + right() - n * w - (n - 1) * gap) / 2
        if (it.id === 'back') return BACK()
        return { x: x + items.slice(0, i).filter((q) => q.gun).length * (w + gap), y: bottom() - 172, w, h: 118 }
      },
      draw(ctx, { menu, hovered, rect }) {
        // On Back it goes on showing the weapon that was in hand.
        if (menu.selected.gun) shownGun = menu.selected.gun
        const id = shownGun ?? menu.items[0].gun, gun = GUNS[id]
        const x = left()+66, y = top()+(bottom()-top())*.39, width = (right()-left())*.4
        const g = ctx.createLinearGradient(0,0,fit.w,0)
        g.addColorStop(0, INK)
        g.addColorStop(.35, INK+'ef')
        g.addColorStop(.58, INK+'00')
        ctx.fillStyle = g
        ctx.fillRect(0,0,fit.w,fit.h)
        slab(ctx,left()-100,0,565,top()+106,RED)
        write(ctx,'PICK YOUR WEAPON',x-22,top()+55,{face:'Race Black',size:40,fixed:true,max:406})
        write(ctx,WARES[id].name.toUpperCase(),x,y-85,{face:'Race Black',size:76,fixed:true,colour:GOLD,max:width})
        lines(ctx,WARES[id].good,x,y-19,width,{size:29,tall:115})
        for (const [i,label,value] of [[0,'CLIP',String(gun.shots)],[1,'RELOAD',gun.reload+' s']]) {
          const at = x+i*width*.42
          write(ctx,label,at,y+121,{size:21,colour:'#bbb8de',max:width*.36})
          write(ctx,value,at,y+172,{face:'Race Black',size:44,fixed:true,max:width*.36})
        }
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.gun) return button(ctx, r, it.label, on, hovered === i, { size: 28 })
          ctx.fillStyle = on ? GOLD : hovered === i ? '#40366c' : '#2a2350'
          ctx.fillRect(r.x, r.y, r.w, r.h)
          drawPart(ctx, it.gun, r.x + r.w / 2, r.y + r.h / 2, 68, on ? INK : '#fff')
        })
      }
    }
  }
  let shownGun = null

  /**
   * The garage: your car, which view.js draws behind this, three parts to pick from under it, and nothing else to choose.
   * Items are { id, part } and, once a part is on, the button `done`. about(): { race, standing, say, next, storm, gun, power, growth, ammo,
   * tell(id) }, tell giving { kind, line, takes }: what it is there for, what it does, and the part it would take the place of.
   */
  function garage(about) {
    const cards = () => {
      const h = 96 + ui.px(24) * 1.9, gap = 22, w = (right() - left() - 80 - gap * 2) / 3
      return { x: left() + 40, y: bottom() - 34 - h, w, h, gap }
    }
    return {
      nav: 'row',
      rect(i, { items }) {
        const it = items[i], a = cards()
        if (it.part) return { x: a.x + i * (a.w + a.gap), y: a.y, w: a.w, h: a.h }
        const w = Math.min(400, 230 + ui.px(24) * 4)
        return { x: right() - 40 - w, y: bottom() - 122, w, h: 84 }
      },
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), g = ctx.createRadialGradient(fit.w / 2, fit.h * 0.42, fit.h * 0.3, fit.w / 2, fit.h * 0.46, fit.w * 0.62)
        // The edges go dark, so the car stands in the light.
        g.addColorStop(0, `${INK}00`)
        g.addColorStop(1, INK)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, fit.w, fit.h)
        slab(ctx, left() - 200, 0, 200 + 330, top() + 118, RED)
        write(ctx, 'GARAGE', left() + 36, top() + 42, { face: 'Race Black', size: 50, fixed: true, max: 290 })
        write(ctx, m.race, left() + 32, top() + 88, { size: 23, max: 292 })
        write(ctx, m.say, fit.w / 2, top() + 62, { face: 'Race Black', size: 34, align: 'center', max: fit.w - 2 * (left() + 390) })
        slab(ctx, right() - 340, 0, 600, top() + 118, `${INK}d8`)
        write(ctx, `Next: ${m.next}`, right() - 36, top() + 42, { size: 25, align: 'right', max: 280 })
        write(ctx, m.storm, right() - 36, top() + 84, { size: 23, colour: '#ffc069', align: 'right', max: 280 })
        // The weapon, and how near it is to its next level.
        const wy = top() + 142, ww = 292, wh = 62 + ui.px(24)
        ctx.fillStyle = `${INK}d8`
        ctx.fillRect(left(), wy, ww + 36, wh)
        drawPart(ctx, m.gun, left() + 62, wy + wh / 2, 44, GOLD)
        write(ctx, `${WARES[m.gun].name} ${'I'.repeat(m.power)}`, left() + 98, wy + wh * 0.33, { size: 24, max: ww - 76 })
        for (let i = 0; i < 3; i++) {
          const w = (ww - 90) / 3, x = left() + 98 + i * (w + 6)
          slab(ctx, x, wy + wh * 0.62, w - 4, 13, '#4a3f86')
          const f = i < m.power - 1 ? 1 : i === m.power - 1 ? m.growth : 0
          if (f > 0) slab(ctx, x, wy + wh * 0.62, Math.max(5, (w - 4) * f), 13, GOLD)
        }
        if (m.standing) write(ctx, m.standing, left() + 36, wy + wh + 14 + ui.px(24) / 2, { size: 23, colour: '#d6cef0', max: 300 })
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.part) return button(ctx, r, it.label, on, hovered === i, { size: 34, dark: '#352c60' })
          const { kind, line, takes } = m.tell(it.part), side_ = Math.min(104, r.w * 0.27), x = r.x + side_ + 18, w = r.w - side_ - 34, paint = { Speed: BLUE, Weapon: GOLD }[kind] ?? '#ff8ac4', tab = ui.px(20) + 14
          // What it is for stands on a tab over the card.
          box(ctx, r, on, hovered === i)
          ctx.fillStyle = paint
          ctx.fillRect(r.x, r.y, side_, r.h)
          slab(ctx, r.x, r.y - tab, 74 + ui.px(20) * 3.4, tab, paint)
          write(ctx, kind, r.x + 18, r.y - tab / 2, { size: 20, colour: INK, max: 60 + ui.px(20) * 3 })
          drawPart(ctx, it.part, r.x + side_ / 2, r.y + r.h / 2, side_ - 40, INK)
          write(ctx, WARES[it.part].name, x, r.y + r.h * 0.24, { face: 'Race Black', size: 27, max: w })
          const y = lines(ctx, line, x, r.y + r.h * 0.4, w, { size: 22, colour: '#ddd6f0', tall: r.h * (takes ? 0.36 : 0.52) })
          if (takes) write(ctx, `Takes the place of ${takes}`, x, Math.min(r.y + r.h - 18, y + ui.px(20) / 2 + 4), { size: 20, colour: '#ffc069', max: w })
        })
      }
    }
  }

  /** The title: three pictures to play, `play` ready under them, and the rest small in the corner. note(): a line at the top right, or nothing. */
  function home(note) {
    const small = (it) => !it.card && it.id !== 'play'
    return {
      nav: 'row',
      rect(i, { items }) {
        const it = items[i], n = items.filter((q) => q.card).length
        if (it.card) {
          const y = top() + 172, h = bottom() - 188 - y, lean = h * LEAN, gap = 22, w = (right() - left() - 100 - lean - gap * (n - 1)) / n
          return { x: left() + 50 + lean / 2 + items.slice(0, i).filter((q) => q.card).length * (w + gap), y, w, h }
        }
        if (it.id === 'play') return { x: left() + 60, y: bottom() - 134, w: 470, h: 90 }
        const after = items.slice(i + 1).filter(small).length, w = 236
        return { x: right() - 40 - w - after * (w + 18), y: bottom() - 122, w, h: 66 }
      },
      draw(ctx, { menu, hovered, rect }) {
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        ctx.fillStyle = RED
        ctx.fillRect(0, 0, fit.w, top() + 124)
        const w = write(ctx, 'TOP-DOWN', left() + 60, top() + 66, { face: 'Race Black', size: 64, fixed: true })
        write(ctx, 'RACER', left() + 60 + w + 22, top() + 66, { face: 'Race Black', size: 64, fixed: true, colour: GOLD })
        const words = note()
        if (words) write(ctx, words, right() - 60, top() + 66, { size: 26, align: 'right', max: right() - left() - 860 })
        menu.items.forEach((it, i) => {
          const on = it === menu.selected
          if (it.card) leaning(ctx, rect(i), it.card, on, hovered === i)
          else button(ctx, rect(i), it.short ?? it.label, on, hovered === i, { size: small(it) ? 28 : 40, dark: '#2c2550' })
        })
      }
    }
  }

  return {
    slab, write, lines, fill, bands, rows, ready, ask, cards, map, guns, garage, races, home,
    /** Over a picture or the race itself: dark from the left, the bands, a heading. */
    side(ctx, heading, { back = 0.94, size = 92 } = {}) {
      const g = ctx.createLinearGradient(0, 0, fit.w, 0)
      g.addColorStop(0, INK)
      g.addColorStop(0.42, `${INK}${Math.round(back * 255).toString(16)}`)
      g.addColorStop(1, `${INK}66`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, fit.w, fit.h)
      bands(ctx)
      write(ctx, heading.toUpperCase(), left() + 134, top() + 104, { face: 'Race Black', size, fixed: true, max: fit.w * 0.62 })
    },
    /** A red and gold sweep across the screen. f: 0 clear, 0.5 covered, 1 clear again. */
    wipe(ctx, f) {
      const d = fit.h * LEAN, w = fit.w + d * 2 + 160, x = (f * 2 - 1) * (w + d) - d
      slab(ctx, x - 80, 0, w + 160, fit.h, GOLD)
      slab(ctx, x - 40, 0, w + 80, fit.h, RED)
    }
  }
}
