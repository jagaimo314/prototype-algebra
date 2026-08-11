# CLAUDE.md — `utils/`

**The modules that are a function rather than a class.** Nothing in here draws
itself; if it did it would be a component. `animate.js`, `applyMachine.js`,
`artwork.js`, `convertVariable.js`, `machineAdjacency.js`, `precedence.js`,
`puzzle.js`, `request.js`, `resolution.js`.

Read `../CLAUDE.md` first. Two of these are documented elsewhere because they belong
to what they serve rather than to this folder: **`applyMachine.js`** and
**`machineAdjacency.js`** (both deprecated-adjacent, both about driving a machine)
are in [`../components/machine/CLAUDE.md`](../components/machine/CLAUDE.md), and
**`precedence.js`** — the whole ordering rule, with no Pixi in it — is under "the
run" in the root file, next to the choreography it decides.

## An unknown opening

Two modules, and they do not know about each other — joining them is the util's whole job, so a legend can be drawn or pulsed or read with none of the animation coming with it.

- **`convertVariable.js`** (`convertVariable(carrier, legend)`) — the claim being spent on a carrier: pulse the crate, give the legend's own count of units back out of it, hold, and fade the crate away. **The row is not a replacement for the crate, it is the same value written the other way**, which is why the crate goes *after* the row is standing and not during. Returns the units and hands ownership over — they are left on the carrier's own parent.
  - **How they leave is a mode, and the two say different things.** `CONVERT_MODE.BURST` sends all of them at once — straight up together, which is what makes it one burst rather than several departures, then over an arc into a row above. `CONVERT_MODE.EXTRACT` sends them one at a time out of the crate's **right** side into a row beside it, at a **constant rate** rather than a constant duration, so the ones going furthest simply take longer and the row reads as being pushed out. **The side opens first** (`dropWall`): a single line hinged at the bottom-right corner swings down a quarter turn until it lies flat, a tailgate dropping. Two marks make it — the crate's own right edge is *covered* in the paper's stock, because an edge cannot both still be there and be falling, and the line that falls is drawn exactly where that edge was, so at rest the pair look precisely like the crate did. The fallen wall reaches a crate's height past the mouth, landing under the near end of the row, so it reads as a ramp the boxes come down. **Only the extract opens a wall** — a burst goes up and over the top, and a crate whose side had dropped would be saying the boxes left by a door they never used. The first one out travels furthest, because the row grows away from the crate and nothing may pass through anything. Two spacings and they are not the same rule: **flush** within the row, because five boxes touching *are* five, but a **gap** between the crate and the row, because a crate standing flush against five units reads as `x + 5` — the one thing the animation must not say.
  - **The carrier is a `VariableTile` or a bare `Crate`.** Both are drawings of the unknown, and the run's own unknowns are the bare kind — a `Consist` builds `Crate`s, not tiles. They differ in exactly two ways and both are handled in one place each: `measure` knows that a tile hangs from its top-left while a crate stands on its own base, and `stage` is an option because a crate has no stage to hand a new `UnitTile`.
  - **`spendLegend`, `openCarrier` and `retireCarrier` are the pieces it is built from**, exported for a caller that has to put its *own* motion between them or spend a legend against more than one carrier before any of them open. `spendLegend` is the legend's own pulse-compact-beat, pulled out because `convertVariable` runs it identically before every carrier; `openCarrier` and `retireCarrier` are the same split for the carrier's own half. `convertVariable` is `spendLegend` then `openCarrier` with a burst or an extract in the middle then `retireCarrier`; `SchematicScene._openAtWall` calls `spendLegend` once up front for a whole discharge and then runs `openCarrier`/`retireCarrier` per crate with the wall's own feed between them. That split is what stops the board's version being a third way of opening an unknown.
  - **A second carrier against the same legend skips its half**, because `hasCompacted` is already true. `spendLegend` guards on it the same way `compact()` does, so the caller doesn't have to know which carrier it is running, which is what makes a board of several unknowns one loop rather than a special case.
  - Two things it handles so callers don't: it swaps the tile's pivot to the centre for the pulse and puts it back (scale grows about the pivot, and a `Tile` hangs from its top-left, so a pulse left alone swells out of the corner), and it inserts the new units at the tile's **own index in its own parent**, so they start behind the crate whatever container it is standing in. `Tile.stage` exists for this — anything making tiles on a tile's behalf needs the same stage, and reaching into `_stage` would be worse.

## Artwork

**`artwork.js`** (`loadArtwork`, `withArtwork`) is the one module that fetches an image, and **the booth is the only thing on the board that needs one.** Everything on the sheet is line art a `Graphics` writes out from `theme.js`; the room behind the glass (`Background`) and the person standing in it (`Customer`) are painted, and painted images have to come off the network.

- **The load dance is stated once because it is identical and easy to get subtly wrong**: memoise the request so two instances don't fetch the same file twice, draw immediately if it is already in the cache, and don't draw into a container that was destroyed while the fetch was in flight. `withArtwork(target, url, draw)` is all three; `loadArtwork(url)` is the promise on its own, which is what a class's `static preload()` returns.
- **It resolves to `null` rather than rejecting.** A missing or broken image is a hole in the room and a hole in the room must not be a blank page — `booth.js` awaits these at module scope, so one rejection would take the whole board down with it. The warning is loud (`console.warn`) and the drawing is skipped; `Monitor` in particular degrades to a screen with nowhere to put the request, which is visible without being fatal.
- **Mipmaps are on** (`autoGenerateMipmaps`), and not as a nicety. Both sources are two to four times the size they are drawn at, on a stage that is then scaled *again* to fit the window — minifying that far without them is where the aliasing on a collar or a hairline comes from. It is the same problem `resolution.js` solves for text, from the other direction.
- **A scene is built synchronously**, so a drawing that needs a texture either finds one waiting or arrives a frame or two late. `booth.js` awaits both `preload()`s before composing the scene, so on that page it is always the first branch; the second is what keeps either class usable on a page that forgot to.

## Animation

**`animate.js`** (`tween`) is a minimal dependency-free tween for numeric Pixi properties (ease-out cubic), returning a Promise. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom — reach for it rather than adding a tween library.

Note when testing by hand: `tween` and Pixi's ticker both run on `requestAnimationFrame`, so a **backgrounded tab throttles the whole sequence to roughly 1fps**. An animation that looks stalled in an unfocused window is usually just throttled.

A tab that is genuinely hidden (`document.hidden`) is worse than throttled — `requestAnimationFrame` stops entirely, so nothing tweens *and* nothing renders. Since Pixi hit-tests against world transforms refreshed at render time, drags don't register either, and the board looks inert rather than slow. Driving it from a script in that state needs an rAF shim (`MessageChannel` isn't throttled) plus a manual `app.ticker.update()` pump.

## Coordinate space conventions

Positions are converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `machineAdjacency.js`, `Dropzone.getOriginIn`, `Consist.detachLeading`, `_emergeFromMachine`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.
