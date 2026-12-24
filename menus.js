// The menus' look, "Race day": slanted panels, big italic letters, pictures from the game. Every menu is still a
// menu.js menu, which does all the input; what is here says where its items sit and draws them.

import { drawCoin, drawPart } from './icons.js'
import { PARTS, SLOTS } from './parts.js'

export const INK = '#17132b', RED = '#f03d2e', GOLD = '#ffcf33', AMBER = '#e8a23a'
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
  /** A button on its own: gold when it is the one in hand. */
  function button(ctx, r, label, on, hover, { size = 34, dark = INK } = {}) {
    const d = r.h * LEAN
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366c' : dark)
    const glyph = on ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
    write(ctx, label, r.x + d + 22, r.y + r.h / 2 + 2, { size, colour: on ? INK : '#fff', max: r.w - d * 2 - 44 - (glyph ? glyph + 10 : 0) })
    if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 18, r.y + r.h / 2, { bg: INK, fg: GOLD })
  }
  const BACK = () => ({ x: right() - 236, y: top() + 32, w: 196, h: 66 })

  /** A list down the left, each row a little further left than the one above, so it follows the lean. from: where it starts; foot: what it leaves free under it. */
  function rows({ x = 122, from, foot = 40, wide = 440, tall = 86 }) {
    const step = (n) => Math.min(tall, (bottom() - foot - from(n)) / n)
    return {
      nav: 'list',
      rect: (i, { items }) => ({ x: left() + x - i * step(items.length) * LEAN, y: from(items.length) + i * step(items.length), w: wide, h: step(items.length) - Math.min(14, step(items.length) * 0.16) }),
      draw(ctx, { menu, hovered, rect, display }) {
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected, d = r.h * LEAN, colour = on ? INK : '#fff', mid = r.y + r.h / 2 + 2, size = Math.min(ui.px(38), r.h * 0.6)
          slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hovered === i ? '#40366cee' : `${INK}d8`)
          ctx.globalAlpha = it.disabled ? 0.4 : 1
          const value = it.type ? display(it) : ''
          const glyph = on && !value ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
          const room = r.w - d * 2 - 56
          write(ctx, it.label, r.x + d + 24, mid, { size, colour, fixed: true, max: value ? room * 0.46 : room - (glyph ? glyph + 12 : 0) })
          if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 20, mid - 2, { bg: INK, fg: GOLD })
          if (value) {
            // The arrows stay put whatever the words between them.
            const a = r.x + d + 24 + room * 0.5, b = r.x + r.w - d - 26
            write(ctx, '‹', a, mid - 3, { size: size * 1.1, colour, fixed: true })
            write(ctx, '›', b, mid - 3, { size: size * 1.1, colour, fixed: true, align: 'right' })
            write(ctx, value, (a + b) / 2, mid, { size: size * 0.86, colour, fixed: true, align: 'center', max: b - a - 56 })
          }
          ctx.globalAlpha = 1
        })
      }
    }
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
          const d = r.h * LEAN, x = r.x - d / 2, band = Math.min(r.h * 0.42, ui.px(38) + ui.px(24) + 52)
          ctx.save()
          if (on) slab(ctx, x - 9 - 9 * LEAN, r.y - 9, r.w + 18, r.h + 18, GOLD)
          ctx.beginPath()
          ctx.moveTo(x + d, r.y)
          ctx.lineTo(x + r.w + d, r.y)
          ctx.lineTo(x + r.w, r.y + r.h)
          ctx.lineTo(x, r.y + r.h)
          ctx.closePath()
          ctx.clip()
          if (it.card.picture) fill(ctx, it.card.picture, x, r.y, r.w + d, r.h - band + 4)
          else {
            ctx.fillStyle = it.card.ground ?? '#4b7a45'
            ctx.fillRect(x, r.y, r.w + d, r.h)
            // In the middle of what shows, half way up the lean.
            route(ctx, it.card, x + d / 2 + band * LEAN * 0.5 + 8, r.y + 20, r.w - 16, r.h - band - 40, { wide: 5 })
          }
          if (!on) {
            ctx.fillStyle = hovered === i ? `${INK}40` : `${INK}78`
            ctx.fillRect(x, r.y, r.w + d, r.h)
          }
          ctx.fillStyle = on ? GOLD : '#2c2550'
          ctx.fillRect(x, r.y + r.h - band, r.w + d, band)
          const colour = on ? INK : '#fff', edge = x + band * LEAN + 16, room = r.w - band * LEAN - 26
          write(ctx, it.card.name.toUpperCase(), edge, r.y + r.h - band * 0.64, { face: 'Race Black', size: 34, colour, max: room })
          write(ctx, it.card.line, edge - band * 0.36 * LEAN, r.y + r.h - band * 0.26, { face: 'Race Text', size: 24, colour, max: room })
          ctx.restore()
        })
        if (foot) lines(ctx, foot, left() + (main ? 570 : 60), bottom() - 104, right() - left() - (main ? 630 : 120), { size: 26, colour: '#e9e4f7', tall: 84 })
      }
    }
  }

  /** The map before a race. about(): { name, picture, ground, line, note, storm, road, ways }. */
  function map(about) {
    const panel = () => right() - 540
    return {
      nav: 'row',
      rect: (i, { items }) => (items[i].id === 'back' ? BACK() : { x: panel() + 24, y: bottom() - 116, w: 470, h: 80 }),
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), x = panel(), w = 440
        if (m.picture) fill(ctx, m.picture, 0, 0, fit.w - 300, fit.h, 0.5)
        else {
          ctx.fillStyle = m.ground
          ctx.fillRect(0, 0, fit.w, fit.h)
          if (m.road) route(ctx, m, left() + 50, top() + 50, x - left() - 130, fit.h - top() - fit.safe.bottom - 100, { colour: '#6d6285', edge: '#f4e6d4', wide: 30 })
        }
        const g = ctx.createLinearGradient(x - 170, 0, x + 60, 0)
        g.addColorStop(0, `${INK}00`)
        g.addColorStop(1, INK)
        ctx.fillStyle = g
        ctx.fillRect(x - 170, 0, fit.w, fit.h)
        slab(ctx, x - 40, top() + 124, fit.w, 92, RED)
        write(ctx, m.name.toUpperCase(), x + 8, top() + 172, { face: 'Race Black', size: 56, fixed: true, max: right() - x - 40 })
        const button_ = rect(menu.items.findIndex((it) => it.id !== 'back')), low = button_.y - (m.storm ? 100 : 24)
        let y = lines(ctx, m.line, x + 4, top() + 238, w, { size: 28, tall: 84 })
        y = lines(ctx, m.note, x + 4, y + 8, w, { size: 25, colour: '#cfc6ea', tall: low - y - 16 })
        if (m.road && m.picture && low - y > 130) route(ctx, m, x + 40, y + 18, 380, low - y - 34)
        if (m.storm) {
          slab(ctx, x + 40, low + 10, 400, 66, AMBER)
          write(ctx, m.storm, x + 68, low + 45, { size: 27, colour: INK, max: 360 })
        }
        menu.items.forEach((it, i) => button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: it.id === 'back' ? 28 : 38, dark: '#2c2550' }))
      }
    }
  }

  /**
   * The parts board: a column for each slot, what the one in hand does, and everybody's car along the bottom.
   * Items are { id, part, slot, row } and the two buttons `done` and `back`. about(): { cup, line, next, storm, picture,
   * who: [{ name, colour, coins, parts, picks, turn, out }], sold: { id: who }, can(id), say, news }.
   */
  function board(about) {
    const names = Object.keys(SLOTS), gap = 12, footer = () => Math.min(130, 74 + ui.px(24) * 2), top_ = () => top() + 112
    const area = () => {
      const x = left() + 36, w = (right() - left() - 72 - gap * 4) / 5, y = top_() + 52 + ui.px(24) * 1.5 + 12, foot = bottom() - footer(), low = foot - 24 - ui.px(24) * 3
      return { x, w, y, h: Math.min(88, (low - y - 8) / 4), foot, low }
    }
    return {
      nav: 'grid',
      rect(i, { items }) {
        const it = items[i], a = area()
        if (it.part) {
          const c = names.indexOf(it.slot)
          return { x: a.x + c * (a.w + gap), y: a.y + it.row * a.h, w: a.w, h: a.h - 8 }
        }
        const w = Math.min(330, 200 + ui.px(24) * 4)
        return { x: right() - 36 - w, y: a.low + 8, w, h: Math.min(68, a.foot - a.low - 20) }
      },
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), a = area(), on = menu.selected
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        // The next race, at the right of the heading.
        ctx.save()
        const nx = right() - 480
        ctx.beginPath()
        ctx.moveTo(nx + 24, 0)
        ctx.lineTo(fit.w, 0)
        ctx.lineTo(fit.w, top_())
        ctx.lineTo(nx, top_())
        ctx.clip()
        if (m.picture) fill(ctx, m.picture, nx, 0, fit.w - nx, top_())
        const g = ctx.createLinearGradient(nx, 0, fit.w, 0)
        g.addColorStop(0, `${INK}f0`)
        g.addColorStop(1, `${INK}70`)
        ctx.fillStyle = g
        ctx.fillRect(nx, 0, fit.w, top_())
        ctx.restore()
        write(ctx, `Next: ${m.next}`, nx + 46, top() + 42, { face: 'Race Black', size: 28, max: right() - nx - 66 })
        write(ctx, m.storm, nx + 40, top() + 80, { size: 22, colour: '#ffc069', max: right() - nx - 60 })
        slab(ctx, -200, 0, left() + 200 + 590, top_(), RED)
        write(ctx, 'SHOP', left() + 36, top() + 58, { face: 'Race Black', size: 60, fixed: true, max: 206 })
        write(ctx, m.cup, left() + 262, top() + 36, { size: 24, max: 316 })
        write(ctx, m.line, left() + 254, top() + 78, { face: 'Race Text', size: 22, max: 312 })
        // Whose turn it is, and what was bought last.
        const y0 = top_() + 34
        write(ctx, m.say, a.x, y0, { face: 'Race Black', size: 28, colour: m.mine ? GOLD : '#fff', max: 620 })
        if (m.news) write(ctx, m.news, right() - 36, y0, { size: 22, colour: '#cfc6ea', align: 'right', max: right() - a.x - 700 })
        names.forEach((s, c) => write(ctx, SLOTS[s].name, a.x + c * (a.w + gap), a.y - ui.px(24) * 0.75 - 6, { face: 'Race Black', size: 25, colour: SLOTS[s].colour, max: a.w }))
        menu.items.forEach((it, i) => {
          const r = rect(i), hot = it === on
          if (!it.part) return button(ctx, r, it.label, hot, hovered === i, { size: 28, dark: '#352c60' })
          const { name, price, good, slot } = PARTS[it.part], buyer = m.sold[it.part], gone = buyer !== undefined, can = m.can(it.part), side_ = Math.min(62, r.h * 0.78), d = 9
          if (hot) {
            ctx.fillStyle = GOLD
            ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10)
          }
          ctx.fillStyle = gone ? '#1f1938' : hot ? '#4a3f86' : hovered === i ? '#40366c' : '#2a2350'
          ctx.fillRect(r.x, r.y, r.w, r.h)
          ctx.globalAlpha = gone ? 0.28 : can ? 1 : 0.55
          ctx.fillStyle = SLOTS[slot].colour
          ctx.beginPath()
          ctx.moveTo(r.x, r.y)
          ctx.lineTo(r.x + side_, r.y)
          ctx.lineTo(r.x + side_ - d, r.y + r.h)
          ctx.lineTo(r.x, r.y + r.h)
          ctx.fill()
          const priced = !gone && r.h > 56, icon = Math.min(side_ - 20, r.h * (priced ? 0.5 : 0.7))
          drawPart(ctx, it.part, r.x + side_ / 2 - d / 4, r.y + (priced ? 6 + icon / 2 : r.h / 2), icon, INK)
          if (priced) write(ctx, String(price), r.x + side_ / 2 - d / 2 - 1, r.y + r.h - Math.min(15, r.h * 0.2), { face: 'Race Black', size: 21, colour: INK, align: 'center', max: side_ - 14 })
          ctx.globalAlpha = gone || can ? 1 : 0.55
          const tx = r.x + side_ + 6, room = r.w - side_ - 12
          if (gone) {
            slab(ctx, tx, r.y + r.h * 0.2, 26, 9, m.who.find((q) => q.id === buyer).colour)
            write(ctx, m.who.find((q) => q.id === buyer).name, tx + 38, r.y + r.h * 0.26, { size: 22, max: room - 40 })
            write(ctx, name, tx, r.y + r.h * 0.68, { face: 'Race Text', size: 20, colour: '#a79ccf', max: room })
          } else {
            write(ctx, name, tx, r.y + Math.min(21, r.h * 0.26), { size: 23, max: room })
            lines(ctx, good, tx, r.y + Math.min(38, r.h * 0.45), room, { size: 18, tall: r.h * 0.52, colour: '#ddd6f0' })
          }
          ctx.globalAlpha = 1
        })
        // The part in hand, in full.
        const done = rect(menu.items.findIndex((it) => !it.part)), room = done.x - a.x - 30, part = on?.part && PARTS[on.part]
        if (part) {
          const y = a.low + 8 + ui.px(24) * 0.7, wide = write(ctx, part.name, a.x, y, { face: 'Race Black', size: 30, max: room * 0.42 })
          drawCoin(ctx, a.x + wide + 34, y - 2, ui.px(12))
          const cost = write(ctx, String(part.price), a.x + wide + 52, y, { face: 'Race Black', size: 26, max: 80 }), after = a.x + wide + 52 + cost + 26
          const word = m.sold[on.part] !== undefined ? 'Sold' : !m.mine ? '' : m.can(on.part) ? 'Buy' : 'Not enough coins'
          if (word === 'Buy') {
            const w = ui.glyph(ctx, 'a', after, y, { bg: GOLD, fg: INK }) || 0
            write(ctx, m.swap(on.part) ?? 'Buy', after + w + 10, y, { size: 24, colour: GOLD, max: done.x - after - w - 40 })
          } else if (word) write(ctx, word, after, y, { size: 24, colour: '#ffb59c', max: done.x - after - 20 })
          lines(ctx, `${part.good}. But: ${part.bad.charAt(0).toLowerCase()}${part.bad.slice(1)}.`, a.x, y + ui.px(24) * 0.75, room, { size: 23, colour: '#ddd6f0', tall: a.foot - y - ui.px(24) * 0.75 - 8 })
        }
        // Everybody's car, in the order they pick.
        ctx.fillStyle = '#100d20'
        ctx.fillRect(0, a.foot, fit.w, fit.h)
        const n = m.who.length, w = (right() - left() - 72 - gap * (n - 1)) / n, high = Math.min(50, ui.px(24) + 20)
        m.who.forEach((q, i) => {
          const x = a.x + i * (w + gap), y = a.foot + 12, ink = q.turn ? INK : '#fff'
          ctx.globalAlpha = q.out ? 0.6 : 1
          ctx.fillStyle = q.turn ? GOLD : '#2a2350'
          ctx.fillRect(x, y, w, high)
          slab(ctx, x + 12, y + high * 0.22, 16, high * 0.56, q.colour)
          const c = String(q.coins)
          const cw = write(ctx, c, x + w - 12, y + high / 2 + 1, { size: 24, colour: ink, align: 'right', max: 70 })
          drawCoin(ctx, x + w - 26 - cw, y + high / 2, ui.px(10))
          write(ctx, q.name, x + 40, y + high / 2 + 1, { size: 24, colour: ink, max: w - cw - 100 })
          const s = Math.min(38, bottom() - y - high - 14)
          names.forEach((slot, j) => {
            const id = q.parts[slot], sx = x + 4 + j * (s + 6), sy = y + high + 7
            ctx.fillStyle = id ? SLOTS[slot].colour : '#2a2350'
            ctx.beginPath()
            ctx.roundRect(sx, sy, s, s, 6)
            ctx.fill()
            if (id) drawPart(ctx, id, sx + s / 2, sy + s / 2, s * 0.78, INK)
          })
          write(ctx, q.out ? 'Done' : `${q.picks} of 3`, x + w - 6, y + high + 7 + s / 2, { face: 'Race Text', size: 20, colour: '#cfc6ea', align: 'right', max: w - 5 * (s + 6) - 14 })
          ctx.globalAlpha = 1
        })
      }
    }
  }

  const streaks = Array.from({ length: 90 }, (_, i) => [(i * 0.618) % 1, (i * 0.377) % 1, 0.7 + ((i * 0.23) % 0.6)])
  return {
    slab, write, lines, fill, bands, rows, cards, map, board,
    /** The title: the picture, rain falling over it, the name. calm: the rain hangs still. */
    title(ctx, t, calm) {
      fill(ctx, 'title', 0, 0, fit.w, fit.h, 0.5, INK)
      ctx.strokeStyle = 'rgba(190,208,255,0.35)'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (const [a, b, k] of streaks) {
        const f = (b + (calm ? 0 : t * 1.5 * k)) % 1, y = f * (fit.h + 120) - 60, x = a * (fit.w + 200) - f * 130
        ctx.moveTo(x, y)
        ctx.lineTo(x - 9 * k, y + 52 * k)
      }
      ctx.stroke()
      const g = ctx.createLinearGradient(0, 0, fit.w * 0.62, 0)
      g.addColorStop(0, `${INK}f4`)
      g.addColorStop(0.55, `${INK}a8`)
      g.addColorStop(1, `${INK}00`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, fit.w, fit.h)
      bands(ctx)
      write(ctx, 'TOP-DOWN', left() + 128, top() + 124, { face: 'Race Black', size: 118, fixed: true })
      write(ctx, 'RACER', left() + 106, top() + 226, { face: 'Race Black', size: 118, colour: GOLD, fixed: true })
    },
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
