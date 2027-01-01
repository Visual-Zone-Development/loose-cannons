// The menus' look, "Race day": slanted panels, big italic letters, pictures from the game. Every menu is still a
// menu.js menu, which does all the input; what is here says where its items sit and draws them.


export const INK = '#17132b', RED = '#f03d2e', GOLD = '#ffcf33'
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

  /**
   * One row of a list: its name, and what it is set to between two arrows. split: how far along the values start.
   * `plain` shows what it is set to without a way to change it; `quiet` is a row that only says something.
   */
  function rowItem(ctx, it, r, on, hover, display, split = 0.5) {
    const d = r.h * LEAN, colour = on ? INK : '#fff', mid = r.y + r.h / 2 + 2, size = Math.min(ui.px(38), r.h * 0.6)
    slab(ctx, r.x, r.y, r.w - d, r.h, on ? GOLD : hover ? '#40366cee' : `${INK}d8`)
    ctx.globalAlpha = it.disabled && !it.plain ? 0.4 : 1
    const value = it.type ? display(it) : ''
    const glyph = on && !value && !it.quiet ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
    const room = r.w - d * 2 - 56
    write(ctx, it.label, r.x + d + 24, mid, { size, colour, fixed: true, max: value ? room * (split - 0.04) : room - (glyph ? glyph + 12 : 0) })
    if (glyph) ui.glyph(ctx, 'a', r.x + r.w - d - glyph - 20, mid - 2, { bg: INK, fg: GOLD })
    if (value) {
      // The arrows stay put whatever the words between them.
      const a = r.x + d + 24 + room * split, b = r.x + r.w - d - 26
      if (!it.plain) {
        write(ctx, '‹', a, mid - 3, { size: size * 1.1, colour, fixed: true })
        write(ctx, '›', b, mid - 3, { size: size * 1.1, colour, fixed: true, align: 'right' })
      }
      write(ctx, value, (a + b) / 2, mid, { size: size * 0.86, colour, fixed: true, align: 'center', max: b - a - (it.plain ? 8 : 56) })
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
   * A race of your own making, set up over a picture of it: a list down the left, `back` at the top right and `luck` at the bottom right.
   * about(): { title, picture, say, best } and, for a cup, { races } as races() takes them; for a room, { drivers }: { name, picture, dim } each,
   * and { code } when friends can still come in.
   */
  function live(about) {
    const list = rows({ x: 146, from: () => top() + 146, foot: 22, wide: 560, tall: 84 })
    // Until a new picture has arrived the last one stays.
    let last = null
    return {
      nav: 'list',
      rect: (i, { items }) => {
        if (items[i].id === 'back') return BACK()
        if (items[i].id === 'luck') return { x: right() - 404, y: bottom() - 104, w: 380, h: 70 }
        const down = items.filter((it) => it.id !== 'back' && it.id !== 'luck')
        return list.rect(down.indexOf(items[i]), { items: down })
      },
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
        menu.items.forEach((it, i) => (it.id === 'back' || it.id === 'luck' ? button(ctx, rect(i), it.label, it === menu.selected, hovered === i, { size: 28, key: it.id === 'luck' && 'y' }) : rowItem(ctx, it, rect(i), it === menu.selected, hovered === i, display, 0.36)))
        // Over that corner, on a dark edge so that it reads on snow too.
        if (m.code) codeCard(ctx, m.code)
        if (m.drivers) drivers(ctx, m.drivers, m.code ? { from: 400, step: 74 } : {})
        const words = [m.say, m.best].filter(Boolean)
        if (!words.length) return
        // Lower where there is no button under it.
        const tall = 30 + words.length * ui.px(27) * 1.4, wide = 430, y = bottom() - (menu.items.some((it) => it.id === 'luck') ? 124 : 40) - tall
        slab(ctx, right() - wide - tall * LEAN, y, wide + 200, tall, `${INK}d8`)
        words.forEach((w, i) => write(ctx, w, right() - 34, y + 15 + ui.px(27) * 1.4 * (i + 0.5), { size: 27, colour: i ? '#ffc069' : '#fff', align: 'right', max: wide - 60 }))
      }
    }
  }

  /** The four letters friends come in with, on gold at the right, to be read out from the sofa. */
  function codeCard(ctx, code) {
    const w = 420, h = 226, d = h * LEAN, x = right() - 40 - w, y = top() + 146
    slab(ctx, x, y, w - d, h, GOLD)
    write(ctx, 'Friends join with', x + d + 24, y + 46, { size: 29, colour: INK, max: w - d - 60 })
    write(ctx, code, x + w / 2 - 5, y + 136, { face: 'Race Black', size: 104, fixed: true, colour: INK, align: 'center', max: w - d - 44 })
  }
  /**
   * A code put in a letter at a time: items `l0` to `l3`, each with a `letter`, then `join` and `back`. Up and down belong to the letter in hand, so whoever
   * uses this moves between them itself. words(): { title, foot }.
   */
  function letters(words) {
    const y0 = () => top() + 266 + Math.max(0, (fit.h - 800) / 2), wide = 158, gap = 18, tall = 190, mid = () => (left() + right()) / 2
    return {
      nav: 'row',
      rect(i, { items }) {
        const { id } = items[i]
        if (id === 'back') return BACK()
        if (id === 'join') return { x: mid() - 210, y: y0() + 344, w: 420, h: 92 }
        return { x: mid() - (wide * 4 + gap * 3) / 2 + i * (wide + gap), y: y0(), w: wide, h: tall }
      },
      draw(ctx, { menu, hovered, rect }) {
        const { title, foot } = words()
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        ctx.fillStyle = RED
        ctx.fillRect(0, 0, fit.w, top() + 130)
        write(ctx, title.toUpperCase(), left() + 60, top() + 68, { face: 'Race Black', size: 68, fixed: true, max: right() - left() - 340 })
        menu.items.forEach((it, i) => {
          const r = rect(i), on = it === menu.selected
          if (!it.letter) return button(ctx, r, it.label, on, hovered === i, { size: it.id === 'back' ? 28 : 42, dark: '#2c2550' })
          ctx.fillStyle = on ? GOLD : hovered === i ? '#40366c' : '#2c2550'
          ctx.fillRect(r.x, r.y, r.w, r.h)
          write(ctx, it.letter, r.x + r.w / 2 - 4, r.y + r.h / 2 + 6, { face: 'Race Black', size: 126, fixed: true, colour: on ? INK : '#fff', align: 'center', max: r.w - 16 })
          if (!on) return
          ctx.fillStyle = GOLD
          for (const [y, s] of [[r.y - 22, -1], [r.y + r.h + 22, 1]]) {
            ctx.beginPath()
            ctx.moveTo(r.x + r.w / 2 - 20, y)
            ctx.lineTo(r.x + r.w / 2 + 20, y)
            ctx.lineTo(r.x + r.w / 2, y + s * 24)
            ctx.closePath()
            ctx.fill()
          }
        })
        if (foot) write(ctx, foot, mid(), y0() + 474, { size: 28, align: 'center', max: right() - left() - 120 })
      }
    }
  }

  /** Who is in a room, down the right: each one's car and name, in line with the rows on the left. */
  function drivers(ctx, list, { from = 146, step = 84 } = {}) {
    const h = step - 8, y0 = top() + from
    list.forEach(({ name, picture: car, dim }, i) => {
      const w = 340, x = right() - 40 - w - (from - 146 + i * step) * LEAN, y = y0 + i * step, img = picture(car)
      ctx.globalAlpha = dim ? 0.6 : 1
      slab(ctx, x, y, w - h * LEAN, h - 6, `${INK}d8`)
      if (img) ctx.drawImage(img, x + 26, y - 4, h * 1.5, h)
      write(ctx, name, x + 160, y + (h - 6) / 2 + 2, { size: 30, max: w - 160 - h * LEAN - 14 })
      ctx.globalAlpha = 1
    })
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
   * `main` is the button under them, and `back` sits at the top right. words(): { title, foot }. wide: the most a card takes.
   */
  function cards(words, { wide = 430 } = {}) {
    const area = (items) => {
      const n = items.filter((it) => it.card).length, y = top() + 168, h = bottom() - 142 - y, lean = h * LEAN, gap = 20, w = Math.min(wide, (right() - left() - 120 - lean - gap * (n - 1)) / n)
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
  /** A full-height feature beside four mode covers, with shortcuts below. */
  function home(note) {
    const small = (it) => !it.card && it.id !== 'play'
    return {
      nav: 'grid',
      rect(i, { items }) {
        const it = items[i],
          x = left() + 52,
          y = top() + 142
        const wide = right() - left() - 104,
          h = bottom() - y - 150,
          gap = 23
        const hero = Math.round(wide * 0.47)
        if (it.id === 'challenge') return { x, y, w: hero, h }
        if (it.card) {
          const n = items.slice(0, i).filter((q) => q.card && q.id !== 'challenge').length
          const w = (wide - hero - 2 * gap) / 2
          return { x: x + hero + gap + (n % 2) * (w + gap), y: y + (Math.floor(n / 2) * (h + gap)) / 2, w, h: (h - gap) / 2 }
        }
        if (it.id === 'play') return { x, y: bottom() - 110, w: 254, h: 70 }
        const after = items.slice(i + 1).filter(small).length,
          w = 236
        return { x: right() - 52 - w - after * (w + 18), y: bottom() - 110, w, h: 70 }
      },
      draw(ctx, { menu, hovered, rect }) {
        ctx.fillStyle = INK
        ctx.fillRect(0, 0, fit.w, fit.h)
        const x = left() + 50
        slab(ctx, -34, 0, x + 638, top() + 104, RED)
        for (const offset of [618, 642]) slab(ctx, x + offset, 0, 12, top() + 104, RED)
        const w = write(ctx, 'LOOSE', x, top() + 54, { face: 'Race Black', size: 56, fixed: true })
        write(ctx, 'CANNONS', x + w + 16, top() + 54, { face: 'Race Black', size: 56, fixed: true, colour: GOLD })
        write(ctx, note() || 'SELECT MODE', right() - 52, top() + 55, {
          face: 'Race Black',
          size: 26,
          colour: '#cec6ef',
          align: 'right',
          max: right() - left() - 800
        })
        menu.items.forEach((it, i) => {
          const on = it === menu.selected,
            hero = it.id === 'challenge'
          const r = rect(i)
          if (!it.card) return button(ctx, r, it.short ?? it.label, on, hovered === i, { size: small(it) ? 26 : 30, dark: '#352c56' })
          const { x, y, w, h } = r,
            edge = y + h
          ctx.save()
          ctx.fillStyle = on ? GOLD : hovered === i ? '#fff' : '#44396a'
          const line = on ? 7 : 2
          ctx.fillRect(x - line, y - line, w + line * 2, h + line * 2)
          ctx.beginPath()
          ctx.rect(x, y, w, h)
          ctx.clip()
          fill(ctx, it.card.picture, x, y, w, h, 0.5)
          const shade = ctx.createLinearGradient(0, edge - h * (hero ? 0.43 : 0.48), 0, edge)
          shade.addColorStop(0, '#17132b00')
          shade.addColorStop(0.62, '#17132bd9')
          shade.addColorStop(1, INK)
          ctx.fillStyle = shade
          ctx.fillRect(x, y, w, h)
          if (hero) {
            slab(ctx, x - 12, y + 22, 182, 38, GOLD)
            write(ctx, 'FEATURED', x + 21, y + 42, { face: 'Race Black', size: 21, fixed: true, colour: INK })
            write(ctx, it.card.line, x + 23, edge - 30, { size: 21, max: w - 46 })
          }
          const glyph = on ? ui.glyph(ctx, 'a', -9999, -9999) || 0 : 0
          const pad = hero ? 23 : 14,
            cy = edge - (hero ? 78 : 31)
          write(ctx, it.label.toUpperCase(), x + pad, cy, {
            face: 'Race Black',
            size: hero ? 49 : 29,
            colour: on ? GOLD : '#fff',
            max: w - 2 * pad - (glyph ? glyph + 10 : 0)
          })
          if (glyph) ui.glyph(ctx, 'a', x + w - pad - glyph, cy, { bg: GOLD, fg: INK })
          ctx.restore()
        })
      }
    }
  }

  return {
    slab, write, lines, fill, bands, rows, live, letters, cards, map, races, home,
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
    /** Who came where, down the right of a result: rows of { name, paint, value, own }, first to last. plate: the heading on a dark one of its own, where the picture behind is bright. */
    board(ctx, heading, list, plate = false) {
      const w = 460, h = 84, step = h + 12, y0 = top() + 150, at = right() - w - 130
      if (plate) slab(ctx, at + 3 * step * LEAN + 21, y0 - 62, 240, 50, `${INK}e8`)
      write(ctx, heading, at + 4 * h * LEAN + (plate ? 50 : 40), y0 - 34, { size: 30, max: plate ? 190 : w })
      list.forEach(({ name, paint, value, own }, i) => {
        const y = y0 + i * step, x = at + (3 - i) * step * LEAN, colour = own ? INK : '#fff'
        slab(ctx, x, y, w, h, own ? GOLD : `${INK}e8`)
        write(ctx, String(i + 1), x + 40, y + h / 2 + 2, { face: 'Race Black', size: 40, colour, max: 40 })
        slab(ctx, x + 92, y + 24, 26, 36, paint)
        write(ctx, name, x + 146, y + h / 2 + 2, { size: 32, colour, max: value.length > 7 ? 130 : 190 })
        write(ctx, value, x + w - 14, y + h / 2 + 2, { face: 'Race Black', size: value.length > 5 ? 30 : 38, colour, align: 'right', max: value.length > 7 ? 170 : value.length > 5 ? 130 : 90 })
      })
    },
    /** Over the sweep while it covers the screen and something is still being built: what for, and bars that keep moving. */
    wait(ctx, words, t) {
      write(ctx, words.toUpperCase(), fit.w / 2, fit.h / 2 - 34, { face: 'Race Black', size: 64, fixed: true, align: 'center', max: fit.w - 160 })
      for (let i = 0; i < 5; i++) slab(ctx, fit.w / 2 - 170 + i * 68, fit.h / 2 + 36, 48, 26, Math.floor(t * 6) % 5 === i ? GOLD : `${INK}70`)
    },
    /** A red and gold sweep across the screen. f: 0 clear, 0.5 covered, 1 clear again. */
    wipe(ctx, f) {
      const d = fit.h * LEAN, w = fit.w + d * 2 + 160, x = (f * 2 - 1) * (w + d) - d
      slab(ctx, x - 80, 0, w + 160, fit.h, GOLD)
      slab(ctx, x - 40, 0, w + 80, fit.h, RED)
    }
  }
}
