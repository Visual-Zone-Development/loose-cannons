// The menus' look, "Race day": slanted panels, big italic letters, pictures from the game. Every menu is still a
// menu.js menu, which does all the input; what is here says where its items sit and draws them.

import { drawPart } from './icons.js'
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
  /** A button on its own: gold when it is the one in hand. */
  function button(ctx, r, label, on, hover, { size = 34, dark = INK } = {}) {
    const d = r.h * LEAN
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366c' : dark)
    const glyph = on ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
    write(ctx, label, r.x + d + 22, r.y + r.h / 2 + 2, { size, colour: on ? INK : '#fff', max: r.w - d * 2 - 44 - (glyph ? glyph + 10 : 0) })
    if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 18, r.y + r.h / 2, { bg: INK, fg: GOLD })
  }
  const BACK = () => ({ x: right() - 236, y: top() + 32, w: 196, h: 66 })

  /** One row of a list: its name, and what it is set to between two arrows. `shows` is a value without arrows, for a row that opens something. split: how far along the values start. */
  function rowItem(ctx, it, r, on, hover, display, split = 0.5) {
    const d = r.h * LEAN, colour = on ? INK : '#fff', mid = r.y + r.h / 2 + 2, size = Math.min(ui.px(38), r.h * 0.6)
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366cee' : `${INK}d8`)
    ctx.globalAlpha = it.disabled ? 0.4 : 1
    const value = it.type ? display(it) : it.shows ?? ''
    const glyph = on && !value ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
    const room = r.w - d * 2 - 56
    write(ctx, it.label, r.x + d + 24, mid, { size, colour, fixed: true, max: value ? room * (split - 0.04) : room - (glyph ? glyph + 12 : 0) })
    if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 20, mid - 2, { bg: INK, fg: GOLD })
    if (value) {
      // The arrows stay put whatever the words between them.
      const a = r.x + d + 24 + room * split, b = r.x + r.w - d - 26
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

  /**
   * A race of your own making, set up over a picture of it: a list down the left, and `back` at the top right.
   * about(): { title, picture, say, best } and, for a cup, { races } as races() takes them.
   */
  function live(about) {
    const list = rows({ x: 146, from: () => top() + 146, foot: 22, wide: 560, tall: 84 })
    // Until a new picture has arrived the last one stays.
    let last = null
    return {
      nav: 'list',
      rect: (i, { items }) => (items[i].id === 'back' ? BACK() : list.rect(i, { items: items.filter((it) => it.id !== 'back') })),
      draw(ctx, { menu, hovered, rect, display }) {
        const m = about()
        if (picture(m.picture)) last = m.picture
        fill(ctx, last ?? m.picture, 0, 0, fit.w, fit.h, 0.5, INK)
        const g = ctx.createLinearGradient(0, 0, fit.w * 0.68, 0)
        g.addColorStop(0, `${INK}d8`)
        g.addColorStop(1, `${INK}00`)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, fit.w, fit.h)
        slab(ctx, left() - 200, 0, 200 + 410, top() + 118, RED)
        write(ctx, m.title.toUpperCase(), left() + 34, top() + 62, { face: 'Race Black', size: 50, fixed: true, max: 366 })
        if (m.races) races(ctx, m.races, left() + 470, top() + 28, right() - 262 - left() - 470, 80)
        menu.items.forEach((it, i) => (it.id === 'back' ? button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: 28 }) : rowItem(ctx, it, rect(i), it === menu.selected, hovered === i, display, 0.36)))
        // Along the foot on the right, over a dark edge so that it reads on snow too.
        const words = [m.say, m.best].filter(Boolean), tall = 30 + words.length * ui.px(27) * 1.4, wide = 430
        slab(ctx, right() - wide - tall * LEAN, bottom() - 34 - tall, wide + 200, tall, `${INK}d8`)
        words.forEach((w, i) => write(ctx, w, right() - 34, bottom() - 34 - tall + 15 + ui.px(27) * 1.4 * (i + 0.5), { size: 27, colour: i ? '#ffc069' : '#fff', align: 'right', max: wide - 60 }))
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

  /** The map before a race. about(): { name, picture, ground, line, note, storm, road, ways }, and in a cup { races, table }. */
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
          if (m.road) route(ctx, m, left() + 50, top() + (m.races ? 272 : 50), x - left() - 130, fit.h - top() - fit.safe.bottom - (m.races ? 412 : 100), { colour: '#6d6285', edge: '#f4e6d4', wide: m.races ? 20 : 30 })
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
        if (m.races) {
          // The whole cup, over the picture: where everyone stands, and what is still to come.
          const sw = 330, sh = 40 * 4 + 62
          ctx.fillStyle = `${INK}e6`
          ctx.fillRect(left() + 36, top() + 36, sw, sh)
          write(ctx, 'Standings', left() + 54, top() + 64, { face: 'Race Black', size: 25, fixed: true, max: sw - 36 })
          table(ctx, m.table, left() + 50, top() + 88, sw - 28, sh - 60)
          races(ctx, m.races, left() + 36, bottom() - 116, x - left() - 60, 80)
        }
        menu.items.forEach((it, i) => button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: it.id === 'back' ? 28 : 38, dark: '#2c2550' }))
      }
    }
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
  /** Who stands where in the cup: { place, name, colour, points, you } each, in order. */
  function table(ctx, rows, x, y, w, h) {
    const step = h / rows.length
    rows.forEach(({ place, name, colour, points, you }, i) => {
      const at = y + i * step, tall = step - 5, mid = at + tall / 2 + 1, ink = you ? INK : '#fff', size = Math.min(24, tall * 0.62)
      ctx.fillStyle = you ? GOLD : '#2a2350'
      ctx.fillRect(x, at, w, tall)
      write(ctx, place, x + 14, mid, { face: 'Race Black', size, colour: ink, fixed: true })
      ctx.fillStyle = colour
      ctx.fillRect(x + 78, at + tall * 0.2, 14, tall * 0.6)
      write(ctx, name, x + 106, mid, { size, colour: ink, fixed: true, max: w - 188 })
      write(ctx, String(points), x + w - 14, mid, { face: 'Race Black', size, colour: ink, fixed: true, align: 'right' })
    })
  }

  /**
   * The weapon for a cup: two rows of four, and what the one in hand is good at along the foot.
   * Items are { id, gun } and `back`. about(id): { facts: [[name, 0 to 1], …], last: what it gets when it is fully grown, if it grows }. says(): a line under the heading.
   */
  function guns(about, says = () => '') {
    const area = () => {
      const x = left() + 40, y = top() + 168, gap = 16, w = (right() - left() - 80 - gap * 3) / 4, h = (bottom() - 150 - y - gap) / 2
      return { x, y, w, h, gap }
    }
    return {
      nav: 'grid',
      rect(i, { items }) {
        const it = items[i], a = area()
        if (it.id === 'back') return BACK()
        const n = items.slice(0, i).filter((q) => q.gun).length
        return { x: a.x + (n % 4) * (a.w + a.gap), y: a.y + Math.floor(n / 4) * (a.h + a.gap), w: a.w, h: a.h }
      },
      draw(ctx, { menu, hovered, rect }) {
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        ctx.fillStyle = RED
        ctx.fillRect(0, 0, fit.w, top() + 130)
        write(ctx, 'PICK YOUR WEAPON', left() + 60, top() + 52, { face: 'Race Black', size: 54, fixed: true, max: right() - left() - 340 })
        write(ctx, says(), left() + 50, top() + 102, { face: 'Race Text', size: 23, max: right() - left() - 330 })
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.gun) return button(ctx, r, it.label, on, hovered === i, { size: 28 })
          const { name, good } = WARES[it.gun], tall = r.h * 0.52
          box(ctx, r, on, hovered === i)
          ctx.fillStyle = on ? GOLD : '#ff6a55'
          ctx.fillRect(r.x, r.y, r.w, r.h - tall - 4)
          drawPart(ctx, it.gun, r.x + r.w / 2, r.y + (r.h - tall) / 2 - 2, Math.min(96, r.h - tall - 26), INK)
          write(ctx, name, r.x + 18, r.y + r.h - tall * 0.72, { face: 'Race Black', size: 27, max: r.w - 34 })
          lines(ctx, good, r.x + 18, r.y + r.h - tall * 0.5, r.w - 34, { size: 20, colour: '#ddd6f0', tall: tall * 0.5 })
        })
        const it = menu.selected
        if (!it.gun) return
        const { facts, last } = about(it.gun), w = (right() - left() - 80 - 40 * (facts.length - !last)) / (facts.length + Boolean(last)), y = bottom() - 96
        facts.forEach(([label, f], i) => {
          const x = left() + 40 + i * (w + 40)
          write(ctx, label, x + 6, y, { size: 23, max: w })
          slab(ctx, x, y + 24, w - 8, 22, '#0f0c1f')
          slab(ctx, x, y + 24, Math.max(16, (w - 8) * f), 22, GOLD)
        })
        if (!last) return
        const x = left() + 40 + facts.length * (w + 40)
        write(ctx, 'Fully grown', x + 6, y, { size: 23, max: w })
        write(ctx, last, x, y + 36, { size: 23, colour: GOLD, max: w })
      }
    }
  }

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

  const streaks = Array.from({ length: 90 }, (_, i) => [(i * 0.618) % 1, (i * 0.377) % 1, 0.7 + ((i * 0.23) % 0.6)])
  return {
    slab, write, lines, fill, bands, rows, live, cards, map, guns, garage, races,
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
