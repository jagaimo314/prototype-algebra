# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — production build
- `npm run preview` — preview the production build

There is no test suite, linter, or type checker configured in this project. There is no `vite.config.js` either, so `npm run build` only bundles `index.html`; the other three HTML entry points below are dev-server only. `.claude/launch.json` has `autoPort` enabled, so the dev server may land on a port other than 5173.

## Entry points

Six separate pages, each with its own script, sharing the same component modules. **The harnesses live in `test/` and the game's own front doors sit at the root** — that split is the whole reason the folder exists.

| Page | Script | Purpose |
| --- | --- | --- |
| `index.html` | `main.js` | **The front door.** An empty table with one button on it, which goes to `booth.html`. A placeholder for a start screen and nothing else — this page used to be an older single-station board, and that board is gone. |
| `test/animation-test.html` | `test/animation-test.js` | Three machine rigs side by side (`+3`, `×3`, and `×3` on a variable) with Reset buttons, for iterating on a machination animation without dragging tiles through the whole game. |
| `test/schematic-test.html` | `test/schematic-test.js` | **The board cut down to one expression.** The same `SchematicScene` the live pages mount, asked for a **five-cell run**: an unknown in the first cell, two open stations, and a `+2` and a `×2` on the table. The smallest board that can ask the game's question — `x + 2 × 2` and `x × 2 + 2` are the same two machines in a different order and are not the same value. One Reset button, because a placed machine is committed. **`machinations` is on here and nowhere else** — a `+` plays `AdditionWindow`, a `×` is still three dots. No tally: see the script for why a short run and the wall don't share a sheet. |
| `test/variable-test.html` | `test/variable-test.js` | **The unknown, on its own.** Bare paper, two draggable `VariableTile`s 400px apart on a common line at the size they are on the board, a `VariableLegend` in the bottom-left, and two HTML buttons: `Play`, and one toggling both tiles' `displayMode`. **`Play` converts them in turn** — the first spends the legend, the second is handed the same legend and skips its half on its own. Two carriers rather than one is the case that matters, and the page is otherwise empty because everything it does now lives in `VariableLegend` and `convertVariable` (see below). |
| `game.html` | `game.js` | **The board, on its own.** A run of conveyor segments broken at each station, a consist standing in the first cell, open cells a machine can be dropped straight into, and a drive lever that runs it in precedence order. Nobody is asking for anything: no request, no goal, no verdict. |
| `booth.html` | `booth.js` | **The game.** A customer at a service window asks for something; the docket on the desk opens the board above, where you build the answer. |

`game.js` and `booth.js` mount the *same* `SchematicScene` — the board is one implementation with two front doors. `game.html` is the place to iterate on the belt without a room around it, which is why it stays.

**There is one board now.** `main.js` used to carry a second, older one — a single station, one operation, levels from `puzzles.js`, a verdict washed over the output row — and it was retired rather than maintained, because two boards meant two answers to every question about how the game works and the older one was the one behind `index.html`. A harness is the cheapest way to see a new component: one page, one thing on it, no board around it.

## Design direction

The board is a **drafting table** with a **drawing sheet** pinned to it. The drawing is patent-style line art: outlines, hatching, no fills and no colour beyond the palette. Machines sit on cards on the table; the player drags one onto the sheet. Three rules the current design follows deliberately:

- **Almost no words.** No HUD, title, instruction, or button copy anywhere. The only text on the board is the operator glyph on a machine's plate and the stencil on a crate's face — a `Legend`'s `= 1` is drawn the same way but nothing currently puts one on the sheet. The game is meant to be learned by experimenting, so new affordances should be shapes and states, not captions.
- **Fixed layout, scaled — never reflowed.** See below.
- **One palette, two sheets.** Every colour comes from `theme.js`. Nothing hardcodes a hex.

## Architecture

A PixiJS (v8) prototype. There is no framework or state-management abstraction beyond Vite — each entry script wires everything together directly on the Pixi stage.

### Where files live

Five places, and the split is by *what a module is*, not by what it's for:

- **`components/`** — every class that **draws** itself. All of these are Pixi `Container` subclasses: `Tile` and its descendants, the board furniture (`DraftingTable`, `Sheet`, `Grid`, `Legend`, `VariableLegend`, `Dropzone`, `MachineCard`, `SheetPin`), the run (`ConveyorBelt`, `Crate`, `Consist`, `DriveLever`, `Ledger`, `Tally`), the machine parts (`MachineDrawing`, `MachineFunction`, `MachineTile`, `Magazine`, `Operand`), the machination windows, and the room (`Booth`, `Desk`, `Customer`, `Docket`, `RequestBubble`).
- **`scenes/`** — a class that **composes** components into a playable view: `SchematicScene`, `CounterScene`. These are Containers too, so the component test alone doesn't separate them — the distinction is that a scene is a composition root, the job an entry script used to do at module scope. There are two of them now and something has to hold both, which is the whole reason this folder exists.
- **`utils/`** — the modules that are a function rather than a class: `animate.js`, `applyMachine.js`, `convertVariable.js`, `machineAdjacency.js`, `precedence.js`, `puzzle.js`, `request.js`, `resolution.js`.
- **the root** — the entry scripts (`main.js`, `game.js`, `booth.js`) beside their HTML, plus the plain-data modules they read: `theme.js`, `layout.js`, `puzzles.js`, `requests.js`. Those are neither drawings nor behaviour, which is why they stay out of the folders.
- **`test/`** — the harness pages and their scripts, together: `animation-test`, `schematic-test` and `variable-test`. A harness is an entry point like any other and Vite serves it the same way; it lives here only so the root stays the game's own front doors. **Its imports reach back out with `../`, and its `<script src>` is relative (`./name.js`)** — that is the whole cost of the move, and it is also why a harness has to be opened through the dev server rather than off disk: a `file://` page can't resolve `pixi.js` and comes up blank.

A new module goes wherever that test puts it: if it draws, it's a component; if it composes a view, it's a scene; if it exports functions, it's a util.

**A scene is handed what it needs and emits what happened.** `SchematicScene` takes the stage (because `Tile` follows drags with a stage-level listener) and a request; it emits `runcomplete` and `schematicclosed`. It does not know who asked or whether the answer was right. `CounterScene` owns the customer and the docket and emits `docketopened` / `docketdelivered`; it does not know any arithmetic. `booth.js` is the only file that knows both — it owns the stage, the transition and the grading, and nothing else.

### Naming: a machine is not a factory

**One unit that performs one operation is a `Machine`.** A *factory* is what you get by composing several of them — it is the whole assembly, not a part of it. Everything the board currently places is a single machine, so nothing in the codebase is named `Factory` any more: `MachineTile`, `MachineFunction`, `machineAdjacency.js`, `applyMachine.js`, `MachineDrawing`, `MachineCard`.

Reserve "factory" for when chaining lands (see the rough edges) and there is an actual composition to name. Reaching for it to mean "the thing in the station" is the mistake this naming exists to prevent.

### Theming

`theme.js` exports two palettes of identical shape — `SCHEMATIC` (ink on off-white paper, the default) and `BLUEPRINT` (pale lines on navy) — plus `theme`, the active one. **Every drawing module imports `theme` and reads colours from it.** Switching the whole board to blueprint stock is a one-line change at the bottom of `theme.js`; adding a hardcoded colour anywhere else breaks that.

Note that palettes are read at module load, so `UnitTile.DEFAULT_COLOR` and friends are resolved once at import time. Swapping palettes at runtime is not supported and would need those statics to become getters.

**The room is a third group, spread into both palettes with identical values.** `ROOM` (`room`, `roomShadow`, `roomLight`, `roomDeep`, `outside`, `glass`, `figure`, `figureEdge`) is the booth's flat blocked colour — deliberately not paper and ink. It is spread into `SCHEMATIC` and `BLUEPRINT` alike because the palettes have to share one shape, and the values are the same in both on purpose: the sheet changes stock when the palette switches, the room the sheet is lying in does not.

One counter-intuitive value worth not "fixing": **`figure` is lighter than `outside`.** A silhouette against the night is the obvious reading and it does not work — at the same value as what is behind them, with the glass muting both, the customer disappears. The booth's own light falls on whoever is at the glass; the night is not lit.

### The fixed board

**Every page** draws against a **fixed logical board of 1280 × 800** and scales the whole stage to fit the window:

```js
const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);
app.stage.scale.set(scale);
```

`layout.js` holds every coordinate on that board — sheet, grid, cards, belt, tally, lever, booth, desk. **Positions belong in `layout.js`, not scattered through the entry scripts.** Nothing reflows: the composition is identical at every window size, letterboxed against `theme.backdrop`.

Three consequences worth knowing:

- `app.stage.hitArea` has to be expressed in the stage's own (scaled) space, not `app.screen`. `fitStage()` recomputes it on every resize — get this wrong and `Tile`'s stage-level `pointermove` stops firing the moment a drag leaves the board.
- The scale makes `toGlobal`/`toLocal` round-trips return fractional pixels. That matters — see "The rounding trap" below.
- The scale is also why text needs its resolution set by hand — see below.

### Resolution

The board is thin vector line art on a stage that is almost always scaled, which is the worst case for a renderer left at Pixi's defaults (`resolution: 1`, `antialias: false`). **Every entry script initialises the app the same way** and none of them should stop:

```js
await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
```

`autoDensity` is not optional alongside `resolution` — it is what keeps the canvas's CSS size at the window size while the backing store grows. The HTML pages don't size the canvas themselves, so nothing fights it. `antialias` is MSAA on the root framebuffer, which is what the 45° hatching and the barrel curves need; the graphics masks are stencil masks rather than render textures, so they don't lose it.

**Text is the exception to all of it.** A `Text` bakes itself to a texture at the *renderer's* resolution and never sees the world transform, so the stage's scale is invisible to it — at any scale above 1 every label is a small bitmap stretched up. `utils/resolution.js` is the one place that knows the product:

- `fitStage()` calls `setTextResolution(app.renderer.resolution * scale, app.stage)`, which walks the tree and re-bakes what already exists.
- **Every `new Text(...)` passes `resolution: textResolution()`.** Both halves are needed: plenty of text is created long after the last resize — a machine dropped into a cell, a ledger row written mid-run — and would otherwise bake at 1.
- `watchDevicePixelRatio(app)` re-resolves the renderer when the window moves to a monitor with a different density. `resizeTo: window` only re-*sizes*; it keeps whatever resolution the renderer was initialised with.

If line quality still isn't enough, the next lever is supersampling — `resolution: (window.devicePixelRatio || 1) * 2` — which costs 4× the fill and needs no other change.

### The board, front to back

- **`DraftingTable`** (`components/DraftingTable.js`) — the full-bleed wood surface. Grain is slanted translucent streaks from a seeded LCG, so the same table is drawn every run without needing a texture.
- **`Sheet`** (`components/Sheet.js`) — the paper. **Owns its `Grid`** and exposes it as `.grid`; `getGridOrigin()` returns the grid's top-left in sheet coordinates. Draws a ruled border with zone ticks (no lettering) and a stepped edge falloff — a single translucent rect for the falloff leaves a visible hard seam.
- **`Dropzone`** is a child of the sheet, so it travels with it. (`Legend` — the sheet's `= 1` key — is drawn the same way, but **nothing puts one on the board at present** and the file is marked DEPRECATED: `main.js` was its only caller and the conveyor board has never had one. That leaves the sheet saying nothing about what a carrier is worth, which is a gap rather than a decision.)
- **`MachineCard`** (`components/MachineCard.js`) — the card a machine rests on. **Background only.** The `MachineTile` is a stage sibling positioned on top via `card.getTilePosition(size)`, so dragging never crosses coordinate spaces mid-gesture.

### The machine drawing

**`MachineDrawing`** (`components/MachineDrawing.js`) is the machine, drawn in Pixi Graphics as line art: hopper, hatched body, legs and feet, inlet and outlet stubs with flanges, and a blank operator plate.

- Everything is authored in a **128-unit box** (`MachineDrawing.NOMINAL`) and the container is scaled to whatever `size` the caller asks for, so proportions hold at any tile size.
- Hatching is long 45° diagonals clipped by a mask, because Pixi has no hatch fill. Both the diagonals and the clip take the body's height, so they follow a `mounted` body down on their own.
- `mounted: true` is the **only** thing that changes the authored geometry, and it changes exactly one number: the body's lower edge, from `BODY.y + BODY.height` (92) to `RUN_BASE` (144). Ports, hopper, plate and stubs stay where they are, which is what keeps the port line on the crate's centreline. See the conveyor board below for why the base lands where it does.
- The **paper-coloured fills are load-bearing** — they are what conceals a carrier that has travelled inside the body. Don't make them transparent.
- `MachineDrawing.plateCentre()` reports where the operator plate sits (offset right of centre, to clear the hatching). `MachineTile.addMachineFunction` uses it rather than assuming the tile's midpoint.

**There are no runtime assets.** The pixel-art machine sprite is retired; nothing calls `Assets.load` any more. `assets/` and `public/assets/` still hold the old Aseprite sources and PNGs, but no code references them.

### Placement: the station gate

There is exactly one legal position on the sheet:

- **`Dropzone`** (`components/Dropzone.js`) draws an unoccupied station — a dashed outline of what fits, with port stubs where a machine's inlet and outlet will land. It is a *target*, never a parent: it only reports whether a dropped tile landed close enough.
  - A station is **not necessarily square**. `SchematicScene` gives it `height` and `portY` so it runs from the machine's top down to the deck and stops, with the bottom edge left open — everything below that is inside the belt, and an open outline reads as a gap in the run rather than a box buried in it. Omit both and you get a full-height square with its stubs at the midpoint, which is what the retired single-station board wanted; nothing asks for it now.
- `accepts(tile)` is true when the tile's top-left lands within `Dropzone.FORGIVENESS` (32px) of the station's own on both axes, **plus however far the grabbed shape overhangs the tile** — read off the tile's `hitArea`, which `MachineTile.attachCard` sets to the card's full bounds. A machine still in the tray is a 128px drawing on a 168px card, so its reach works out to 52px; once the card is shed the overhang goes to zero on its own. Measuring only the drawing inside the card asked for a precision the board never advertised.
- On `tiledragend`, `SchematicScene` either snaps the machine exactly into the station and commits it, or tweens it back to its card. Accepted machines get `eventMode = 'none'` — dragging one back out mid-animation would strand the sequence.

**Nothing on the board snaps to a grid.** `snap.js` used to hold `getSnapPosition` and the sandbox page was its only caller; both are gone. The `Grid` inside the sheet is purely visual — and, since the sandbox was also the only thing that ever wanted ruled squares, `Grid` now draws dots and major rules only.

### The rounding trap

`Dropzone.getOriginIn(space)` rounds its result. This is not cosmetic. `machineAdjacency.js` compares tile edges with `===`:

```js
const touchesLeftEdge = unitTile.x + unitTile.unitSize === machineTile.x;
```

Once the stage is scaled, an unrounded `toGlobal`/`toLocal` round-trip comes back a hair off whole pixels, the equality fails, and the machine sits perfectly in the station while silently never reading as adjacent. **Any new placement target must produce integer coordinates**, or that comparison has to be loosened.

### Tiles

- **`Tile`** (`components/Tile.js`) is the base class for all draggable objects. **`unitSize` is free-form.** It used to be required to be a power of two, so tiles stayed commensurate with the grid they snapped to; nothing snaps to that grid any more — it is purely visual, and nothing calls `snap.js` at all — so the check was costing the board sizes it wanted and has been removed. A machine in a conveyor cell is 96px because of it. Drag-follow uses a **stage-level** `pointermove` listener (not the tile's own), so drags keep tracking the cursor even when movement outruns the tile's hit area between frames. On `pointerup`/`pointerupoutside` it emits `tiledragend` with itself as the payload. `setColor()` redraws the fill rather than using Pixi's `tint`, which multiplies and so can't produce a true neutral gray.
  - **`UnitTile`** — **32px**, the carrier. Unlabelled; the `Legend` says what it's worth. **Exactly a `Crate`, and that is the point.** It used to be three quarters of one, so a carrier worth one read as smaller than a crate carrying an unknown; the `Tally` ended that. The scale weighs the run's output in courses of five and drops its plate by one box each time, and a plate whose step depends on which kind of thing happened to land on it is not a scale. One box, one step, one course, whatever the box carries. So the two are now told apart by their **drawing** — a unit is a solid ink square, a crate is paper-filled with a frame and a stencil — and never by their size. `Legend.SWATCH_SIZE` is read off `UnitTile.SIZE` for the same reason.
  - **`ValueTile`** — 32px, carrying an explicit numeric `value` as a text label. Only `animation-test.js` uses it now.
  - **`VariableTile`** — a tile whose `value` is a symbol (`'x'`) rather than a number, and **drawn as a `Crate`**. There is one drawing of the unknown on this board and the crate is it: a carrier the player can pick up and one standing in a cell are the same object in the player's hands, so the old hollow square — the same idea with a second picture — is gone. Its size is read off `Crate.HEIGHT` the way `UnitTile.SIZE` is. It is a plain `Tile` and no longer a `ValueTile`, because `ValueTile` exists to write a *number* across a tile and would put a second copy of the symbol under the crate's stencil. Two consequences: the symbol still travels in `value`, so it survives `MultiplicationWindow`'s `new tile.constructor(stage, { color, value, displayMode })` — and it is passed down to `super` as well, since `_createVisual` needs it before any field here is assigned. And `setColor` **tints** rather than repainting a fill (line art on paper has no single fill to repaint), leaving the default alone rather than multiplying the ink into itself.
    - **`displayMode` is how the unknown states itself**, and the two modes are the same crate with a different face. `'symbolic'` (the default) sets the symbol in the middle of a **braceless** panel; `'visual'` draws no type at all and crosses the panel corner to corner in a heavier stroke. They are alternatives, never layers — the cross occupies exactly where the symbol stands — and each mode leaves the other's mark off rather than hiding it. The braceless panel is what lets the symbol sit in the centre at all: a crate's usual diagonal runs straight through it, which is what `Crate`'s off-centre stencil placement exists to dodge.
    - It is a **property, not just an option**: assigning it rebuilds the face and touches nothing else — same tile, same position, same `value` — which is what keeps "a crossed crate opens into a symbol" a drawing problem rather than a bookkeeping one. `variable-test.html` toggles it.

### An unknown opening

Two modules, and they do not know about each other — joining them is the util's whole job, so a legend can be drawn or pulsed or read with none of the animation coming with it.

- **`VariableLegend`** (`components/VariableLegend.js`) — what an unknown is *worth*, stated in carriers rather than in a sentence about carriers: a variable, an `=`, and the collection it stands for, packed flush the way a `Consist` packs a row. **Not the `Legend` component** — that is the sheet's key (a swatch worth one, true of every carrier on the paper); this is a claim about a particular value, and it is **spent**. `pulse()` rings it (scale only, struck on at full strength, fading only as it leaves); `compact()` files the units left into the crate that has been standing for them and then retires the `=`, since a sign with nothing on its right is no longer relating anything. `hasCompacted` is the difference made checkable, `compact()` is idempotent, and `{ compacted: true }` builds one that already spoke.
  - The key is added to the container **last**. That is the entire hiding mechanism: the units are exactly a crate's size and land exactly on it, so nothing fades or shrinks — five boxes go in and the drawing shows one.
- **`utils/convertVariable.js`** (`convertVariable(tile, legend)`) — the claim being spent on a carrier: pulse the crate, burst the legend's own count of units out of it (straight up together, then over an arc into a single row above), hold, and fade the crate away. **The row is not a replacement for the crate, it is the same value written the other way**, which is why the crate goes *after* the row is standing and not during. Returns the units and hands ownership over — they are left on the tile's own parent.
  - **The second conversion against the same legend skips the legend's half**, because `hasCompacted` is already true. The caller doesn't have to know which conversion it is running, which is what makes a board of several unknowns one loop rather than a special case.
  - Two things it handles so callers don't: it swaps the tile's pivot to the centre for the pulse and puts it back (scale grows about the pivot, and a `Tile` hangs from its top-left, so a pulse left alone swells out of the corner), and it inserts the new units at the tile's **own index in its own parent**, so they start behind the crate whatever container it is standing in. `Tile.stage` exists for this — anything making tiles on a tile's behalf needs the same stage, and reaching into `_stage` would be worse.
  - **`MachineTile`** — **96px**, read off `MachineDrawing.RUN_SIZE` rather than declared. Line art is illegible at 64 — the hopper and hatching vanish — and 96 is the floor that still reads. It is also the conveyor's cell pitch, so the shorter the machine the more operations fit on a run; that is what bought the extra cells. The size lives on the *drawing* because `MachineTile` imports `MachineDrawing` and the dependency can only run one way, and because the machine's mouth is derived from the same number. Its visual is a `contentLayer` (for a passing carrier) with a `MachineDrawing` on top. `MachineTile.portOffset()` reads the port line off the drawing rather than assuming half the tile, and `new MachineTile(stage, { legs: false, mounted: true })` is the belt-mounted variant — **96 wide but 108 tall**, the one tile on the board that is not square. `tileHeight` carries that; see the conveyor board.

`Tile`'s constructor passes its **whole option bag** to `_createVisual`, not just `color`. A subclass's visual can need more than a colour — `MachineTile`'s `legs` — and it has no other way in, because `_createVisual` runs from `Tile`'s constructor before any subclass field has been assigned.

`Tile`'s stroke colour is still the unthemed `0x2c3e50`. It was left that way to keep `Panel`'s slots pixel-identical; `Panel` has since been deleted, so **there is now nothing stopping this being themed** — it is simply a hex nobody has moved yet.

### How value is represented

**A value is a collection of tiles, not a number written on one tile.** The row a
machine emits *is* the quantity, read by adding its terms together. This is the
single most important idea in the codebase and everything downstream assumes it:

| input | machine | output row | reads as |
| --- | --- | --- | --- |
| `x` | `+3` | `[x, 1, 1, 1]` | `x + 3` |
| `x` | `×3` | `[x, x, x]` | `3x` |
| `5` | `+3` | `[5, 1, 1, 1]` | `8` |
| `5` | `×3` | `[5, 5, 5]` | `15` |

Three consequences that are easy to get wrong:

- **Coefficients are free — don't add one.** There is no `2x` tile and there
  shouldn't be, because two `x` tiles side by side already *is* `2x`. Any urge to
  put a `coefficient` field on a tile is a sign of having slipped back into
  thinking of a value as a single scalar.
- **Unlike terms are allowed to coexist.** `[x, 1, 1, 1]` is a perfectly good
  unsimplified result; nothing has to collapse it. That's what leaves room for
  "combine like terms" to become a player action later rather than an invisible
  step.
- **`MultiplicationWindow`'s `new tile.constructor(...)` stamping is
  load-bearing.** Copies must match the input's class so a variable multiplies
  into variables. Replacing it with a hardcoded `new UnitTile(...)` would break
  variables and `ValueTile`s alike.

Correspondingly, `AdditionWindow` extruding plain `UnitTile`s is correct for
every input type: `+3` means three more units on the belt whatever arrived.

### Machine application flow

1. **`utils/machineAdjacency.js`** (`checkMachineAdjacency`) tests a tile against a set of `MachineTile`s for exact flush contact with the **left edge** plus vertical overlap. On a match it waits 300ms, reparents the tile into the machine's `contentLayer` (preserving on-screen position), tweens it to the machine's centre over 2s, then calls `applyMachine`. Resolves to the produced tiles, or `null` if nothing was adjacent. The travel target is centred on **both** axes so the carrier runs along the machine's port line into the body, where the drawing's opaque fills hide it.
2. **`utils/applyMachine.js`** dispatches on `machineFunction.operator` (`'+'` and `'×'`; anything else resolves `null`), positions the matching window above the machine, awaits `showMachinations()`, destroys the window, and returns the output tiles.
3. **`MachinationsWindow`** (`components/MachinationsWindow.js`) is the base "thinking bubble": a 320×200 rounded rect drawn in the sheet's own paper stock, so it carries an ink outline to separate it from the sheet underneath. Its base `showMachinations()` only animates three dots — subclasses override it entirely.
   - **What arrives is `cargo`, and it is a `Tile`, a `Consist`, or nothing.** A tile is the single-station case and the window **takes ownership of the actual tile** (not a copy), so it is the one that leaves through the outlet. A row is the conveyor's case and the window owns **nothing**: the run's real cargo is inside the machine and masked, the scene rebuilds it at the outlet itself, and what the bubble shows is a `Consist` built to be looked at and destroyed with it.
   - That difference is exactly one thing downstream — **who emits the output** — which is why `carriesRow` is asked by name and why `AdditionWindow` skips `_emergeFromMachine` when it has a row.
   - A `Tile` hangs from its top-left; a `Consist` stands on the deck at its row's **centre**. `widthOf` / `leftOf` / `xForLeft` / `_restY` / `_standOn` reconcile the two origins once, in the base, so a sequence is written in left edges and widths and never asks which kind it got. (`xForLeft` exists as well as `leftOf` because a `tween` has to be handed the object's own `x`.)
   - **The belt inside it is the board's own `ConveyorBelt`**, scaled to half, not a bar drawn to look like one. What a machine is doing to a row should be in the same hand as the run the row came off, and there is no second drawing of a conveyor to keep in step. Scaling halves the line weights too, which is correct for a mechanism this size; an instance-level radius is the lever if it ever stops reading.
   - Two things are **derived rather than written down**, and both are the kind that silently rot: the cell pitch is whatever makes the drawn belt exactly the bubble's width (so the run reaches both edges however many cells it is cut into), and the magazine's floor is the deck less a carrier's height, so a unit crossing to the exit passes under the gauge instead of through it. `MachinationsWindow.BELT.clearance` is the gap left under the belt's lowest part — `ConveyorBelt.depth` reports where that is — so the run no longer sits *in* the bubble's bottom edge.
   - `conveyorBeltY` is still the deck line, because a `ConveyorBelt`'s own origin *is* its deck. Subclasses' `_restY` needed no change.
4. **`AdditionWindow`** and **`MultiplicationWindow`** both add a masked `beltLayer` and end with the same two-phase handoff: `_clearBubble` slides the row right until the mask hides it, then `_emergeFromMachine` reparents each unit onto the **stage behind the machine tile** and slides it out to the right. That handoff is what lets output survive the window being destroyed.
   - `AdditionWindow` drops `number` units from an extruder, shifting the row right after each, then moves what arrived in beside them. Output is `number + 1` tiles. **It takes a row as well as a carrier** — `+n` extrudes plain units whatever arrived, so nothing about the sequence depended on the input being one thing, only the arithmetic of where its edges are. A row wider than the gap between the margin and the drop point is pushed left off the bubble and cut by the mask, rather than having units land on top of it.
   - `MultiplicationWindow` grabs the input with a claw, grays it as a template, and stamps `number` copies via `new tile.constructor(...)` (so a `ValueTile` stamps `ValueTile`s). Output is `number` tiles. It drives its arm via `Ticker.shared`; that listener is removed at the end of the sequence.

Both order their exits **LIFO** (last created leads, original leaves last) via `EXIT_STAGGER_MS`.

### Levels

**`puzzles.js` and `utils/puzzle.js` are the retired board's level format. Nothing imports either one, and both are marked DEPRECATED at the top of the file.** `puzzles.js` is a list of `{ math, x, isUnknown, options }` — one operation written against `x` — and `puzzle.js` parses an entry into `{ operator, number, expected, … }` and grades a produced row against it with `rowValue` / `isCorrect`. They are kept for the authoring shape rather than the code: `requests.js` states a request as `{ in, out }` collections, which is the model the board actually runs on, but it says what a *customer wants* and not what a *lesson is*, and a chapter list will need the second. **`components/Legend.js` carries the same marker** for a different reason — see the board front-to-back.

### The conveyor board

**This is the game.** `game.js` composes it, and the mode is **building an expression and running a consist through it** — later, solving for an unknown by **rebuilding the chain with the inverse operations**, rather than reversing the drive and inverting each machine in place. That is a deliberate change of plan: reversal-in-place was cheap precisely because the run was a strictly sequential pipeline, and precedence order ends that. Making the player build the undo is more interaction and more of the actual lesson, so it is worth the trade rather than a consolation for it.

There is no separate place to compose a chain. **The cells of the run are the stations**: a machine is dragged out of the tray on the table and dropped straight into an empty cell. What the player builds is the thing that runs.

- **`ConveyorBelt`** (`components/ConveyorBelt.js`) — a chain-and-flight conveyor with a barrel at each end. Length is **variable and expressed in cells**, not pixels: `new ConveyorBelt({ cells: 5 })`. Its local origin is the left barrel's axis **at deck level**, so `cellCentre(i)` returns a standing place with `y = 0` and cargo needs no vertical offset.
  - The flights are the point. They divide the run into cells of a fixed pitch, so a crate is *in* a cell rather than somewhere along a surface — position can be counted instead of measured. A flight stands at every boundary, `0..cells`, including one over each end barrel.
  - **It has no supports.** The run is drawn as a floating elevation, and so is everything else on the sheet — there is no ground line anywhere on this board. Machines stand *in* the run rather than beside it, and legs below the frame competed with the thing the player is looking at.
  - **`layout.js` passes `cellPitch: MachineTile.SIZE`, not the class default of 64.** A cell has to be exactly one machine wide, or a machine straddles two cells and a flight runs straight through its operator plate. That is also what makes one cell one operation one ledger row. **It is read off the machine, not written down** — the two were separate literals until the machine went to 96, which is precisely the drift the import prevents. That import is the one thing `layout.js` pulls in; nothing it reaches imports `layout.js` back.
  - **How long the run is depends on whether anything is standing in the sheet's right-hand column.** A belt is `cells * cellPitch + 44` wide, and from `BELT.x = 40` the drawing area leaves 920 — so at a 96 pitch nine cells fit (908) and ten do not. Taking the right-hand column stops the run around x = 780 and costs it two cells — hence `BELT.cells` (9, the full run) and `BELT.cellsWithColumn` (7). **Two features want that column and only one may have it**: the `Ledger` and the `Tally`. `SchematicScene` throws if both are asked for, in the same register as the odd-cell-count check. The scene picks a length and derives everything else from it.
  - **The run is broken where a machine stands, and nowhere else.** `SchematicScene.segments` is one `ConveyorBelt` per unbroken stretch of open cells — an empty board is a single belt the whole length of the run, and `_rebuildSegments()` splits it the moment a machine lands. A continuous belt could not do everything the run asks: operations happen in precedence order, so at any moment one stretch works while the rest holds still, and a stretch handing an operand back upstream is genuinely **running the other way**. One belt has one direction and one drive; segments have one each. `ConveyorBelt.setDirection()` exists for exactly that and only redraws the rotation arrow.
  - **But an empty station is not a break.** Breaking at every station regardless left a 52px hole in the run with a dashed outline hanging over it, which reads as damage rather than as a place something goes. The conveyor runs straight through every open cell instead.
  - **What makes that free is `SEAM_GAP`'s arithmetic.** A belt of n cells standing at `BELT.x + from * pitch` puts its own `cellCentre(i)` at exactly `_cellX(from + i)`, because a seam consumes exactly one pitch. So a cell keeps its place whether the run is one belt or five, and nothing downstream of `_cellX` needs to know which it is — which is why `_rebuildSegments` can destroy and redraw the whole run on every placement without moving anything.
  - **The alternation is why cells are odd.** Belt, station, belt, station, … belt — a seam needs conveyor on both sides of it, so stations are the odd cells and conveyors the even ones, and **k operations costs `2k + 1` cells**. `SchematicScene` throws on an even count rather than drawing a run that ends on a seam. Nine cells is four stations; seven is three.
  - **The fit is checked, not hoped for.** At a 96 pitch the seam is 52px (`pitch − 2 × OUTER_RADIUS`) and the machine standing over it is 96 wide, so its body closes the join and its inlet stub sits over the barrel feeding it. Verified on the live board: empty, one belt at x = 40 running 908 to x = 948; with machines in cells 3 and 5, segments `0..2` (x = 40), `4` (x = 424) and `6..8` (x = 616), and the machine bodies at 179–233 against seams of 180–232.
  - **The stations are derived, not listed.** First cell is where the consist starts, last is the exit, everything between on an odd index is a station — `SchematicScene.stationCells`. A longer run is one number to change, not several places to keep in step.
  - **`cells` overrides the length**, which is otherwise a property of the board (nine, or seven with the right-hand column taken) rather than of the request. It exists so a caller can ask for a *shorter* run: a lesson with two operations in it wants two stations, and four open stations with two machines on the table reads as three things missing rather than two things to place. `test/schematic-test.js` is what asks. It goes through the same odd-count check, so an impossible run still fails loudly.
  - **`_cellX` is computed against the run as a whole**, not asked of any one segment, so a cell has the same place whether a conveyor is standing in it or a machine is. Station origins still go through `Math.round` — the rounding trap has not moved.
  - **`ConveyorBelt.SEAM_GAP` is why two belts don't touch.** Butting them together puts the two end flights only `2 × OUTER_RADIUS` apart — a visibly short cell at the join. Standing them `SEAM_GAP` apart keeps every cell the same width, and that gap is exactly the span anything bridging a join would have to cover. Note what it buys: a run broken at a seam is **exactly as wide** as an unbroken one of the same cell count, because the seam consumes one whole pitch. Splitting a belt costs no width at all.
  - The band is a **true ring** — the loop's interior shows the stringer and rollers through it, so filling the middle would erase the frame. Pixi has no hole fill, so it is built from two straight runs plus a sampled half-ring polygon at each end.
  - `direction` only turns the rotation arrows around. Nothing else about a conveyor changes when it runs the other way, which is the whole reason the inverse is cheap to draw.
- **`Crate`** (`components/Crate.js`) — the cargo, with its value stencilled on the face. **32 × 32**, down from 42 when the machine went to 96 — and **exactly a `UnitTile`**, which grew to meet it when the `Tally` arrived. A crate and a unit are told apart by their drawing, never by their size; see `UnitTile` above for why the scale requires that. Local origin is **bottom-centre**, so `crate.position.set(...belt.cellCentre(i))` stands it in a cell with no arithmetic. **It is not a `Tile`** — not because of the old power-of-two rule, which is gone, but because nothing on the belt is draggable. Where a crate does have to be dragged, `VariableTile` **composes** one rather than subclassing it: the drag behaviour is the tile's, the face is the crate's, and there is still only one drawing of a crate.
  - **`brace` and `labelPlacement` are what let one crate carry two faces.** `brace` is `'single'` (the diagonal that makes a box read as a crate), `'cross'` (both diagonals, in the heavier `CROSS_WIDTH`) or `'none'`; `labelPlacement` is `'stencil'` (off-centre, in the clear triangle above the diagonal) or `'centre'`. The pairing is not free: a centred label needs `'none'`, because the usual diagonal runs straight through where it would stand. Both default to what the belt's cargo has always drawn, so nothing on the run changes.
  - **`Crate.HEIGHT` is the authority and `MachineDrawing.PORT_HEIGHT` is derived from it** — a machine's mouth is cut to the cargo, so a crate reads as fitting the pipe it travels through. Changing the crate is now the whole change; the mouth follows.
  - **The derivation is the interesting part.** `PORT_HEIGHT` is in NOMINAL units, which are pixels only while a machine is drawn at `NOMINAL` — and one standing in the run is drawn at `RUN_SIZE` (96 of 128). So the mouth is authored at `Crate.HEIGHT × NOMINAL / RUN_SIZE`, scaling *up* by the reciprocal so it comes out a crate tall on the sheet. Declaring it flat, as it used to be, silently made the mouth three quarters of a crate the moment the machine shrank. `MachineDrawing` imports `Crate` for this; the cycle runs the other way (`MachineTile` → `MachineDrawing` → `Crate`) so it is safe.
- **`Consist`** (`components/Consist.js`) — what the belt actually carries: a row of crates and unit tiles standing together on the deck and moved as one. It takes a **`displayMode`** alongside `label`, so the run's unknowns can state themselves as a crossed crate instead of a stencilled `x` — the same choice a `VariableTile` makes, mapped in one place by `VariableTile.crateFace`. **Only the crossed face is shared**: a tile's *symbolic* face drops the diagonal so the symbol can stand in the middle of a clear panel, while cargo keeps the brace and corner stencil that make a crate read as a crate on the deck. A crate takes both when it is made, so `load` empties the row before setting either. This is "a value is a collection of tiles" put on a belt — crates carry the unknown, units are worth one each, so `x + 3` is a crate and three units and `2x + 6` is two crates and six units. Like `Ledger` it knows **nothing about arithmetic**: it is told counts, and what they mean belongs to the caller. Local origin is the deck at the row's centre, so it takes `belt.cellCentre(i)` unmodified; laying out happens inside because its members have opposite origins (a `Crate` is drawn up from its base, a `Tile` down from its top-left).
- **`DriveLever`** (`components/DriveLever.js`) — the control that starts the run, bottom-left of the sheet. A lever rather than a button because **the board carries no words**: the shape says what it does, a thrown lever stays visibly thrown, and the reverse position is the same part moved the other way. Emits `driverthrown`. The arm is authored pointing straight up and rotated, so a position is an angle and nothing is redrawn to move it.
- **Placing a machine in a cell** is one subtraction, in `SchematicScene.js`:

  ```js
  const MACHINE_TOP = BELT.deckY - Crate.HEIGHT / 2 - MachineTile.portOffset();
  ```

  A machine's port line always sits at half its own *width* (`MachineDrawing.PORT_Y` is the midpoint of the NOMINAL box, and the box is authored square), and a crate's centre always sits at half its own height above the deck. So the inlet lands on the crate's centreline **by construction** — no per-machine offset, and it still holds if either part is resized. Don't hardcode the resulting number.
  - **A belt-mounted machine is drawn with `legs: false, mounted: true`.** Its feet would land inside the conveyor loop on top of the idlers, so they come off; and the body is carried down past the deck to the belt's own underside, so the machine closes the stretch of run it interrupts rather than floating over a hole in it.
  - **`mounted` is the one thing that makes a `MachineTile` non-square.** Its width is still `SIZE` (96) because that is the cell pitch, but `tileHeight` is `MachineDrawing.RUN_HEIGHT` (108) — and like the mouth, that is **derived, not declared**: `PORT_Y + (Crate.HEIGHT / 2 + ConveyorBelt.OUTER_RADIUS * 2) × NOMINAL / RUN_SIZE`. Half a crate takes it to the deck, the belt's depth takes it to the underside, and the `NOMINAL/RUN_SIZE` factor is there for the same reason it is on `PORT_HEIGHT`. `MachineDrawing` imports `ConveyorBelt` for this; the cycle runs one way only.
  - Anything that needs the tile's box reads `tileHeight` rather than assuming `unitSize` on both axes — the two hitAreas, and `MachineCard.inset(width, height)`, which centres the machine on its tray card.
  - **Machines and stations go onto the sheet *after* the belt**, in their own `runLayer` above `beltLayer`, so a mounted machine covers the ends of the segments it stands between. The consist is added last and so still travels in front of everything.
- **`Operand`** (`components/Operand.js`) — what a machine is **holding**: its right-hand operand, drawn as a block of outline boxes above the hopper. This is the component that makes the belt an expression. A machine's number used to be paint on a plate; it is now a collection, drawn in the same terms as everything else the board carries — and **that is what lets a `×` reach back and act on it.** You cannot extract three of a numeral.
  - Outlines rather than solid carriers on purpose: a unit standing on the deck has been delivered, one held in a machine has not. Same shape, so the row reads as the same kind of thing; hollow, so it reads as pending.
  - Local origin is the **bottom-centre of the block** and rows fill upward, so the origin stays still as the count changes.
  - `detach(into)` hands the boxes over with the usual `toGlobal`/`toLocal` round-trip and leaves the machine empty — they are what travels during a fold.
  - `new MachineTile(stage, { operand: true })` picks this instead of a `Magazine`. **They are alternatives, not layers**: a magazine says "this many firings left", an operand says "this is the value I am holding", and only the second can be reached into. The conveyor board wants the operand; `animation-test.js` still wants the magazine, which is also why the ten-charge cap is only enforced on that path — a fold can legitimately push an operand past ten.
- **`Ledger`** (`components/Ledger.js`) — a ruled table of rows and columns, borrowing the sheet's own revision-block convention rather than inventing a panel. It knows nothing about arithmetic; what the rows mean belongs to the caller. Two structural options carry meaning a caller can't add afterwards: `header` reserves a band for marks describing the columns (the direction arrows), and `footing` rules the last row off with a double line the way an account separates its total.
  - **It is off by default** — `new SchematicScene(stage, { ledger: true })` puts it back. The record is a reading aid, not part of the apparatus: the belt already says what happened by what is standing on it. Everything that writes to it guards on `this.ledger`, so nothing else has to know whether it is there.
  - **Turning it on costs the run two cells**, and that is the honest price rather than an accident. See the belt's length above.
- **`Tally`** (`components/Tally.js`) — **the far side of the equals sign.** A vertical rule divides the sheet just past the end of the run, with a pipe through it at deck level; behind the rule stands a scale that the output is weighed on. `new SchematicScene(stage, { tally: true })` puts it there, and **both live pages turn it on** — it is the board's answer to "a collection outgrows the run", for the one place a collection is biggest.
  - **The pipe is two horizontal strokes and nothing else**, so it reads as an `=` lying in the rule — and the rule is **broken at the bore**, because a continuous line with two ticks across it is not an equals sign. Draw no flange, stub or barrel in the aperture: a machine's mouth has all three and all three are what would stop it reading as a glyph.
  - **Neither stroke is placed by eye.** The lower one is the run's own deck datum carried through the wall; the upper one is `Crate.HEIGHT` above it — the same aperture `MachineDrawing.PORT_HEIGHT` cuts, from the same constant. The strokes reach back to the axis of the last barrel (and the same distance the other way, since an `=` is symmetric), which is the relationship a mounted machine's inlet stub has with the barrel feeding it: cargo is inside the pipe before it runs out of belt, on a board that draws no ground for it to cross.
  - **The scale is a plate five boxes wide on a single post.** A box slides through the pipe and onto the plate; every fifth box the plate drops one box height so the next five can stand on the last five. **The fill line never moves** — it is the deck datum — which is why an arriving box travels on one axis and needs no lift, and why nothing that has landed ever moves again.
  - **The post shortens, and it has to.** Anything rigid under the plate runs off the bottom of the sheet. It is a plain hatched post rather than a spring or a ram because those are *mechanisms* and the sheet already asks the reader to take in a conveyor, three machines and a lever. It is **drawn once at full length and cut by a mask parented to the plate**, so a drop costs no redraw and the post is consumed from the top.
  - **The ceiling is the paper, not a number somebody liked.** `Tally.dropsIn(depth)` gives the mechanism the bottom of the column and divides what is left into whole boxes: at the board's 208px that is five drops — six courses, **30 boxes**. `admit` past capacity throws rather than drawing off the sheet.
  - Like `Ledger` and `Consist` it **knows nothing about arithmetic**; it is handed boxes and stands them in the next slot. It is a drawing of `_contents`, never the source of truth — grading still reads `SchematicScene.contents`.
  - It asserts `UnitTile.SIZE === Crate.HEIGHT` in its constructor. That invariant is what makes a course a course and a drop a drop, and it is worth failing loudly for.

**The run: the belt is an expression, not a pipeline.**

This is the most important thing on the board and the easiest to get backwards. A machine used to be a **unary function** — `+3` meant "add three to whatever arrives" — so the belt was a chain of functions and the order the player placed them in *was* the order they happened. That reads left to right, which means the board claimed `2 + 3 × 3` was 15. It is 11.

A machine is now a **binary operator holding its own right-hand operand.** The consist standing in the first cell is the leading operand; each machine is `op` plus a value it is holding, drawn as `Operand`'s outline boxes. So the belt is a written infix expression, and operations happen in **precedence order**.

- **`utils/precedence.js`** is the whole ordering rule and has no Pixi in it. `nextOperation(chain)` takes the highest-precedence unspent machine, leftmost on a tie (which is what makes `1 × 2 × 3` left-associative), and returns one of two kinds:
  - **`consist`** — it binds the running collection, the way every machine used to.
  - **`fold`** — the chosen `×` binds the operand of an unspent `+` on its left and multiplies it in place. `1 + 3 × 2` turns `+3` into `+6`, and *then* adds.
- **A `+` can only ever bind the consist.** It is the lowest precedence, so it is never chosen while anything sits unspent to its left. Only a `×` can reach back, and only over an unspent `+`. That is the entire case analysis.
- **The consist never travels backwards.** Whenever the rule says `consist` the chosen machine is provably the leftmost unspent one, so the cargo still walks the run left to right exactly once. All the out-of-order motion is operands moving between machines, over their heads. This is what keeps the run readable, and it is worth not breaking. It is also what lets `_nextStopX` take the *first* unspent machine ahead of the one just spent without checking anything else.

**A machine's turn, in five steps** (`_applyToConsist`). The row does not sail across the machine's face — it goes in one pipe and comes out the other:

1. **Up to the inlet.** `_slideConsistTo` stops the row with its leading edge on the mouth.
2. **In.** `_feedInto` runs the whole row past the mouth at `MOUTH_MS` — slower than open-deck travel, because this is where the operation happens.
3. **Show the work, or don't.** `machinations` decides. This is the only optional step, and this is the only moment it could happen: the machine now holds both operands and the deck is empty, so it is the one point in the run where the belt has nothing to say.
4. **Out.** The contents are applied, the operand block empties, and `_emergeFrom` rebuilds the row *while it is still inside*, stands it at the outlet and pushes it out.
5. **On.** `_nextStopX` sends it to the next machine that still has to act, or to the exit if none has.

- **The row is masked, not hidden, while it is inside.** A stationary `Graphics` clip on the deck — left of the inlet going in, right of the outlet coming out — so a member is *cut off at the mouth* rather than winking out whole. Toggling each member's `visible` against its own edges gets the bookkeeping right and the drawing wrong: the leading member is already touching the mouth when the feed begins, so it disappears on the first frame without ever being seen to enter anything. `MachinationsWindow._emergeFromMachine` masks its exit lane for exactly this reason.
  - **The clip is masked onto the consist rather than the consist being reparented.** The row travels the deck in front of the whole run layer, so "behind the drawing" — what `machineAdjacency.js` uses to swallow a single tile into a `MachineTile`'s `contentLayer` — was never available to it.
  - **It is not lifted between step 2 and step 4.** Between going in and coming out the row still exists, standing across the machine's face at its fed-in position. `load` clears it too, since a run abandoned mid-machine would otherwise reload a board that draws no cargo at all.
  - `Consist.setContents(..., { fade: false })` is what step 4 rebuilds with. A row arriving on open deck should fade up; one about to be pushed out of a pipe is revealed by where it is, and a fade running underneath would have it materialising twice.
- **A spent machine goes empty and is never chosen again — it does not fade.** `MachineTile.spend()` leaves the machine fully opaque and clears what it was carrying: the operator plate goes blank and the operand block empties. That is literally what happened, and it is the reading the old behaviour got wrong — fading the whole tile said "absent" or "disabled", when the machine is still standing in the run and what it did is still part of the expression. Not a colour wash either: `theme.correct`/`theme.incorrect` mean something else, and a machine that has done its job is not a verdict.
  - The plate and the operand are hidden, not destroyed. `machineFunction` is where the operator and number live, and `_recordPlacements` reads them back off spent stations every time it rewrites the ledger.

`SchematicScene` owns the arithmetic as a `{ crates, units }` pair: `+n` adds `n` units whatever arrived, `×n` copies the whole collection, unknowns and ones alike. There is no coefficient anywhere, because two crates side by side already **are** `2x`.

Five cases are worth keeping straight, all verified on live runs: `1 + 3 × 2 = 7`, `1 × 3 + 2 = 5`, `1 × 2 × 3 = 6`, `1 + 2 × 3 + 4 = 11`, `1 × 2 + 3 × 4 = 14`. And with an unknown, `x + 3 × 2` is `x + 6` — **not** `2x + 6`, which is what the old pipeline gave.

**And then out through the wall** (`_discharge`), when there is a `Tally` on the sheet. This is the only part of the run where the row is taken apart rather than rebuilt, and it reuses the machine-mouth choreography wholesale rather than inventing a second way for cargo to enter something: the same clip, the same approach, the same `MOUTH_MS`. **One box at a time, and the feed is the pacing** — sliding the row on by exactly one box brings the next member's leading edge onto the bore and carries the one in front of it clear, so the loop is "push one through, hand it over" with no per-frame bookkeeping about who has crossed. `Consist.detachLeading` is what hands it over, and it **deliberately does not lay the row out again**: re-centring the survivors after each one would drag the whole row backwards through the mouth it is being fed into.

The approach clamps with `Math.max` so the row **never travels right to left**. A row wide enough to reach the wall from the exit cell is already lying across it, and winding it back to line up would be the one moment in the run where the cargo goes backwards; it feeds from where it stands instead, and the boxes already past the rule are cut off by the clip, which is the truth — they are in the pipe.

**This mode keeps the collection model rather than departing from it** — the earlier "one crate carrying a number" sketch is gone. That has a cost the drawing cannot hide: **a collection outgrows its cell almost immediately.** `3x + 9` is 384px against a 96 pitch. The `Tally` answers this at the *end* of the run and nowhere else. See the rough edges.

### The booth

`booth.js` is the game as a loop: a customer asks, you build, you hand it over. Two scenes on the same fixed board, joined by one object.

- **`CounterScene`** (`scenes/CounterScene.js`) — the room. It owns the docket's whole life (destroyed and remade for every attempt) and the delivery test, because it owns the customer. It does **not** own whether a delivery was right.
  - **`Booth`** — wall, window, glass, sill, and the night beyond. The wall is drawn as **four rects around the opening** — a genuine hole, not a frame laid over a picture — so whoever stands in `booth.opening` is cropped by the wall in front of them and nothing has to be masked.
  - **`Customer`** — a blocked figure at the glass: hair, a collar and a tie, and no face. **All the drawing is in `_draw()`**, so the art pass is a rewrite of one method and no other file learns the figure's proportions. **Every mark inside the silhouette is a rim line, never a gap** — the badge icon the figure is built from states hair, collar and tie as negative space, its own ground showing through, and the only ground behind this figure is `theme.outside`. Cut as holes, those shapes read as holes punched in the person. `accepts(item)` is a plain overlap test and deliberately *not* `Dropzone`'s rounded origin: rounding exists because `machineAdjacency.js` compares edges with `===`, and nothing on the delivery path does an equality test.
  - **`RequestBubble`** — the request in glyphs, built from `UnitTile` and `Crate` rather than from marks invented for it. A request stated in the parts the run is made of asserts the collection model before the player builds anything, and it needs no key of its own — though nothing on the board says what a carrier is worth either, now that no page draws a `Legend`. `bubble: false` draws the row bare — that is the work-order copy in the sheet's top margin.
  - **`Docket`** — a `Tile` at 128px (authored against a 64-unit box) drawn as a **miniature of the schematic sheet**, and the only line-art object in a blocked-colour room. Tapping it lifts the drawing; dragging it to the customer delivers.
- **Tap and drag are told apart in `Docket`, not in `Tile`.** `Tile` emits `tiledragend` on every `pointerup`, so a click is a zero-distance drag. `Docket._onDragEnd` measures travel against `TAP_SLOP` (screen pixels — `event.global` is renderer space) and emits `dockettapped` *or* `tiledragend`, never both. It repeats Tile's three lines of cleanup rather than calling `super`, because super would emit `tiledragend` before this could decide it was a tap — and a tap that also read as a drop would grade as handing over an untouched docket.

**The transition is picking a drawing up, not switching a view.** `booth.js` wraps the schematic in a `focusLayer` that owns the transform — pivoted at the board's centre, tweened from the docket's position and scale up to 1, with a scrim darkening the room behind. Nothing inside the schematic ever sees a scaled coordinate, so `layout.js` stays absolute. Two things this imposes:

- **The docket has to look like what it becomes**, or the lift reads as substitution rather than approach. That is why it is a small drawing sheet and not a folded page, and it is what makes the room's different visual register pay for itself.
- **Input is gated on both scenes during the transition** (`eventMode` *and* `interactiveChildren`). `Tile` follows a drag with a listener on the **stage**, so a tile grabbed while its scene was being scaled would keep tracking the cursor across a moving parent.

**A refused delivery keeps the customer and resets the board.** `SchematicScene.load(request)` returns every machine to the tray, re-shows the stations, reloads the consist, clears the ledger and resets the lever and the pin. It has to: a placed machine cannot be taken back out, so a retry on a chain that already failed would otherwise be unwinnable. This routes around *"a placed machine is committed"* rather than fixing it.

`load` also takes `{ machines }` — a chain the player was *given* rather than built, applied through the same `_placeInCell` a drop uses. Nothing produces those yet; the option exists so that door is already the only door. Correspondingly, `utils/request.js` grades the **output** and never what was placed: `1 → 4` is `×4`, or `+3`, or `×2` then `×2`, and all three are right.

`requests.js` is the request list, plain data like `puzzles.js`: `{ label, displayMode, in, out, tray }`, where `in` and `out` are `{ crates, units }` — exactly what `Consist.setContents` takes and what the run keeps its arithmetic in, so a request needs no translation to become the belt's opening load.

### Animation

**`utils/animate.js`** (`tween`) is a minimal dependency-free tween for numeric Pixi properties (ease-out cubic), returning a Promise. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom — reach for it rather than adding a tween library.

Note when testing by hand: `tween` and Pixi's ticker both run on `requestAnimationFrame`, so a **backgrounded tab throttles the whole sequence to roughly 1fps**. An animation that looks stalled in an unfocused window is usually just throttled.

A tab that is genuinely hidden (`document.hidden`) is worse than throttled — `requestAnimationFrame` stops entirely, so nothing tweens *and* nothing renders. Since Pixi hit-tests against world transforms refreshed at render time, drags don't register either, and the board looks inert rather than slow. Driving it from a script in that state needs an rAF shim (`MessageChannel` isn't throttled) plus a manual `app.ticker.update()` pump.

### Coordinate space conventions

Positions are converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `machineAdjacency.js`, `Dropzone.getOriginIn`, `Consist.detachLeading`, `_emergeFromMachine`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.

## Adding a new machine operator

1. Add a case to the switch in `applyMachine.js` plus its `applyMachineX` helper (copy the shape of `applyMachineAddition`).
2. Create a `MachinationsWindow` subclass overriding `showMachinations()`, reusing `tween` for motion.
3. End with the `_clearBubble` → `visible = false` → `_emergeFromMachine` handoff so output tiles reach the stage before the window is destroyed, and **return the produced tiles** — callers rely on that array.
4. Add a rig to the `RIGS` array in `test/animation-test.js` to iterate on the animation in isolation.

A new operator costs a string on the machine's plate, not an asset — every machine is the same `MachineDrawing` with a different `MachineFunction`.

## Known rough edges

Deliberate prototype-stage gaps, listed so they aren't mistaken for bugs to fix incidentally:

- **`index.html` is a button and nothing else.** `main.js` is a placeholder for a start screen: one control, no title, no chapter list, no idea yet what a run of the game is a run *of*.
- **"Factory" is now a word worth using**, since the belt genuinely composes several machines into one assembly (see "Naming: a machine is not a factory"). Nothing has been renamed to it yet, and the thing that would earn the name is the chain, never the part.
- **`AdditionWindow` does not read correctly on a drawn conveyor, and this is the open problem the belt change created.** The bubble's belt is now a real `ConveyorBelt` — flights, rotation arrow, the lot — so it states that the deck is **running**. The addition sequence has the arriving value stand perfectly still on that deck while units land beside it and the dropped row shifts right. A thing standing still on a running belt is not something a drawing can mean.
  - **The value cannot simply be made to travel.** It is the term the row is being built around; sliding it along with the deck would say it had been carried off, and the whole point of the sequence is that it stays and is added *to*.
  - So the belt says one thing and the choreography says another, and neither is wrong on its own. What is needed is a way to show "the deck is working, and this stays put" — a held or clamped position, a deck that only runs when something is actually being carried, the value lifted off the belt while the units are made, or something else. **Undecided**, and worth settling before more is built on the bubble. `MultiplicationWindow` has the same shape of problem: its template is clawed *off* the belt, which helps, but the copies it stamps still appear on a running deck and then shuffle.
- **The machination windows' internals are still unthemed.** The extruder pipe, claw and arm are hardcoded greys and read as foreign against paper — and now more so, since the belt under them is the board's own line art. The bubble and belt are drawn in the palette; the mechanism between them is not.
- **The sheet is mostly empty.** 29 × 14 cells with a single station on it.
- **A collection outgrows the run — mid-run.** The `Tally` fixed the end of it and only the end: a row that reaches the wall is taken apart and stacked five to a course, so the biggest a collection ever gets is now the one place it is handled. **Between machines nothing has changed.** A row grows by one box per unit and multiplies wholesale, so `3x + 9` is 384px against a **96** cell — four cells wide, verified on a live run — and nothing clamps, wraps or scrolls it. Two visible consequences: an intermediate row lies across machines it has not reached yet, and a row that already spans the wall when the drive ends starts its discharge from where it stands rather than lining up (see `_discharge`). Either the belt scrolls under a stationary consist, or a cell collapses into something denser, or cargo stops being drawn one box at a time past some count — undecided.
- **The tally only fits a full-length run.** `TALLY.x` is a fixed place on the sheet, chosen to stand just clear of where a seven-cell run ends. Now that `cells` can shorten the run, a five-cell board would leave the wall a couple of hundred pixels adrift with its equals sign stretched across the gap to reach the last barrel — so `test/schematic-test.js` turns the tally off rather than drawing that. Either the wall follows the run's end, or a short run doesn't get one.
- **The scale holds thirty, and then it stops.** `Tally.CAPACITY` is what the paper allows, and `admit` throws past it rather than drawing off the sheet — so the request list has to be written knowing it. The escape is a course collapsing into a single mark worth five, and **`Operand.MAX_DRAWN` needs exactly the same invention** (ten boxes drawn, more than ten possible after a fold): whatever is built should serve both.
- **The discharge is slow.** Every box is fed through the bore and then awaited onto the plate, so a fifteen-box answer takes about six seconds on top of the run. That is deliberate — the drop is meant to be a discrete event with nothing else moving — but overlapping the feed with the slide is the one knob to turn if it drags.
- **On the belt, `×` is still the base bubble's three dots.** `AdditionWindow` takes a `Consist` now; `MultiplicationWindow` does not, and it is the harder half by construction. Stamping is `new tile.constructor(stage, { color, value, displayMode })` — a copy that matches the input's own class, which is the whole reason `×3` on a variable gives three variables — and a row has no constructor to match: a `Consist` is not a `Tile` and its head is a `Crate`, which has neither `unitSize` nor that signature. It **throws** if handed a row rather than failing three steps into the sequence, and `SchematicScene._machinationsWindow` only reaches for it on `+`. What multiplying a *collection* even looks like is the open design question underneath the open code.
- **The run itself still has no verdict.** Reaching the exit cell does nothing; grading happens only when the docket is handed over, and only on the booth page. `game.html` runs the belt and stops.
- **Solving for an unknown doesn't exist yet.** It is the whole of chapters 3–5. The plan is no longer turn-to-invert — see "The run" above: with operations happening in precedence order, reversing the drive no longer just undoes the chain, so the move is **rebuilding it with inverse operations** instead. `OperatorStand`'s two-faced plate was the mechanism for the old plan; it has been deleted along with the plan.
- **A placed machine is committed.** `eventMode` goes to `'none'` and it can't be pulled back out, so a chain can't be rearranged — which is most of the point of composing in place. Taking one back means reparenting from `runLayer` to the scene, the `toGlobal`/`toLocal` pattern used elsewhere. The booth's retry loop makes this *more* conspicuous, not less: changing one machine means starting the whole chain over, because clearing the board is the only way the game has to change it.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else — the customer waits indefinitely and a fresh docket appears. Whatever pressure the loop eventually carries (a queue, a clock, a consequence) is an open design question, and the reference game's answer to it is not automatically this game's.
- **Seven cells is three operations, and that is the ceiling on both live pages**, because both turn the tally on and it takes the right-hand column. Without it the run is nine cells and four operations.
- **Nine cells is four operations, and that is the ceiling.** The run alternates belt and station, so k operations costs `2k + 1` cells — nine cells buys four stations, not seven. A tenth cell needs 1004px against the 920 the sheet leaves from `BELT.x`, and an eleventh (the next *useful* count, since even counts are illegal) needs 1100. Going further means the sheet gets wider — there is room on a 1280 board and it was deliberately not taken — or the run wraps. With the right-hand column taken it is three, which is what both live pages actually run.
- **An operand can outgrow its boxes.** `Operand.MAX_DRAWN` is 10, and a fold multiplies: `+3` under a `×4` is twelve. Past ten the block goes quietly short while the operator plate keeps carrying the true number, so the drawing under-reports rather than lying — but it does mean "extract three boxes, get twelve back" stops being literally what you see. Either the boxes get denser past some count, the way an overgrown consist will have to, or operands get a cap the request author has to respect.
- **The ledger records in belt order, but the run happens in precedence order.** `_recordPlacements` writes one row per station left to right, which is no longer the sequence anything happened in. A fold patches the two rows it touches — the `+` row updates to its new number, the `×` row gets a `→+6` note — but there is still nothing saying *when* each row ran. It matters less than it sounds because **the ledger is off on both live pages**, so this is a problem waiting for whoever turns it on. A rank column, or writing rows in execution order, are the two obvious answers.
- **A fold's boxes travel over the machines between them, not through the run.** `_carry` tweens straight from one operand anchor to the other, so with an empty station in between the boxes fly over it rather than riding the deck. The segments underneath reverse to say the run is going backwards, which mostly covers it, but the motion is a line rather than a path.
- `ValueTile`'s non-text ("visual") representation mode is still a TODO. **`VariableTile` now has one** — `displayMode: 'visual'`, a crossed crate with no type on it — so the idea is no longer hypothetical, but a *number* said without type is the harder half and nothing has been built for it.
- **`node_modules` is tracked in git** — it came in with the initial commit and has not been cleaned up.
