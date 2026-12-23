# Sailing Course Designer

Mobile-first web app for drawing sailing courses from above: place a start line,
drop marks, choose port or starboard rounding, and set the order the marks are sailed.

## Live app

**https://matanul.github.io/webapps/** — always the latest version; works on phones and can be added to the home screen.

## Try it offline without installing anything

Download [`standalone/sailing-course-designer.html`](standalone/sailing-course-designer.html)
(on GitHub: open the file, then the **Download raw file** button) and double-click it.
It opens in your browser and works offline. Your course is saved in that browser.

## How to use

- **Wind** (dial, top right): drag around it to point at where the wind comes from
  in 15° steps (default: from the top of the screen, blowing down it). The label gives the
  true compass direction: with the beach on, the top of the screen faces south. The committee boat lies head to wind,
  and new start lines are placed square to the wind.
- **Beats**: every leg too close to the wind to sail directly gets laylines (dark grey dots,
  45° either side of downwind from its mark) and an estimated tacking course (grey long dashes, with
  arrows): short central boards, then the last stretch up the layline on the tack that suits the
  rounding (starboard tack for a port rounding). After a mark it starts on the tack the boat
  reaches first while turning round that mark. The two buttons on the left edge show or hide
  the estimated beat and the laylines.
- **Build number** (bottom right corner): the deploy number and commit, to tell which version is
  running ("dev" for local builds). Tap it for the debug menu: **Cold boot** clears the cached
  app files and reloads the latest version (keeps your course); **Reset app data** also deletes
  the saved course and settings.
- **Fits the window** on PC: the page never scrolls; the buttons, text and side panel scale down
  with the window height so they fit.
- **No start or finish line**: with two or more marks the course is a closed loop: after the
  last mark it sails back to the first and round again, each mark rounded its own way (Auto
  picks the side from the marks either side, wrapping round). Beats, laylines and gybes include
  the leg back to the first mark.
- **Gates**: select a mark and tap the gate button (two dots) to make it a gate: two marks
  80 apart, square to the wind. The route sails in through the middle of the gate, then curves
  off to round one of the marks (never wider than any other mark is rounded). **Either** (the
  default) is the sailor's choice: one leg in to the middle, the rounding of each gate mark, then
  after a small gap a single leg on from between the two towards the next mark. **Left** or **Right** (as seen sailing in) fixes the gate mark.
  Drag a gate to move it; once it is selected, drag either of its marks to change its width and
  angle. Tap the gate button again to make it a single mark.
- **Legs: Curved / Straight / 45°** (side panel): with Straight, the start and finish crossings slide
  along their lines (keeping clear of the ends) to where the first leg can run square-on straight
  from the line to the first mark, and the last leg straight from the last mark over the finish.
  Where the line is not long enough for that, the crossing goes as close as it can, so the curve
  at the line is as small as possible. Curved (the default) crosses at the middle of the line.
  **45°** does that too, and runs every leg only horizontally, vertically or at 45° on screen,
  like a metro map: a leg that is not already at one of those angles becomes two straight pieces
  (the two angles either side of it) joined by one rounded bend. Mark roundings stay as they are,
  and gybes are worked out from the legs as drawn.
- **View**: beach and open water use the same scale and framing, so switching only swaps the
  sand for water. When a mark or line end is off screen, the view zooms out (never in) to fit the
  whole course; while you drag, the view holds still and refits when you let go.
- **Beach**: grey stippled ground, like the sand symbol on terrain maps, along the bottom of the screen (about 15% of it), as seen looking out
  to sea from Brighton beach, so the top of the screen faces south and the dial's N points
  down. Switch to **Open water** in the Order panel for a plain, north-up view.
  Simple outlines of the Palace Pier (left, east) and the West Pier ruin (right, west) sit at
  either side for orientation; they are decoration only, not to scale.
- **Safety pavilion**: the small building on the beach. Drag a line's committee boat onto the
  sand and that end becomes the pavilion, which then slides left and right along the beach as
  you drag; drag it back onto the water and it is the committee boat again. While a line ends
  at the pavilion, dragging the line swings it about the pavilion. The course crosses a pavilion line one
  rounding distance in from the pin (the same gap as at a mark), not at the middle of the line.
- **Start line** (on phones: checkered flag and committee boat button; minus badge to remove): places a start line. Drag the committee boat (right) or the pin (left)
  to angle it (any angle; snaps onto the grid when within 6° of horizontal or vertical), or drag the line itself to move it.
- **Finish**: by default the start line is also the finish line (labelled START / FINISH) and
  the course ends back there. In the Order panel, set Finish to **Separate** to get its own
  draggable finish line.
- **Double-tap** the water to drop a mark there (added at the end of the course). Double-tap
  **on a leg** to insert a mark into the course at that point, between the leg's two ends.
- **+ Mark** (on phones: inflatable tetrahedron mark button with a plus; a tick while on): while on, every tap on the water drops a new mark (named 1, 2, 3…).
  Tap **Done adding** to stop.
- **Double tap** a mark, or **tap and hold** it (about half a second, without dragging), to delete it; Undo brings it back.
- **Drag** any mark to move it. It snaps gently into line (level with, or straight above/below)
  another mark when within a few pixels, with a faint guide line while snapped. Tap a mark to set its rounding or delete it:
  **Auto** (default) follows the turn the course makes there, so the line never loops around
  the mark — the side it picked is shaded; **Port** / **Starboard** force a side.
- **One mark**: with a single mark and the start line also the finish, the course is sailed
  in laps round the pin end. The pin counts as a mark: the course comes down outside the line's
  end, rounds the pin and crosses the line heading back up: the lap is drawn as one clean
  loop, and the start crosses the line square-on near the pin and curves onto the leg up
  from the pin with the same radius as a mark rounding. The final lap finishes while
  rounding the pin. Tap the pin to select it and set its rounding (Auto / Port / Starboard).
- **Start side**: on other courses, tap the pin end to choose which way the start line is
  crossed: **Auto** crosses towards the first mark, so the start flows straight onto the first
  leg (on a beat that is the upwind crossing); a first mark lying almost along the line keeps the
  pin to port; **Port** / **Stbd** cross it
  keeping the pin on that side. The bar shows which side the pin ends up on.
- **Finish direction**: a combined start/finish line is finished in the same direction it was
  started. If the last mark lies beyond the line, the course goes round outside the pin end and
  crosses the line next to it. When the last leg heads upwind to the finish, the estimated beat is drawn
  up to the line too (without laylines: boats can finish anywhere along it). The turns onto the start and finish get a circled **G** too when they
  swing through dead downwind.
- **Clear** (bin icon, top right): removes the start/finish lines and all marks in one tap;
  wind, beach and pavilion stay as they are. Undo brings the course back.
- **Mark names** (Order panel): **By role** (default) names marks from the course shape and
  the wind: **Windward** (reached on a beat), **Spreader** (a short leg on from a windward mark),
  **Leeward** (the next leg is a beat, or the final, most downwind mark) and **Reach mark**
  (any other). Repeated roles are numbered (Windward 1, Windward 2). **Numbers** gives 1, 2, 3…
  A mark you rename keeps your name; clear the name to go back to automatic.
- **Gybes**: a circled **G** sits on the course line exactly where a rounding swings through
  dead downwind (a hard rule: even 1° past counts), and next to that mark in the Order list.
  A dead run (within 2° of downwind) can be sailed on either tack: boats keep the tack they
  bore away on at the previous mark, so the next mark is a gybe if its outgoing leg needs the
  other tack.
- **Boat on the course**: with a mouse, hover near the course to see a little single-hander on
  the course there, sail eased to leeward for the point of sail, with a label such as
  **Stbd tack · broad reach** (in irons, close-hauled, close reach, beam reach, broad reach, run).
  Reaches and runs use the legs as drawn; beats use the estimated zig-zag (even when hidden).
  On a phone or tablet (no hover), little boats sit along every reaching and running leg instead
  (not the beats): one per leg, more on long legs, each with its sail set for its tack and point
  of sail. The fourth button on the left edge turns the boats on or off.
- **Gybe angles**: a faint dashed red wind line centred on each mark (only on roundings within 20° of
  a gybe). The legs either side of the mark are already drawn, so the gap between a
  leg and this line is how far it could swing before forcing a gybe: the label gives the smallest
  of those ("N° to gybe"), or **gybe** on a gybe mark. The line gets stronger the closer it is.
  The third button on the left edge turns them off for all marks (the selected mark still shows
  its own). The bar at the bottom says **Gybe**, how many degrees more turn would make it one
  (e.g. "12° to gybe", within 20°), or **No gybe**.
- **Legend** (top left): explains the G, laylines and estimated beat when they are on the map.
- **Order** (on phones: settings sliders button with the mark count, opens the side panel; always visible on wide screens): drag the ⋮⋮ handle to reorder
  marks, tap a name to rename it.
- The course fades in at the start, crosses the start line square-on (with a short run-in) and curves smoothly
  towards the first mark; it approaches the finish on a curve and crosses it square-on
  (with a short run-out), heading away from the last mark.
- Leg lines are drawn automatically, offset from each mark and wrapping around it
  in the rounding direction (port = anticlockwise, starboard = clockwise).
- Undo / redo top right (Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z on desktop).

## Develop (needs Node.js 22+)

```bash
npm install
npm run dev -- --host      # --host lets you open it on your phone over the local network
npm run build              # installable PWA → dist/
npm run build:standalone   # single offline HTML file → standalone/
npm run lint
```

Run `npm run build:standalone` and commit the result whenever you want the
downloadable file to include new changes.

## Stack
TypeScript, React, Vite, Tailwind CSS, Zustand (state, undo, auto-save), dnd-kit (reordering),
SVG drawing, vite-plugin-pwa.

## Deploy
Pushes to `main` that touch this folder deploy to GitHub Pages via
`.github/workflows/deploy-sailing-course-designer.yml`
(enable Pages → Source: "GitHub Actions" in the repo settings once).
