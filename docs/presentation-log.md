# Presentation changes, and what they cost the game

> **Read this before wondering why the board no longer plays.** These changes were made
> to get the schematic looking right for a screenshot. Several of them remove or hide
> something the *game* needs. This file is the list to work back through when the
> prototype has to be playable again.

Each entry says what changed, where, why, and **what it broke**. Nothing here is a bug;
all of it is deliberate and all of it is reversible.

## 1. The unknown is the opening cargo, and it is drawn crossed

**Changed:** `requests.js` — the only request now reads
`in: { crates: 1, units: 0 }`, `displayMode: 'visual'`, `out: { crates: 1, units: 3 }`.
Previously `in: { crates: 0, units: 1 }`, `out: { crates: 0, units: 4 }`.

**Why:** the leftmost thing on the belt should be a variable carrier, not a unit, and it
should read as sealed rather than lettered so the board does not require reading `x`.

**Supporting change:** `VariableTile.cargoFace(displayMode, label)` is new — the single
place that turns a display mode into the face *cargo* uses. `Consist._makeCrate` and
`RequestBubble._layGroup` both go through it, so the deck and the customer's bubble can
no longer disagree about what the same value looks like.

**What it costs:** `out` was changed only to keep the request reachable, and the win state
has not been checked since. **Treat the target as unset.** With the tray as it stands
(`+3` and `×3`) the two reachable answers are `x + 3` and `3x`.

## 2. The work order is gone from the top of the sheet

**Changed:** `SchematicScene` — `_buildWorkOrder()` deleted along with its constructor
call, the two lines in `load()` that showed and filled it, and the now-unused
`RequestBubble` import.

**Why:** it restated the customer's request in the sheet's top margin, and the margin was
wanted for the legend below.

**What it costs — this is the big one.** `CLAUDE.md` calls the work order *"the part that
actually retires 'nothing on the board states the goal'"*. With it gone, **the target is
stated only at the counter**: the player has to put the drawing down and look at the
customer to remember what they are building. That is a real regression in playability, not
a cosmetic one.

Getting it back is not just re-adding the method — the legend now occupies the band. The
two need somewhere to coexist, or the goal needs a different home.

## 2b. The drawing pin is gone, replaced by a RETURN button — **resolved**

> This entry was the most severe in the file: hiding the pin left `booth.html` with no way
> out of the schematic. It has since been fixed properly rather than reverted, and the pin
> is not coming back.

**Changed:** `SheetPin` is no longer built. `SchematicScene._buildPin` and the `SHOW_PIN`
flag are gone, along with `putAway()` and the `this.pin?.reset()` calls that only existed
to un-latch it — and `booth.js` no longer calls `putAway()`. In their place,
`_buildReturn()` builds a `DebugButton` (new, `components/DebugButton.js`) labelled
`RETURN`, which emits the same `schematicclosed` the pin did. `layout.js` gains
`RETURN = { x: 1122, y: 284, width: 120, height: 40 }`.

**Why the pin went for good:** it was disliked independently of the collision with the
legend, and it had a real flaw — it put the way of *leaving* inside the thing you are
working on, drawn in the same language as the apparatus.

**Why a labelled button is not a violation of "no words".** The board's rule is that the
*drawing* carries no words: the drive is a lever, a station is a dashed outline, a verdict
is a colour. This control is not on the drawing. It sits on the table to the right of the
sheet, centred in the 196px of board the paper leaves, with 38px clear either side — and
a rectangle with a word in it reads as tooling rather than apparatus, which is the honest
signal for something that is not part of the machine.

`DebugButton` still takes its colours from the palette. "Debug" is about the shape being
outside the drawing's language, not a licence to hardcode a hex.

**State:** `game.html` passes `closable: false` and has no button, exactly as it had no
pin. `PIN` stays in `layout.js` marked deprecated, and `components/SheetPin.js` stays in
the tree — the same treatment `Legend` and `OperatorStand` get.

**Verified:** the button is at (1122, 284), interactive, clear of the sheet's right edge
at 1084, and a tap emits `schematicclosed` once. **Not verified: the lift/lower animation
end to end.** Driving it needs `requestAnimationFrame`, which does not run while the
preview pane is hidden; the shim used to force it wedged the renderer. The wiring is
identical to the pin's — same event, same listener, same `lower()` — but the round trip
has not been watched.

## 3. A `VariableLegend` in the top right

**Changed:** `SchematicScene._buildVariableLegend()` is new and runs where
`_buildWorkOrder()` used to. `layout.js` gains `LEGEND = { right: 968 }`.

Only the right edge is a constant: the row's width depends on the `=` glyph's metrics, so
the scene right-aligns off the object's own **measured row**. Measuring the container
instead puts it 10px out on both axes — a `VariableLegend` reserves padding around itself
for the attention ring, which is invisible until pulsed.

It runs past the drawing frame's right edge and into the paper margin, which is the pin's
corner (§2b). Vertically it is centred between the ruled border and the drawing frame,
not in the whole margin, because the border's zone ticks occupy the first 15px of paper.
Clearances as built: 14px below the ticks, 19px above the frame, 9px inside the right
border.

**And the sheet's top margin grew from 48 to 80 to hold it.** At 48 the band between the
zone ticks and the drawing frame was 33px against a 32px row — it fitted only by touching
both. Consequences, all checked on the live board:

- The drawing area loses a row: **29 x 13 cells**, was 29 x 14. `Grid` floors to whole
  cells, so 80 keeps it exact — an arbitrary margin would leave a part-row and a frame
  that no longer lands on the grid.
- **Nothing below moved.** The sheet's *height* is unchanged and the belt, the machines
  and the tally are all measured from the top of the paper rather than from the drawing
  area: deck still 288, machine tops still 224, grid bottom still 496.
- `Tally.rise` drops 240 → 208, so the rule above the bore is shorter. `depth` and
  therefore **capacity are unchanged at 208 and 30**, which is the number that would have
  mattered.

**Why:** the sheet said nothing about what a carrier is worth. `Legend` — the old `= 1`
key — is deprecated and no page draws it, so the paper had no key at all.

**What it costs:**

- **It is built once, from the request the scene was constructed with.** `load()` does not
  rebuild or update it, so a request with a different symbol or display mode would leave a
  legend making a claim about the wrong thing. Fine with one request; wrong with a list.
- **It is a `VariableLegend`, which is a spendable object, used here as a static key.** It
  has `compact()` and `hasCompacted` — it is designed to say its piece, hand its units to
  the crate, and stop being a claim. Nothing here ever spends it. If the conversion
  mechanic (`utils/convertVariable.js`) is wired up later, decide whether this legend is
  the one that gets spent or whether the key and the spendable claim are two objects.
- **It asserts `x = 5`, which nothing in the game currently uses.** No request, no machine
  and no grading knows that number. It is currently a drawing of a rule, not the rule.

## 4. The machine's operand boxes are hidden

> **Partly superseded for `+` and `−`.** Those two now load their operand into the hopper
> as the carriers themselves (`HopperLoad`), and `SHOW_OPERAND` does not apply to that
> drawing — it is always visible. The redundancy this entry was about is resolved the
> other way round instead: the *plate* gives the number up (`MachineFunction`'s
> `showNumber`) and the boxes state it, so the machine is still one statement rather than
> two. **The cost below therefore now applies only to a fold whose target is a `×` or a
> `÷`**, which the ordering rule (`FOLDABLE`) never produces — so on the current board the
> fold is visible again. Everything under this heading still stands for `×` and `÷`
> machines at rest, which draw an `Operand` and still hide it.

**Changed:** `MachineTile.SHOW_OPERAND = false`, applied as
`this.operand.visible = MachineTile.SHOW_OPERAND` where the block is built.

**Why:** the operator plate already carries the number in type, so the outline boxes above
the hopper said it a second time and the machine read as two statements.

**The block is hidden, not skipped** — it is still constructed and still holds the value,
so `setNumber`, `spend` and the fold all keep operating on a live object.

**What it costs:** **the fold is now invisible.** `CLAUDE.md` is explicit that an operand
had to become a collection of boxes rather than a number on a plate precisely so a `×`
could reach in and multiply it — *"you cannot extract three of a numeral"* — and the
travelling boxes are the whole of what makes precedence order readable. With them hidden,
`1 + 3 × 2` still computes correctly and still reverses the belt's rotation arrows, but
what the player sees is a machine's plate changing from `+3` to `+6` for no visible reason.

Either the boxes come back for the fold only, or the fold needs another way to show the
value moving.

## 5. The rule between the belt and the scale is heavier

**Changed:** `Tally.RULE_WIDTH` is new and set to `Tally.OUTLINE_WIDTH` (2.2), drawn at
full strength. It was `Sheet.RULE_WIDTH` (1) at `theme.frameAlpha` (0.55). The now-unused
`Sheet` import came out of `Tally`.

**Why:** a hairline was not enough line to hold the two halves of an equation apart, and
the pipe through it is drawn at 2.2 — matching it makes the rule and its aperture read as
one object.

**What it costs:** nothing functional. It does break the argument the original weight was
chosen for — that the rule *divides* the paper and so should be ruled like the sheet's own
frame rather than drawn like the apparatus. If the sheet ever gets other zone divisions,
they will not match this one.

## 6. One station instead of three

**Changed:** `SchematicScene` takes a `stations` option that caps how many of the derived
station cells are used; `booth.js` passes `stations: 1`.

**Why:** with one station the question is *which machine*, not which machine and in what
order. Two operators is the first lesson; arranging them is a later one, and three open
dropzones read as things missing rather than as places to put things.

**The kept stations are taken from the middle of the run, not the head of it.** A lone
station in the first cell leaves the whole belt trailing off to its right and reads as a
chain that was never finished; the same station centred reads as the one place something
goes, with an approach on one side and a run-out on the other. On the seven-cell run that
is cell 3 — the belt spans 40–756 and the zone's centre lands on 398, its exact midpoint,
with three cells either side.

**It is a cap on stations, not a shorter run.** The first attempt passed `cells: 5`, which
is the option already on the scene for this — but shortening the run moves the end of the
belt to 564 while the wall stays at 768, leaving 200px of bare deck and stretching the
pipe's reach from 34 to 226, so the equals sign becomes a 452px bar. **The belt has to
reach the wall and the wall does not move**; the surplus cell therefore stays in the run
as plain conveyor.

Worth keeping straight: `cells` and `stations` now both exist and read as if they do the
same thing. `cells` shortens the run — safe on `game.html`, strands the wall whenever the
tally is on. `stations` is the one to reach for on a board with a wall.

**What it costs:** nothing functional — the run is unchanged, the surplus cells simply
never accept a machine. The deck between the station and the wall is now four cells, which
is where the answer lies while it is read. **A one-station board cannot fold**, so the
precedence machinery (`utils/precedence.js`, `_fold`) is unexercised on `booth.html` —
which is convenient given §4 hid the boxes that make a fold legible, but means neither is
being seen to work.

## 7. A `0/15` readout under the scale

**Changed:** `Tally` draws a count under its foot — `0/15` and a unit mark — and takes a
`capacity` option; `layout.js` gains `TALLY.capacity = 15`.

**Why:** a pile five wide and several courses deep stops being countable at a glance long
before it is full, which is the problem the scale was built to have.

**The rating is real, not a label.** The paper allows thirty (`Tally.capacityIn(depth)`);
`capacity` rates the scale below that, and it is both what the readout counts towards and
what `admit` refuses past. A total nothing enforced would drift the first time a run made
sixteen boxes and read `16/15`.

**What it costs:**

- **It is the only number on the sheet.** The board's stated rule is "almost no words" —
  the legend's `= 1` and the operator on a machine's plate were the whole of the type on
  the paper. This is a third, and unlike those two it changes as you watch it.
- **The scale now holds fifteen, not thirty.** `admit` throws past it. Nothing on
  `booth.html` can currently produce that many, but the ceiling is half what the drawing
  supports, and the request list has to be written knowing it.
- Placed in the paper's bottom margin, below the drawing frame — the one band under the
  scale the plate can never travel into, so it cannot be collided with at any fill level.

## Summary: what to fix first

1. **The goal is unstated on the sheet** (§2). The target lives only at the counter, so
   the player has to leave the drawing to recall what they are building.
2. **The fold is invisible** (§4). Silent, and precedence is the board's hardest idea —
   though note §6: a one-station board cannot fold at all, so nothing exercises it.
3. **The request's target is unverified** (§1). Winnability is untested.
4. **The legend claims `x = 5` and nothing honours it** (§3).
5. **The scale is rated 15, half what the paper holds** (§7).

§1 and §4 are one-line reversals (the request data, `SHOW_OPERAND`). §2 is not: the legend
and the work order both want the top margin, and only one of them can have it.

**§2b is resolved** — the pin is gone for good and RETURN replaces it, so `booth.html`
loops again.
