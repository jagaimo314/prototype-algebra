# The wall: an equals sign, and a scale behind it

> **Status: built.** `components/Tally.js`, wired into `SchematicScene` and turned on by
> both `game.js` and `booth.js`. This document is kept as the reasoning; where the built
> thing differs from the plan, see *"What changed on the way"* at the bottom.
>
> Revision 1 stacked the output in columns of ten. Revision 2 replaced it with the scale
> and shrank the crate. Revision 3 — this one — grew the **unit** to the crate instead,
> and dropped the graduations.

A **vertical rule** divides the sheet just past the end of the belt, with a **pipe**
through it at deck level. The pipe is drawn as two horizontal strokes and nothing else,
so it reads as an **equals sign** lying in the rule.

Behind the rule stands a **scale**: a plate five boxes wide on a single post. Cargo that
reaches the end of the run slides through the pipe and onto the plate, and every fifth
box the plate **drops one box height**, so the next five land on top of the last five.

Left of the rule: the expression, and the machinery that evaluates it. Right of it: what
it came to. The board has been carrying an unwritten `=` since the belt became an
expression rather than a pipeline; this draws it.

`tally-mockup.svg` beside this file is the whole board at 1280 × 800, and
`tally-mockup.mjs` is what generates it from the same constants the components use.

## What the scale buys

**Vertical space.** A column growing up from the deck had 240px over it and then nothing.
A plate sinking away from the deck has 208px under it, and every box that lands pushes
the pile *out of the way of the next one*. The fill line never moves, so the depth of
paper is spent on the pile rather than on the tallest thing the pile might become.

**Every box travels in a straight line.** This is the part worth protecting. In the column
design a box had to slide right and then be *lifted* to its slot, and the lift got longer
as the file filled. On the scale the fill line **is** the deck datum, so a box comes out
of the pipe and slides straight on — one axis, one tween, and no arithmetic about where
the top of the pile currently is. This falls out of the geometry rather than being
arranged: a box reparented into the pan lands at pan-local `-course × BOX`, which is
exactly its slot, so only `x` is ever left to change.

**It says what it is without a word.** A pile in a column is a pile. A plate sinking under
load is a *quantity being weighed*, which is what the right-hand side of an `=` is. It
also leaves a door open the column did not: a second plate on the other side of the rule
is a balance, and a balance is how equations get solved. **Do not build that now** — but
do not build anything that forecloses it.

## One box, one size

**`UnitTile` grew to 32 to match `Crate`.** Revision 2 had the crate shrinking to 24
instead; growing the unit is strictly better and the reason is worth keeping:

**A scale whose step depends on what landed on it is not a scale.** If a crate is 32 and a
unit is 24, a course is five boxes only when the boxes agree, a drop is 24 or 32 depending
on cargo, and the plate means different amounts at different heights. One size makes a
course a course and a drop a drop.

Growing rather than shrinking is what makes it cheap. `Crate.HEIGHT` is the authority for
`MachineDrawing.PORT_HEIGHT`, `RUN_BASE`, `RUN_HEIGHT` and `SchematicScene`'s
`MACHINE_TOP`, so **shrinking the crate would have moved the machine's mouths, its mounted
height and its standing position.** Crate.HEIGHT did not move, so none of them did: the
pipes were already cut for the bigger box. The whole change is one number in `UnitTile`.

Two consequences that are not free:

- **A crate is now told from a unit by its drawing alone.** Size was doing that work. A
  unit is a solid ink square; a crate is paper-filled with a frame, a brace and a stencil.
  At 32px that still reads — it is the size a crate has always been drawn at — which is
  the other reason growing beat shrinking.
- **`Legend.SWATCH_SIZE` is now read off `UnitTile.SIZE`.** The two were separate literals
  that happened to agree at 24. A key has to be the thing it is a key to.

## Decisions

1. **One bore, cut to the box.** `Crate.HEIGHT` tall, everything crosses single file.
2. **The plate holds five and drops in steps.** It does not sink proportionally as each box
   lands — it stays dead still through a course, then drops one box height in a single
   move, so every course sits on a whole-box line and the pile is square.
3. **The wall takes the right-hand column**, which is the ledger's column. The run drops
   from nine cells to seven — four stations to three. **They are mutually exclusive**, and
   `SchematicScene` throws if both are asked for.
4. **Exit only.** The deck works exactly as it does now; the pipe handles what reaches the
   end of the run and nothing else.
5. **Hard ceiling, and it is the paper's number.** 30 boxes — six courses of five. `admit`
   past it throws rather than drawing off the sheet.
6. **The post shortens**, drawn as one hatched column from the plate down to a fixed foot.
   Mechanically nonsense; diagrammatically silent, which is the point.
7. **No graduations.** Revision 2 ruled the wall with a tick per box and a heavy tick per
   course. It is gone: the pile is five to a course and says its own count, and a ruler
   beside it was a second thing to read for no more information.

## The geometry

Sheet-local. The drawing area runs `32..960` across and `48..496` down; the deck is
`BELT.deckY = 288`.

### The rule and the pipe

`TALLY = { x: 768 }` in `layout.js`, and the `Tally`'s own origin is **the bore's mouth on
that line at deck level**, so it takes `(TALLY.x, BELT.deckY)` unmodified the way a crate
takes a cell centre, and `y = 0` in its own space is the fill line.

The rule runs the full height of the drawing area and is **broken at the bore**. A
continuous line with two ticks across it is not an equals sign; the break is the reading.
It is drawn at `Sheet.RULE_WIDTH` — this divides the paper, it is not a thing drawn on it,
and that constant now exists so the coupling is a fact rather than a comment.

The bore is `Crate.HEIGHT` tall with its **lower edge on the deck line**:

```
upper stroke   y = -Crate.HEIGHT                 // 256 in sheet terms
lower stroke   y = 0                             // 288 — the deck datum, continued
```

Neither is placed by eye. The lower stroke *is* the run's deck line crossing the wall; the
upper is exactly the clearance a box needs — the same aperture `PORT_HEIGHT` cuts, from the
same constant. The strokes reach back to the axis of the last barrel:

```js
reach: TALLY.x - this._lastAxisX()               // 768 - 734 = 34, each side
```

symmetric because an equals sign has to be. That is the relationship a mounted machine has
with the seam it stands in — the mouth overhangs the barrel, so cargo is inside the pipe
before it runs out of belt, on a board that draws no ground for it to cross.

**Nothing else goes in the aperture** — no flange, no stub, no barrel. A machine's mouth
has all three and all three are what would stop it reading as a glyph.

### The scale

| | |
| --- | --- |
| plate deck | 5 boxes = **160** wide, at sheet `784..944` |
| plate | 170 wide (a 5px lip each side), 6 thick |
| fill line | `BELT.deckY` — **it never moves** |
| step | `Crate.HEIGHT` = 32 |
| travel | 5 drops × 32 = **160**, plate top from 288 down to 448 |
| post | 14 wide, centred on 864 |
| foot | 64 wide at `490..496` |

Empty, the plate's surface is flush with the deck: the run and the scale start on one
line, which is the clearest zero the board could state.

**Why the ceiling is 30.** There are 208px of paper below the deck. The mechanism claims
the bottom of them — plate 6, post at its shortest 20, foot 6 — and what is left divides
into whole boxes: `Tally.dropsIn(208)` is 5. Five drops means six courses, so the scale
holds **30**. It is derived, not chosen; a taller sheet would hold more without anything
being retyped.

### Why the post is drawn the way it is

Anything rigid under the plate runs off the bottom of the sheet — 160px of travel against
32px of room. So the support has to visibly shorten, and the three ways to draw that are a
spring, a telescoping ram, and a plain post that is simply shorter each time.

**The plain post wins because it adds nothing to look at.** A spring or a ram is a
*mechanism*, and the sheet already asks the player to read a conveyor, three machines and
a lever. The post is the distance between the plate and its base, drawn.

It is **drawn once at full length and cut by a mask parented to the pan**, so a drop costs
no redraw and the post is consumed from the top as the plate presses down. The hatching is
clipped by arithmetic rather than a second mask, because the travelling one is already
spoken for.

## The component

`components/Tally.js` owns the wall, the plate and the post. Precedent is `Sheet` owning
`Grid`: the coupling is total — the bore's height is the plate's step, the rule's x is the
section's left edge — and neither half is useful alone.

**It is not called `Scale`.** A Pixi `Container` has a `.scale`, and a class named for the
thing it would shadow is a trap for whoever writes `tally.scale.set(...)` next.

```js
new Tally({ rise, depth, width, reach })   // all four are paper, not pixels-by-taste
get boreX()                                 // where a box crosses, in the parent's space
async admit(box)                            // take ownership, slide to slot, drop if a course closed
clear()
```

**It knows nothing about arithmetic** — the rule `Ledger` and `Consist` follow. It is
handed boxes and stands them in the next slot; what they mean belongs to the caller. It is
a drawing of `_contents`, never a source of truth: grading still reads
`SchematicScene.contents` and `utils/request.js` did not change.

Its constructor asserts `UnitTile.SIZE === Crate.HEIGHT`. That invariant is what makes a
course a course, and it is worth failing loudly for.

## The discharge

`runDrive` ends with the row travelling to the exit cell; `_discharge` follows when there
is a wall to go through. It reuses the machine-mouth choreography wholesale rather than
inventing a second way for cargo to enter something — the same clip, the same approach,
the same `MOUTH_MS`.

**One box at a time, and the feed is the pacing.** Sliding the row on by exactly one box
brings the next member's leading edge onto the bore and carries the one in front of it
clear, so the loop is "push one through, hand it over" with no per-frame bookkeeping.

`Consist.detachLeading(into)` is the handover, modelled on `Operand.detach` including the
`toGlobal`/`toLocal` round-trip. It **deliberately does not lay the row out again**:
re-centring the survivors after each one would drag the whole row backwards through the
mouth it is being fed into.

The approach clamps with `Math.max` so **the row never travels right to left.** A row wide
enough to reach the wall from the exit cell is already lying across it, and winding it back
to line up would be the one moment in the run where cargo goes backwards. It feeds from
where it stands, and the boxes already past the rule are cut off by the clip — which is
the truth: they are in the pipe.

## Verified on a live run

`game.html`, machines placed in cells 1 and 3, driven through `__PROBE__`:

- `x × 3 + 9` → `{ crates: 3, units: 9 }` — 12 boxes.
- All 12 crossed and landed; the consist emptied and unmasked.
- Two drops taken, `_pan.y = 64`, and **every box on its computed slot** — five units in
  the bottom course, four units and a crate in the middle, two crates at the fill line,
  each within a pixel of `deckX + slot × 32`, with crates and units offset differently
  because their origins differ.
- Filling to 30 leaves the plate on its last drop with the post at its minimum; the 31st
  throws *"The scale holds 30 and is full"*.
- `load()` clears the scale and returns the plate to zero, so a retry starts clean.
- `booth.html` loads with no console errors.

## What changed on the way

1. **The unit grew instead of the crate shrinking**, which turned a change that would have
   moved every port on the board into a one-line change. See "One box, one size".
2. **The graduations were dropped.** They were the answer to "how do you read the total
   without counting", and five-to-a-course already answers it.
3. **The approach had to be clamped.** Not foreseen: standing the row's head on the bore
   pulls a 384px row *backwards* 110px, because the exit cell is only 82px short of the
   wall. Caught on the first live run.
4. **`BELT.cellsWithoutLedger` became `BELT.cellsWithColumn`.** Two features want the
   column now, so naming it after one of them was already wrong.
5. **`Sheet.RULE_WIDTH` was extracted.** The sheet drew its border and its frame with the
   same literal twice, and the tally needed to match it; three copies would have been the
   point where they drift.

## What this does not solve

- **The mid-run row is unchanged.** A row still travels the deck one box at a time between
  machines, and `3x + 9` is four cells wide. The scale narrows the problem to the middle of
  the run rather than removing it.
- **30 is a wall, not a graceful degradation.** The escape is a course collapsing into one
  mark worth five, and **`Operand.MAX_DRAWN` needs the same invention** — make it once.
- **The discharge is slow.** ~6s for fifteen boxes, because each is fed and then awaited
  onto the plate. Deliberate; overlapping the feed with the slide is the knob.
- **The scale is not a balance.** One plate, weighing the answer. The second plate is a
  different feature, and nothing here should make it harder.
- **Nothing reads the tally.** It is a drawing of the answer, not the answer.
