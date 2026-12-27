// Small drawings for the screen's corners: weapon and perk symbols, on a 2D canvas.
const TAU = Math.PI * 2

/** A perk's symbol, about 28 across, centred on 0,0. */
export function drawPerk(g, perk, ink) {
  g.fillStyle = g.strokeStyle = ink
  g.lineJoin = g.lineCap = 'round'
  if (perk === 'speed') {
    g.lineWidth = 6
    for (const o of [-7, 5]) {
      g.beginPath()
      g.moveTo(o - 4, -10)
      g.lineTo(o + 6, 0)
      g.lineTo(o - 4, 10)
      g.stroke()
    }
  } else if (perk === 'shield') {
    g.beginPath()
    g.moveTo(0, -14)
    g.lineTo(12, -9)
    g.quadraticCurveTo(12, 8, 0, 15)
    g.quadraticCurveTo(-12, 8, -12, -9)
    g.closePath()
    g.fill()
  } else
    for (const o of [-9, 0, 9]) {
      g.beginPath()
      g.moveTo(o - 3, 11)
      g.lineTo(o - 3, -4)
      g.quadraticCurveTo(o - 3, -11, o, -13)
      g.quadraticCurveTo(o + 3, -11, o + 3, -4)
      g.lineTo(o + 3, 11)
      g.closePath()
      g.fill()
    }
}

/** Each weapon's icon, about 36 across, centred on 0,0. */
export const WEAPON_ICONS = {
  blaster(g) {
    g.fillStyle = '#fff'
    g.beginPath()
    g.roundRect(-12, -8, 16, 16, 8)
    g.fill()
    g.fillRect(0, -3.5, 19, 7)
    g.fillStyle = '#ffcf33'
    g.beginPath()
    g.arc(-4, 0, 4, 0, TAU)
    g.fill()
  },
  rocket(g) {
    g.fillStyle = '#e8eaee'
    g.beginPath()
    g.roundRect(-18, -6.5, 32, 13, 6)
    g.fill()
    g.fillStyle = '#ff5a47'
    g.beginPath()
    g.moveTo(8, -6.5)
    g.quadraticCurveTo(24, 0, 8, 6.5)
    g.fill()
    g.fillRect(-20, -11, 8, 22)
  },
  scatter(g) {
    g.strokeStyle = '#ff8a3a'
    g.lineWidth = 5
    g.lineCap = 'round'
    for (const a of [-0.45, 0, 0.45]) {
      g.beginPath()
      g.moveTo(-14 + Math.cos(a) * 8, Math.sin(a) * 8)
      g.lineTo(-14 + Math.cos(a) * 28, Math.sin(a) * 28)
      g.stroke()
    }
  },
  bouncer(g) {
    g.strokeStyle = '#9dff5a'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(-17, -9)
    g.lineTo(-4, 10)
    g.lineTo(6, -4)
    g.stroke()
    g.fillStyle = '#9dff5a'
    g.beginPath()
    g.arc(9, -7, 7.5, 0, TAU)
    g.fill()
  },
  mine(g) {
    g.fillStyle = '#c9cfdb'
    for (let i = 0; i < 8; i++) {
      g.beginPath()
      g.arc(Math.cos((i * TAU) / 8) * 13, Math.sin((i * TAU) / 8) * 13, 3.5, 0, TAU)
      g.fill()
    }
    g.beginPath()
    g.arc(0, 0, 12, 0, TAU)
    g.fill()
    g.fillStyle = '#ff4b3a'
    g.beginPath()
    g.arc(0, 0, 5, 0, TAU)
    g.fill()
  }
}

/**
 * The symbol on a badge, 48 across: what is filled, what is drawn as a line and how thick. The browser reads them as paths.
 */
export const PART_ICONS = {
  damage: [['M24 3l5 13 14 1-11 9 4 14-12-8-12 8 4-14L5 17l14-1z']]
}
const paths = new Map()
/** Part id's symbol, size across, centred on x, y. */
export function drawPart(g, id, x, y, size, ink) {
  if (!paths.has(id)) paths.set(id, PART_ICONS[id].map(([d, line]) => [new Path2D(d), line]))
  g.save()
  g.translate(x - size / 2, y - size / 2)
  g.scale(size / 48, size / 48)
  g.fillStyle = g.strokeStyle = ink
  g.lineCap = g.lineJoin = 'round'
  for (const [path, line] of paths.get(id)) {
    if (line) {
      g.lineWidth = line
      g.stroke(path)
    } else g.fill(path, 'evenodd')
  }
  g.restore()
}
