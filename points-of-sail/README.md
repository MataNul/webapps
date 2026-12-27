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

- **Flow / CFD** (bottom): *Flow* is a wind tunnel round the sail: the exact flow in the wind
  the sail feels, as Windy particles or Lines. *CFD* is the live lattice Boltzmann simulation.
  (The plain *Wind* view, true-wind streaks, was removed.)
- **Apparent** slider (×0–×2, default ×0): how much of the boat's own speed (from a rough dinghy
  speed curve) is added to the wind. ×0 is the true wind from the north alone; ×1 is the real
  apparent wind, which swings forward as the boat speeds up (59° off the bow on a beam reach);
  ×2 exaggerates it. The streamlines, the CFD tunnel, the free-swinging boom and Best trim all
  follow it, and the readout shows the apparent wind angle when it is above ×0.
- **Sheet** slider (or ↑ ↓): the mainsheet, 0–100%. The wind blows the boom out until the sail
  lines up with it (the neutral, luffing position, at the angle off the wind); the sheet only
  stops it going further: at 50% the boom goes out at most 50% (about 47°). Turn towards the
  wind and the sheet goes slack: the boom swings in by itself and the sail luffs ("slack" shows
  next to the boom angle). 100% lets the boom out to 95°, a little past square, if the wind
  takes it there. **Best** (on by default) sets the sheet for a steady 20° angle of attack as
  you turn. The readout shows the angle of attack and the flow:
  - **Attached flow** (laminar, 4–27°): streamlines bend smoothly round the sail; it lifts.
  - **Stalled** (over 27°): the flow breaks away into a shaded wind shadow behind the sail, and
    eddies spin off the luff and leech into it as a turbulent wake. Downwind (more than 135° off the wind) the flow is drawn still instead: the
    streamlines go round the sail and the dead air behind it is a shaded wake.
  - **Luffing** (under 4°, or in irons): the sail flaps and gives no drive.

- **CFD** (experimental, shown when the browser supports WebGL2 float render targets): a live
  fluid simulation instead of the model below. See *Live CFD*.

**Lines** (Flow view): three ways to draw the air, to compare:
- **Exact** (default): the exact potential flow round the sail as a circular arc, by conformal
  mapping (Joukowski), with the Kutta condition at the leech (`src/exactFlow.ts`). Streamlines
  are contours of the stream function: smooth, steady, never crossing the sail, and closer
  together where the air is faster. Shed eddies are added as vortices with their images.
- **Particles**: short smoke trails carried by that same exact flow.
- **Traced**: the first version below (vortex chain, lines traced step by step).

Streamlines are plain smoke lines. They update every frame while the boat turns or the sail
re-trims, and otherwise only about 8 times a second while eddies are about; the air sees a
steady sail (flat while luffing), so the lines don't shake with the flapping.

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

## Live CFD (experimental)

`src/cfd/`: a lattice Boltzmann (D2Q9, BGK) wind tunnel on the GPU (WebGL2). The tunnel is a
grid of about 447 × 333 cells (1.5 screen units a cell, with proportionally more steps a frame) lined up with the wind and drawn turned to match it,
under the sail. Air enters at the upwind edge; the sail is a solid wall the air bounces off
(bounce-back); smoke stripes released upwind are carried along by the simulated air. Swirl
(vorticity) is tinted red one way and blue-grey the other. To make it more accurate the base
viscosity is low (a Reynolds number of about 3700 over the sail, against about 370 before), kept
stable by a Smagorinsky subgrid model (the relaxation time grows locally where the flow shears
hard), and the outflow edge is open (zero gradient) instead of being held at the free stream. Nothing about stalling is scripted:
separation, the wake and shed eddies come out of the simulation.

Caveats: the simulated air is at a small-model scale (Reynolds number a few hundred, against
about a million for a real sail), so the flow stalls earlier and the eddies are bigger and
more regular than on a real sail; smoke smears downstream. It runs on the GPU (battery on
phones), and the toggle hides itself where WebGL2 float rendering is not available.

## Boat speed and apparent wind

The readout estimates the boat's speed (in knots, for 12 knots of wind) from the sail itself.
Each frame the sail's angle of attack gives lift and drag coefficients (lift rising to about
1.4 at 22°, then stalling towards flat-plate drag). Lift acts across the apparent wind and drag
along it, both scaled by the apparent wind speed squared; the part of that force along the
heading is the drive. The boat speeds up or slows (over about two seconds) towards the speed
that drive can hold against the water, speed ∝ √drive, scaled so a well-trimmed beam reach makes
about 0.6 of the wind speed. So over-sheeting (stall) or easing out (luffing) visibly slows it.

The **Apparent** slider says how much of that speed the sail feels as wind: ×0 is the true wind
alone, ×1 the real apparent wind (the wind swings forward and the boom sheets in as the boat
speeds up), ×2 exaggerates it.

## Windy flow, Push out

- **Lines → Windy** (default): wind-map style particles drift with the exact flow and leave
  fading trails, darker where the air is faster. Behind a stalled sail the air slows and churns
  in a turbulent wind shadow (curl-noise swirls), and a sail across the wind carries little
  circulation, so the air no longer races round the mast. **Lines** shows the exact streamlines.
- **Push out**: holds the boom out at the sheet setting by hand, even where the wind would swing
  it in (the sail can be backed).
- The points of sail diagram is drawn above the flow, lighter, with haloed names.


## Telltales

A pair of telltales sits on the sail about a third of the way back from the mast, one each side,
coloured like navigation lights: **red on the port side, green on starboard**
(`src/components/Telltales.tsx`, `src/telltale.ts`).

Each telltale is traced along the air flowing past it: in the Flow view the exact flow (with its
churning wind shadow), the same flow the Windy particles follow; in CFD the simulated air read back
from the GPU round the telltales (`LbmTunnel.readVelocity`), averaged over about a quarter second
so the yarn doesn't jitter. Where the air is slow and churning the yarn wanders.
Both yarns are always the same length. So:

- **Well trimmed**: both fly straight aft along the sail.
- **Over-sheeted**: the leeward one drops and wanders in the stalled air; sheeted right in on a
  reach (sail across the wind) the windward one even blows forward toward the mast, where the air
  piling up on the sail spills round the luff.
- **Under-sheeted or pinching**: the windward one lifts.

Where no flow is known (CFD not started yet) they fall back to rules from the angle of attack. The readout says
what they are telling you.

## Backed sail and helm

- **Backed**: when the wind gets on the wrong side of the sail (from the luff), for example
  pushing the boom out past the wind with **Push out**, the sail backfills: its belly pops
  through to the other side, the flow state reads Backed with a negative angle of attack, and
  the force drives the boat slowly astern.
- **Helm** (toggle): the sail's turning moment on the boat. The sail force is drawn as an arrow
  from its centre of effort (about 40% back along the sail), with a dashed lever to the
  daggerboard (the centre of lateral resistance). The curved arrow round the boat shows the yaw
  moment, force × lever: red **weather helm** (the bow is pushed into the wind), blue **lee
  helm** (pushed away), sized by its strength. Backing the main gives strong lee helm, which is
  how pushing the boom out turns the bow away. Heel, crew weight and hull shape, which add to
  a real boat's helm, are left out.

## Luffing, by the lee and gybing

- Heading up past close-hauled into the no-go zone (from 40° to 32° off the wind), or easing the
  sheet until the wind meets the sail edge-on, the sail starts to luff gradually: the luff
  flutters, then the whole sail flaps, and its lift fades. The flapping is drawn as waves running
  through the cloth from luff to leech (`sailCurve` in `src/sail.ts`), strongest mid-sail; the
  telltales sit on that same curve, so they ride the waves. Sheeted hard in, the boom stays put.
- The boat carries its way: it slows a little more gently (about 2.5 s) than it speeds up (1.2 s), so it carries
  through a tack.
- The sail always fills to the side the boom belongs to, even with the boom on the centreline.
- A backed sail fills whatever the heading, even in the no-go zone: pushing the boom out in irons
  gives lee helm (bow pushed away from the wind) and a little sternway, the way you get out of irons.
- Sailing by the lee is allowed up to 20° before the boom gybes by itself.
- **Gybe** (button or G): swings the boom across, within 20° of a dead run or any time by the lee.
- The Apparent slider starts at ×0.4.

## Steering

- The sail's turning moment now turns the boat when the rudder can't hold it. The sailor holds
  the course with the rudder, whose turning power grows with the boat speed squared, so at
  speed the course holds (the tiller shows the helm being held, exaggerated); slow, in irons,
  the sail wins: pushing the main out swings the bow out of the wind.
- Tiller and tiller extension: the tiller turns with the rudder; the extension swings on its
  universal joint and points at the sailor's hand, just in front of the body (fixed length).
- With Push out and the sail backed, the sailor pushes the tiller toward the boom as well
  ("push-push") straight away; once the boat gathers sternway the rudder helps swing the bow
  away from the wind.
- Turn the boat by dragging the boat, the heading line, or anywhere ahead of the bow.
- Going astern is made obvious: three small chevrons behind the rudder ease a little way aft and
  fade, over and over (stronger the quicker it reverses; the pace changes smoothly), and the readout says
  "astern (going backwards)".
- The points of sail diagram is a clean ring with no fills: a hairline circle, ticks where one
  point of sail meets the next, rough angles off the wind (≈45°, ≈90°, ≈160°), the no-go zone as a red arc, "Starboard tack"
  (green) and "Port tack" (red) in the top corners, the current point
  of sail as a bold arc on the boat's side, and the names just inside,
  and the Windy particles are fewer and fainter.
- **Debug** (button): try out visual styles. Astern: Slide (default), Pulse or Static chevrons.


## Dark mode

**☾ Dark / ☀ Light** in the header switches the theme (remembered; it starts from the system
setting). Drawing colours are CSS variables (`src/theme.ts`, `src/index.css`), so SVG, canvas
particles and the CFD smoke all follow; in dark mode Tailwind's white and neutral scale are turned
round, so panels, text and borders follow without separate dark classes.
- Going astern (chevrons, push-push tiller, the "astern" readout) only happens with **Push out**:
  without it a boat in irons just stops. Sitting in the no-go zone for a few seconds brings up a
  hint, with a button that pushes the boom out (easing the sheet to at least 60%).
- Sailing normally, the hull and daggerboard damp the sail's turning moment (to 30%), and the
  rudder keeps a little steerage even from rest, so sheeting in from a standstill only luffs the
  boat up a degree or two without a hard rudder. Backing the main (Push out) keeps the full effect.
- In the CFD view the smoke is drawn over the hull but under the rig, and only strong swirl is
  tinted, so the thin shear of attached flow no longer reads as eddies. The sail in the tunnel is a
  little shallower than the drawn one, so it stays attached at the right trim.
- The hull is drawn with a lighter outline, so the boom and sail stand out.
- The scroll wheel (or a two-finger trackpad scroll) over the water works the mainsheet: down sheets
  in, up eases out, 1% for every 25 px of scroll.
- Gathering way forward, the same chevrons as going astern show ahead of the bow, stronger the
  harder the boat accelerates.
- The no-go zone is just its red arc now (its fill looked too much like the wind shadow).
- Tiller, extension and rudder are drawn half as thick.
- The CFD tunnel has a sponge layer at its outflow and side edges, and well away from the sail
  (beyond about 110 cells) the air is gently eased back to the free stream, so after a stall the
  old eddies clear instead of lingering.
- The sail is deepest 38% back from the mast, with a rounder entry at the luff and a flatter,
  straighter exit to the leech (`camber` in `sail.ts`), and forgives a little more trim: lift holds
  to 26° of attack and the flow stays attached to 30°. The drawn sail, the exact flow (and so the
  Windy particles and the telltales) and the CFD tunnel all use this shape.
- The luffing waves are gentler: smaller (3.5 units) and slower. The Windy particles drift 30%
  slower than the air speed the flow is drawn at.
- Oversheeting in the Flow view now behaves like a real sail: above 18° of attack the circulation
  falls short of the ideal (Kutta) value (down to 60% at 30°), so the stagnation point stays near
  the luff and the windward telltale keeps streaming aft; from 22° the flow separates at the leech
  first and the churning creeps forward (`WakeShape.from`), reaching right up to the sail's lee
  side, so it's the leeward telltale that wanders first and then hangs once the sail stalls.
- The windward telltale ignores the eddies the stalled sail sheds into its lee (in the simple
  vortex model they reached round the sail and blew it forward; a real sail is a wall between
  them), and slow air on the windward face no longer makes it wander: that's steady high
  pressure, not turbulence. Past the stall the circulation keeps falling with the angle of attack.
  Right against the lee side the separated air recirculates toward the luff, so the leeward
  telltale lifts and flicks forward unsteadily.
- A boom the sheet isn't holding weathervanes: as the boat turns under it, it keeps its place in
  the wind instead of being dragged round with the hull, so a sail let right out stays luffing
  through a turn (within a degree or two) rather than filling.
- Windy trails are about 3.5× longer (24 points, one kept every 3 frames, the head following the
  particle), and particles spawn from the R2 low-discrepancy sequence, so they cover the view
  evenly instead of clumping.
- **Chord** shows the sail's chord line (through the boom end and the mast, extended out beyond
  the boat both ways), the apparent wind arriving at the mast, and the angle between them: the
  angle of attack, the same number as the readout.
- **Forces** shows the forces on the boat: the sail's total force at its centre of effort (CE),
  split into drive (along the boat) and side force (across it); the water's force on the
  daggerboard at the centre of lateral resistance (CLR), which in balance cancels the sail's,
  split into board lift (square to the water flow) and drag (along it); and the rudder's force.
  The boat doesn't really slide sideways here, so its leeway is worked out from the side force
  and the speed (`leeway ≈ 2 × side / v²` degrees, at most 12°): the heading and the actual track
  are drawn ahead of the bow with the angle between them, and the water is shown meeting the
  board at that angle, which is what lets the board make lift.
- How thrust comes about (`forces.ts`, the readout's force sum with Forces on): the sail's force,
  the board's lift (square to the water, so it leans forward by the leeway) and the drag (back
  along the track, growing with speed²) are added tip to tail. The board cancels the sail's push
  across the track; what's left is along the track: the net thrust, which speeds the boat up until
  the drag has grown to match. Along the boat, sail drive + the lift's forward lean − drag = net.
  The speed model uses the same balance: it drives the boat with the sail's force along its track.
- With Forces on, **thrust** (the sail's force along the boat's track) is always drawn ahead of
  the bow in green, against the **drag** behind the stern: equal at a steady speed, thrust bigger
  while the boat speeds up. The readout gives both numbers under the force sum.
- The board and hull's total force (board lift + drag) is labelled **resistance force**, to keep it
  apart from the **water flow** (the dashed lines at the leeway angle).
- Backing the main is slowed down so it can be watched: sternway builds over about 4 s, and a
  backed main turns the boat at 30% of the rate it used to. From in irons the bow takes about
  9 s to swing out to 55° off the wind, reaching about 1 kn astern.
- The readout gives the **max speed** for the heading: the speed the boat would settle at with
  perfect trim (`potential.ts`: the same sail coefficients, apparent wind and speed model,
  searched over the angle of attack and iterated until speed and apparent wind agree).
- **Polar** shows the polar diagram: that best speed at every angle off the true wind, both tacks,
  wind from the top, rings every 2 kn. Dashed green tangents mark the best VMG (speed made good
  straight up or down wind, speed × cos angle) upwind and downwind, and the red dot is the boat
  now, with its own VMG. It follows the Apparent slider.
- The hull is a single-handed dinghy plan: a fine, nearly straight-sided bow, the widest point a
  little aft of halfway, and a wide transom with chamfered corners; the cockpit a long well aft
  of the mast.
- The diagram labels its halves **UPWIND** (top, sailing toward the wind) and **DOWNWIND**
  (bottom, away from it).
- Resistance includes **induced drag**: resisting the side force costs drag (the board's lift,
  heel), `0.25 × side force²`, on top of the hull's speed² drag. Close-hauled, where the side force
  is big, the boat is now slowest (about 4.6 kn at 45° in 12 kn of wind), fastest on a beam to
  broad reach (about 7.2 kn) and a little slower dead downwind (5.8 kn), like a real dinghy's
  polar; the best upwind VMG is now well below the downwind one. (Planing isn't modelled, so the
  peak sits nearer a beam reach than a real planing dinghy's.)
- **Planing**: above 0.45 of the wind speed (about 5.4 kn in 12 kn of wind) the hull lifts onto
  its bow wave and its drag only grows gently (`hullDrag` / `speedFromDrive` in `sailing.ts`), so
  a little more drive buys a lot more speed; a "planing" badge shows in the readout. Reaching the
  boat now planes at about 8–8.6 kn, while close-hauled it stays in the water at about 4.6 kn and
  dead downwind about 6 kn.
- **Phone-first layout**, portrait and landscape. A small chip at the top left gives just the flow
  (Neutral (luffing) / Laminar / Detached / Backed) and the tack. Always on screen: the **Sheet**
  slider and **Best trim**. Everything else (Flow/CFD, Lines/Windy, Helm, Chord, Forces, Polar,
  Push out, Gybe, Apparent, the details readout, Debug) is under **☰ More**. In portrait the
  controls run along the bottom and More opens above them; in landscape they sit in a column
  on the right and More opens down it; a phone on its side hides the header (Dark and All apps
  move into More).
- The Flow view now starts in **Lines**.
- The Flow view's air shows only round the boat: it fades out (radius 150 → 215) before the
  ring's labels, so they stay clear.
- Apparent wind defaults to ×0.6, and **True wind only** (Wind section) switches the apparent
  wind off without losing the slider's setting.
- The diagram: the dashed line from the boat to the ring is gone (the dot stays); the no-go zone is
  now the **No-sail zone**; the tack names are only in the readout.
- On a computer or tablet (at least 768 px wide and 501 px tall) every option stays open in the
  right-hand panel, grouped into View, Overlays, Boat, Wind and Readout. **Detailed readout**
  (on there by default, off on phones) adds the point of sail, speed, trim, angle of attack and
  telltale advice to the box at the top left; off, they are in the panel.
- A run sheds eddies like any stalled sail (the sail square across the wind is a flat plate
  across the flow, shedding off both edges in turn), the same as over-sheeting on a reach; it used
  to show only still dead air.
- A phone on its side gets the **sheet as a tall vertical slider** down the right edge, for the
  right thumb, while the left thumb turns the boat: out at the top, in at the bottom (pull down to
  sheet in), with Best and More under it; More opens beside it.
- The flow chip has an icon: a grey **~** luffing, a green **✓** laminar, a red **✕** detached
  (stalled), a red **↺** backed; and on phones it is larger (base text, 24 px icon).
- CFD is back on its **coarser grid** (2.2 px cells, 4–18 steps a frame, as in its first
  versions), which behaved better; the later improvements stay (LES, sponge and far-field pull,
  now set in pixels so they don't depend on the grid, and the CFD telltales).
- The visualiser switch (Flow/CFD, Lines/Windy) is always on screen: above the sheet in portrait,
  at the top of the options in landscape and on a computer.
- **Full screen** button (header; top right of the scene on a phone on its side) where the browser
  allows it (not iPhone Safari), and a web manifest so that, added to the home screen, the app
  opens full screen.
- The **WIND** arrow now sits inside the ring, under the No-sail zone's name, and the view is
  trimmed to the ring and its labels: the diagram is about 12% bigger.
- A phone on its side keeps the options **always open** in a column beside the vertical sheet
  slider (no More button), and the flow chip goes to two lines to stay clear of the ring.
  Portrait keeps the fewest controls on screen, with the rest under More.
- The flow chip has a fifth state, **Partially detached** (orange **!**): still attached but past
  24° of attack, so the flow is starting to break away at the leech (the trailing-edge separation
  the Flow view draws from 22°), on its way to the full stall at 30°.
- **Wind direction**: drag the band round the outside of the ring ("drag to turn the wind") or
  press **[** / **]** (5° a press). The whole diagram, the wind arrow and the flow turn with the
  wind; the boat holds its course on screen, so its angle to the wind (its point of sail) changes,
  as it would in a wind shift. The physics still works in the wind's frame: the scene is drawn
  turned by the wind direction (`upright.ts` keeps the text the right way up, and the labels
  anchor by where they sit on screen). The No-sail zone's name now runs along its arc.
- **Compass**: a compass ring round the diagram, fixed north-up: N E S W, numbers every 30°, ticks
  every 10°, and a black marker at the boat's heading. The detailed readout gives the heading and
  the direction the wind comes from (compass bearings, 000–359).
- **Quick toggles** at the bottom left of the scene: **Air** (Lines, Windy, CFD, or Off) and
  **Show** (Physics, Helm, Chord). Off only stops drawing the air: the telltales still read it.
  Polar and the rest stay in the options panel. On a phone the force sum moves into the panel, so
  it doesn't cover the diagram.
- **Quick toggle icons**: each toggle has an icon (Lines, Windy, CFD, Off; Physics, Helm, Chord,
  Compass), with its name beside it in landscape and on big screens. On a phone in landscape
  they're icons only, in two columns. **Compass** turns the compass ring on and off.
- **Wind dial** at the top right, like the course designer's: the arrow flows downwind, with
  "Wind E 090°" under it. Drag round it (5° steps) or use the arrow keys on it to turn the wind.
  The polar sits under it.
- **Learning mode** (the graduation-cap quick toggle): hides the point-of-sail names, the angles,
  UPWIND/DOWNWIND, the tack, the flow-state chip, the readout and the "stuck in irons" tip. Only
  the point of sail the boat is on is named (the No-sail zone too, when it's in irons). The arcs,
  ticks, compass and wind arrow stay, so the student works the rest out from the boat.
- **CFD at matched flow conditions**: the tunnel's sail is ~55 cells long, a Reynolds number of a
  few thousand against about a million for a real sail, and measured on a CPU copy of the tunnel
  (`tools/lbm-check.c`) it was attached only to ~6°, separating by 10° and fully stalled by 15°,
  so in the app's "laminar" range (10–24°) it already showed a stalled wake. Near that edge it
  also flipped with sub-cell shifts of the sail (lift ±18%). A solid cambered wing section was
  worse at this scale (separated even at 0–5°), and doubling the resolution barely moved the
  stall. Now, as in a wind tunnel, the model runs at matched conditions: the tunnel's air is
  turned a little toward the sail (`cfd/match.ts`: real 24° → model 6.5°, 30° → 10°, 45° → 17°)
  so it shows the same state as the sailing model. The sail's wall is also placed along each grid
  link (interpolated, Bouzidi bounce-back), so it moves smoothly instead of a cell at a time.
  Where the wall lies along each link is worked out once a frame in the mask pass (stored in two
  small textures), not in the step: a bisection over the sail inside the step shader was too big
  for some drivers (Chrome on Windows) to compile, which froze the page and dropped CFD from the menu.
  (Since rolled back: the interpolated bounce-back still crashed CFD on at least one real GPU, so
  the tunnel is back on the plain bounce-back shaders that ran before; the matched angle stays.
  If CFD stops now, the reason shows under the quick toggles, including a GPU context reset.)

- **Heading marker**: the dot on the ring is now small and black, so it isn't mistaken for the red crew dot.
- **Windward telltale when under-sheeted**: on top of the air it reads, the windward yarn gets a nudge
  off the sail as the sheet eases (`windwardLift`: from about 14° of attack, fully lifting by 4°):
  it lifts toward the luff and twitches, more the further you ease. The flow models keep that
  face streaming right down to a luff, so without it the yarn barely moved.
- **Simpler compass**: just N E S W and the heading marker (no numbers or 10° ticks).
- **Telltales when luffing**: the windward yarn's nudge peaks around 7° of attack and fades to
  nothing as the sail luffs: lined up with the wind, the air runs along both faces again and both
  yarns stream. The luffing tip says so.
- **Tutorial** (`tutorial.ts`, `components/TutorialCard.tsx`): starts by itself on a first visit
  (remembered in localStorage), replay it from Help → ▶ Tutorial; Skip any time, Back a step.
  Each step says which controls work (the rest are locked and greyed), what to point at (a
  pulsing ring on the boat, the sheet, Best trim or the wind band and dial), an optional setup,
  and a check that ticks it off (held for a moment) before moving on by itself. The diagram's
  names stay hidden as in learning mode, so they appear as you reach them; the quick toggles and
  options are hidden until the end.
  - Part 1: welcome → steer a quarter turn → visit close-hauled, beam, broad and a run
    (checklist) → into irons → push out and steer away → on a beam reach with steering locked:
    ease to luffing → sheet in to laminar → over-sheet to a stall → Best trim → steer and trim
    together to close-hauled with laminar flow.
  - Part 2: a header (the wind swings 20° toward the bow; bear away) → a lift (30° back; head up
    to close-hauled) → turn the wind yourself 45° → challenge: the wind goes somewhere new; sail
    close-hauled on starboard tack with laminar flow → done (try Learning mode).
  - `?tut=N` in the URL starts at step N, for trying out a step.
  - Step 3 keeps the names of the points of sail already visited on the ring (both sides); the
    next step hides them again.
  - The challenge is now **sailing blind**: the wind arrow, wind dial and band, the diagram, the
    heading dot and the air are hidden; the wind goes to a random direction (so the boat sits at
    a random angle on screen), the boat is put on a random close reach (55–80° off) on starboard
    tack with the sheet set wrong. Using the sail, telltales and flow box, head up to
    close-hauled (32–43° off) and trim for laminar flow; everything comes back with the tick.
  - Debugging: `?debug` (or the Debug button) adds tools to the card: a step picker, restart
    step, live readings (point of sail, angle off, tack, wind, attack, flow state, sheet) and, on
    the blind challenge, a "peek" box that shows what's hidden.
- **Tighter close-hauled luff**: heading up into the no-go zone, the sail now starts to luff at
  36° off the wind (was 40°), counts as luffing from 33° (was 36°) and luffs fully by 30° (was
  32°), so close-hauled (35–40°) is a hard-sheeted, drawing sail. One shared ramp (`noGoLuff`)
  for the simulation and the potential speed / polar.
- **Challenge win check, more forgiving**: close-hauled steps accept a drawing sail (laminar or
  partially detached: hard in close-hauled is good trim), 33–44° off the wind; a flicker of
  under 0.4 s doesn't restart the hold, and a "Hold it…" bar on the card shows the goal has
  registered. The challenge needs 1 s (was 1.5 s).
- **Sheet fully in = boom at 8°**, not on the centreline (a dinghy's mainsheet is block to block
  there): fully in close-hauled now draws instead of stalling. The slider spreads over 8–95°.
- The challenge now starts on a random close reach on **port** tack (sheet set wrong, randomly
  too tight or too loose), so reaching close-hauled on starboard means tacking through the wind.
- **Sheet as an in-view control**: the mainsheet is a vertical slider floating in the bottom
  right of the view on every layout (out at the top, in at the bottom: pull down to sheet in),
  with its percentage and Best trim, instead of a setting in the side panel / bottom bar. On a
  phone the bottom bar now just opens the options; on its side the slider column is gone. In
  portrait the tutorial card leaves room for it.
- **Backed sail wind shadow**: pushed out with the wind on its wrong side, the sail now shows the
  red wind shadow of dead, turbulent air behind it (as a stalled sail does).
- **Push out on the sheet control**: the Push out toggle moved from the options' Boat section to
  the in-view sheet control, under Best (turning it on eases the sheet to at least 60%).
- Tutorial pacing: every "hold it" is twice as long (2–3 s; 1.6 s for out of irons) and after the
  ✓ the next step opens 2.1 s later (was 1.1 s).
- Tutorial step 10 (Steer and trim) starts with the sheet let right out, so the sail luffs, and
  Best trim locked (`noBest`): it has to be trimmed by hand.
- Finishing or skipping the tutorial turns the wind back to from the north, so the diagram sits
  upright again.
- **Auto-tack** (optional, options → Wind, off by default): when turning the wind heads the boat
  into the no-sail zone (under 35° off), it tacks by itself: a "Tack!" flash, the bow swings
  through the wind and settles close-hauled (38° off) on the other tack. Only for wind changes,
  not steering; grabbing the boat cancels it; off during the tutorial.
- Tutorial step 12 (lift) starts from a course that fits it: 45° off on the same tack, best trim,
  so the lift frees the boat and there's room to head up.
- **Lighter sheet control**: the in-view sheet card is now see-through (no border or shadow, a
  faint backing), narrower and shorter, with its own slider: a thin line, the hauled-in length a
  little darker, and a small thumb (tap or drag anywhere on it). Best and Push out are compact
  pills. In portrait it now sits mostly below the ring.
- **Apparent wind** (quick toggle in Show, off by default): a blue APPARENT arrow outside the
  ring where the wind the sail feels comes from (true wind plus the boat's own motion, at the
  Apparent setting), and a dashed blue ghost of the points of sail turned to it, just inside the
  ring: its no-sail zone, boundaries, and the point of sail the boat is on to the apparent wind.
  Hidden on the tutorial's blind challenge.
