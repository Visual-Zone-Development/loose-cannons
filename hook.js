// The hook: aim with the right stick, hold fire to catch a post or a rival, let go to be slung on.
// A post swings the car round its bend at full speed; a rival pulls it along until it can be passed.
// It works on top of the race in race.js and never changes how the car drives when nothing is hooked.
import { side } from './course.js'
import { DT, LIMIT, N, START, TRACKS, clamp, dirAt, near, trackId, wrap } from './sim.js'

/** Every number of the hook worth tuning. Distances in world units (a car is 54 long), times in seconds. */
export const HOOK = {
  reach: 430, // how far the rope goes
  cone: 0.42, // how far off the aim a target may be
  throw: 0.09, // from the button to the catch
  again: 2.2, miss: 0.8, // the wait after a hook that held, and after one that caught nothing
  most: 1.5, // nobody hangs on for longer
  post: { reel: 210, spare: 26, align: 15, sling: [0.4, 0.85, 1.4], whip: 0.12 }, // sling: how far round, in radians, for each boost; whip: speed gained swinging
  car: { pull: 0.2, drag: 0.06, near: 100, least: 0.35 }, // speed for whoever pulls, lost by whoever is pulled; let go this close to be slung
  posts: { most: 6, bend: 340, turn: 0.95, apart: 95 } // only the sharper bends have one
}

let posts = null, postsOf = null
/** The posts of the current race track, each inside a sharp bend: { x, y, k, way, r }. r is how far it stands from the middle of the road. */
export function hookPosts() {
  if (postsOf === trackId) return posts
  postsOf = trackId
  posts = []
  if (!TRACKS[trackId].race) return posts
  const P = HOOK.posts, curve = Array.from({ length: N }, (_, i) => wrap(dirAt(i + 8) - dirAt(i - 8)) / (16 * 10.6)), ramp = TRACKS[trackId].ramp
  const bends = curve.map((c, k) => ({ k, c, turn: Math.abs(wrap(dirAt(k + 22) - dirAt(k - 22))) })).filter(({ c, turn }) => Math.abs(c) > 1 / P.bend && turn > P.turn).sort((a, b) => b.turn - a.turn)
  const away = (a, b) => Math.min((a - b + N) % N, (b - a + N) % N)
  for (const { k, c } of bends) {
    if (posts.length >= P.most) break
    if (posts.some((q) => away(q.k, k) < P.apart) || away(k, START) < 30 || (ramp && (k - ramp + N) % N < 45)) continue
    const way = Math.sign(c), r = clamp(1 / Math.abs(c), 150, LIMIT + 18), [x, y] = side(k, way * r)
    if (near(x, y)[1] > 118) posts.push({ x, y, k, way, r })
  }
  return posts
}

/** What car would catch if it threw now: { post } or { car }, or null. */
export function hookTarget(w, car) {
  const s = car.s, aiming = s.aiming
  let best = null, least = Infinity
  const look = (what, x, y, a, cone, more = 0) => {
    const d = Math.hypot(x - s.x, y - s.y), off = Math.abs(wrap(Math.atan2(y - s.y, x - s.x) - a))
    if (d > HOOK.reach || off > cone) return
    const score = off * 420 + d + more
    if (score < least) {
      least = score
      best = what
    }
  }
  // Without aiming it goes for the bend ahead, or else for whoever is in front.
  for (const post of w.posts) {
    const ahead = (post.k - s.k + N) % N
    if (aiming) look({ post }, post.x, post.y, s.aim, HOOK.cone)
    else if (ahead < 42 || ahead > N - 10) look({ post }, post.x, post.y, s.h, 1.75, -2000)
  }
  for (const c of w.cars) if (c !== car && !(c.air > 0)) look({ car: c }, c.s.x, c.s.y, aiming ? s.aim : s.h, aiming ? HOOK.cone : 0.3, 40)
  return best
}

function letGo(w, car, boost) {
  const h = car.hook
  car.hook = null
  car.hookWait = HOOK.again
  if (boost) {
    // The same boost a drift gives, so it chains with drifts.
    car.s.boost = Math.max(car.s.boost, [0.5, 0.95, 1.6][boost - 1])
    car.s.boostN = boost
    car.s.ev.push(['boost', boost])
  }
  w.ev.push(['unhook', car, boost, h.post ? 'post' : 'car'])
}

/** One step of the rope, after the car has moved. fire: the button is held. */
export function moveHook(w, car, fire) {
  const s = car.s, fresh = fire && !car.hookHeld
  car.hookHeld = fire
  car.hookWait = Math.max(0, car.hookWait - DT)
  const h = car.hook
  if (!h) {
    if (!fresh || car.hookWait > 0 || car.air > 0 || car.time) return
    const target = hookTarget(w, car)
    if (!target) {
      car.hookWait = HOOK.miss
      w.ev.push(['nohook', car])
      return
    }
    car.hook = { ...target, age: 0, len: 0, swung: 0, taut: false }
    w.ev.push(['hook', car, target.car ?? null])
    return
  }
  h.age += DT
  if (h.age < HOOK.throw) return
  const q = h.post ?? h.car.s, dx = s.x - q.x, dy = s.y - q.y, d = Math.hypot(dx, dy) || 1
  if (h.car) {
    const C = HOOK.car, ready = h.age > C.least
    // Close enough: slung past. A car that boosts away tears the rope.
    if (ready && (d < C.near || !fire)) return letGo(w, car, d < C.near + 60 ? 2 : 1)
    if (!fire || d > HOOK.reach * 1.25 || h.car.air > 0 || h.car.s.boost > 0.3 || h.age > HOOK.most) letGo(w, car, 0)
    return
  }
  const P = HOOK.post, nx = dx / d, ny = dy / d
  if (!fire || h.age > HOOK.most || car.air > 0) return letGo(w, car, P.sling.filter((a) => h.swung >= a).length)
  h.len = h.len ? Math.max(q.r - P.spare, Math.min(d, h.len - (h.taut ? P.reel * DT : 0))) : d
  const out = s.vx * nx + s.vy * ny
  if (d < h.len - 0.5 || (out <= 0 && !h.taut)) return
  h.taut = true
  // Held at the rope's length, all its speed goes round the post.
  const v = Math.hypot(s.vx, s.vy), round = Math.sign(-s.vx * ny + s.vy * nx) || 1, tx = -ny * round, ty = nx * round, slack = Math.max(0, d - h.len)
  s.x -= nx * Math.min(slack, 240 * DT + Math.max(0, out) * DT)
  s.y -= ny * Math.min(slack, 240 * DT + Math.max(0, out) * DT)
  const inward = Math.min(0, out)
  s.vx = tx * Math.sqrt(Math.max(0, v * v - inward * inward)) + nx * inward
  s.vy = ty * Math.sqrt(Math.max(0, v * v - inward * inward)) + ny * inward
  s.h = wrap(s.h + wrap(Math.atan2(s.vy, s.vx) - s.h) * (1 - Math.exp(-P.align * DT)))
  h.swung += (v / d) * DT
}

/** How the rope changes what a car can do this step: [drift allowed, share of top speed gained or lost]. */
export function hookPull(w, car) {
  const held = car.hook && car.hook.age >= HOOK.throw
  let more = !held ? 0 : car.hook.car ? HOOK.car.pull : car.hook.taut ? HOOK.post.whip : 0
  if (w.cars.some((c) => c.hook?.car === car && c.hook.age >= HOOK.throw)) more -= HOOK.car.drag
  return [!(held && car.hook.post && car.hook.taut), more]
}

/** Whether a computer driver holds the button this step. eager: how often it bothers, 0 to 1. */
export function wantsHook(w, car, chance, eager) {
  const s = car.s, ai = car.ai, v = Math.hypot(s.vx, s.vy), h = car.hook
  if (h?.post) {
    // Off when it points the way the road goes on.
    const on = dirAt(s.k + 9), way = Math.atan2(s.vy, s.vx)
    return !(h.taut && h.swung > 0.3 && wrap(on - way) * h.post.way < 0.06)
  }
  if (h?.car) return true
  if (car.hookWait > 0 || car.air > 0 || v < 380) return false
  for (const post of w.posts) {
    const ahead = (post.k - s.k + N) % N
    if (ahead > 24) {
      if (ai.post === post) ai.post = null
      continue
    }
    if (ahead < 9) continue
    if (ai.post !== post) {
      ai.post = post
      ai.throws = chance() < eager
    }
    return ai.throws && ahead < 19
  }
  // Now and then at the car in front, on a stretch without a post.
  const target = chance() < 0.35 * eager * DT && hookTarget(w, car)
  return Boolean(target?.car) && Math.hypot(target.car.s.x - s.x, target.car.s.y - s.y) > 170
}
