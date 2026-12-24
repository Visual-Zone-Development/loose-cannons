// The menus' look, "Race day": slanted panels, big italic letters, pictures from the game. Every menu is still a
// menu.js menu, which does all the input; what is here says where its items sit and draws them.

import { drawPart } from './icons.js'
import { GROUPS, WARES } from './parts.js'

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

  /** A symbol on its colour at the left of a box, with room for it: gives the colour's width. */
  function badge(ctx, r, part, colour) {
    const w = Math.min(88, r.w * 0.24)
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(r.x, r.y)
    ctx.lineTo(r.x + w, r.y)
    ctx.lineTo(r.x + w - 10, r.y + r.h)
    ctx.lineTo(r.x, r.y + r.h)
    ctx.fill()
    drawPart(ctx, part, r.x + w / 2 - 3, r.y + r.h / 2, Math.min(w - 28, r.h - 26), INK)
    return w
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
   * Items are { id, gun } and `back`. about(id): [[name, 0 to 1], …].
   */
  function guns(about) {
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
        write(ctx, 'You keep it for the whole cup, and make it better in the shop.', left() + 50, top() + 102, { face: 'Race Text', size: 23, max: right() - left() - 330 })
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.gun) return button(ctx, r, it.label, on, hovered === i, { size: 28 })
          const { name, good } = WARES[it.gun], tall = r.h * 0.52
          box(ctx, r, on, hovered === i)
          ctx.fillStyle = on ? GOLD : GROUPS.gun.colour
          ctx.fillRect(r.x, r.y, r.w, r.h - tall - 4)
          drawPart(ctx, it.gun, r.x + r.w / 2, r.y + (r.h - tall) / 2 - 2, Math.min(96, r.h - tall - 26), INK)
          write(ctx, name, r.x + 18, r.y + r.h - tall * 0.72, { face: 'Race Black', size: 27, max: r.w - 34 })
          lines(ctx, good, r.x + 18, r.y + r.h - tall * 0.5, r.w - 34, { size: 20, colour: '#ddd6f0', tall: tall * 0.5 })
        })
        const it = menu.selected
        if (!it.gun) return
        const facts = about(it.gun), w = (right() - left() - 80 - 40 * (facts.length - 1)) / facts.length, y = bottom() - 96
        facts.forEach(([label, f], i) => {
          const x = left() + 40 + i * (w + 40)
          write(ctx, label, x + 6, y, { size: 23, max: w })
          slab(ctx, x, y + 24, w - 8, 22, '#0f0c1f')
          slab(ctx, x, y + 24, Math.max(16, (w - 8) * f), 22, GOLD)
        })
      }
    }
  }

  /**
   * The shop: your weapon at the left, then what makes it better and what makes the car better, one of which is yours to pick.
   * Items are { id, ware, group, row, of } (of: how many its column has) and the button `done`. about(): { cup, line, next,
   * storm, picture, left, gun, ammo, races, table, tell(id) }, tell giving { level, most, full, taken, helps, line }.
   */
  function shop(about) {
    const names = Object.keys(GROUPS), gap = 34, head = () => top() + 112
    const area = () => {
      const x = left() + 40, w = (right() - left() - 80 - gap * 2) / 3, y = head() + 40 + ui.px(27), foot = bottom() - 96
      return { x, w, y, foot, h: foot - y - 14 }
    }
    return {
      nav: 'grid',
      rect(i, { items }) {
        const it = items[i], a = area()
        if (it.ware) {
          const step = a.h / it.of
          return { x: a.x + names.indexOf(it.group) * (a.w + gap), y: a.y + it.row * step, w: a.w, h: step - 12 }
        }
        const w = Math.min(360, 210 + ui.px(24) * 4)
        return { x: right() - 40 - w, y: a.foot + 8, w, h: 68 }
      },
      draw(ctx, { menu, hovered, rect }) {
        const m = about(), a = area()
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        // The next race, at the right of the heading.
        ctx.save()
        const nx = right() - 420, h = head()
        ctx.beginPath()
        ctx.moveTo(nx + 24, 0)
        ctx.lineTo(fit.w, 0)
        ctx.lineTo(fit.w, h)
        ctx.lineTo(nx, h)
        ctx.clip()
        if (m.picture) fill(ctx, m.picture, nx, 0, fit.w - nx, h)
        const g = ctx.createLinearGradient(nx, 0, fit.w, 0)
        g.addColorStop(0, `${INK}f0`)
        g.addColorStop(1, `${INK}70`)
        ctx.fillStyle = g
        ctx.fillRect(nx, 0, fit.w, h)
        ctx.restore()
        write(ctx, `Next: ${m.next}`, nx + 46, top() + 42, { face: 'Race Black', size: 27, max: right() - nx - 60 })
        write(ctx, m.storm, nx + 40, top() + 80, { size: 22, colour: '#ffc069', max: right() - nx - 56 })
        slab(ctx, -200, 0, left() + 200 + 566, h, RED)
        write(ctx, 'SHOP', left() + 36, top() + 58, { face: 'Race Black', size: 60, fixed: true, max: 206 })
        write(ctx, m.cup, left() + 262, top() + 36, { size: 23, max: 296 })
        write(ctx, m.line, left() + 254, top() + 78, { face: 'Race Text', size: 21, max: 292 })
        // How many are left to pick, large.
        const px = left() + 596, pw = nx - px - 6, done = m.left <= 0
        slab(ctx, px, top() + 22, pw - 68 * LEAN, 68, done ? '#352c60' : GOLD)
        write(ctx, done ? 'Picked' : m.left === 1 ? 'Pick one' : `Pick ${m.left}`, px + pw / 2, top() + 58, { face: 'Race Black', size: 36, fixed: true, colour: done ? '#fff' : INK, align: 'center', max: pw - 50 })
        names.forEach((k, c) => write(ctx, GROUPS[k].name, a.x + c * (a.w + gap), a.y - 14 - ui.px(27) / 2, { face: 'Race Black', size: 27, colour: GROUPS[k].colour, max: a.w }))
        // The weapon the cup is raced with, and how the cup stands. Nothing to press.
        const all_ = a.h - 12, tall = all_ * 0.44, side_ = Math.min(130, a.w * 0.34), tx = a.x + side_ + 16, tw_ = a.w - side_ - 28
        ctx.fillStyle = '#211b40'
        ctx.fillRect(a.x, a.y, a.w, tall)
        ctx.fillStyle = GROUPS.gun.colour
        ctx.fillRect(a.x, a.y, side_, tall)
        drawPart(ctx, m.gun, a.x + side_ / 2, a.y + tall / 2, side_ - 34, INK)
        write(ctx, WARES[m.gun].name, tx, a.y + tall * 0.18, { face: 'Race Black', size: 27, max: tw_ })
        lines(ctx, WARES[m.gun].good, tx, a.y + tall * 0.33, tw_, { size: 20, colour: '#ddd6f0', tall: tall * 0.32 })
        ctx.fillStyle = m.ammo ? GROUPS.up.colour : '#352c60'
        ctx.fillRect(tx, a.y + tall * 0.71, tw_, tall * 0.21)
        if (m.ammo) drawPart(ctx, m.ammo, tx + 22, a.y + tall * 0.815, tall * 0.15, INK)
        write(ctx, m.ammo ? WARES[m.ammo].name : 'Plain ammo', tx + (m.ammo ? 42 : 12), a.y + tall * 0.82, { size: 21, colour: m.ammo ? INK : '#cfc6ea', max: tw_ - (m.ammo ? 52 : 24) })
        const from = a.y + tall + 14 + ui.px(27)
        write(ctx, 'Standings', a.x, a.y + tall + 12 + ui.px(27) / 2, { face: 'Race Black', size: 27, max: a.w })
        table(ctx, m.table, a.x, from + 8, a.w, a.y + all_ - from - 3)
        races(ctx, m.races, left() + 40, a.foot + 8, rect(menu.items.length - 1).x - left() - 70, 68)
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.ware) return button(ctx, r, it.label, on, hovered === i, { size: 30, dark: '#352c60' })
          const { name, group } = WARES[it.ware], { level, most, full, taken, helps, line } = m.tell(it.ware), { colour } = GROUPS[group]
          box(ctx, r, on, hovered === i, taken)
          ctx.globalAlpha = full && !taken ? 0.5 : 1
          const side_ = badge(ctx, r, it.ware, colour), x = r.x + side_ + 12, w = r.w - side_ - 24, low = Math.min(16, r.h * 0.15), rows = r.h - (most ? low + 14 : 0), tag = taken ? 'Picked' : full ? 'Full' : helps ? 'Helps next' : ''
          let tw = 0
          if (tag) {
            const size = Math.min(taken || full ? 22 : 16, rows * 0.3), tall_ = size * 1.55, ty = r.y + rows * 0.3
            ctx.font = `${size}px "Race Black", system-ui, sans-serif`
            tw = ctx.measureText(tag).width + 22
            ctx.fillStyle = taken ? GOLD : full ? '#6a5cb4' : '#ffc069'
            ctx.fillRect(x + w - tw, ty - tall_ / 2, tw, tall_)
            write(ctx, tag, x + w - 11, ty + 1, { face: 'Race Black', size, fixed: true, colour: full && !taken ? '#fff' : INK, align: 'right' })
          }
          write(ctx, name, x, r.y + rows * 0.3 + 1, { size: 26, max: w - tw - 10 })
          write(ctx, line, x, r.y + rows * 0.74, { face: 'Race Text', size: 20, colour: '#ddd6f0', max: w })
          for (let q = 0; q < most; q++) {
            const pw_ = (w - (most - 1) * 6 - 4) / most, bx = x + q * (pw_ + 6)
            slab(ctx, bx, r.y + r.h - low - 9, pw_, low, q < level ? colour : taken && q === level ? GOLD : '#0f0c1f')
          }
          ctx.globalAlpha = 1
        })
      }
    }
  }

  const streaks = Array.from({ length: 90 }, (_, i) => [(i * 0.618) % 1, (i * 0.377) % 1, 0.7 + ((i * 0.23) % 0.6)])
  return {
    slab, write, lines, fill, bands, rows, cards, map, guns, shop, races,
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
