# CLAUDE.md — `components/graphing/`

**The cartesian plane, and what gets drawn on one.** Ruled paper about an origin,
two numbered axes, and a pen that walks a function across them left to right.

Read `../../CLAUDE.md` first — the fixed board, the palette, the resolution rule
and the collection model are all there. This file is the plane's own detail.

## What is in here

| | what it draws |
| --- | --- |
| `CoordinatePlane` | the ruled field, the two axes on it, and the mapping from x and y to pixels |
| `Axis` | one numbered line: the rule, an arrowhead at each end, a tick and a numeral at every unit |
| `Plot` | a function, drawn on a plane, drawable **over time** |
| `PlotPoint` | one marked coordinate, open or filled |

**Every import in here reaches out with `../../` for `theme.js` or a util.** Only
`CoordinatePlane → Axis` stays local, and **no sibling component is imported at
all** — no belt, no carrier, no tile. That is the useful thing to know about the
folder: a plane is drawn out of `theme.js`, `animate.js` and arithmetic, and it
does not know the run exists.

## The line: a graph is a picture of the relationship, not of the machinery

Everything in `../schematics/` is a drawing of **apparatus** — a thing that carries,
operates, drives or weighs. `../parenthesis/` is **notation**: a mark that says
something *about* the expression the apparatus makes. This folder is a third thing,
and it is worth naming because it is easy to file wrongly in either direction:

- **It is not apparatus.** Nothing here does anything to a value. A plane holds
  still and a plot is a record; there is no cargo, no adjacency and no turn.
- **It is not notation either**, though it is closer. A bracket changes what the
  run *means*; a graph changes nothing. It is **a second way of saying what the
  run already says** — the same relationship the belt computes one input at a
  time, stated for every input at once. That is the whole educational argument
  for having it, and it is also why it can live in its own folder without
  reaching into any other: a picture of a relationship needs the relationship,
  not the machine that evaluates it.

The practical test, for anything new: **does it need to know what a `Consist` is?**
If yes it belongs on the run's side of the fence. Nothing in here does.

## Where it is drawn

Two places, and the split is what the folder is for:

- **`test/graphing.html`** — the bench. The plane at full size, every unit
  numbered, and a line animated across it. Everything here can be looked at there
  first.
- **`SchematicScene`**, for a request that says `plot: true` — a quadrant-one
  plane in the bottom-right corner of the sheet, with **one open mark that climbs
  it**. The wall and the bore are untouched: boxes still cross, a crate still
  opens at the mouth, and what comes off is the *scale behind the wall*. A box
  that has crossed has nowhere to land, so it goes, and the mark stands one unit
  higher — `(input, count)`, climbing a box at a time. See `_buildPlot` and
  `_receive`, and `requests.js` for the flag.

The board uses `CoordinatePlane` and `PlotPoint` and **not `Plot`** — it marks a
point and never draws a line, which is also why the board's mark is never
*filled*: filled means met, and nothing on that sheet meets it until there is a
line through it. Why, and what it would take, is the first rough edge below.

## Type on the sheet, and why this folder is allowed it

The board's rule is **almost no words** — no HUD, no captions, no button copy, and
the only text anywhere on it is an operator glyph and a stencil on a crate. This
folder puts **forty numerals** on the paper, and that is not a lapse:

- **A numbered axis is a drawing convention, not interface copy.** It is the same
  kind of mark as the dimension figures on a drafted part: it belongs to the
  drawing and is read as part of it, where a caption is something laid *over* a
  drawing to explain it.
- **An unnumbered plane cannot be read.** The rule exists so the game is learned
  by experimenting rather than by being told; a graph with no scale is not a
  harder puzzle, it is an unreadable one.
- So the numerals are drawn **as light line work** — `fontSize: 11`, no bold, at
  `0.8` alpha — where every other label in the codebase is bold. A drawing's
  figures are the lightest thing on it, never the heaviest. See `Axis.LABEL`.

The rule still holds everywhere else: **nothing in here names an axis, titles a
plane, or writes a function down.** If a page needs to say which line is which,
that is a new decision and should be argued before it is typed.

## The parts

### `CoordinatePlane`

- **Its local origin is the plane's origin.** `plane.position.set(x, y)` puts
  (0, 0) there and the mapping does the rest — the same convention `Crate` uses
  for standing on a cell centre, and the reason a `Plot` can be a child of the
  plane and think in nothing but x and y.
- **The mapping is four methods and one sign.** `xAt`, `yAt`, `pointAt`,
  `contains` — and `yAt` is the only place in the folder outside `Axis._along`
  where the screen's downward y is written. Everything that draws on a plane goes
  through them rather than multiplying by `unit` itself.
- **`extent` is what the drawing occupies**, arrowheads included, in the plane's
  own coordinates. A page sizing paper to a plane asks for this instead of
  multiplying the range out by hand — see `test/graphing.js`, which derives every
  number of its sheet from it.
- **One unit is one carrier.** `UNIT` is 32, which is `UnitTile.SIZE`,
  `Crate.HEIGHT` and `GRID_UNIT_SIZE` — written down here rather than imported,
  the same way `UnitTile.BAND` writes down `Crate.FRAME_INSET`. It is the reason
  to pick 32 over whatever would have fitted the paper most comfortably: a square
  of this plane is exactly the box the rest of the board counts in, so a carrier
  standing on a plane will not need a second size the day something stands one
  there.
- **It rules its own paper rather than using the `Sheet`'s.** A `Grid` hangs from
  the drawing area's top-left corner and rules from there; a plane has to be
  ruled square *about its origin*, which is not on that lattice for any sheet
  whose margins are not a whole number of units away from it. A page that puts a
  plane down therefore hides `sheet.grid`.
- **The two ruling alphas are swapped against the `Sheet`'s use of them**, and it
  is deliberate. `theme.gridDotAlpha` is the heavier of the pair because a `Grid`
  spends it on *dots* — a mark two pixels across needs the weight to be seen at
  all — while `gridMajorAlpha` is spent on full-length lines. Here both are
  lines, so the fainter value goes to the ruling drawn twenty times and the
  heavier to the one drawn four. **No new alpha was added to the palette for
  this**, which is the point: the sheet already carries exactly two weights of
  ruling, and a plane is ruled paper.
- **The origin is numbered once**, by the plane, in the quadrant behind both axes
  — down and to the left, the only corner of the crossing neither axis's own
  numerals stand in. Both axes skip zero so that this is the only `0` drawn.
- **`ground` lays a panel of the paper's own stock behind the whole plane**, and
  it is what makes a plane legible on a sheet that is already ruled. Two rulings
  read at once is a ruling nobody can read: the sheet's dots fall between the
  plane's lines and the eye joins them up. It is **sized off `getLocalBounds()`
  rather than `extent`**, because the numerals hang outside the ruling on any
  window that starts at zero and they are the half that most needs clean paper —
  which is also why it is drawn last and inserted first, since it has to be
  measured after everything it covers exists. **Off by default**: a plane that
  *is* the drawing has nothing to hide and would only gain a second frame a few
  pixels inside the sheet's own. `SchematicScene` asks for one; the bench hides
  `sheet.grid` instead.

### `Axis`

- **Its local origin is its own zero**, so a plane builds two of them at the same
  point and offsets neither.
- **The orientation is the only difference between the two**, and it is two
  facts: which way the axis runs, and that screen y grows downward while the y
  axis counts upward. `_along` carries both and `_pointAlong` swaps the pair,
  which is why nothing else in the file has a sign or a branch in it.
- **An end carries an arrowhead unless it is zero.** The axis is a number line: it
  does not stop at ten, it is only *drawn* as far as ten, and the head sits in the
  plane's `OVERSHOOT` — the only part of the plane the ruling does not reach, so
  the arrows stand on clear paper. **An end at zero is different**, and that is
  `_endsAt`: on a quadrant-one plane the origin is where both axes *begin*, each
  being the other's start, so a head there would claim the axis carries on into a
  quadrant the plane is not drawing and the stub it sits on would cross the other
  axis. Such an end takes no overshoot either, and `CoordinatePlane.extent` knows
  the same rule — the two have to agree or a quadrant-one plane reserves paper on
  a side it never draws on.
- **Three weights, and they say three things.** The axis is `1.5`, struck with a
  pen and heavier than `Sheet.RULE_WIDTH`, which is printed stock; a tick is a
  hairline, because it is a graduation and not a line of the drawing (at 1.5
  every unit mark reads as a second axis crossing the first); a numeral is
  lighter still.
- **Numerals stand off the major tick's length whatever tick is under them**, so
  the row sits on one line rather than stepping in and out with the graduations.
- **`labelEvery` is for a plane drawn small**, where a numeral at every unit is a
  ruled band of type rather than a scale — which is what the board's plane is, at
  roughly half a carrier to the unit. It is a *separate* count from `majorEvery`
  but wants to agree with it: numerals landing on the heavy lines is what makes a
  sparse scale readable, and numerals landing between them reads as two rulings
  that disagree. **The graduations stay at every unit either way** — a tick is
  cheap, and it is what a value is counted along once the figures thin out.

### `Plot`

- **`progress` is the whole animation**, and it is a property rather than a state
  machine: 0 is blank paper, 1 is the finished line, anything between is the line
  cut off at that fraction of the way across. `draw()` is nothing but `tween`
  walking it from one to the other, so the same property is what a slider, a
  scrub or a run's own choreography would drive. **Nothing about the drawing
  knows it is being animated** — the property to preserve if this ever has to be
  driven by something other than a button.
- **The pen is parameterised over the span that gets drawn, not over the
  domain.** `y = x + 3` leaves a ±10 plane through the *top* at x = 7, so three
  of its twenty units are paper the line never reaches; against the domain the
  stroke would be complete at 85% and the last beat of the tween would be a pen
  travelling over paper it cannot mark. Gaps *inside* the span are still crossed
  in real time, which is right: a function that leaves the top and comes back has
  a pause in the middle of its drawing, and the pause is how long it was away.
- **The curve is sampled into runs, one per stretch inside the plane**, and a run
  ends **on the boundary** rather than at the last sample before it — the
  crossing is interpolated. So a plot stops exactly at the frame instead of short
  of it, and never draws across the outside of the paper. No mask is involved and
  none should be: the clipping is in the data, and a masked plot would be a
  second answer to a question already settled.
- **`this.strokeWidth`, never `this.width`.** A `Container`'s `width` is a Pixi
  accessor that *scales the object* to match. Assigning a stroke weight to it
  would silently squash the plot to two pixels across, and it would read as a
  drawing bug rather than as a naming one.
- **It draws in `theme.line`**, the sheet's own ink, at double the axis weight. A
  plotted relationship is the darkest thing on the paper, because it is what the
  paper is for.
- **It inks in the points it passes**, and that is the plot's job rather than the
  point's for one reason: **whether a line meets a coordinate is a fact about the
  line.** This is the only object that knows which stretches were clipped at the
  frame, where the pen has reached, and how wide the stroke is; a point asked to
  decide for itself would have to be handed all three and would then be a second
  copy of this file. It **watches** them rather than owning them — they are marks
  on the plane, parented by whoever put them there, which is also what decides
  whether they stand over the line or under it.
- **`hitTolerance` is derived, not chosen.** A point is filled when the drawn line
  would *cover* it, so the tolerance is the stroke's own half-width converted back
  into units — one pixel either way at 2px on a 32px unit, which passes an exact
  hit and fails everything else. Picking a number instead would be inventing a
  rule about arithmetic; this one is a fact about the drawing, and it moves when
  the drawing does.
- **A point fills as the pen reaches it, not when the stroke finishes**, because
  the comparison is against the same `cut` the line itself is drawn from. It runs
  in both directions, so scrubbing `progress` backwards opens them again.

### `PlotPoint`

- **Two states, and what they mean is fixed: open is a coordinate that has been
  named, filled is one that has been met.** It is drawn open and never fills
  itself — see the last three notes above.
- **The coordinate lives in `coordinate`, not in `x` and `y`.** A `Container`
  already owns those as the *screen* position, so assigning the plotted
  coordinate to `this.x` would move the marker rather than describe it. Same
  class of trap as `Plot.strokeWidth`, and the two are worth knowing together:
  **Pixi's `Container` has already taken `x`, `y` and `width`.**
- **The paper fill is load-bearing.** An open point is a hole in whatever is under
  it — the ruling, and the plot once it arrives — which is what makes a ring read
  as sitting *on* the drawing rather than as a circle drawn in it. It is also
  what makes the fill legible: the ink lands in a space that was empty rather
  than over a line that was already there. So a page puts its points down
  **after** its plot; under it they are painted out.
- **The ring is drawn at the axis's weight, not the plot's.** A marker is a
  graduation of the drawing, like a tick, and a ring as heavy as the line through
  it competes with the thing it is marking.
- **The fill is one property, and the setter is the gate.** `ink` tweens the ink
  up and derives its scale from itself, so there is only ever one thing in
  flight; `empty()` drops `_filled`, and the setter then stops accepting, which
  is how a fill in flight is abandoned. `tween` has no cancel, so without the
  gate an emptied point would keep being inked by a tween nobody can stop.
- **Filling is animated and emptying is not.** The ink lands in 180ms from a
  slight overshoot — the pen pressing down, fast enough to read as *caused by*
  the line arriving. Emptying is what a reset calls, and a marker fading back to
  open would say the line was being un-drawn.
- **`moveTo` sets the coordinate and the position together**, which is what a
  value being counted looks like: the board's mark climbs from `(input, 0)` to
  `(input, count)` one unit at a time, a box crossing the bore per step. The pair
  has to move together because `coordinate` is the claim and `Plot`'s hit test
  reads it — a point that moved without it would be lying about itself. What is
  *not* handled is a `Plot` re-deciding after a move; see the rough edges.

## Known rough edges

Deliberate gaps in the graphing folder, listed so they are not mistaken for bugs to
fix incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md).

- **The board plots a point but never a line.** `SchematicScene` puts a plane in
  the sheet's right-hand column for a request that asks for it and marks
  `(input, result)` on it — so `CoordinatePlane` and `PlotPoint` are both in the
  game, and **`Plot` is not.** Drawing the line would mean evaluating the placed
  chain as a function of x rather than at the one value the consist happens to
  carry, and the run's arithmetic currently lives in the animated drive rather
  than in anything that can be asked twice. That is the next thing to build here,
  and it is the point of the folder: with the line drawn, the run's own mark
  would fill *as the pen reached it*, which is the mechanism already sitting in
  `Plot` waiting for a caller.
- **The board's window is small, and it is the request's numbers that keep it
  legible.** `_plotUnit` takes the largest whole pixel that fits the corner and
  clamps it to `GRID_UNIT_SIZE`; on the live board that is 28, just under a
  carrier — `x -> 10` needs twelve units of height, and what stops the twelfth
  reaching a full carrier is the room the numerals take. A request asking for
  thirty would halve the unit and thin the figures out to the heavy lines
  (`crowdedUnit`); one asking for a hundred would hit `minUnit` and should be
  refused rather than drawn illegibly. Nothing checks that yet.
- **A ±10 plane does not fit the game's own sheet.** `layout.js`'s drawing area is
  928 x 416, and a 20 x 20 plane at one carrier to the unit is 672 square: it fits
  across and not down. Putting a graph on the board is therefore a real layout
  decision and not a matter of adding a child — either the unit shrinks below a
  carrier (about 19px for ±10, which gives up the invariant the `UNIT` note
  argues for), or the range does, or the plane gets a sheet of its own the way the
  schematic gets one. **The bench takes the third option**, and its paper is
  nearly the whole table as a result: the cost stated rather than dodged.
- **`Plot` can only draw a function of x.** It samples left to right and asks for
  one y per x, so `x = 3` — a vertical line, and the first thing anyone tries
  after `y = x + 3` — cannot be drawn at all, and a circle would need two plots.
  Parameterising by t instead would fix both and would cost the left-to-right
  animation its meaning, so it is a fork rather than an extension.
- **Clipping is linear between samples.** A curve that leaves the plane and comes
  back *between* two samples is missed entirely, and a crossing is placed by
  interpolating the two samples either side rather than by solving. At eight
  samples a unit that is invisible for anything with a legible slope, and wrong
  for anything steep.
- **The tween's ease is the board's only ease.** `animate.js` is ease-out cubic
  and takes no option, so a pen always decelerates into the end of its stroke. It
  reads well for a single line and would read badly for a plot drawn alongside a
  run in progress, where the two would drift out of step. A linear option in
  `animate.js` is the fix, not a local one here.
- **Two plots on one plane would be indistinguishable.** Both would be
  `theme.line`, and the palette has no second ink for a drawn relationship —
  `negative` is a carrier colour and `correct`/`incorrect` are verdicts, so
  neither may be borrowed (see the theming note in the root file). Comparing two
  functions needs a palette decision first: a second ink, or a dashed plot.
- **A plane is fixed at construction.** Ranges, unit, `majorEvery` and whether
  there are labels at all are read once and drawn once; there is no `setRange`,
  no zoom and no pan. `Plot.setFunction` is the only thing in the folder that
  redraws, which is enough for a bench and not enough for a lesson where the
  window moves.
- **A point can be declared but not placed.** `PlotPoint` is not a `Tile`: it
  cannot be dragged, dropped or picked back up, so nothing on this board can ask
  a player to *put* a point somewhere — only to watch one be met. That is the
  gesture the whole folder is missing, and it is the one a lesson would want
  first.
- **A point carries no type and no construction.** No coordinate written beside
  it, no dropped ordinate or dashed lines back to the axes, no name. The numerals
  on the axes are the only type this folder draws (see above), and a labelled
  point is a decision to argue rather than to add — but the *lines* are not: a
  dashed ordinate is line work and would say which numbers a point is made of.
- **`Plot`'s hits are computed once per `setFunction`, and a point can now move.**
  `PlotPoint.moveTo` updates `coordinate` along with the position, so the point
  itself stays honest — but a `Plot` that had already decided which points its
  line meets does not re-decide, so a point moved onto a drawn line will not fill
  and one moved off it will not empty. Nothing does both at once today: the board
  moves a mark and draws no line, and the bench draws a line and moves nothing.
  The day something does, `_computeHits` has to be re-run on a move.
