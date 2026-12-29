// One connection for the rest of the game, out of two of net.js's: one for rooms anyone may drop into, one for rooms among friends.
//
// PushPlay's servers hand out a room by its four letters, or, for a quick match, any open one that asks for as many players. There is no word for a private room.
// So a room among friends asks for one more than ever plays, and a quick match, which asks for four, never lands in it. Whoever comes fifth is turned away
// by their own copy (rooms.js).

/** make(max): a net.js connection asking for that many. seats: how many play. use(kind) chooses 'anyone' or 'friends', outside a room; everything else is net.js's own. */
export function createLine(make, seats) {
  // The kit's check looks at the one made last.
  const nets = { friends: make(seats + 1), anyone: make(seats) }
  let kind = 'anyone'
  const own = {
    get kind() { return kind },
    use(next) {
      if (next === kind) return
      nets[kind].disconnect()
      kind = next
    },
    on(type, f) {
      for (const [k, net] of Object.entries(nets)) net.on(type, (e) => k === kind && f(e))
    }
  }
  return new Proxy(own, { get: (_, k) => (k in own ? own[k] : nets[kind][k]), set: (_, k, v) => ((nets[kind][k] = v), true) })
}
