# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — production build
- `npm run preview` — preview the production build

There is no test suite, linter, or type checker configured in this project. There is no `vite.config.js` either, so `npm run build` only bundles `index.html`; the other two HTML entry points below are dev-server only. `.claude/launch.json` has `autoPort` enabled, so the dev server may land on a port other than 5173.

## Entry points

Three separate pages, each with its own script, sharing the same component modules:

| Page | Script | Purpose |
| --- | --- | --- |
| `index.html` | `main.js` | The game — a fixed-size board with one machine station and a goal panel. |
| `sandbox.html` | `sandbox.js` | Free play on a plain grid with a row of every tile type. Tiles snap anywhere; no goal, no station, no board framing. |
| `animation-test.html` | `animation-test.js` | Two side-by-side factory rigs (`+3` and `×3`) with Reset buttons, for iterating on a machination animation without dragging tiles through the whole game. |

The two harnesses have diverged from the game on purpose: `sandbox.js` is where mechanics get tried out loose, `main.js` is where the composed board lives. Wiring a new component into `sandbox.js` first is still the cheapest way to see it.

## Design direction

The board is a **drafting table** with a **drawing sheet** pinned to it. The drawing is patent-style line art: outlines, hatching, no fills and no colour beyond the palette. Machines sit on cards on the table; the player drags one onto the sheet. Three rules the current design follows deliberately:

- **Almost no words.** No HUD, title, instruction, or button copy anywhere. The only text on the board is the legend's `= 1` and the operator glyph on a machine's plate. The game is meant to be learned by experimenting, so new affordances should be shapes and states, not captions.
- **Fixed layout, scaled — never reflowed.** See below.
- **One palette, two sheets.** Every colour comes from `theme.js`. Nothing hardcodes a hex.

## Architecture

A PixiJS (v8) prototype. There is no framework or state-management abstraction beyond Vite — each entry script wires everything together directly on the Pixi stage.

### Theming

`theme.js` exports two palettes of identical shape — `SCHEMATIC` (ink on off-white paper, the default) and `BLUEPRINT` (pale lines on navy) — plus `theme`, the active one. **Every drawing module imports `theme` and reads colours from it.** Switching the whole board to blueprint stock is a one-line change at the bottom of `theme.js`; adding a hardcoded colour anywhere else breaks that.

Note that palettes are read at module load, so `UnitTile.DEFAULT_COLOR` and friends are resolved once at import time. Swapping palettes at runtime is not supported and would need those statics to become getters.

### The fixed board

`main.js` draws everything against a **fixed logical board of 1280 × 800** and scales the whole stage to fit the window:

```js
const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);
app.stage.scale.set(scale);
```

`layout.js` holds every coordinate on that board — sheet, grid, cards, station cell, panel gap. **Positions belong in `layout.js`, not scattered through `main.js`.** Nothing reflows: the composition is identical at every window size, letterboxed against `theme.backdrop`.

Two consequences worth knowing:

- `app.stage.hitArea` has to be expressed in the stage's own (scaled) space, not `app.screen`. `fitStage()` recomputes it on every resize — get this wrong and `Tile`'s stage-level `pointermove` stops firing the moment a drag leaves the board.
- The scale makes `toGlobal`/`toLocal` round-trips return fractional pixels. That matters — see "The rounding trap" below.

### The board, front to back

- **`DraftingTable`** (`DraftingTable.js`) — the full-bleed wood surface. Grain is slanted translucent streaks from a seeded LCG, so the same table is drawn every run without needing a texture.
- **`Sheet`** (`Sheet.js`) — the paper. **Owns its `Grid`** and exposes it as `.grid`; `getGridOrigin()` returns the grid's top-left in sheet coordinates. Draws a ruled border with zone ticks (no lettering) and a stepped edge falloff — a single translucent rect for the falloff leaves a visible hard seam.
- **`Legend`** and **`Dropzone`** are children of the sheet, so they travel with it.
- **`MachineCard`** (`MachineCard.js`) — the card a machine rests on. **Background only.** The `FactoryTile` is a stage sibling positioned on top via `card.getTilePosition(size)`, so dragging never crosses coordinate spaces mid-gesture.
- **`Panel`** — the goal panel, on the table to the right of the sheet.

### The machine drawing

**`MachineDrawing`** (`MachineDrawing.js`) is the factory, drawn in Pixi Graphics as line art: hopper, hatched body, legs and feet, inlet and outlet stubs with flanges, and a blank operator plate.

- Everything is authored in a **128-unit box** (`MachineDrawing.NOMINAL`) and the container is scaled to whatever `size` the caller asks for, so proportions hold at any tile size.
- Hatching is long 45° diagonals clipped by a mask, because Pixi has no hatch fill.
- The **paper-coloured fills are load-bearing** — they are what conceals a carrier that has travelled inside the body. Don't make them transparent.
- `MachineDrawing.plateCentre()` reports where the operator plate sits (offset right of centre, to clear the hatching). `FactoryTile.addFactoryFunction` uses it rather than assuming the tile's midpoint.

**There are no runtime assets.** The pixel-art factory sprite is retired; nothing calls `Assets.load` any more. `assets/` and `public/assets/` still hold the old Aseprite sources and PNGs, but no code references them.

### Placement: the station gate

There is exactly one legal position on the sheet:

- **`Dropzone`** (`Dropzone.js`) draws an unoccupied station — a dashed outline of what fits, with port stubs where a machine's inlet and outlet will land. It is a *target*, never a parent: it only reports whether a dropped tile landed close enough.
- `accepts(tile)` is true when the tile's top-left lands within `Dropzone.FORGIVENESS` (16px) of the station's own on both axes.
- On `tiledragend`, `main.js` either snaps the machine exactly into the station and commits it, or tweens it back to its card. Accepted machines get `eventMode = 'none'` — dragging one back out mid-animation would strand the sequence.
- The input `UnitTile` sits flush against the station's left edge, **centred on the port line**, which is exactly what `isAdjacentToLeft` tests for. So the moment a machine lands, the pair is already adjacent and the pipeline fires. The input is **not draggable**; the only thing the player places is a machine.

`snap.js` (`getSnapPosition`) still exists and still works, but **only `sandbox.js` uses it.** The `Grid` inside the sheet is purely visual — nothing in the game snaps to it.

### The rounding trap

`Dropzone.getOriginIn(space)` rounds its result. This is not cosmetic. `factoryAdjacency.js` compares tile edges with `===`:

```js
const touchesLeftEdge = unitTile.x + unitTile.unitSize === factoryTile.x;
```

Once the stage is scaled, an unrounded `toGlobal`/`toLocal` round-trip comes back a hair off whole pixels, the equality fails, and the machine sits perfectly in the station while silently never reading as adjacent. **Any new placement target must produce integer coordinates**, or that comparison has to be loosened.

### Tiles

- **`Tile`** (`Tile.js`) is the base class for all draggable objects. It **requires `unitSize` to be a power of 2** and throws otherwise — tiles can only be resized by doubling. To enlarge everything for touch, scale the stage; don't relax the check. Drag-follow uses a **stage-level** `pointermove` listener (not the tile's own), so drags keep tracking the cursor even when movement outruns the tile's hit area between frames. On `pointerup`/`pointerupoutside` it emits `tiledragend` with itself as the payload. `setColor()` redraws the fill rather than using Pixi's `tint`, which multiplies and so can't produce a true neutral gray.
  - **`UnitTile`** — 32px, the carrier. Unlabelled; the `Legend` says what it's worth.
  - **`ValueTile`** — 32px, carrying an explicit numeric `value` as a text label. Only used in `sandbox.js` and `animation-test.js`.
  - **`VariableTile`** — a `ValueTile` whose `value` is a symbol (`'x'`) rather than a number, drawn hollow: paper fill, coloured outline. The symbol travels in `value` specifically so it survives `MultiplicationWindow`'s `new tile.constructor(stage, { color, value })`. Its `_paintVisual` puts the tile's colour in the *stroke*, so `setColor` still lands somewhere visible.
  - **`FactoryTile`** — **128px** (`FactoryTile.SIZE`). Line art is illegible at 64 — the hopper and hatching vanish — and 128 is still a power of two. Its visual is a `contentLayer` (for a passing carrier) with a `MachineDrawing` on top.

`Tile`'s stroke colour is deliberately left at `0x2c3e50` rather than themed, because `Panel` builds its slots from `UnitTile`s and the panel is meant to stay pixel-identical. If you theme that stroke, the panel changes with it.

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

### Factory application flow

1. **`factoryAdjacency.js`** (`checkFactoryAdjacency`) tests a tile against a set of `FactoryTile`s for exact flush contact with the **left edge** plus vertical overlap. On a match it waits 300ms, reparents the tile into the factory's `contentLayer` (preserving on-screen position), tweens it to the machine's centre over 2s, then calls `applyFactory`. Resolves to the produced tiles, or `null` if nothing was adjacent. The travel target is centred on **both** axes so the carrier runs along the machine's port line into the body, where the drawing's opaque fills hide it.
2. **`applyFactory.js`** dispatches on `factoryFunction.operator` (`'+'` and `'×'`; anything else resolves `null`), positions the matching window above the factory, awaits `showMachinations()`, destroys the window, and returns the output tiles.
3. **`MachinationsWindow`** (`MachinationsWindow.js`) is the base "thinking bubble": a 320×200 rounded rect drawn in the sheet's own paper stock, so it carries an ink outline to separate it from the sheet underneath. It **takes ownership of the actual input tile** (not a copy) and parks it on the belt. Its base `showMachinations()` only animates three dots — subclasses override it entirely.
4. **`AdditionWindow`** and **`MultiplicationWindow`** both add a masked `beltLayer` and end with the same two-phase handoff: `_clearBubble` slides the row right until the mask hides it, then `_emergeFromFactory` reparents each unit onto the **stage behind the factory tile** and slides it out to the right. That handoff is what lets output survive the window being destroyed.
   - `AdditionWindow` drops `number` units from an extruder, shifting the row right after each, then moves the original input in beside them. Output is `number + 1` tiles.
   - `MultiplicationWindow` grabs the input with a claw, grays it as a template, and stamps `number` copies via `new tile.constructor(...)` (so a `ValueTile` stamps `ValueTile`s). Output is `number` tiles. It drives its arm via `Ticker.shared`; that listener is removed at the end of the sequence.

Both order their exits **LIFO** (last created leads, original leaves last) via `EXIT_STAGGER_MS`.

`GOAL_COUNT` is 4, so `+3` (1 input + 3 extruded) solves it and `×3` (3 stamped copies) does not. That asymmetry is the puzzle — keep it in mind when changing either window's output count.

### Goal panel — a placeholder

**`Panel`** (`Panel.js`) is a column of empty `UnitTile` slots sized to `goalCount`. `getSlotPosition(i)` / `getOverflowPosition(i)` return stage-space targets for the caller to tween arriving tiles toward; `evaluate(tiles)` colors them — green for filled slots, red for overflow tiles and for slots left empty.

**How a goal is represented is not settled, and this panel is a stand-in until it is.** Don't build on its shape or treat its behaviour as intended design. In particular it compares `tiles.length` against `goalCount`, which counts a `VariableTile` as one unit — harmless while variables don't reach it, wrong the moment they do, and not worth patching before the goal model is decided.

It is also deliberately unthemed, and has been held pixel-identical through every visual pass so far.

### Animation

**`animate.js`** (`tween`) is a minimal dependency-free tween for numeric Pixi properties (ease-out cubic), returning a Promise. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom — reach for it rather than adding a tween library.

Note when testing by hand: `tween` and Pixi's ticker both run on `requestAnimationFrame`, so a **backgrounded tab throttles the whole sequence to roughly 1fps**. An animation that looks stalled in an unfocused window is usually just throttled.

### Coordinate space conventions

Positions are converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `snap.js`, `factoryAdjacency.js`, `Dropzone.getOriginIn`, `_emergeFromFactory`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.

## Adding a new factory operator

1. Add a case to the switch in `applyFactory.js` plus its `applyFactoryX` helper (copy the shape of `applyFactoryAddition`).
2. Create a `MachinationsWindow` subclass overriding `showMachinations()`, reusing `tween` for motion.
3. End with the `_clearBubble` → `visible = false` → `_emergeFromFactory` handoff so output tiles reach the stage before the window is destroyed, and **return the produced tiles** — callers rely on that array.
4. Add a rig to the `RIGS` array in `animation-test.js` to iterate on the animation in isolation.

A new operator costs a string on the machine's plate, not an asset — every machine is the same `MachineDrawing` with a different `FactoryFunction`.

## Known rough edges

Deliberate prototype-stage gaps, listed so they aren't mistaken for bugs to fix incidentally:

- **No reset.** `puzzleStarted` in `main.js` latches `true` permanently, so a wrong first choice needs a page reload. Any fix has to be wordless to match the design direction.
- **One machine, one station.** Chaining machines into an expression is the next design problem, not an oversight.
- **The machination windows' internals are still unthemed.** The extruder pipe, claw and arm are hardcoded greys and read as foreign against paper. The bubble and belt are themed; the mechanism inside is not.
- **The goal panel is a placeholder** (see above), so its limits aren't bugs to fix: `getOverflowPosition` runs the column off the board for large results, and `evaluate` counts a variable as one unit. Both wait on the goal model.
- **The sheet is mostly empty.** 29 × 14 cells with a single station on it.
- `ValueTile`'s non-text ("visual") representation mode is a TODO, not implemented.
- **`node_modules` is tracked in git** — it came in with the initial commit and has not been cleaned up.
