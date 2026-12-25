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

The wind streaks are their own component (`src/components/WindField.tsx`), ready to be
replaced by streamline flow (laminar, turbulent, neutral) later.

Vite + React + TypeScript + Tailwind, with the course designer's colours.

```
npm install
npm run dev      # local server
npm run build    # production build into dist/
```
