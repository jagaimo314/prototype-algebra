# CLAUDE.md — `utils/`

**The modules that are a function rather than a class.** Nothing in here draws
itself; if it did it would be a component. `animate.js`, `applyMachine.js`,
`artwork.js`, `chain.js`, `convertVariable.js`, `machineAdjacency.js`,
`precedence.js`, `puzzle.js`, `rational.js`, `request.js`, `resolution.js`.

Read `../CLAUDE.md` first. Two of these are documented elsewhere because they belong
to what they serve rather than to this folder: **`applyMachine.js`** and
**`machineAdjacency.js`** (both deprecated-adjacent, both about driving a machine)
are in [`../components/machine/CLAUDE.md`](../components/machine/CLAUDE.md), and
**`precedence.js`** — the whole ordering rule, with no Pixi in it — is under "the
run" in the root file, next to the choreography it decides.

## What a chain comes to

**`chain.js`** is `SchematicScene.evaluate()`'s body, moved out — the ordering rule
(`precedence.js`) driven over the four operators, with `discharged` at the end for a
resolving board. The scene still owns the *board* and hands this four plain facts: the
opening load, the placed machines, where the bracket is, and whether the wall is on.

**It moved because a second caller cannot be a Pixi container.** `tools/verify-requests.mjs`
works out what a chain comes to with no canvas, and the alternative to importing this is a
second implementation of precedence, folding and the four operators — which is exactly the
drift `evaluate` itself exists to avoid. A generator that certified levels against its own
arithmetic would certify levels the board plays differently.

**`onStep` is the same argument one level down.** Some things worth knowing about a chain
are not visible in its answer: a `÷` meeting a row with a crate in it hangs
`DivisionWindow` forever, and a fold can leave an operand `Operand` has no way to draw.
Both are properties of a *step*, so a caller looking for them either walks the chain itself
— a second copy of the rule again — or watches this one walk it. The hook is a pure
observer; the answer does not depend on whether anybody is listening.

## Fractions

**`rational.js`** is what a `÷` on a collection rests on. The board's numbers are simple
fractions, and a float has lost two things about them.

**Exactness.** `isSatisfied` compares with `===`, and float division leaves arithmetically
correct chains a hair off: `x ÷49 ×49` comes back `0.9999999999999999` and
`x ÷3 +1 −1 ×3` comes back `0.9999999999999998`. Both graded as **wrong**.
`SchematicScene`'s `applyOperator` snaps every result now, and both pass.

**The denominator.** `0.75` is three quarters or six eighths, and `PartBox` has to know
which — `parts` is how many cut marks it draws. Recovering it also settles a question the
division bench left open: a box halved and halved again is a **quarter wearing four marks**,
not a box wearing two sets of halving marks, because the value carries its own fraction and
the drawing reads it off rather than accumulating a record of what it has been through.

**It snaps rather than carrying a rational type, and that is the trade.** A `Rational` class
would be the fuller answer and would touch every arithmetic site on the board plus the JSON
request format; recovering the fraction from the float is exact for every value this game can
produce and costs one call at the end of `applyOperator`. `MAX_DENOMINATOR` (64) is a claim
about the game rather than about arithmetic — far past anything a tray of `÷2`, `÷3` and
`÷4` can build up to, and small enough that no float's noise can be mistaken for a
legitimate fraction. A value that genuinely needs a bigger denominator comes back
approximated, which is the one case this module is not exact for.

- **`splitBoxes`** is the one every drawing calls: a count, split into the boxes it actually
  is — so many whole ones and **at most one** part. That "at most one" is arithmetic rather
  than a simplification (every rational is a whole number plus a proper fraction) and it is
  the whole reason a fractional row is tractable: nothing needs arbitrary fractional layout,
  only an integer count and one optional ragged box per kind. `Consist`, `HopperLoad` and
  `convertVariable`'s `stageUnits` all lay a value out from it.
- **`format`** sets a value as a mixed number with a vulgar glyph — `1½`, `⅔`, `−2¼` —
  because the `Tally`'s readout already uses a slash to mean *out of*, and a second one inside
  the left-hand number would be unreadable. Falls back to a decimal for a fraction Unicode has
  no glyph for, the same trade `MachineFunction.GLYPHS` makes on a plate.

## An unknown opening

Two modules, and they do not know about each other — joining them is the util's whole job, so a legend can be drawn or pulsed or read with none of the animation coming with it.

- **`convertVariable.js`** (`convertVariable(carrier, legend)`) — the claim being spent on a carrier: pulse the crate, give the legend's own count of units back out of it, hold, and fade the crate away. **The row is not a replacement for the crate, it is the same value written the other way**, which is why the crate goes *after* the row is standing and not during. Returns the units and hands ownership over — they are left on the carrier's own parent.
  - **How they leave is a mode, and the two say different things.** `CONVERT_MODE.BURST` sends all of them at once — straight up together, which is what makes it one burst rather than several departures, then over an arc into a row above. `CONVERT_MODE.EXTRACT` sends them one at a time out of the crate's **right** side into a row beside it, at a **constant rate** rather than a constant duration, so the ones going furthest simply take longer and the row reads as being pushed out. **The side opens first** (`dropWall`): a single line hinged at the bottom-right corner swings down a quarter turn until it lies flat, a tailgate dropping. Two marks make it — the crate's own right edge is *covered* in the paper's stock, because an edge cannot both still be there and be falling, and the line that falls is drawn exactly where that edge was, so at rest the pair look precisely like the crate did. The fallen wall reaches a crate's height past the mouth, landing under the near end of the row, so it reads as a ramp the boxes come down. **Only the extract opens a wall** — a burst goes up and over the top, and a crate whose side had dropped would be saying the boxes left by a door they never used. The first one out travels furthest, because the row grows away from the crate and nothing may pass through anything. Two spacings and they are not the same rule: **flush** within the row, because five boxes touching *are* five, but a **gap** between the crate and the row, because a crate standing flush against five units reads as `x + 5` — the one thing the animation must not say. **`raiseWall` is the exact inverse** and needs no marks of its own: swinging the fallen line back to vertical puts it and the cover back on top of each other, which is what they looked like before anything moved, so the drawing is a closed crate again. It is for a carrier that is going to go on existing — a conversion the board's own way round ends in `retireCarrier`, and a crate that shut its door and then faded would be closing up for nobody. See `test/inverse.js`, where the legend is filled in rather than spent.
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

**`animate.js`** (`tween`, `EASE`) is a minimal dependency-free tween for numeric Pixi properties, returning a Promise. `await tween(...)` chains and `Promise.all([tween(...), tween(...)])` for simultaneous motion are the standard sequencing idiom — reach for it rather than adding a tween library. The fourth argument is the easing and defaults to **`EASE.out`** (ease-out cubic), which is right for anything *arriving* somewhere — a card coming to rest, a drawing being brought to a stop. **`EASE.linear` is for machinery**: a conveyor runs at one rate, so everything standing on the deck has to travel at the speed of everything else whatever moment it started, and two boxes a fixed distance apart have to stay that distance apart for the whole run. Easing breaks both — a box that started later is briefly moving faster than the one in front of it, so a rigid row visibly stretches and closes up on its way down the belt. See `test/inverse.js`, which draws its whole discharge linearly for exactly that reason. A tween whose target has been **destroyed** resolves rather than throwing, so a page that rebuilds its board mid-animation reaches its own "is this still the current run?" check instead of crashing in the middle of one.

Note when testing by hand: `tween` and Pixi's ticker both run on `requestAnimationFrame`, so a **backgrounded tab throttles the whole sequence to roughly 1fps**. An animation that looks stalled in an unfocused window is usually just throttled.

A tab that is genuinely hidden (`document.hidden`) is worse than throttled — `requestAnimationFrame` stops entirely, so nothing tweens *and* nothing renders. Since Pixi hit-tests against world transforms refreshed at render time, drags don't register either, and the board looks inert rather than slow. Driving it from a script in that state needs an rAF shim (`MessageChannel` isn't throttled) plus a manual `app.ticker.update()` pump.

## Coordinate space conventions

Positions are converted between local/global/other-container spaces via `toGlobal`/`toLocal` (see `machineAdjacency.js`, `Dropzone.getOriginIn`, `Consist.detachLeading`, `_emergeFromMachine`) rather than assuming a shared coordinate system. **Follow this pattern whenever moving a display object between containers** — reparenting without it makes the object visibly jump.
