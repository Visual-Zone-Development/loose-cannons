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
  clip: [['M6 40V17q5-11 10 0v23zM19 40V17q5-11 10 0v23zM32 40V17q5-11 10 0v23z']],
  long: [['M4 21h30v6H4zM34 14l11 10-11 10z'], ['M10 14v20', 5]],
  mortar: [['M5 42C7 16 24 5 36 22', 5], ['M46 34a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'], ['M14 44h32', 4]],
  mines: [['M38 24a14 14 0 1 1-28 0 14 14 0 0 1 28 0Z'], ['M24 4v8M24 36v8M4 24h8M36 24h8M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5', 5]],
  boomerang: [['M6 9C27 5 45 22 41 43L30 42C32 29 22 19 7 20Z']],
  burst: [['M5 13h20M14 24h28M5 35h20', 7]],
  charge: [['M37 24a13 13 0 1 1-26 0 13 13 0 0 1 26 0Z'], ['M24 2v5M24 41v5M2 24h5M41 24h5M9 9l3 3M36 36l3 3M39 9l-3 3M12 36l-3 3', 5]],
  pierce: [['M3 24h28', 6], ['M28 11 46 24 28 37z'], ['M17 9v30', 5]],
  slug: [['M6 14h20q16 2 18 10-2 8-18 10H6z']],
  wall: [['M42 4v40', 7], ['M5 40C22 38 33 31 34 24 33 17 22 10 5 8', 5]],
  slicks: [WHEEL, ['M8 45h32', 5]],
  over: [['M24 3c4 9 14 13 14 25 0 9-6 15-14 15s-14-6-14-15c0-6 4-9 6-14 2 4 3 5 5 5 3-5 3-10 3-16ZM22 24v9h4v-9zM22 36v4h4v-4z']],
  ghost: [['M8 44V22a16 16 0 0 1 32 0v22l-8-6-8 6-8-6zM15 18v7h5v-7zM28 18v7h5v-7z']],
  tank: [['M15 16q9-7 18 0v28H15zM19 26h10v-4H19zM20 4h8v7h-8z']],
  trunk: [['M36 28a14 14 0 1 1-28 0 14 14 0 0 1 28 0Z'], ['M31 17l6-6q4-4 8 0', 4]],
  field: [['M31 24a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'], ['M11 9c-9 9-9 21 0 30M37 9c9 9 9 21 0 30', 5]],
  jets: [['M18 6h12v36H18zM15 14C9 14 8 20 2 24c6 4 7 10 13 10zM33 14c6 0 7 6 13 10-6 4-7 10-13 10z']],
  piggy: [['M8 26c0-9 7-14 16-14 3 0 5 0 7 1l7-4-1 8c2 2 4 4 4 6h4v9h-6c-1 2-2 3-4 4v6h-7v-4h-9v4h-7v-7c-3-2-4-5-4-9ZM20 16h9v3h-9z']],
  ice: [['M24 3v42M6 13l36 22M42 13 6 35M17 6l7 6 7-6M17 42l7-6 7 6', 5]],
  fire: [['M25 2c2 9 14 14 14 27 0 9-6 16-15 16S9 38 9 29c0-6 4-10 6-15 2 4 4 5 6 5 3-5 3-11 4-17Z']],
  blast: [['M24 2l5 12 12-6-6 12 12 4-12 5 6 12-12-6-5 12-5-12-12 6 6-12L1 24l12-4-6-12 12 6z']],
  shock: [['M29 2 9 27h12l-4 19 22-27H26z']],
  leech: [['M24 43C10 32 4 25 4 16 4 6 18 3 24 13 30 3 44 6 44 16c0 9-6 16-20 27Z']],
  gold: [['M44 24a20 20 0 1 1-40 0 20 20 0 0 1 40 0ZM21 12v24h6V12z']],
  storm: [WHEEL, ['M24 14c-5 7-7 9-7 13a7 7 0 0 0 14 0c0-4-2-6-7-13Z']],
  drift: [['M5 41c4-14 12-20 24-21M16 43c3-10 9-14 17-14', 5], ['M28 6 44 17 30 32z']],
  sticky: [WHEEL, ['M24 1v9M24 38v9M1 24h9M38 24h9M8 8l6 6M34 34l6 6M40 8l-6 6M14 34l-6 6', 5]],
  grass: [WHEEL, ['M20 31c0-8-3-11-6-13 5 0 8 3 10 7 2-5 5-8 11-8-5 3-8 7-8 14z']],
  blaze: [['M4 18h9M2 28h11M5 38h10', 5], ['M31 2c2 9 13 13 13 25 0 9-6 15-14 15s-13-6-13-13c0-6 4-9 5-14 2 4 3 5 5 5 3-5 3-11 4-18Z']],
  big: [['M45 24a21 21 0 1 1-42 0 21 21 0 0 1 42 0ZM32 24a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z']],
  longer: [['M4 15h22V6l18 18-18 18v-9H4z']],
  quick: [['M5 8l14 16L5 40M22 8l14 16-14 16', 7]],
  launch: [['M24 2 40 22H30v10H18V22H8z'], ['M17 39v6M24 39v6M31 39v6', 5]],
  sling: [['M7 6v14c0 8 7 12 17 12s17-4 17-12V6M24 32v12', 6], ['M31 15a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z']],
  top: [['M6 38a20 20 0 1 1 36 0', 6], ['M20 34 38 14 28 38z']],
  wind: [['M40 14a18 18 0 1 0 2 14', 6], ['M44 4v15H29z']],
  armour: [[SHIELD]],
  spikes: [['M4 44 12 6l8 38zM16 44 24 2l8 42zM28 44l8-38 8 38z']],
  ram: [['M4 17h20v14H4zM28 8l16 16-16 16z']],
  magnet: [['M8 6h11v18a5 5 0 0 0 10 0V6h11v19a16 16 0 0 1-32 0Z']],
  lap: [['M41 24a17 17 0 1 1-6-13', 5], ['M31 3l11 9-13 4zM24 14l8 3c0 8-2 13-8 17-6-4-8-9-8-17z']],
  repair: [['M17 4h14v13h13v14H31v13H17V31H4V17h13z']],
  oil: [['M24 3C13 17 8 22 8 30a16 16 0 0 0 32 0C40 22 35 17 24 3Z']],
  mirror: [['M40 6v36', 7], ['M34 24H8M18 12 6 24l12 12', 6]],
  coin: [['M44 24a20 20 0 1 1-40 0 20 20 0 0 1 40 0Z']]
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
/** A coin, r its radius. */
export function drawCoin(g, x, y, r) {
  g.fillStyle = '#c8891a'
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
  g.fillStyle = '#ffcf33'
  g.beginPath()
  g.arc(x, y, r * 0.76, 0, TAU)
  g.fill()
}
