# CLAUDE.md — `components/parenthesis/`

**The bracket: the one piece of notation on this board, and everything it is made
of.** Four files — the card you pick up, the tower it becomes, what joins a pair of
towers, and the pair held as one thing.

Read `../../CLAUDE.md` first — the fixed board, the collection model, the palette and
the whole-board rough edges are there — and `../schematics/CLAUDE.md` for the run this
family is drawn onto, because almost every number here is derived from a belt or a
machine.

## Why this is a folder

**A parenthesis is notation, not apparatus.** Everything else on the sheet is a thing
that *does* something: a belt carries, a machine operates, a wall weighs. A bracket
says something **about** the expression the rest of them make. That is a different
kind of object, and it is why this is not filed with the schematic even though it is
drawn on the same paper in the same ink.

The second reason is that **the four only make sense together, and in one order.**
Nothing here is reusable on its own: a card exists to be torn into pylons, a pylon
exists to stand at an edge, a link exists to join two pylons, and a span exists to
hold the pair. That chain is the thing this file documents, and it was three
paragraphs buried in `../schematics/CLAUDE.md` before it earned a folder.

**Every import reaches back out with `../` for a sibling folder and `../../` for
`theme.js`** — `../schematics/` for `ConveyorBelt` and `MachineCard`, `../machine/`
for `MachineDrawing` and `MachineTile`, `../units/` for `Crate`, `../Tile.js` for the
drag base. Only `Card → Pylon`, `Link → Pylon` and `Span → Link, Pylon` stay local.

## What it is for

The board runs in **precedence order** and says so by *doing* it: in `1 + 3 × 2` the
`×` reaches back over the `+` and folds its operand before the consist has moved at
all, so the answer is 7. What the board has never had is the other half of that
sentence — **a way to say do the `+` first anyway**. That is the whole of what a
bracket is for here, and it is the one piece of notation the run cannot express.

**A closing bracket is a barrier in a gap.** The `×` cannot reach back past a tower
standing between it and the `+`, so the `+` runs first and hands its result on.
`(1 + 3) × 2` is that tower dropped into the gap at the `+3` machine's right edge.
Everything about the drawing follows from that reading — which is why the mark grew
from a stroke under the belt into a thing tall enough to be genuinely in the way.

**It computes now.** A closed span records the two edges it stands on
(`SchematicScene.bracket`, in cell boundaries), `utils/precedence.js` reads that as a
`depth` on every machine inside it, and `nextOperation` ranks depth before precedence
— so `(1 + 3) × 2` really does add before it multiplies. What is still a lie: a
bracket that does not enclose the leading operand is ignored rather than honoured, so
`x × (3 + 2)` is read as `3x + 2` and not `5x`. See `precedence.js`'s own header and
the rough edges.

**The drive says so on the drawing, not only in the arithmetic.** The moment
`nextOperation` first chooses a step inside the bracket, the arc between the two
towers goes live — `span.active = true`, the same flag a placed pair has always
carried idle — and it stands down the instant everything inside is spent, at which
point the pair dims to `ParenthesisPylon.RESOLVED_ALPHA`. Both are `runDrive`'s own
bookkeeping (`bracketActive` / `bracketResolved`), not the span's: the span only ever
answers "is my job showing right now", never "when should it be".

**And it is wired into `SchematicScene` now, not only `test/parenthesis.html`** —
`_buildBracketCards`, `_showBracketCandidates`, `_onBracketDrop` and the `bracket`
getter are all there, and the harness has gone back to being a bench for the
placement gesture on its own. One worry that came with folding it in turned out to
be free: `_bracketBoundaries()` reads *offered* stations rather than the live
segments `_rebuildSegments` redraws on every placement, so the legal joins are the
same before a machine is placed as after and a closed span never finds its boundary
moved out from under it.

## The four, in the order they happen

| file | what it is |
| --- | --- |
| `ParenthesisCard` | half a card on the table: one compact pylon on a torn half-sheet |
| `ParenthesisPylon` | the tower — three states: placed, compact, ghost |
| `ParenthesisLink` | what joins a placed pair: a tie at the ground, an arc across the top |
| `ParenthesisSpan` | the pair as one object, and the only thing that builds towers |

### The gesture, end to end

1. **Two halves stand flush on the table** and read as one card. Each carries a
   `compact` pylon inside a curved parenthesis.
2. **Picking one up is the tear.** The half comes away; the other stays with a ragged
   edge showing.
3. **Grabbing a half raises the candidates for its own side** — a `ghost` pylon at
   every edge that would take it.
4. **Dropping on one opens or closes the span.** `ParenthesisSpan` builds a full-size
   pylon at the edge; the half is spent; the ghosts are cleared.
5. **Closing builds the `ParenthesisLink`** — tie on, arc off.

**One drawing in three states is the spine of all of it.** A card carries a *picture*
of the tower, a dropzone shows an *outline* of the tower, and what lands is the tower.
Each of those used to be a different drawing — a red `[ ]` on the card, a red dashed
stroke under the belt, a black tower on the run — and the family read as three
unrelated marks that happened to share a name. Nothing in this folder is a symbol for
something else any more.

## `ParenthesisPylon`

**A Tesla-coil tower standing in the gap**: sphere, wound secondary, flared primary,
plain column, bolted footing. Drawn in `theme.line`, the sheet's own ink, in
`MachineDrawing`'s three line weights — read off it rather than chosen again, because
a pylon standing in the same run as a machine has to be drawn by the same hand.

### The extent

**The column is the anchor and everything else is measured off it.** The top used to
be set from the machine hopper's mouth while the coil stretched to fill what was left;
it cannot be both, because the coil is a **fixed** assembly now, so only one end may be
independently pinned.

- **the column's top** — `COLUMN_RISE` (20) above a machine's port stub, which is
  itself **exactly `Crate.HEIGHT` above the deck**: `MachineDrawing.PORT_HEIGHT` is cut
  to a crate and centred on the port line, and the port line is half a crate up, so the
  stub runs the deck to one crate and there is no arithmetic to get wrong. Everything
  above that line is coil; everything below it is column.
- **top** — the column's top less `assemblyHeight()`, the fixed stack of primary,
  secondary, neck and sphere. The crown follows the column rather than the other way
  round, and **the winding never resizes**.
- **foot** — `FOOT_CLEARANCE` (45) below `ConveyorBelt.OUTER_RADIUS * 2`, the band
  underside, the same line `MachineDrawing.RUN_BASE` takes a mounted machine's body
  down to. Deliberately **not `ConveyorBelt.depth`**, which includes the return
  rollers: those are slung across the middle of a span and never at its ends, so a
  pylon on a join has nothing but band above its foot.
- At the board's sizes: **109.6 above the deck, 52 above for the column's top, 89
  below for the foot — 198.6 tall.**

**The machine hopper no longer sets anything.** It used to: the top was 25 above the
mouth. It now lands 50.1 above it as a *consequence*. `hopperClearance()` reports the
number so the relationship stays checkable, and the original reason still holds —
whatever else moves, the tower has to stand clear of the mouths. **The mouth, not the
load standing in it**: a `+3` stacks three boxes 96px out of its throat, and a pylon
sized to those would be three times the height beside a `+3` that it is beside a `×2`.
The hopper is a fixed place on the run and what is loaded into it is not.

### The column, and the depth trick

**Two lines, and one of them is behind the belt.** No lattice and no hatching — the
shaft is drawn as its two edges. The **outer** rail (left on an opening bracket, right
on a closing one) runs unbroken; the **inner** rail is drawn in two pieces with a gap
over exactly the belt's depth, deck to band underside.

That gap is the whole of the illusion, and what it buys is that the pylon can be
**frontmost** — over the belt *and* over the machines — while still reading as a column
the run passes through. No mask, no reparent, no second layer to keep in step.

**The alternative was putting the whole pylon under the machines**, which worked for
the belt and cost the drawing its front-ness everywhere else: a join is about three
clear pixels wide (an outlet stub reaches 251 against a tile edge at 254), so a pylon
behind a machine has half its shaft eaten by the very flange it is blocking.

### Local origin, and the one exception

**The deck at the pylon's centreline** — the datum a `ConveyorBelt` and a `Crate`
already take, so a caller does `pylon.position.set(edge.x, BELT.deckY)` and has no
arithmetic of its own.

**A `compact` pylon's origin is its own base instead**, and that is the one place this
class has two conventions. It is unavoidable rather than sloppy: a run pylon takes the
deck because the run *has* one and everything on it is measured from that line, and a
card has no deck at all. `topOffset` and `pylonHeight` report the box either way, so a
caller centring one on a card never has to know which mode it asked for.

### The three states

- **placed** — the default. Full size, filled, standing on the deck. Its own alpha
  goes to `RESOLVED_ALPHA` once a run has finished spending the bracket — see "It
  computes now" above — the same reading `MachineTile.spend` gives a machine that has
  run: dimmer, not gone, because it is still standing apparatus.
- **`compact`** — the card's version. Cuts exactly the two heights that are *about the
  run*: the column, which exists to reach a deck that isn't there
  (`COMPACT.columnHeight` 5), and the neck, the stand-off that gives the tower its
  height (`COMPACT.neckHeight` 0). **61.1 tall against 198.6.** Everything that says
  *what this is* — sphere, winding, primary, footing — is untouched and full size,
  which is what keeps the card a picture of the thing rather than a smaller different
  thing.
  - **It does not break its inner rail.** The gap exists to let the shaft pass behind a
    conveyor and there is no conveyor on a card — a gap there would just be a broken
    line, and at a 5px column there is no room for a 44px one anyway.
  - **It is drawn in lighter ink than a placed one, and the parenthesis around it is
    not.** `COMPACT.inkAlpha` (0.6) against `BRACKET.alpha` (0.9). The card has one
    job — say that *this tower is a parenthesis* — and it only does that if the mark
    reads first and the apparatus reads as what the mark is **about**. At equal weight
    the card is two drawings sharing a space; at these two it is one statement with a
    subject.
    - **It is the ink that fades, never the object.** Fading the container would take
      the paper fills with it, and those are what make the tower occlude itself — the
      crown's sphere covering the neck, the footing covering the column's base — so a
      faded *object* shows every joint it is drawn bottom-to-top to hide. Pixi
      multiplies a container's alpha into each child rather than compositing the group
      once, so there is no version of that which works; `cacheAsTexture` would
      composite but costs this board its MSAA, which is the one thing thin vector line
      art cannot spare. Lightening the line work and leaving the paper opaque is what a
      draughtsman would do anyway.
    - **`_ink()` is where that is decided**, the way `_fill()` decides the ghost's
      fills: every part of the tower asks it for stroke options and gets colour and
      alpha back, so a state that changes the ink does not have to be threaded through
      nine call sites by hand. Anything a caller sets explicitly wins, which is how
      `_drawBracket` keeps its own opacity while everything else takes the tower's.
  - **It wears a curved parenthesis and a placed one never does.** A stubby tower on
    a card is a *thing*; a `(` around it is what says the thing is a **parenthesis**.
    In the run the pair says that for itself — two towers with a tie between them,
    standing at either end of what they enclose — but a card has one pylon on it and no
    span to read, so the mark has to be drawn. It bows out on the pylon's own side,
    decided by the same `side` that picks the unbroken rail, so an opening pylon wears
    `(` and a closing one `)`; it is drawn **first**, so every part of the tower stands
    in front of it.
    - **It was a squared `[` and a faint one, and both changed together.** The old
      argument was that it is notation *behind* the apparatus, so it should read as a
      **construction line rather than a mark** — thin, squared, a third opacity. That
      was right about what it *is* and wrong about what the card has to do: a
      parenthesis half lies in the same tray row as machine cards carrying a bold
      operator plate, and the one mark saying *this is a parenthesis and not a small
      machine* was the quietest thing on the paper. It is ink now (`BRACKET.width` 2.4
      at `alpha` 0.9), and it is still behind the tower because it is drawn first —
      occlusion says "behind", so the ink no longer has to.
    - **A curve rather than a bracket, because they are different marks.** A squared
      bracket around a squared-off tower reads as *more apparatus*, a frame bolted
      round the thing; a curve reads as writing laid over it. The run will want a
      genuine `[` eventually and it should not already be spent on this.
    - **One quadratic, and the control point is derived.** A quadratic sits at
      `(P0 + 2C + P2) / 4` at its midpoint, so for the belly to land exactly on `reach`
      with both ends at `end`, the control is pushed past it to `2·reach − end`. That is
      what keeps `reach` meaning what its comment says — move the ends and the belly
      stays where the tower needs it. `reach` clears the widest part of the tower (the
      footing and the primary's last turn, both 26 across) by 8; `tuck` is how far the
      two ends come back **in** from the belly, which is the whole difference between a
      parenthesis and an arc. They tuck to inside the tower's own width, which is fine:
      they sit above the crown and below the footing, so there is nothing there to
      collide with.
- **`ghost`** — the tower as a **dropzone**. Same geometry, same size, stroked and not
  filled, at `GHOST_ALPHA` (0.2), rising to `GHOST_HOVER_ALPHA` (0.7) while the card in
  hand is over it. It is `Dropzone`'s own idiom — an unoccupied station is an outline of
  what fits — applied to the drawing that will occupy it.
  - **The fills are what go.** Every solid part carries `theme.sheet` so a placed pylon
    occludes what it stands in front of; a ghost must not occlude anything, because it
    is a statement about the paper rather than an object on it. `_fill()` is the one
    place that decides, so no drawing method has to ask twice.
  - **The alpha is on the container**, one assignment, rather than threaded through
    every stroke — `hovered`'s setter is the second assignment, toggling between the
    same two constants, and a no-op on anything that isn't a ghost.
  - Everything else — the broken rail, the winding, the flare — is drawn exactly as it
    will be, which is the whole point of showing it.
  - **A ghost exists only for the span of a drag.** It is built on the dragged half's
    own `pointerdown` and destroyed on its `tiledragend`, whichever card raised it —
    there is no state in which one is standing on the paper with nothing being
    dragged. `hovered` is decided the same way the drop itself is: the nearest ghost
    to the card's own centre, in range on both axes, recomputed on every
    `pointermove` a stage listener forwards for exactly as long as the drag lasts.
    The ghost still has **no `hitArea` of its own** — hover is a fact about the card's
    position, not about the pointer being over the tower's outline, so nothing here
    contradicts "indicators only, never clicked".

`_measure()` holds every line of every layout in one place and `_draw` reads the
result, so nothing in the drawing code knows which state it got.

## `ParenthesisCard`

**Half a card: one compact pylon on a torn half-sheet of stock.**

**There is no whole-card object, and that is the design rather than an omission.** A
parenthesis is two marks placed one at a time, so the only thing that ever happens to a
whole card is being torn in half — and a card that exists to be destroyed is a worse
model than two halves that begin standing flush. Put a `left` and a `right` side by
side and they read as one card; pick either up and the other stays on the table with a
ragged edge showing.

- **The tear is the gesture, not an animation of one.** Nothing is created, destroyed
  or reparented mid-drag, which is the constraint **every** handover on this board is
  shaped around: `Tile._onDragStart` measures its grab offset against the parent it
  started in, so a card that split itself on `pointerdown` would be resolving that
  offset in a space it was never measured in.
- **The two halves share one tear.** `tearOffsets` is a path in *seam* coordinates — a
  deviation from the join at each step down the card — and both halves are cut with it:
  the left half's right edge is `HALF_WIDTH + dx`, the right half's left edge is `dx`.
  Stood one half-width apart those are the same line, so the pieces interlock exactly
  rather than approximately. Three zig-zags, and `zigs * 2` steps gives one side a peak
  more than the other, which is what makes an odd count look deliberate instead of
  truncated. Both ends are pinned to zero so the tear meets the card's top and bottom
  square.
- **The shadow offsets the square corners and leaves the tear where it is.** A shadow
  shifted down and right along the torn edge as well would leak past the join and lay a
  dark band across the other half — which is the one place a card that is *about* to
  tear must not look torn already.
- **`hitArea` is a plain rectangle over the half**, not the torn outline, so two halves
  standing flush tile perfectly with no overlap and no gap: the seam decides which one
  the pointer got and the ragged edge is never hit-tested. The cost is a 7px band at
  each tear peak where one half's paper is hit-tested to the other, which nobody can
  see and which stops mattering the moment they separate.
- **It is a `Tile`, and that is where it parts company with `MachineCard`.** A machine
  card is *background* the `MachineTile` is laid over and sheds on placement, because
  the machine is the thing being placed. A parenthesis has nothing underneath it — the
  half **is** what the player holds. So one class where the machine needs two,
  extending the drag base directly the way `Docket` does.
- **The stock is `MachineCard`'s, read off it rather than copied** — width, height,
  shadow. The two cards lie in the same tray row on the same table and have to be the
  same paper; a second set of literals is the drift the belt's `cellPitch` import
  exists to prevent. **Only the corner radius is dropped**: a torn card is a polygon,
  and `MachineCard`'s radius is 2, which is below the threshold of anybody noticing.
- The pylon is a child added after `_createVisual` — it is a Container and the card
  stock is one `Graphics` — and it takes `eventMode = 'none'`, because the half's
  `hitArea` is the whole half and a pylon that could become the event's target would be
  a hole in the middle of it.

## `ParenthesisLink`

**What joins a placed pair: a tie at the ground and an arc across the top.** Two towers
standing apart are two things until something says otherwise.

- **The tie** runs at the footings' own mid-height, so it leaves through the side of
  each plate rather than hanging below it. **The arc** is a zig-zag struck crown to
  crown. Both are drawn **behind** the pylons, and the paper fills of the plates and
  the spheres cover their four ends — which is the whole of "coming out of" rather than
  "drawn on top of".
- **The tie is permanent; the arc is not, and that is why they are two drawings.**
  `active` (default **off**) shows the zig-zag. The tie says *these are one piece of
  apparatus*, a permanent fact about a placed pair; the arc says *and it is doing its
  job right now*, which is not — a bracket on a board nobody is driving has nothing to
  discharge. The arc is **built either way and toggled by `visible`**, because it is a
  fixed drawing at a fixed place and a run flipping it as each machine takes its turn
  should not be paying for a redraw.
- **Local origin is the deck at the opening pylon's centreline**, same as the pylons,
  and it takes one number: `span`, the distance to the closing one. Everything vertical
  is read off `ParenthesisPylon` — `tieY()`, `crownY()`, `crownRadius()` — so this
  class knows only how far apart they are.
- **The zig-zag's pitch is fixed, not its count.** A bracket can enclose one machine or
  five, so a fixed number of kinks would stretch to a flat wave over a long span and a
  scribble over a short one. The count is rounded to an **even** number so the arc
  lands back on the line it left, and floored at `MIN_KINKS` so a one-machine span gets
  an arc rather than a kink. Same rule the pylon's own winding follows.

## `ParenthesisSpan`

**The two towers and what joins them, held as one object** — because an opening
bracket is a promise to close, and until it is closed the run has an unbalanced
expression written on it.

- **It builds the drawings; the caller supplies places.** An `edge` is `{ x, deckY, … }`
  in the span's own space — the deck datum a pylon takes — plus whatever the caller
  wants to remember about which edge it was. **Both pylons are full size**: the card's
  compact pair is a picture, so nothing is handed over on the drop.
- **Closing builds the link, and builds it idle.** `active` starts false. `span.active`
  forwards to the link, and is what a run will throw when the bracket actually blocks
  something.
- The link goes in at **index 0, behind both towers**.
- **It records the edges, not only the coordinates.** `from` / `to` are the edge
  descriptors, so which cells a span encloses stays recoverable from the span itself.
  **Nothing reads them yet** — that is `utils/precedence.js`'s job and it is arithmetic,
  not drawing. They are here because the coordinates alone would make the run's own
  arithmetic un-askable, and this is the object that will be asked.

## Where a bracket may go

**A bracket lands on a part's outer edge, and the run is a row of parts.** Belt,
machine, belt, machine, belt — which is what the run already is, since a conveyor is
broken wherever a machine stands. An opening bracket goes on the **left side of a
belt**, or on the **left edge of a machine** where one is standing; a closing bracket
goes on the **right side of a belt**, or on the **right edge of a machine**.

**Those are the same places, and that is the point.** A mounted machine closes the seam
it interrupts, so its left edge *is* the preceding belt's right edge and its right edge
*is* the following belt's left edge — verified against the live geometry on a
seven-cell run with machines in cells 1 and 3: belt `0..0` runs 62–158, the `+3` runs
158–254, belt `2..2` runs 254–350, the `×2` runs 350–446, belt `4..6` runs 446–734.
What the two rules decide is **which side each place is offered to**: every join in the
run can open a bracket *and* can close one, and the two ends of the run are one of each.

Two things fall out. A boundary in the **middle** of a belt is not an edge — there is
nothing there to be the left side of — which is why a span always encloses **whole
parts**: `(1 + 3) × 2` is expressible and `(1 +) 3 × 2` is not, and that comes from
where the run already breaks rather than from a rule anything enforces. And the closing
bracket gets the physical reading above: it stands in the gap between two parts, so a
`×` that would otherwise reach back over the `+` on its left is **blocked** by the
tower standing between them.

**Reading each part's edges off the part itself** — `belt.tailX` / `belt.headX` for the
barrel axes, the tile's own box for a machine — is what keeps the coincidence above a
fact about the drawing rather than an arithmetic accident two formulas have to keep
agreeing about.

## What was here and went

- **`ParenthesisMarker`** — a dashed vertical stroke with an inward foot, hanging below
  a join, which was what a placed bracket and then a candidate were drawn as. It is
  **deleted**, not deprecated: the ghost pylon replaced its last remaining job and a
  second drawing of "a bracket goes here" is exactly what this folder exists to stop.
  Two things it knew are worth not re-deriving. It had a **promotion** path — a ghost
  marker could become a placed one, since both were the same drawing — and a tower
  cannot be promoted from an outline, so `ParenthesisSpan` builds and the harness
  clears. And it carried the family's **red**: `theme.negative`, borrowed in the same
  placeholder register `DivisionWindow`'s gate uses it. Nothing in this folder is red
  any more, which closed a rough edge rather than leaving one.
- **The card's `[ ]` glyph** (`paintBrackets`) — a red squared bracket drawn on a whole
  card. Replaced by the compact pylons, which say the same thing without being a
  *symbol* for the thing they precede. The glyph itself survives as the mark `compact`
  draws around each tower — no longer red, no longer squared, and no longer faint.

## Known rough edges

Deliberate prototype-stage gaps, listed so they are not mistaken for bugs to fix
incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md) and
the run's in [`../schematics/CLAUDE.md`](../schematics/CLAUDE.md).

- **A bracket only raises what it encloses, not what it excludes.** `nextOperation`
  ranks a machine's `depth` before its precedence, so `(1 + 3) × 2` genuinely adds
  before it multiplies. But a bracket is only honoured when it opens at the leading
  operand's own cell (`bracketDepth`'s `from !== leadingCell` guard, kept so the
  consist never has to travel backwards to reach a deeper machine) — so `x × (3 + 2)`
  is still read as `3x + 2`, not `5x`, because the bracket standing after the `×`
  is silently ignored. Reading a bracket that does not contain the consist as
  something to resolve *between the operands*, the way a fold already is, is the
  next step and it is arithmetic rather than drawing.
- **A pylon stands in the lane the cargo travels, which is the point and is
  unresolved.** Its column runs from the port stubs to below the belt, straight through
  the band a crate occupies, because a barrier cargo could pass under would not be one.
  But the run still carries cargo through every join, so once a bracket is placed on a
  board that can be driven, something has to happen when the consist reaches it — the
  tower parts, or the row stops, or the drive refuses. Nothing is drawn for any of the
  three. **The broken rail makes this sharper rather than softer**: the shaft reads as
  genuinely standing in the deck, so a crate sliding through it would read as a mistake
  in a way a mark hanging below the belt never did.
- **A half-placed parenthesis has no drawing for being half-placed — on the paper.**
  `open` stands one tower and `close` builds the link, so between the two the run
  carries a tower with nothing to tie or arc to. A loose conductor hanging off the
  footing is arguably the right drawing for *waiting to be closed*. **The table says it
  and the sheet does not**: the torn half still lying in the tray is a perfectly good
  statement that one bracket is outstanding, so the gap is only that the drawing does
  not repeat it where the work is happening.
- **The closing half is inert until the opening one is down, and nothing says so.**
  Both `test/parenthesis.js` and `SchematicScene._buildBracketCards` set
  `eventMode = 'none'` on the right half and wake it when the span opens, because a
  bracket that closes before it opens is not one — but the half is drawn identically
  either way, so the only feedback is that it does not lift.
  This is exactly the gap `DriveLever.enabled` has, and the answer is probably the same
  one: a drawn state rather than a dimmed one. The alternative worth weighing is
  removing the order altogether and letting either half go first, which would make
  `open` / `close` symmetric and is a bigger change than it looks.
- **Five ghosts is a lot of tower.** Every candidate edge stands a full outline, so a
  seven-cell run with two machines shows five 198px towers the moment a half is picked
  up — over the belt, the machines and the cargo. It is honest (that is exactly what
  would land) and it is unmeasured: nobody has looked at whether the run is still
  legible underneath. Thinning to the nearest few, or fading with distance from the
  cursor, are the obvious levers if it turns out to be too much.
