# Loose Cannons

A top-down combat racer for Steam Deck through PushPlay. Start with **Boss Challenge** to race up to three rivals through two boss fights, race up to three opponents in **Cup Series** or **Single Race**, or fight for the crown in **Crown Battle**. **Online** supports races, cups, battles and Boss Challenge. See [DESIGN.md](DESIGN.md) for the rules.

In armed races you start with Twin and one extra weapon. You unlock another as you start laps two and three. Every driver gets the same order, chosen once per race. Use **Q/E** or **X** on controller to switch. Scatter rewards close passes, Harpoon hits hard down long straights and Vulcan fires in quick bursts. All four share a clip and firing cooldown. Crown Battle keeps Twin only.

## Boss Challenge

Choose **Boss Challenge** and pick **Icebreaker** at Pinewood Pass or **King Claw** at Palm Bay. The weapon draw holds all three guns on screen for 3.5 seconds. Full runs then start with three lights. Begin accelerating just before GO and hold through the start for a boost. The clock stays frozen through the countdown. Practice retries skip the lights. Your time locks as you cross the finish and your car coasts past the line. Pause and choose **Practice or full run** on either course to jump straight into a fight. Switch weapons with **Q/E** or the top face button (**Y** on Xbox). Use **R** or release **Select** to retry with the same loadout.

### Rivals

Up to three computer rivals run the same course at the same time. On the road they are see-through cars you can't touch; small cards on the right always show how far each one is, and a strip over your car says when one of them beats a fight or finishes. Set **Rivals** and **Difficulty** on the boss's screen. Practice has none.

To play it with friends, open **Online → With friends**, host a room and set **Game** to **Boss Challenge**. A cup in a room can also end with a boss: set **Boss finale**, which starts on **None**.

### Pinewood Pass

Weave between the red and blue flags to earn 1.5 seconds of rapid fire per pair. You can score without shooting. On the final leg, each pair takes 1.5 seconds off your time.

At each lake, follow the grippier bend or shoot through the ice blocks marked with red crosses. Both lines rejoin at the same flags. A popup above your car shows each reward. Collect all five pairs in a section for a perfect section. Driving through a gap you opened takes one second off your time, once per lake. Ramming the blocks slows you down and costs you the bonus.

- In Wolf Hollow, take down the white Alpha to open the exit. You can leave its two guards alive. Cut across the figure-eight tracks to intercept the Alpha. Inside its ring, shots do double damage. Leave a little space. Touching the Alpha costs 12 health and knocks you back, with one second between bites. It cannot bite while stunned. Fire during the howl to stun it and cancel the volley, or shoot the incoming shards.

- Dodge the red lanes or fire into a wolf as it crouches to interrupt its lunge. Scatter deals double damage to wolves.
- Line up the centre of a crystal pillar between your car and Icebreaker. Yellow signals a feint. Wait for the red lane to lock, then dodge. A glancing blow shatters the pillar. A direct hit also exposes the gold throat for 2.2 seconds. Throat shots deal 1.75× damage, or 2.25× with Harpoon.
- The red circle shows where Icebreaker will surface. The warning shortens from 1.25 to 0.85 seconds, and the last phase has two consecutive dives. Break the moving fin to cancel the attack and stun Icebreaker for 2.9 seconds. Vulcan deals double damage to the fin.
- Shoot gaps in the spinning ice shield before the shards fly out. Flak can clear a cluster in one hit. Each new phase calls a wolf. Stay inside the orange lines as the lake breaks apart. Defeating Icebreaker clears its escorts.

For direct practice use `?course=pinewood&challenge=swarm` or `?course=pinewood&challenge=boss`. Use `run` or `menu` for the full sprint or practice menu.

### Palm Bay

**King Claw’s Revenge** is a solo Palm Bay time trial. Race through Crab Cove, clear three waves, take the boardwalk jump and beat King Claw to open the finish straight. The minimap previews bends, reefs and orange boost strips.

Each fresh run deals one shared set of three guns. Everyone gets Twin Blaster, one crowd weapon and one boss weapon. All four pairings appear in shuffled order before repeating. The run counter persists between sessions and includes practice. Choose **New run • Redraw** from pause or results for a new pair. **Retry same weapons** (R or Select) skips the reveal and keeps your guns. Switch with Q/E, the controller’s top face button or **Weapon** in the pause menu. Switching preserves the current cooldown.

- Twin Blaster fires accurate pairs at long range.
- Scatter deals double damage to smaller crabs. Get close to land all five shots.
- Flak clears nearby projectiles when a round hits an enemy or incoming shot.
- Harpoon pierces incoming shots and adds 50% damage to King Claw’s gold rear target.
- Vulcan deals 60% extra damage to the claws. Use it to stop a pound or escape a grab.

Shoot a bullseye and drive between its flags to boost. Each of the five gates per leg banks 1.5 seconds of 35% faster fire for the next fight. Final-leg gates deduct 1.5 seconds each from the total time. Practice starts without bonuses.

King Claw calls in two charging crabs, then a ranged crab. Damaging the boss and breaking claws bring them in sooner. Each stays down once killed for that attempt. Beating King Claw immediately clears the arena.

King Claw opens with a grab. Dodge across the red lane or hold fire to shoot free before he throws you. Stay outside the red sweep or drive behind him. Shoot the raised claw to interrupt a ground pound, or shoot through the expanding wave. His two-claw guard redirects frontal hits to the pincers.

Destroy the left claw to stop grabs or the right to stop sweeps. Either break disables his guard and opens the damaged side for 1.5× hits. Both claws gone starts his last stand with dives, charges and pearl attacks. All body hits now deal 2× damage and rear hits deal 3×. During a 3.4-second stun, the gold rear target always takes 4× damage. A wreck restarts the current wave or boss fight while the clock keeps running.

For direct Palm Bay playtesting, append `?challenge=menu`, `?challenge=run`, `?challenge=swarm` or `?challenge=boss` to the game URL. The challenge has its own timer and leaves race records alone.

In a race with guns, pull three seconds ahead to trigger **Most Wanted**. Watch for red lane warnings.
Shoot the attacker or its incoming rounds, or dodge out of the marked lane. Wreck a hunter for a short boost.
The pursuit rules live in `pursuit.js` and the models and effects in `pursuitview.js`.

- `sim.js`: the handling numbers, the track underfoot and the physics step. `combat.js`: puts a race or a battle together and steps it.
  `bossrun.js`: runs side by side, what is told of them, and ghosts. `bossbot.js`: the computer's driver in Boss Challenge. `race.js`: a race's rules and the rivals. `ways.js`: forks in the road. `tracks.js`: the set maps, the cups and the list of good tracks. `guns.js`: lap weapons, health and the shortcut's gate. `maker.js`: new tracks for the cup. `storm.js`: the storms' rules, and day and night. `single.js`: races of the player's own. `battle.js`, `arenas.js` and `arenascene.js`: Keep the crown, the arenas and what stands in them. `hills.js`: the height of the land. `course.js`: the shortcut and its gates. `server-rules.js`: races with other people, for whoever decides; `online.js`: such a race on a player's copy; `wire.js`: what goes over the line; `meet.js`: being in a room; `line.js`: open rooms and private ones; `rooms.js`: the screens up to the race (`net.js` is PushPlay's). `scene.js`, `models.js`, `landmarks.js` (the set maps' landmarks and roadside things), `land.js` (draws hills and weather), `view.js`: the 3D
  drawing.
  `controls.js`: controller, keyboard and mouse. `game.js`: the screens. `menus.js`: how the menus look, with their pictures in `pictures/` (`test/take-pictures.cjs` takes them again).
  `body.js`: every car's health, and what it shrugs off. `events.js`: the Chaos cup's disasters, drawn by `eventview.js`. `gunmarks.js`: the ring of shots round the car, its health bar and the badges over it. `sound.js`: every sound, from recordings in `sounds/` and notes made in code. `music.js`: which tune plays when, from `music/`.
- `node --test test/*.test.mjs` checks (without the file names it also takes every picture again) that the handling hasn't changed by accident, and the rules of races and battles.
- Every push to `main` is built and published for PushPlay by the PushPlay workflow.
