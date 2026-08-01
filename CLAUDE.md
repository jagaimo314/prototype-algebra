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
| `index.html` | `main.js` | The game — a fixed-size board with one machine station, playing the levels in `puzzles.js`. |
| `sandbox.html` | `sandbox.js` | Free play on a plain grid with a row of every tile type. Tiles snap anywhere; no goal, no station, no board framing. |
| `animation-test.html` | `animation-test.js` | Two side-by-side machine rigs (`+3` and `×3`) with Reset buttons, for iterating on a machination animation without dragging tiles through the whole game. |

The two harnesses have diverged from the game on purpose: `sandbox.js` is where mechanics get tried out loose, `main.js` is where the composed board lives. Wiring a new component into `sandbox.js` first is still the cheapest way to see it.

## Design direction

The board is a **drafting table** with a **drawing sheet** pinned to it. The drawing is patent-style line art: outlines, hatching, no fills and no colour beyond the palette. Machines sit on cards on the table; the player drags one onto the sheet. Three rules the current design follows deliberately:

- **Almost no words.** No HUD, title, instruction, or button copy anywhere. The only text on the board is the legend's `= 1` and the operator glyph on a machine's plate. The game is meant to be learned by experimenting, so new affordances should be shapes and states, not captions.
- **Fixed layout, scaled — never reflowed.** See below.
- **One palette, two sheets.** Every colour comes from `theme.js`. Nothing hardcodes a hex.

## Architecture

A PixiJS (v8) prototype. There is no framework or state-management abstraction beyond Vite — each entry script wires everything together directly on the Pixi stage.

### Where files live

Three places, and the split is by *what a module is*, not by what it's for:

- **`components/`** — every class that draws itself. All of these are Pixi `Container` subclasses: `Tile` and its descendants, the board furniture (`DraftingTable`, `Sheet`, `Grid`, `Legend`, `Dropzone`, `MachineCard`, `Panel`), the machine parts (`MachineDrawing`, `MachineFunction`, `MachineTile`, `Magazine`) and the machination windows.
- **`utils/`** — the modules that are a function rather than a class: `animate.js`, `applyMachine.js`, `machineAdjacency.js`, `puzzle.js`, `snap.js`.
- **the root** — the three entry scripts (`main.js`, `sandbox.js`, `animation-test.js`) beside their HTML, plus the plain-data modules they read: `theme.js`, `layout.js`, `puzzles.js`. Those three are neither drawings nor behaviour, which is why they stay out of both folders.

A new module goes wherever that test puts it: if it `extends Container`, it's a component; if it exports functions, it's a util.

### Naming: a machine is not a factory

**One unit that performs one operation is a `Machine`.** A *factory* is what you get by composing several of them — it is the whole assembly, not a part of it. Everything the board currently places is a single machine, so nothing in the codebase is named `Factory` any more: `MachineTile`, `MachineFunction`, `machineAdjacency.js`, `applyMachine.js`, `MachineDrawing`, `MachineCard`.

Reserve "factory" for when chaining lands (see the rough edges) and there is an actual composition to name. Reaching for it to mean "the thing in the station" is the mistake this naming exists to prevent.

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

- **`DraftingTable`** (`components/DraftingTable.js`) — the full-bleed wood surface. Grain is slanted translucent streaks from a seeded LCG, so the same table is drawn every run without needing a texture.
- **`Sheet`** (`components/Sheet.js`) — the paper. **Owns its `Grid`** and exposes it as `.grid`; `getGridOrigin()` returns the grid's top-left in sheet coordinates. Draws a ruled border with zone ticks (no lettering) and a stepped edge falloff — a single translucent rect for the falloff leaves a visible hard seam.
- **`Legend`** and **`Dropzone`** are children of the sheet, so they travel with it.
- **`MachineCard`** (`components/MachineCard.js`) — the card a machine rests on. **Background only.** The `MachineTile` is a stage sibling positioned on top via `card.getTilePosition(size)`, so dragging never crosses coordinate spaces mid-gesture.
- **`Panel`** — a goal panel, on the table to the right of the sheet. **Not on the board any more** — see "Goal panel" below.

### The machine drawing

**`MachineDrawing`** (`components/MachineDrawing.js`) is the machine, drawn in Pixi Graphics as line art: hopper, hatched body, legs and feet, inlet and outlet stubs with flanges, and a blank operator plate.

- Everything is authored in a **128-unit box** (`MachineDrawing.NOMINAL`) and the container is scaled to whatever `size` the caller asks for, so proportions hold at any tile size.
- Hatching is long 45° diagonals clipped by a mask, because Pixi has no hatch fill.
- The **paper-coloured fills are load-bearing** — they are what conceals a carrier that has travelled inside the body. Don't make them transparent.
- `MachineDrawing.plateCentre()` reports where the operator plate sits (offset right of centre, to clear the hatching). `MachineTile.addMachineFunction` uses it rather than assuming the tile's midpoint.

**There are no runtime assets.** The pixel-art machine sprite is retired; nothing calls `Assets.load` any more. `assets/` and `public/assets/` still hold the old Aseprite sources and PNGs, but no code references them.

### Placement: the station gate

There is exactly one legal position on the sheet:

- **`Dropzone`** (`components/Dropzone.js`) draws an unoccupied station — a dashed outline of what fits, with port stubs where a machine's inlet and outlet will land. It is a *target*, never a parent: it only reports whether a dropped tile landed close enough.
- `accepts(tile)` is true when the tile's top-left lands within `Dropzone.FORGIVENESS` (32px) of the station's own on both axes, **plus however far the grabbed shape overhangs the tile** — read off the tile's `hitArea`, which `MachineTile.attachCard` sets to the card's full bounds. A machine still in the tray is a 128px drawing on a 168px card, so its reach works out to 52px; once the card is shed the overhang goes to zero on its own. Measuring only the drawing inside the card asked for a precision the board never advertised.
- On `tiledragend`, `main.js` either snaps the machine exactly into the station and commits it, or tweens it back to its card. Accepted machines get `eventMode = 'none'` — dragging one back out mid-animation would strand the sequence.
- The input `UnitTile` sits flush against the station's left edge, **centred on the port line**, which is exactly what `isAdjacentToLeft` tests for. So the moment a machine lands, the pair is already adjacent and the pipeline fires. The input is **not draggable**; the only thing the player places is a machine.

`snap.js` (`getSnapPosition`) still exists and still works, but **only `sandbox.js` uses it.** The `Grid` inside the sheet is purely visual — nothing in the game snaps to it.

### The rounding trap

`Dropzone.getOriginIn(space)` rounds its result. This is not cosmetic. `machineAdjacency.js` compares tile edges with `===`:

```js
const touchesLeftEdge = unitTile.x + unitTile.unitSize === machineTile.x;
```

Once the stage is scaled, an unrounded `toGlobal`/`toLocal` round-trip comes back a hair off whole pixels, the equality fails, and the machine sits perfectly in the station while silently never reading as adjacent. **Any new placement target must produce integer coordinates**, or that comparison has to be loosened.

### Tiles

- **`Tile`** (`components/Tile.js`) is the base class for all draggable objects. It **requires `unitSize` to be a power of 2** and throws otherwise — tiles can only be resized by doubling. To enlarge everything for touch, scale the stage; don't relax the check. Drag-follow uses a **stage-level** `pointermove` listener (not the tile's own), so drags keep tracking the cursor even when movement outruns the tile's hit area between frames. On `pointerup`/`pointerupoutside` it emits `tiledragend` with itself as the payload. `setColor()` redraws the fill rather than using Pixi's `tint`, which multiplies and so can't produce a true neutral gray.
  - **`UnitTile`** — 32px, the carrier. Unlabelled; the `Legend` says what it's worth.
  - **`ValueTile`** — 32px, carrying an explicit numeric `value` as a text label. Only used in `sandbox.js` and `animation-test.js`.
  - **`VariableTile`** — a `ValueTile` whose `value` is a symbol (`'x'`) rather than a number, drawn hollow: paper fill, coloured outline. The symbol travels in `value` specifically so it survives `MultiplicationWindow`'s `new tile.constructor(stage, { color, value })`. Its `_paintVisual` puts the tile's colour in the *stroke*, so `setColor` still lands somewhere visible.
  - **`MachineTile`** — **128px** (`MachineTile.SIZE`). Line art is illegible at 64 — the hopper and hatching vanish — and 128 is still a power of two. Its visual is a `contentLayer` (for a passing carrier) with a `MachineDrawing` on top.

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

### Machine application flow

1. **`utils/machineAdjacency.js`** (`checkMachineAdjacency`) tests a tile against a set of `MachineTile`s for exact flush contact with the **left edge** plus vertical overlap. On a match it waits 300ms, reparents the tile into the machine's `contentLayer` (preserving on-screen position), tweens it to the machine's centre over 2s, then calls `applyMachine`. Resolves to the produced tiles, or `null` if nothing was adjacent. The travel target is centred on **both** axes so the carrier runs along the machine's port line into the body, where the drawing's opaque fills hide it.
2. **`utils/applyMachine.js`** dispatches on `machineFunction.operator` (`'+'` and `'×'`; anything else resolves `null`), positions the matching window above the machine, awaits `showMachinations()`, destroys the window, and returns the output tiles.
3. **`MachinationsWindow`** (`components/MachinationsWindow.js`) is the base "thinking bubble": a 320×200 rounded rect drawn in the sheet's own paper stock, so it carries an ink outline to separate it from the sheet underneath. It **takes ownership of the actual input tile** (not a copy) and parks it on the belt. Its base `showMachinations()` only animates three dots — subclasses override it entirely.
4. **`AdditionWindow`** and **`MultiplicationWindow`** both add a masked `beltLayer` and end with the same two-phase handoff: `_clearBubble` slides the row right until the mask hides it, then `_emergeFromMachine` reparents each unit onto the **stage behind the machine tile** and slides it out to the right. That handoff is what lets output survive the window being destroyed.
   - `AdditionWindow` drops `number` units from an extruder, shifting the row right after each, then moves the original input in beside them. Output is `number + 1` tiles.
   - `MultiplicationWindow` grabs the input with a claw, grays it as a template, and stamps `number` copies via `new tile.constructor(...)` (so a `ValueTile` stamps `ValueTile`s). Output is `number` tiles. It drives its arm via `Ticker.shared`; that listener is removed at the end of the sequence.

Both order their exits **LIFO** (last created leads, original leaves last) via `EXIT_STAGGER_MS`.

### Levels

`puzzles.js` is the level list and nothing else — plain data, no Pixi, so levels can be authored, reordered or generated without touching the board. Each entry is `{ math, x, isUnknown, options }`, where `math` is a single operation written against `x` (`'x+2'`, `'x*3'`; `*` is accepted for `×`) and `options` is reserved and unread.

`puzzle.js` turns one of those into the shape the board plays:

- `parsePuzzle` → `{ operator, number, x, isUnknown, expected, options }`. `operator` is normalised to the `×` glyph `applyMachine.js` dispatches on. `expected` is what the produced row has to be **worth** — `null` when the input goes in as an unknown, because `[x, 1, 1]` is an expression and not a total.
- `rowValue(tiles)` adds the row up, since the row *is* the value (see "How value is represented"). A `UnitTile` carries no `value` and counts as one.
- `isCorrect(spec, tiles, chosenOperator)` grades the row `rowValue` reads, so the whole pipeline has to be right and not just the choice of card. Unknown inputs have no total to compare, so those fall back to matching the operator.

`main.js` splits into a **standing board** (table, sheet, legend, station) built once, and a **level** (`startLevel` / `clearLevel`) that owns its input tile and its two machines. Three things follow from that split:

- **Both machines are always offered, loaded with the level's own number** — one `+n` card and one `×n` card. The question is only ever "which operator?", so a level is never solvable by taking the only card on the table. That only reads as a question while `x + n ≠ x × n`, which rules out `x = n = 2`; nothing enforces it.
- **The verdict is the row's colour** — `theme.correct` or `theme.incorrect` washed over the output, held for `VERDICT_HOLD_MS`. Green advances (wrapping at the end of the list), red deals the same level again. That's the whole feedback channel, in keeping with "almost no words".
- **`clearLevel` goes through `discard`, which tolerates being told twice.** It has to: `AdditionWindow` returns the original input as part of its row, while `MultiplicationWindow` destroys that same tile along with itself as the stamping template.

### Goal panel

**`Panel`** (`components/Panel.js`) is a column of empty `UnitTile` slots sized to `goalCount`, with `getSlotPosition(i)` / `getOverflowPosition(i)` and an `evaluate(tiles)` that colors by tile count.

**It is no longer on the board.** It only ever worked when every tile was worth one, and a level's input is now a `ValueTile` — a row of `[3, 1, 1]` is three tiles and worth five, so a five-slot column next to it says nothing true. How a goal is represented is still unsettled; the file is left in place, unthemed and pixel-identical, for whatever replaces it. Don't build on its shape.

### Animation

**`utils/animate.js`** (`tween`) is a minimal dependency-free tween for numeric Pixi properties (ease-out cubic), returning a Promise. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom — reach for it rather than adding a tween library.

Note when testing by hand: `tween` and Pixi's ticker both run on `requestAnimationFrame`, so a **backgrounded tab throttles the whole sequence to roughly 1fps**. An animation that looks stalled in an unfocused window is usually just throttled.

A tab that is genuinely hidden (`document.hidden`) is worse than throttled — `requestAnimationFrame` stops entirely, so nothing tweens *and* nothing renders. Since Pixi hit-tests against world transforms refreshed at render time, drags don't register either, and the board looks inert rather than slow. Driving it from a script in that state needs an rAF shim (`MessageChannel` isn't throttled) plus a manual `app.ticker.update()` pump.

### Coordinate space conventions

Positions are converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `snap.js`, `machineAdjacency.js`, `Dropzone.getOriginIn`, `_emergeFromMachine`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.

## Adding a new machine operator

1. Add a case to the switch in `applyMachine.js` plus its `applyMachineX` helper (copy the shape of `applyMachineAddition`).
2. Create a `MachinationsWindow` subclass overriding `showMachinations()`, reusing `tween` for motion.
3. End with the `_clearBubble` → `visible = false` → `_emergeFromMachine` handoff so output tiles reach the stage before the window is destroyed, and **return the produced tiles** — callers rely on that array.
4. Add a rig to the `RIGS` array in `animation-test.js` to iterate on the animation in isolation.

A new operator costs a string on the machine's plate, not an asset — every machine is the same `MachineDrawing` with a different `MachineFunction`.

## Known rough edges

Deliberate prototype-stage gaps, listed so they aren't mistaken for bugs to fix incidentally:

- **Nothing on the board states the goal.** The level knows what `math` it wants; the player only finds out by running a machine and seeing the row go red. The goal panel used to stand in for this and no longer can (see above), so a wordless way to show the target is the open design problem.
- **One machine, one station.** Chaining machines into an expression is the next design problem, not an oversight. It's also why `puzzles.js` is limited to a single operation even though `math` is a string that could carry more — and it's the point at which "factory" becomes a word worth using again (see "Naming: a machine is not a factory").
- **The machination windows' internals are still unthemed.** The extruder pipe, claw and arm are hardcoded greys and read as foreign against paper. The bubble and belt are themed; the mechanism inside is not.
- **The sheet is mostly empty.** 29 × 14 cells with a single station on it.
- `ValueTile`'s non-text ("visual") representation mode is a TODO, not implemented.
- **`node_modules` is tracked in git** — it came in with the initial commit and has not been cleaned up.
