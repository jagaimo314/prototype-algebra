# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — production build
- `npm run preview` — preview the production build

There is no test suite, linter, or type checker configured in this project. There is no `vite.config.js` either, so `npm run build` only bundles `index.html`; the other two HTML entry points below are dev-server only.

## Entry points

Three separate pages, each with its own script, sharing the same component modules:

| Page | Script | Purpose |
| --- | --- | --- |
| `index.html` | `main.js` | The actual game — a one-level puzzle with a goal panel. |
| `sandbox.html` | `sandbox.js` | Free play: a wider grid and a row of every tile type, no goal or win condition. Use this to try out mechanics. |
| `animation-test.html` | `animation-test.js` | Two side-by-side factory rigs (`+3` and `×3`) with Reset buttons, for iterating on a machination animation without dragging tiles through the whole game. |

When adding a component, wire it into `sandbox.js` first — that's the cheapest place to see it.

## Architecture

A PixiJS (v8) prototype for a puzzle game where number/unit tiles are fed into "factory" tiles that transform them. There is no framework or state-management abstraction beyond Vite — each entry script wires everything together directly on the Pixi stage.

### The game loop (`main.js`)

`main.js` builds a `Grid`, a goal `Panel`, a `Legend`, and two `FactoryTile` options (`+3` and `×3`) in a row beneath the grid. Dragging either factory onto the grid:

1. snaps it to the grid, and — the first time only, guarded by the `puzzleStarted` latch — calls `spawnInput()`;
2. `spawnInput()` places a fresh `UnitTile` (value 1) flush against the factory's **left** edge and runs it through `checkFactoryAdjacency`;
3. whatever tiles come out are tweened into the `Panel`, which colors them and reports pass/fail.

`GOAL_COUNT` is 4, so `+3` (1 input + 3 extruded = 4) solves it and `×3` (3 stamped copies) does not. That asymmetry is the puzzle — keep it in mind when changing either window's output count.

### Tile drag/drop/snap flow

- **`Tile`** (`Tile.js`) is the base class for all draggable objects. It **requires `unitSize` to be a power of 2** and throws otherwise — this constrains how tiles can be resized (see "Sizing and scaling" below). It implements drag-follow via a **stage-level** `pointermove` listener (not the tile's own), so drags keep tracking the cursor even when movement outruns the tile's hit area between frames. On `pointerup`/`pointerupoutside` it emits a `tiledragend` event with itself as the payload — this is the hook point consumers use to react to drops. `setColor()` redraws the fill rather than using Pixi's `tint`, which multiplies and so can't produce a true neutral gray.
  - **`UnitTile`** — a plain blue square, 32px, representing the value 1. Its color matches the `Legend` swatch.
  - **`ValueTile`** — 32px, purple, carrying an explicit numeric `value` drawn as a text label. Currently only used in `sandbox.js` and `animation-test.js`, not in the game.
  - **`FactoryTile`** — 64px, sprite-based, holds one `FactoryFunction`.
- **`Grid`** (`Grid.js`) draws a grid of a given `unitSize`/`width`/`height` and exposes `getPixelWidth`/`getPixelHeight`. It doesn't manage tiles itself — snapping is external.
- **`snap.js`** (`getSnapPosition`) converts a tile's dropped position into grid-space, rounds to the nearest vertex, clamps to the grid bounds, and converts back — done via `toGlobal`/`toLocal` round-trips so it works regardless of the tile's/grid's parent transforms.

### FactoryTile's three layers

`FactoryTile._createVisual` builds **back sprite → `contentLayer` → front sprite**, so a tile placed in `contentLayer` reads as inside the doorway: behind the door's near side, in front of its far side. Both textures must already be loaded via `Assets.load` before any `FactoryTile` is constructed, since the sprites are created synchronously in the constructor.

`FactoryFunction` (the `+3` / `×3` label) is added as a direct child of the tile, so it draws above the front sprite — but at only 12px it is hard to read against the art.

### Factory application flow

1. **`factoryAdjacency.js`** (`checkFactoryAdjacency`) checks a dropped tile against a set of `FactoryTile`s for exact flush contact with the **left edge** plus vertical overlap. On a match it waits 300ms, reparents the tile into the factory's `contentLayer` (preserving on-screen position across the reparent), tweens it into the doorway over 2s, then calls `applyFactory`. Returns a Promise resolving to the produced tiles, or `null` if nothing was adjacent.
2. **`applyFactory.js`** dispatches on `factoryFunction.operator` (`'+'` and `'×'` are handled; anything else resolves `null`), positions the corresponding window above the factory tile, awaits `showMachinations()`, then removes and destroys the window and returns the output tiles.
3. **`MachinationsWindow`** (`MachinationsWindow.js`) is the base "thinking bubble": a 320×200 white rounded rect with a conveyor belt along the bottom. It **takes ownership of the actual input tile** (not a copy), disables its interactivity, and parks it on the belt. The base `showMachinations()` only animates three dots for 3s — subclasses override it entirely.
4. **`AdditionWindow`** and **`MultiplicationWindow`** are the two real implementations. Both add a masked `beltLayer` (clipped to the bubble's shape) that units travel through, and both end with the same two-phase handoff: `_clearBubble` slides the row right until the mask hides it, then `_emergeFromFactory` reparents each unit onto the **stage behind the factory tile** and slides it out to the right into an output row. That handoff is what lets the output survive the window being destroyed.
   - `AdditionWindow` drops `number` new units from an extruder pipe, shifting the row right after each, then moves the original input tile in beside them. Output is `number + 1` tiles.
   - `MultiplicationWindow` has a claw that grabs the input tile, grays it out as a template, and stamps `number` fresh copies. The copies are made via `new tile.constructor(...)` so a `ValueTile` input stamps `ValueTile`s. Output is `number` tiles; the gray template is discarded with the window. It drives its arm via `Ticker.shared` — that listener is removed at the end of the sequence.

Both windows order their exits **LIFO** (last created leads, original leaves last) via `EXIT_STAGGER_MS`.

### Goal panel

**`Panel`** (`Panel.js`) is a column of empty `UnitTile` slots sized to `goalCount`. `getSlotPosition(i)` / `getOverflowPosition(i)` return stage-space targets for the caller to tween arriving tiles toward; `evaluate(tiles)` then colors them — green for tiles that filled a real slot, red for overflow tiles and for slots left empty. **`Legend`** (`Legend.js`) is a static swatch reading "= 1", explaining what an unlabeled `UnitTile` is worth.

### Animation

**`animate.js`** (`tween`) is a minimal dependency-free tween for numeric Pixi properties (ease-out cubic), returning a Promise that resolves when done. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom throughout this codebase — reach for it rather than adding a tween library.

### Coordinate space conventions

Positions are frequently converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `snap.js`, `factoryAdjacency.js`, `_emergeFromFactory`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.

### Sizing and scaling

`Tile` rejects any `unitSize` that isn't a power of two, so tiles can only be resized by doubling: 32 → 64 → 128. To make the game responsive or to enlarge everything for touch, scale `app.stage` rather than changing tile sizes — that keeps every position calculation and the power-of-two invariant intact. Note that the current entry scripts use `resizeTo: window` with hardcoded pixel positions, so on a short window the content overflows and the page scrolls.

### Assets

Aseprite sources live in `assets/`; exported PNGs live in `public/assets/` and are referenced at runtime by absolute path (`/assets/...`). `ai_assets/` holds generated reference art, not runtime assets. Note the existing filename typo — the conveyor sprites are spelled `converyor_*`.

## Adding a new factory operator

1. Add a case to the switch in `applyFactory.js` plus its `applyFactoryX` helper (copy the shape of `applyFactoryAddition`).
2. Create a `MachinationsWindow` subclass that overrides `showMachinations()` with the operator-specific sequence, reusing `tween` for motion.
3. End the sequence with the `_clearBubble` → `visible = false` → `_emergeFromFactory` handoff so output tiles are reparented to the stage before the window is destroyed, and **return the produced tiles** — callers rely on that array.
4. Add a rig to the `RIGS` array in `animation-test.js` to iterate on the animation in isolation.

## Known rough edges

Deliberate prototype-stage gaps, listed so they aren't mistaken for bugs to fix incidentally:

- **No reset.** `puzzleStarted` in `main.js` latches `true` permanently, so a wrong first choice needs a page reload.
- **No game chrome.** No title, level indicator, goal text, or instructions — the four empty `Panel` slots are the only statement of the objective.
- **Layout is unstructured.** Grid, legend, panel, and factory row are positioned by independent constants and read as separate widgets rather than one board. This is actively being reworked.
- **The grid is much larger than the puzzle needs** (15 × 20 cells for a puzzle that occupies about 6 × 3).
- **`FactoryFunction` labels are 12px** and hard to read against the factory art.
- `ValueTile`'s non-text ("visual") representation mode is a TODO, not implemented.
