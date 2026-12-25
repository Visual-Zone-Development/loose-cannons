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
 * Each part's symbol, 48 across: what is filled, what is drawn as a line and how thick. The browser reads them as paths.
 */
const WHEEL = ['M40 24a16 16 0 1 1-32 0 16 16 0 0 1 32 0Z', 8]
const SHIELD = 'M24 3 42 10c0 17-5 28-18 35C11 38 6 27 6 10Z'
export const PART_ICONS = {
  scatter: [['M7 24h8M19 24 41 9M19 24h25M19 24l22 15', 6]],
  rocket: [['M42 6C28 7 19 14 13 24l11 11C34 29 41 20 42 6ZM11 27l-6 4 5 2 5 5 2 5 4-6Z']],
  long: [['M4 21h30v6H4zM34 14l11 10-11 10z'], ['M10 14v20', 5]],
  mines: [['M38 24a14 14 0 1 1-28 0 14 14 0 0 1 28 0Z'], ['M24 4v8M24 36v8M4 24h8M36 24h8M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5', 5]],
  boomerang: [['M6 9C27 5 45 22 41 43L30 42C32 29 22 19 7 20Z']],
  burst: [['M5 13h20M14 24h28M5 35h20', 7]],
  charge: [['M37 24a13 13 0 1 1-26 0 13 13 0 0 1 26 0Z'], ['M24 2v5M24 41v5M2 24h5M41 24h5M9 9l3 3M36 36l3 3M39 9l-3 3M12 36l-3 3', 5]],
  pierce: [['M3 24h28', 6], ['M28 11 46 24 28 37z'], ['M17 9v30', 5]],
  slug: [['M6 14h20q16 2 18 10-2 8-18 10H6z']],
  grip: [WHEEL, ['M24 1v9M24 38v9M1 24h9M38 24h9M8 8l6 6M34 34l6 6M40 8l-6 6M14 34l-6 6', 5]],
  damage: [['M24 3l5 13 14 1-11 9 4 14-12-8-12 8 4-14L5 17l14-1z']],
  blaster: [['M4 17h30v5h10v6H34v3H20l-3 12H8l3-12H4z']],
  wall: [['M42 4v40', 7], ['M5 40C22 38 33 31 34 24 33 17 22 10 5 8', 5]],
  nitro: [['M15 16q9-7 18 0v28H15zM19 26h10v-4H19zM20 4h8v7h-8z']],
  ice: [['M24 3v42M6 13l36 22M42 13 6 35M17 6l7 6 7-6M17 42l7-6 7 6', 5]],
  fire: [['M25 2c2 9 14 14 14 27 0 9-6 16-15 16S9 38 9 29c0-6 4-10 6-15 2 4 4 5 6 5 3-5 3-11 4-17Z']],
  blast: [['M24 2l5 12 12-6-6 12 12 4-12 5 6 12-12-6-5 12-5-12-12 6 6-12L1 24l12-4-6-12 12 6z']],
  shock: [['M29 2 9 27h12l-4 19 22-27H26z']],
  leech: [['M24 43C10 32 4 25 4 16 4 6 18 3 24 13 30 3 44 6 44 16c0 9-6 16-20 27Z']],
  trail: [['M4 18h9M2 28h11M5 38h10', 5], ['M31 2c2 9 13 13 13 25 0 9-6 15-14 15s-13-6-13-13c0-6 4-9 5-14 2 4 3 5 5 5 3-5 3-11 4-18Z']],
  boost: [['M5 8l14 16L5 40M22 8l14 16-14 16', 7]],
  sling: [['M4 14h14M2 24h10M4 34h14', 5], ['M18 40C34 38 38 30 36 18', 6], ['M24 21 37 4l9 19z']],
  jets: [['M8 24h32l-4-11H18z'], ['M12 27h7v6h-7zM29 27h7v6h-7z'], ['M15 36v9M32 36v9M8 38l-2 6M40 38l2 6', 4]],
  twin: [['M3 11h28v9H3zM33 9h12v13H33zM3 28h28v9H3zM33 26h12v13H33z']],
  last: [['M4 20v8M12 17v14M20 14v20', 5], ['M46 24a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z']],
  speed: [['M6 38a20 20 0 1 1 36 0', 6], ['M20 34 38 14 28 38z']],
  reload: [['M40 14a18 18 0 1 0 2 14', 6], ['M44 4v15H29z']],
  armour: [[SHIELD]],
  susp: [['M14 7h20M14 41h20M34 7 14 15l20 9-20 9 20 8', 5]],
  weight: [['M17 14a7 7 0 1 1 14 0h7l5 28H5l5-28zM21 14h6a3 3 0 1 0-6 0z']],
  lights: [['M6 11h12a13 13 0 0 1 0 26H6z'], ['M35 14l9-4M36 24h9M35 34l9 4', 5]],
  seal: [['M24 4l16 7v13c0 11-7 17-16 21C15 41 8 35 8 24V11zM16 24l6 6 11-12', 5]],
  leap: [['M4 38C10 14 26 8 38 22', 5], ['M44 32 28 28l12-12z']],
  ram: [['M4 14h16v20H4zM24 24l10-12v7h10v10H34v7z']],
  spot: [['M24 5a19 19 0 1 0 .1 0M24 24 36 12M24 1v8M24 39v8M1 24h8M39 24h8', 4]],
  mend: [['M18 5h12v13h13v12H30v13H18V30H5V18h13z']],
  spikes: [['M4 44 12 6l8 38zM16 44 24 2l8 42zM28 44l8-38 8 38z']]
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
