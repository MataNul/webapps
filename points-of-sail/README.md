# Points of Sail

Interactive points of sail visualiser. Live: https://matanul.github.io/webapps/points-of-sail/

A top view of a single-handed dinghy (hull, daggerboard, mast, boom and sail, mainsheet, rudder
and tiller, a dot for the sailor) sits on a subtle points of sail diagram, with the wind from
the top (north) shown by animated streaks.

- **Drag any part of the boat** to turn it about the middle (arrow keys turn it too; Shift for
  bigger steps). The readout shows the point of sail, the tack and the angle off the wind.
- **The sail re-trims gradually**: sheeted in close-hauled, eased out to square on a run, and
  flapping on the centreline in irons (the no-go zone).
- **The rudder follows the turn**: turning to starboard swings the blade to starboard and the
  tiller to port, then it centres again when the turn stops.
- **The sailor sits to windward**: hiked out upwind and on reaches, further inboard running.
- **Tacks and gybes**: turning the bow through the wind, the boom crosses gradually (a tack).
  Turning the stern through the wind, the boom stays out on its side while the boat sails a
  little by the lee (up to 8°), then slams across quickly with a "Gybe!" flash. The tack
  follows the boom: boom to starboard is port tack.

- **Flow / Wind** (bottom): *Wind* shows the true wind as streaks from the north. *Flow* is a
  wind tunnel round the sail: smoke streamlines in the **apparent wind** (the true wind plus the
  wind of the boat's own speed, from a rough dinghy polar), which is what the sail feels.
- **Sheet** slider (or ↑ ↓): pull the sail in or ease it out from the best trim (a steady 20° to
  the apparent wind). The readout shows the angle of attack and the flow:
  - **Attached flow** (laminar, 4–27°): streamlines bend smoothly round the sail; it lifts.
  - **Stalled** (over 27°, also running and on deep broad reaches): the flow breaks away and
    eddies spin off the luff and leech into a turbulent wake.
  - **Luffing** (under 4°, or in irons): the sail flaps and gives no drive.

How the flow is worked out (`src/flow.ts`): 2D potential flow, not full CFD. The sail is a chain
of 16 small vortices whose strengths are solved every frame so the air runs along the sail, not
through it; that bends the streamlines round it. A stalled sail sheds free vortices alternately
off its luff and leech (like a vortex street); they drift with the air, fade, and are drawn as
spinning swirls. Streamlines are traced through the result from a row of points upwind.

Vite + React + TypeScript + Tailwind, with the course designer's colours.

```
npm install
npm run dev      # local server
npm run build    # production build into dist/
```
