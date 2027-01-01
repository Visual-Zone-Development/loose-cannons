// The computer's drivers in Boss Challenge. Each has a world of its own, as a player does, and may do only what a player can:
// steer, aim, fire and switch guns. So their times are driven, never made up, and the same seed always drives the same run.
import { disarmed, gateProgress, partAt } from './claw.js'
import { huntPath, inRing, throat } from './pinepass.js'
import { clamp, noIn, wrap } from './sim.js'
import { roll } from './race.js'

const { abs, atan2, cos, hypot, sin, PI } = Math
const far = (a, b) => hypot(a.x - b.x, a.y - b.y)
/**
 * What each difficulty's drivers can do. pace: how far they push the stick on the road. gates: how many of the flags and targets they go for.
 * fire: the share of a fight they have a shot lined up, in bursts. aim: how far off it may be, in radians. early: how often they catch the start.
 */
export const NERVE = {
  easy: { pace: 0.74, gates: 0.3, fire: 0.52, aim: 0.09, early: 0 },
  hard: { pace: 0.9, gates: 0.6, fire: 0.66, aim: 0.05, early: 0.4 },
  brutal: { pace: 1, gates: 0.9, fire: 0.85, aim: 0.025, early: 0.9 }
}
/** No two drive alike: the first is the quickest. */
const FORM = [1, 0.95, 0.9]
/** Wrecked in a fight, each comes back to it with more of an eye: this much more of the time on target, and this much less wide. */
const LEARN = { fire: 0.16, aim: 0.5 }

/** A driver for one run. i: which of the computer's three. Returns drive(w): what it presses for the next step. */
export function createBossDriver({ level = 'hard', seed = 1, i = 0 } = {}) {
  const nerve = NERVE[level] ?? NERVE.hard, form = FORM[i % FORM.length], own = { seed: 1 + ((seed * 7919 + i * 104729) % 2147483645) }
  for (let n = 0; n < 6; n++) roll(own)
  const spin = roll(own) < 0.5 ? 1 : -1, wants = new Map()
  let I = noIn(), think = 0, firing = true, burst = 0, off = 0, fight = 0, before = 0
  /** Whether it goes for this gate at all: made up its mind once. */
  const want = (g) => (wants.has(g) || wants.set(g, roll(own) < nerve.gates * form), wants.get(g))
  const fire = (s, p) => {
    const a = atan2(p.y - s.y, p.x - s.x) + off
    Object.assign(I, { ax: cos(a), ay: sin(a), fire: true })
  }
  const go = (s, x, y, much = 1) => {
    const d = hypot(x - s.x, y - s.y) || 1, k = Math.min(1, much)
    I.mx = ((x - s.x) / d) * k
    I.my = ((y - s.y) / d) * k
  }

  function road(w, s) {
    const { middle, widthAt, rocks, pads } = w.route, ahead = 210
    let x = s.x + ahead, y = middle(x)
    const open = w.targets.filter((g) => !g.done && g.leg === w.cleared && gateProgress(g, s.x, s.y) < 0), gate = open.find((g) => g.x - s.x < 900 && want(g))
    if (gate) {
      if (!gate.lit && far(gate, s) < 840) fire(s, gate)
      // Onto its line first, then through it.
      const d = gate.x - s.x
      if (d < 480) {
        const back = clamp(d - 150, 0, 140)
        x = gate.x - cos(gate.h) * back
        y = gate.y - sin(gate.h) * back
        if (d < 150) (x = gate.x + cos(gate.h) * 90), (y = gate.y + sin(gate.h) * 90)
      }
    } else {
      const pad = pads.find((p) => !w.used.has(p) && p.x > s.x + 40 && p.x - s.x < 420)
      if (pad) (x = Math.min(x, pad.x + 30)), (y = pad.x - s.x < ahead ? pad.y : y + (pad.y - middle(pad.x)) * 0.8)
    }
    // Round whatever stands in the line, on the side with more room.
    for (const r of rocks) {
      const d = r.x - s.x, gap = r.r + 46
      if (d < -30 || d > 360) continue
      const at = s.y + ((y - s.y) * d) / Math.max(60, x - s.x)
      if (abs(at - r.y) > gap) continue
      const side = gate && abs(gate.y - r.y) > 20 ? Math.sign(gate.y - r.y) : Math.abs(at - r.y) > 12 ? Math.sign(at - r.y) : r.y > middle(r.x) ? -1 : 1
      y = r.y + side * (gap + 14)
      x = Math.max(s.x + 90, r.x)
    }
    // Through the ice: an opening is shot on the way.
    const block = w.blocks.filter((p) => p.hp && p.x > s.x + 30 && p.x - s.x < 900).sort((a, b) => abs(a.y - s.y * 0.5) - abs(b.y - s.y * 0.5))[0]
    const wall = w.blocks.filter((p) => p.x > s.x - 20 && p.x - s.x < 900), hole = wall.find((p) => !p.hp)
    if (wall.length && !gate) {
      if (!hole && block) fire(s, block)
      const to = hole ?? block
      if (to) (x = s.x + Math.min(ahead, Math.max(60, to.x - s.x))), (y = to.y)
    }
    y = clamp(y, middle(x) - widthAt(x) + 48, middle(x) + widthAt(x) - 48)
    go(s, x, y, nerve.pace * (0.94 + 0.06 * form))
  }

  /** Round the arena, in an eight of its own, out of the way of what is coming. */
  function orbit(w, s, r = 348, pace = 1.55) {
    const t = (w.t - w.entered) * pace * spin + PI
    go(s, w.area + r * cos(t), r * 0.96 * sin(t))
  }
  /** Out of the way of a charge or a dive. */
  function dodge(s, q, to, r) {
    if (to && far(s, to) < r + 60) return go(s, s.x + (s.x - to.x || 1) * 4, s.y + (s.y - to.y || spin) * 4), true
    return false
  }
  function palm(w, s) {
    orbit(w, s)
    const near = w.enemies.filter((q) => q.state !== 'rise' && q.age >= 0).sort((a, b) => far(a, s) - far(b, s))
    let q = near[0]
    if (!q) return
    const king = w.enemies.find((e) => e.boss)
    if (king && king.state !== 'rise' && (king.state === 'stunned' || king.state === 'grip' || near[0].boss || far(near[0], s) > 330)) q = king
    let goal = q
    if (q.boss) {
      const behind = cos(atan2(s.y - q.y, s.x - q.x) - q.h)
      if (q.state === 'grip') goal = partAt(q, q.side)
      else if (behind < -0.35) goal = partAt(q, 0)
      else if (q.state === 'warn' && q.attack === 'slam') goal = partAt(q, q.side)
      else if (!disarmed(q)) goal = [-1, 1].filter((d) => q.parts[d > 0 ? 1 : 0]).map((d) => partAt(q, d)).sort((a, b) => far(a, s) - far(b, s))[0]
      if (q.state === 'stunned') {
        // Round to the back, where it hurts.
        const p = partAt(q, 0), b = atan2(p.y - q.y, p.x - q.x)
        go(s, q.x + cos(b) * 235, q.y + sin(b) * 235)
      } else if (q.state === 'warn' || q.state === 'leap') dodge(s, q, q.attack === 'breach' || q.attack === 'slam' ? q.target : null, q.radius ?? 0)
    }
    fire(s, goal)
  }
  function pine(w, s) {
    const boss = w.enemies.find((q) => q.boss || q.kind === 'leader'), pack = w.enemies.filter((q) => q !== boss && q.hp).sort((a, b) => far(a, s) - far(b, s))[0]
    if (!boss) return orbit(w, s)
    if (boss.kind === 'leader') {
      // Ahead of it on its own round, just clear of its teeth.
      const to = huntPath(boss.path - (boss.state === 'run' ? 0.12 : 0)), x = w.area + to.x, d = far(s, boss)
      if (d < 150) go(s, s.x + (s.x - boss.x) * 3, s.y + (s.y - boss.y) * 3 + spin * 60)
      else if (d < 250) go(s, s.x - (boss.y - s.y) * spin, s.y + (boss.x - s.x) * spin, 0.8)
      else go(s, x, to.y)
      return fire(s, pack && far(pack, s) < 190 && !inRing(s, boss) ? pack : boss)
    }
    const safe = (p) => abs(p.x - w.area) < 700 && abs(p.y) < 480
    if (boss.state === 'stunned') {
      const p = throat(boss)
      const a = atan2(s.y - boss.y, s.x - boss.x), turn = clamp(wrap(boss.h - a), -0.5, 0.5)
      go(s, boss.x + cos(a + turn) * 250, boss.y + sin(a + turn) * 250)
      return fire(s, p)
    }
    if (boss.state === 'burrow') {
      if (!dodge(s, boss, boss.to, 190)) orbit(w, s, 330)
      return fire(s, boss)
    }
    if (boss.state === 'charge' || (boss.state === 'warn' && boss.left < 0.3)) {
      // Sideways, off its line.
      const side = Math.sign(-(s.x - boss.x) * sin(boss.h) + (s.y - boss.y) * cos(boss.h)) || spin
      const to = { x: s.x - sin(boss.h) * side * 200, y: s.y + cos(boss.h) * side * 200 }
      go(s, safe(to) ? to.x : w.area, safe(to) ? to.y : 0)
    } else if (w.pillars.length && ['track', 'feint', 'warn'].includes(boss.state)) {
      // A crystal between the two of them.
      const pick = [...w.pillars].sort((a, b) => far(a, s) - far(b, s))[0], a = atan2(pick.y - boss.y, pick.x - boss.x)
      go(s, pick.x + cos(a) * 128, pick.y + sin(a) * 128)
    } else orbit(w, s, 400)
    const shard = w.fire.filter((b) => b.live && far(b, s) < 190)[0]
    fire(s, pack && far(pack, s) < 330 ? pack : shard ?? boss)
  }

  function choose(w) {
    const [twin, crowd, precise] = w.challenge.loadout, boss = w.enemies.find((q) => q.boss || q.kind === 'leader')
    if (!w.area) return twin
    if (boss?.state === 'stunned' && precise.id === 'harpoon') return precise
    if (boss?.boss && precise.id === 'vulcan' && (w.ice ? boss.state === 'burrow' : !disarmed(boss))) return precise
    if (crowd.id === 'scatter' && w.enemies.some((q) => !q.boss && q.kind !== 'leader' && far(q, w.cars[0].s) < 260)) return crowd
    return twin
  }

  return {
    /** Whether it gets away from the lights with a boost. */
    early: roll(own) < nerve.early * form,
    drive(w) {
      // Thirty times a second, as quick as a hand gets; what it was doing holds in between.
      if (think-- > 0) return I
      think = 3
      const s = w.cars[0].s
      I = noIn()
      burst -= 1 / 30
      if (w.area !== fight) (fight = w.area), (before = w.wrecks)
      if (burst <= 0) {
        firing = !firing
        const again = w.area ? w.wrecks - before : 0, share = Math.min(0.97, nerve.fire * form + again * LEARN.fire), long = 0.5 + roll(own) * 0.9
        burst = firing ? long * share : long * (1 - share)
        off = (roll(own) - 0.5) * 2 * nerve.aim * LEARN.aim ** again
      }
      w.challenge.gun = choose(w)
      if (!w.area) road(w, s)
      else (w.ice ? pine : palm)(w, s)
      // On the road and out of a grip every shot is meant; in a fight it has to find one first.
      if (w.area && !firing && !(w.enemies[0]?.state === 'grip')) I.fire = false
      return I
    }
  }
}
