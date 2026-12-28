// The symbols on the badges that jump out over a car, on a 2D canvas.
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
