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

- **`UnitTile`** — **32px**, the carrier. Unlabelled; the `Legend` says what it's worth. **Exactly a `Crate`, and that is the point.** It used to be three quarters of one, so a carrier worth one read as smaller than a crate carrying an unknown; the `Tally` ended that. The scale weighs the run's output in courses of five and drops its plate by one box each time, and a plate whose step depends on which kind of thing happened to land on it is not a scale. One box, one step, one course, whatever the box carries. So the two are told apart by their **drawing** and never by their size. `Legend.SWATCH_SIZE` is read off `UnitTile.SIZE` for the same reason.
  - **The drawing is the chamfer**, and it lives here for both signs: `UnitTile.paintBox(graphics, size, color, marks)` is a band ground off round a square field at `UnitTile.BAND`, mitred into the corners, with 45° hatching inside it — plus `UnitTile.hatchSquare`, which computes either lean to a square's own edges rather than masking. A unit **was** a solid block of ink (`Tile`'s default paint) and was the only carrier on the board that was not line art. Three things that cost: a flush row had no join in it, the sign was carried by colour and by solid-against-hollow (which said *pending*, the wrong thing), and a fill cannot run out where the material does the way hatching can.
  - **It draws marks and never fills**, so a caller decides whether there is paper behind them — `_paintVisual` puts `theme.sheet` down first, which is what makes a positive occlude the belt it stands on, and a negative deliberately does not, which is what keeps it hollow for its `hitArea`. Every weight and the hatch step scale against `SIZE`, are floored at `MIN_LINE_WIDTH`, and are overridable through `marks`; `mitreOverhang` lets a caller nesting the drawing inside another frame run the diagonals out to the outer corner.
  - **`BAND` is `Crate.FRAME_INSET`, written down rather than imported** — exactly the way `SIZE` is `Crate.HEIGHT` written down. A crate's rails stand that far in, so a unit beside a crate has its structure on the same line; move both together.
  - **One alternative is kept on file, in the header: `stock`.** The same material *cut to length* rather than framed — a bar seen side on, hatched through the middle at a denser step, a clear band at either end, and no margin top or bottom, so the material runs off the box's upper and lower edges. It says what this drawing does not: that a unit is cut from a supply rather than being a finished part. The drawing to reach for if a box ever has to read as *part of* a quantity.
- **`NegativeUnitTile`** — a carrier worth **minus one**, and a `UnitTile` in every way but its drawing: same size, same drag behaviour, same place in a row. The sign is not a different *kind* of thing on the belt, it is the same box **owed** rather than held — which is the same argument `UnitTile` makes against `Crate`, and what lets the `Tally` weigh a course of five whatever the five are.
  - **It is the same box as a positive, hatched the other way.** It used to be a bare red outline with hatching edge to edge, against a positive that was a block of solid ink — solid against hollow, the distinction `Operand`'s outline boxes make between a thing delivered and a thing pending. That reading was doing two jobs and getting one of them wrong: on this board **hollow means pending**, and a minus-one on the deck has been delivered, not promised. So it now wears the chamfer and **the sign is the direction the hatching leans** — a positive rises, a negative falls, which is the drafting convention for two parts in section that are not the same part. The sign then survives a screenshot, a palette switch, and a player who cannot tell the two reds apart. **The lean is the whole of the difference**: the hatching was briefly coarser here than on a positive, and a box that is both sparser *and* leaning the other way says the same thing twice, leaving the reader unsure which half carries it. Same step, opposite lean.
  - Everything is red — outline, mitres, core edge, hatching — and the red is `theme.negative`, deliberately **not** `theme.incorrect`; see the theming note.
  - **No fill means no interior to hit**, so the constructor sets an explicit `hitArea` over the whole box the way `MachineTile.attachCard` does. Without it Pixi hit-tests the stroke geometry alone and the tile is only grabbable *on its lines*. Nothing in the codebase does `instanceof UnitTile`, so the subclass costs nothing anywhere else.
  - **`NegativeUnitTile.paintBox(graphics, size, color, marks)` stays a static of this class** even though the marks now live on `UnitTile`, because callers ask for a *negative box* and should not have to know which lean and which red that is. It delegates, spreading the caller's own `marks` last. `HopperLoad` asks for one by name to stand in a machine's throat.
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

- **`PartBox` still states a unit's material as a solid fill, and the unit is no longer solid.** Rule 3 — *the cut side carries no material* — was written when a unit was a block of ink, so a part-unit is drawn by filling to the level and leaving the rest empty. Against a chamfered box that is now two different drawings of the same carrier standing in one row: a whole unit is a hatched box with a ground edge, and half of one is a solid ink rectangle. The fix is the same shape as the drawing — hatch to the level instead of filling to it, and decide what the band does where the box is cut (run out, or close with the level line) — and it is untouched because only `DivisionWindow` and the division bench draw one today. **`Legend`'s swatch has the same problem and is `DEPRECATED`**; `Tally`'s readout glyph does not, because it is deliberately a *mark* rather than a carrier ("Drawn, not a UnitTile").
- `ValueTile`'s non-text ("visual") representation mode is still a TODO. **`VariableTile` now has one** — `displayMode: 'visual'`, a crossed crate with no type on it — so the idea is no longer hypothetical, but a *number* said without type is the harder half and nothing has been built for it.
