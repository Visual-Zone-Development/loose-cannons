// Finds good race tracks and prints them for tracks.js. Run it again after a change to maker.js, ways.js, the handling
// or the road's width: node test/find-tracks.mjs <from> <to>. A line is the track's number, then those of its two ways.
// To pass, a track must fork twice for a good part of the lap, reward drifting over full stick on the road and with the
// forks and their boosts, and see a race of four through with nobody stuck.
import { DT, KART, N, TRACKS, setTrack } from '../sim.js'
import { course, inCut } from '../course.js'
import { newWorld, stepWorld } from '../combat.js'
import { makeTrack } from '../maker.js'
import { racer } from '../race.js'
import { bestWays, wayDrawer } from '../ways.js'

const LEAST = { share: 0.42, gain: 1.15, raced: 1.1 }
const [from = 0, to = 20] = process.argv.slice(2).map(Number)

/** The best lap of a scripted driver, alone on the main road. */
function lap(how) {
  const w = newWorld(), me = w.cars[0]
  w.ways = []
  Object.assign(w.race, { count: 0, laps: 2, twists: ['strips'], strips: [] })
  while (!me.time && w.t < 100) {
    stepWorld(w, racer(w, me, undefined, how), 'go', KART)
    w.ev.length = 0
  }
  return me.best || 999
}
/** Three races' worth of laps with the forks as they come. */
function race(how) {
  let sum = 0
  for (const seed of [7, 14, 21]) {
    const w = newWorld({ seed }), me = w.cars[0]
    while (!me.time && w.t < 150) {
      stepWorld(w, racer(w, me, { pace: 1, hold: 0.95, slip: 0.15 }, how), 'go', KART)
      w.ev.length = 0
    }
    sum += me.time || 999
  }
  return sum
}
/** Whether four cars with guns all get round, and none ever stands still for long. */
function sound(seed) {
  const w = newWorld({ guns: true, rivals: 3, seed }), still = [0, 0, 0, 0]
  while (w.race.order.length < 4) {
    stepWorld(w, null, 'go', KART)
    w.ev.length = 0
    for (const c of w.cars) {
      still[c.id] = !w.race.count && !c.spin && Math.hypot(c.s.vx, c.s.vy) < 60 ? still[c.id] + DT : 0
      if (still[c.id] > 1.5) return false
    }
    if (w.t > 150) return false
  }
  return true
}

for (let number = from; number < to; number++) {
  const id = makeTrack(number)
  setTrack(id)
  const { cut } = course(), ways = bestWays(wayDrawer(TRACKS[id].ramp || -999, (x, y) => cut && inCut(cut, x, y, 185)), 9000)
  const share = ways.reduce((sum, w) => sum + (w.kb - w.ka) / N, 0)
  if (ways.length < 2 || share < LEAST.share) continue
  const drift = lap('drift'), gain = Math.min(lap('hold'), lap('brake')) / drift
  if (gain < LEAST.gain) continue
  // Laid out again with its ways, through the front door.
  delete TRACKS[id]
  setTrack('picnic')
  course()
  makeTrack(number, ways.map((w) => w.n))
  setTrack(id)
  if (race('hold') < race('drift') * LEAST.raced) continue
  if (course().ways.length < 2 || !sound(number * 7 + 1) || !sound(number * 13 + 5)) continue
  console.log(`  [${[number, ...ways.map((w) => w.n)]}], // forks ${share.toFixed(2)} drift ${gain.toFixed(2)} lap ${drift.toFixed(1)}${cut ? ' cut' : ''}${TRACKS[id].ramp ? ' ramp' : ''} ${TRACKS[id].setting}`)
}
