// One clock per race. The first arrival starts the crossing for everybody,
// including cars still on the previous lap. No randomness or render timing.
import { DT, at, dirAt, clamp, trackId } from './sim.js'

export const CROSSINGS = {
  pinewood: { kind: 'train', k: 624, reach: 4, alert: 68 },
  timber: { kind: 'bridge', k: 142, reach: 12, alert: 64 },
  palm: { kind: 'tide', k: 507, reach: 17, alert: 54 }
}

export function newCrossing() {
  const spec = CROSSINGS[trackId]
  return spec && { ...spec, lap: -1, age: 0 }
}

export function advanceCrossing(w) {
  const q = w.race.crossing
  if (!q || w.race.count > 0) return
  q.age += DT
  for (const { s, time } of w.cars) {
    if (time || s.on || !(s.laps > q.lap) || !(s.k >= q.k - q.alert && s.k <= q.k + q.reach)) continue
    q.lap = s.laps
    q.age = 0
  }
}

// The engine and two cars are 192 units from end to end.
export const trainOffset = q => (q.lap % 2 ? -1 : 1) * (q.age * 430 - 525)
export const trainMoving = q => q.lap >= 0 && Math.abs(trainOffset(q)) < 475
export function tideEdge(q, k = q.k) {
  const middle = [84, -12, -62][clamp(q.lap, 0, 2)] + 24 * Math.sin(q.age * 3)
  // A curved shoreline narrows to the verge at either end of the bend.
  return middle + (160 - middle) * ((k - q.k) / q.reach) ** 4
}
export function plankFall(q, row) {
  // The centre fails first. The approaches hold until the last lap.
  const failsOn = row >= 3 && row < 9 ? 1 : 2
  if (q.lap !== failsOn) return q.lap > failsOn ? 1 : 0
  return clamp((q.age - .25 - row * .04) * 4, 0, 1)
}
export const plankRow = (q, k) => clamp(Math.floor((k - q.k + q.reach) / 2), 0, q.reach - 1)

function local(s, k) {
  const [x, y] = at(k), h = dirAt(k), a = s.x - x, b = s.y - y
  return [a * Math.cos(h) + b * Math.sin(h), b * Math.cos(h) - a * Math.sin(h)]
}

export function incident(q, s) {
  if (!q || s.on || !(Math.abs(s.k - q.k) <= q.reach)) return false
  if (q.kind === 'train') {
    const [along, across] = local(s, q.k)
    return trainMoving(q) && Math.abs(along) < 40 && Math.abs(across - trainOffset(q)) < 110
  }
  const off = local(s, s.k)[1]
  if (q.kind === 'tide') return off > tideEdge(q, s.k)
  return Math.abs(off) < 53 && plankFall(q, plankRow(q, s.k)) > .45
}

export function crossingHandling(w, car, C) {
  const q = w.race.crossing, s = car.s
  if (!q || car.time || car.air > 0 || car.held > 0 || !incident(q, s)) {
    car.inCrossing = false
    return C
  }
  const water = q.kind === 'tide'
  if (!car.inCrossing) {
    car.inCrossing = true
    if (water) w.ev.push(['splash', car])
    else {
      w.ev.push(['crunch', car, Math.hypot(s.vx, s.vy)])
      s.boost = 0
      s.charge = 0
      s.vx *= .48
      s.vy *= .48
    }
  }
  // A shallow ford beneath the broken deck. Cars can always drive back out.
  const drag = Math.exp(-DT * (water ? 1.4 : 2.4))
  s.vx *= drag
  s.vy *= drag
  return { ...C, top: C.top * (water ? .74 : .5), grip: C.grip * (water ? .73 : 1) }
}

export function crossingLane(q, k, lane, speed) {
  if (!q || q.k - k > q.alert || k > q.k + q.reach) return lane
  if (q.kind === 'tide') return Math.min(lane, tideEdge(q) - 36)
  if (q.kind === 'bridge' && q.lap >= 1) return 110
  if (q.kind === 'train' && trainMoving(q)) {
    const arrival = q.age + Math.max(0, q.k - k) * 10.6 / Math.max(200, speed)
    const centre = arrival * 430 - 525
    if (Math.abs(centre) < 210) return (q.lap % 2 ? -1 : 1) * (centre < 0 ? 112 : -112)
  }
  return lane
}

export function crossingHint(q, s) {
  if (!q || s.on || !(s.k >= q.k - q.alert && s.k <= q.k + q.reach)) return ''
  if (q.kind === 'tide') return q.lap > 0 ? 'High tide • Stay left' : 'Low tide • Watch the surf'
  if (q.kind === 'bridge') return q.lap > 0 ? 'Bridge out • Take either side' : 'Bridge • Fast centre'
  return trainMoving(q) ? (q.lap % 2 ? 'Train from right' : 'Train from left') : 'Crossing clear'
}
