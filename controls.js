// Turns a controller, or a keyboard with a mouse, into what the car understands: { mx, my, thr,
// brake, drift, ax, ay, far, fire, extra, block }. extra is
// the second weapon among the guns and the shove everywhere else; far is how far off the mouse points. The controller is read straight from the browser because the
// triggers are analogue here and input.js only says pressed or not. Menus, pausing and the X / Y /
// View buttons stay with input.js, so Swap A/B and X/Y works.
import { input } from './input.js'
import { noIn } from './sim.js'
import { onTrack } from './view.js'

export const STYLES = { go: 'Point and go', steer: 'Point to steer', classic: 'Classic' }

/** Each control's name for the device in hand: what steers, and what drifts, brakes, fires, accelerates. */
export function controlNames(style) {
  if (input.mode !== 'gamepad') return { stick: 'WASD', drift: 'Shift', fire: 'click or F', extra: 'E', block: 'C', brake: style === 'classic' ? 'S' : '', gas: style === 'classic' ? 'W' : 'Space' }
  return style === 'go'
    ? { stick: input.stickLabel(), drift: input.label('lt'), fire: input.label('rt'), extra: input.label('rb'), block: input.label('lb') }
    : { stick: input.stickLabel(), drift: input.label('lb'), fire: input.label('rb'), extra: input.label('rs'), block: input.label('ls'), brake: input.label('lt'), gas: input.label('rt') }
}

/** What the right stick is for in each kind of gunplay, for the start of a drive. */
export function modeLine(style, mode) {
  const n = controlNames(style), shove = `${n.extra} shoves, ${n.block} blocks.`
  return {
    duel: `Aim and hold ${n.fire} until the line fills. ${shove}`,
    traps: `Shoot the pink symbols with ${n.fire}. ${shove}`,
    lob: `Aim where it should land, ${n.fire} throws. ${shove}`,
    guns: `Aim and fire with ${n.fire}. ${n.extra} fires the extra weapon, ${n.block} blocks.`
  }[mode]
}

/** What the button is for, with a part on it. */
export const keyLine = (style, part) => (part === 'nitro' ? `Hold ${controlNames(style).extra} for nitro. Drift to fill it up again.` : `${controlNames(style).extra} fires the jets. Drift to fill them up again.`)
/** The same for a race, where the drift is everything. */
export const raceLine = (style, guns) => (guns ? `${controlNames(style).fire} fires. Drift for a boost.` : `Hold ${controlNames(style).drift} through a bend, let go for a boost.`)

/** Every control in one short line, for the menus and the start of a drive. */
export function controlLine(style, racing = false, guns = false) {
  const n = controlNames(style)
  const move = { go: `${n.stick} steers and sets speed`, steer: `${n.stick} picks the direction, ${n.gas} goes`, classic: `${n.stick} turns the car, ${n.gas} goes` }[style]
  return `${move}. ${racing ? `Hold ${n.drift} to drift, let go for a boost${guns ? `. ${n.fire} fires` : ''}` : `${n.drift} drifts, ${n.fire} fires, ${n.block} blocks`}${n.brake ? `, ${n.brake} brakes` : ''}.`
}

/** Dead zone and full-scale point of a stick, as on the design page. */
const dz = (x, y) => {
  const m = Math.hypot(x, y), d = 0.16
  if (m < d) return [0, 0]
  const k = Math.min(1, (m - d) / (0.95 - d)) / m
  return [x * k, y * k]
}

/** The controller used last, as the browser sees it. */
function rawPad() {
  const raw = navigator.getGamepads?.() ?? []
  let best = null
  for (const pad of input.pads) {
    const p = pad.connected && !pad.virtual ? raw[pad.index] : null
    if (p && (!best || (p.timestamp ?? 0) > (best.timestamp ?? 0))) best = p
  }
  return best
}

export function readPad(style) {
  const p = input.asking ? null : rawPad()
  if (!p) return noIn()
  const b = (i) => p.buttons[i]?.value ?? 0
  const stick = dz(p.axes[0] || 0, p.axes[1] || 0)
  // Classic steers from the driver's seat; everything else points at a place on the screen.
  const [mx, my] = style === 'classic' ? stick : onTrack(...stick)
  const [ax, ay] = onTrack(...dz(p.axes[2] || 0, p.axes[3] || 0))
  const go = style === 'go'
  return { mx, my, ax, ay, thr: go ? 0 : b(7), brake: go ? 0 : b(6), block: go ? b(4) > 0.3 : b(10) > 0.5, drift: go ? b(6) > 0.3 : b(4) > 0.3, fire: go ? b(7) > 0.3 : b(5) > 0.3, extra: go ? b(5) > 0.3 : b(11) > 0.5 }
}

/** A light buzz on the controller in hand; quietly nothing where the browser can't. */
export function rumble(strong, weak, duration) {
  try {
    rawPad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {})
  } catch {
    /* no rumble here */
  }
}

const codes = new Set()
addEventListener('keydown', (e) => {
  if (!e.ctrlKey && !e.metaKey && !e.altKey) codes.add(e.code)
})
addEventListener('keyup', (e) => codes.delete(e.code))
addEventListener('blur', () => codes.clear())
const down = (...k) => (k.some((q) => codes.has(q)) ? 1 : 0)

/** aim: from the car to the track under the mouse. blocked: the click is on a button. */
export function readKeys(style, aim, blocked) {
  const I = noIn()
  const x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
  const y = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp')
  if (style === 'classic') {
    I.mx = x
    I.thr = y < 0 ? 1 : 0
    I.brake = y > 0 ? 1 : 0
  } else {
    const m = Math.hypot(x, y) || 1
    ;[I.mx, I.my] = onTrack(x / m, y / m)
    if (style === 'steer') I.thr = down('Space')
  }
  I.drift = Boolean(down('ShiftLeft', 'ShiftRight'))
  const mouse = input.pointer.active && input.pointer.type === 'mouse'
  I.fire = Boolean(down('KeyF')) || (mouse && input.pointer.down && !blocked)
  I.extra = Boolean(down('KeyE'))
  I.block = Boolean(down('KeyC'))
  if (mouse) {
    ;[I.ax, I.ay] = aim
    I.far = Math.hypot(...aim)
  }
  return I
}
