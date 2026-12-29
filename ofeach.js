import { trackId } from './sim.js'

/**
 * Something worked out from a track, kept for the last few tracks asked for: a server runs races on several at once.
 * make() works it out for the track in hand.
 */
export function ofEach(make, most = 24) {
  const kept = new Map()
  return () => {
    if (!kept.has(trackId)) {
      if (kept.size >= most) kept.delete(kept.keys().next().value)
      kept.set(trackId, make())
    }
    return kept.get(trackId)
  }
}
