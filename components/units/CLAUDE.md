# CLAUDE.md — `components/units/`

**The carriers: every box on the deck that is worth something.** A unit worth one, a
unit worth minus one, a crate carrying the unknown, and the two drawings for a box
that is only partly there.

Read `../../CLAUDE.md` first — the collection model ("a value is a collection of
tiles, not a number written on one tile") is the idea everything in here serves, and
it is stated there.

## What is in here

| | worth |
| --- | --- |
| `UnitTile` | one |
| `NegativeUnitTile` | minus one |
| `Crate` | whatever is stencilled on it — an unknown, on this board |
| `VariableTile` | a `Crate` the player can pick up |
| `ValueTile` | an explicit number, written across the tile |
| `PartBox`, `CutMarks` | part of a box, and the divisions it could be cut on |

**The folder is `units` and it holds a `Crate`, which is the point rather than a
slip.** `UnitTile.SIZE === Crate.HEIGHT` is an invariant the `Tally` asserts in its
constructor: the scale weighs the run's output in courses of five and drops its plate
by one box each time, and a plate whose step depended on which kind of box landed on
it would not be a scale. **One box, one step, one course, whatever the box carries.**
So a unit and a crate are told apart by their *drawing* and never by their size — and
filing them apart would be filing apart a pair the drawing insists are one thing.

## What is not in here

- **`Tile`** (`../Tile.js`) — the drag base, and it stays outside because it is not
  a carrier: `MachineTile` and `Docket` extend it too. Everything here that is
  draggable extends it; `Crate`, `PartBox` and `CutMarks` do not (nothing on the belt
  is draggable, and where a crate does have to be dragged, `VariableTile` **composes**
  one rather than subclassing it, so there is still only one drawing of a crate).
- **The things carriers stand on** (`../schematics/`) — the belt, the deck, the
  scale. A carrier is drawn *standing on* a schematic element; a schematic element is
  drawn *on the sheet*.
- **What a machine is holding** (`../machine/`) — `Operand` and `HopperLoad` draw
  boxes too, and they are the machine's, not the deck's. `HopperLoad` reaches in here
  for `NegativeUnitTile.paintBox`, which is exactly why that painter is static.

**Every import in here reaches out with `../` for a sibling component and `../../`
for `theme.js` or a util.** Only `NegativeUnitTile → UnitTile`, `VariableTile →
Crate` and `PartBox → Crate`/`CutMarks`/`UnitTile` stay local.

### The unit, and the boxes that are not one

- **`UnitTile`** — **32px**, the carrier. Unlabelled; the `Legend` says what it's worth. **Exactly a `Crate`, and that is the point.** It used to be three quarters of one, so a carrier worth one read as smaller than a crate carrying an unknown; the `Tally` ended that. The scale weighs the run's output in courses of five and drops its plate by one box each time, and a plate whose step depends on which kind of thing happened to land on it is not a scale. One box, one step, one course, whatever the box carries. So the two are now told apart by their **drawing** — a unit is a solid ink square, a crate is paper-filled with a frame and a stencil — and never by their size. `Legend.SWATCH_SIZE` is read off `UnitTile.SIZE` for the same reason.
- **`NegativeUnitTile`** — a carrier worth **minus one**, and a `UnitTile` in every way but its drawing: same size, same drag behaviour, same place in a row. The sign is not a different *kind* of thing on the belt, it is the same box **owed** rather than held — which is the same argument `UnitTile` makes against `Crate`, and what lets the `Tally` weigh a course of five whatever the five are. A positive unit is solid ink; a negative one is a **red outline hatched through, with no fill** — solid against hollow, the distinction `Operand`'s outline boxes already make between a thing delivered and a thing pending. The red is `theme.negative` and deliberately **not** `theme.incorrect`; see the theming note. Two things about the drawing: the hatching is **computed to the square's own edges rather than masked** (a fixed square needs no clip, and staying maskless is what keeps `_paintVisual` a pure painter that `setColor` can re-run — `MachineDrawing` only masks because its body's height changes underneath it), and **no fill means no interior to hit**, so the constructor sets an explicit `hitArea` over the whole box the way `MachineTile.attachCard` does. Without it Pixi hit-tests the stroke geometry alone and the tile is only grabbable *on its lines*. Nothing in the codebase does `instanceof UnitTile`, so the subclass costs nothing anywhere else. **The marks are also available on their own**, as `NegativeUnitTile.paintBox(graphics, size, color)` — a static painter that `_paintVisual` delegates to, so a negative box can be drawn somewhere that is not a draggable tile without a second copy of it existing. `HopperLoad` needs one at about half the size to stand in a machine's throat; line weights and the hatch step scale against `UnitTile.SIZE` and are floored at `MIN_LINE_WIDTH`, so a small box is a true miniature rather than a box wearing a full-size outline.
- **`ValueTile`** — 32px, carrying an explicit numeric `value` as a text label. Only `animation-test.js` uses it now.
- **`VariableTile`** — a tile whose `value` is a symbol (`'x'`) rather than a number, and **drawn as a `Crate`**. There is one drawing of the unknown on this board and the crate is it: a carrier the player can pick up and one standing in a cell are the same object in the player's hands, so the old hollow square — the same idea with a second picture — is gone. Its size is read off `Crate.HEIGHT` the way `UnitTile.SIZE` is. It is a plain `Tile` and no longer a `ValueTile`, because `ValueTile` exists to write a *number* across a tile and would put a second copy of the symbol under the crate's stencil. Two consequences: the symbol still travels in `value`, so it survives `MultiplicationWindow`'s `new tile.constructor(stage, { color, value, displayMode })` — and it is passed down to `super` as well, since `_createVisual` needs it before any field here is assigned. And `setColor` **tints** rather than repainting a fill (line art on paper has no single fill to repaint), leaving the default alone rather than multiplying the ink into itself.
  - **`displayMode` is how the unknown states itself**, and the two modes are the same crate with a different face. `'symbolic'` (the default) sets the symbol in the middle of a **braceless** panel; `'visual'` draws no type at all and crosses the panel corner to corner in a heavier stroke. They are alternatives, never layers — the cross occupies exactly where the symbol stands — and each mode leaves the other's mark off rather than hiding it. The braceless panel is what lets the symbol sit in the centre at all: a crate's usual diagonal runs straight through it, which is what `Crate`'s off-centre stencil placement exists to dodge.
  - It is a **property, not just an option**: assigning it rebuilds the face and touches nothing else — same tile, same position, same `value` — which is what keeps "a crossed crate opens into a symbol" a drawing problem rather than a bookkeeping one. `variable-test.html` toggles it.
- **`Crate`** (`Crate.js`) — the cargo, with its value stencilled on the face. **32 × 32**, down from 42 when the machine went to 96 — and **exactly a `UnitTile`**, which grew to meet it when the `Tally` arrived. A crate and a unit are told apart by their drawing, never by their size; see `UnitTile` above for why the scale requires that. Local origin is **bottom-centre**, so `crate.position.set(...belt.cellCentre(i))` stands it in a cell with no arithmetic. **It is not a `Tile`** — not because of the old power-of-two rule, which is gone, but because nothing on the belt is draggable. Where a crate does have to be dragged, `VariableTile` **composes** one rather than subclassing it: the drag behaviour is the tile's, the face is the crate's, and there is still only one drawing of a crate.
  - **`brace` and `labelPlacement` are what let one crate carry two faces.** `brace` is `'single'` (the diagonal that makes a box read as a crate), `'cross'` (both diagonals, in the heavier `CROSS_WIDTH`) or `'none'`; `labelPlacement` is `'stencil'` (off-centre, in the clear triangle above the diagonal) or `'centre'`. The pairing is not free: a centred label needs `'none'`, because the usual diagonal runs straight through where it would stand. Both default to what the belt's cargo has always drawn, so nothing on the run changes.
  - **`Crate.HEIGHT` is the authority and `MachineDrawing.PORT_HEIGHT` is derived from it** — a machine's mouth is cut to the cargo, so a crate reads as fitting the pipe it travels through. Changing the crate is now the whole change; the mouth follows.
  - **The derivation is the interesting part.** `PORT_HEIGHT` is in NOMINAL units, which are pixels only while a machine is drawn at `NOMINAL` — and one standing in the run is drawn at `RUN_SIZE` (96 of 128). So the mouth is authored at `Crate.HEIGHT × NOMINAL / RUN_SIZE`, scaling *up* by the reciprocal so it comes out a crate tall on the sheet. Declaring it flat, as it used to be, silently made the mouth three quarters of a crate the moment the machine shrank. `MachineDrawing` imports `Crate` for this; the cycle runs the other way (`MachineTile` → `MachineDrawing` → `Crate`) so it is safe.

### Part of a box

- **`PartBox`** (`PartBox.js`) — **part of a box, drawn as a gauge**, and a component rather than something the division bench keeps to itself because `DivisionWindow` drops one for the leftover of a division. Three rules, obeyed whether it is whole or part: the **outline is always drawn, always full size** (a box that has given material up is still a box-sized space, which is what keeps a consist the uniform size the cell pitch, the machine mouth and the tally's bore are all cut to); the **cut lines are always drawn** at every `i/parts`, so a whole box bearing a centre cut says *halves* and the denominator is stated by the boxes that survived intact; and the **cut side carries no material** — no line work on a crate, **no fill at all** on a unit. Each kind keeps its own origin, and `unitSize` reports the **whole** footprint, which is what lets one fall out of an extruder among whole units without any of `AdditionWindow`'s measurements knowing the difference.
- **`CutMarks`** (`CutMarks.js`) — the divisions of a box, dashed. Parameterised by **`parts`** rather than by a divisor, because the two readings of `÷` disagree about the divisor and agree about this: `÷2` sharing a box into halves and `÷½` measuring a box in half-boxes both score it once, down the middle. **Dashed is where a box could come apart, solid is where it did** — so a level line is the caller's job and never appears here, and a mark that would land on one is skipped. `overInk` is not a preference: `theme.carrier` and `theme.line` are the *same value*, so a mark over material is drawn in the sheet's own stock and reads as a perforation, while one over the empty part of a footprint has paper behind it and goes back to ink.

## Known rough edges

Deliberate prototype-stage gaps in the carriers, listed so they are not mistaken for bugs
to fix incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md).

- `ValueTile`'s non-text ("visual") representation mode is still a TODO. **`VariableTile` now has one** — `displayMode: 'visual'`, a crossed crate with no type on it — so the idea is no longer hypothetical, but a *number* said without type is the harder half and nothing has been built for it.
