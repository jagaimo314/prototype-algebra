# CLAUDE.md — `components/booth/`

**The room the drawing is looked at from.** A service window at night, somebody on
the other side of the glass asking for something, a desk, and the docket on it that
opens the board.

Read `../../CLAUDE.md` first. In particular: the room is drawn from `ROOM` in
`theme.js`, a third colour group spread into **both** palettes with identical
values — the sheet changes stock when the palette switches, the room the sheet is
lying in does not.

## The register is the point

Everything else in `components/` is **patent-style line art on paper**: outlines,
hatching, no fills. This folder is **flat blocked colour** and deliberately not
paper and ink. That contrast is doing work rather than decorating: it is what makes
the schematic read as *a drawing you pick up* rather than as another screen.

**Flat means flat, and the desk is where that got tested.** A 290px-deep surface
in a single value is the obvious candidate for a gradient, and one was tried —
`roomLight` at the wall falling to `room` at the near edge, with a soft contact
band where the two planes meet. Both came out: in a room with no other modelling
anywhere, shading reads as a lighting effect laid over the drawing rather than as
a surface. **Depth is stated with an edge instead**, which is what the rest of
this folder already does. There is no shading in here and there should not be.

**And it is the only part of the board drawn from artwork.** `Background` and
`Customer` are painted images, fetched through
[`../../utils/artwork.js`](../../utils/artwork.js) — the one module that knows how
to load one, and the whole of why `Assets` is back in this codebase. Everything on
the sheet still writes itself out from `theme.js`, and nothing in here should start
mixing the two: an image is what the room *is*, not a texture laid over a drawing
of it.

Two consequences of that, and one obsolete rule worth knowing about:

- **`Booth` does not paint the opening.** It used to fill the window with a flat
  `theme.outside` — the night, one value, the absence of a place. There is a place
  there now, so the fill moved to `Background` (as the backstop under the image)
  and `Booth` draws nothing behind the glass at all. That is what lets a backmost
  layer be genuinely visible through the hole in the wall.
- **The glass tint is off, and flagged.** `Booth.GLASS_ALPHA` is `0` and
  `theme.glass` is read by nothing. A half-opaque wash over the opening was right
  while what was behind it was one flat value — it gave the hole a surface — and
  it only muddies a lit room. `GLASS_ALPHA`, `_drawGlass` and `theme.glass` are
  all marked **DEPRECATED (candidate)** and kept at zero rather than deleted,
  because the pane is a real thing in this room and something may still want to
  say so. All `_drawGlass` still puts on screen is its faint diagonal reflection
  band; if that isn't earning its place, the three go together.
- **The window's head is fixed and its sill is what moves.** `Background` hangs its
  image from the window's **top centre**, and everything standing in the opening
  stands on a floor *below* the sill — so `BOOTH.windowHeight` is a dial that shows
  more room and more person without moving anything. It is also the crop that hides
  the cut edge at the bottom of the customer's own artwork, so it has a ceiling.
- **`theme.figure` and `theme.figureEdge` are now unused**, along with the rule they
  existed for: *every mark inside the `Customer`'s silhouette is a rim line, never a
  gap*, because the badge icon the drawn figure was built from stated hair, collar
  and tie as negative space and the only ground behind it was `theme.outside`. Both
  the drawing and its constraint went with the image. `outside` is still used, by
  `Background`. `figure` being **lighter** than `outside` is the same story: a
  silhouette at the same value as the night behind it disappears, so the booth's own
  light fell on whoever was at the glass. Keep that in mind if a drawn figure ever
  comes back; nothing reads either key today.

## What is in here, and what is not

| | |
| --- | --- |
| `Background` | the room beyond the glass — an image, and the backmost layer |
| `Booth` | wall, window, glass and sill — the hole, not what is through it |
| `Customer` | the figure at the glass — an image |
| `DeliveryHint` | the tutorial arrow, docket → customer |
| `Desk` | the surface the docket lies on, and the front face under it |
| `Docket` | the docket — a miniature of the schematic sheet |
| `Monitor` | the terminal on the desk — an image, and the screen the request is on |

- **`CounterScene`** (`../../scenes/CounterScene.js`) — composition, not drawing.
  It owns the docket's whole life (destroyed and remade for every attempt) and the
  delivery test, because it owns the customer. It does **not** own whether a
  delivery was right. Everything about the loop — the transition, the grading, the
  request list — is the root file's.
- **`Tile`** (`../Tile.js`) — `Docket` extends it. The drag base sits outside every
  folder because three of them extend it.
- **`RequestBubble`** (`../RequestBubble.js`) — what is being asked for, in glyphs.
  It used to live in this folder and no longer does: see below.

**Imports reach out with `../` for a sibling component, and `../../` for `theme.js`
or a util.** Nothing left in here reaches into `../units/` for a carrier —
`RequestBubble` was the one thing that did, and it has moved.

### The drawings

- **`Background`** — the room beyond the glass, and **the backmost layer in `CounterScene`**: added before the `Booth`, so the wall crops it, the customer stands in front of it and the glass tints it, with no mask anywhere. It is positioned by its **top centre on the window's top centre** and scaled to **cover** the opening from there. Top-centre rather than centre because the window crops from the bottom — the ceiling line and what hangs near it are fixed, and everything the sill takes is taken off the floor; cover rather than contain because the opening has to be full, and the difference is spent below the sill where the wall is already taking it. Under the image it keeps a flat `theme.outside` rect: never seen once the texture lands, kept because a window with nothing behind it should read as a window rather than as a hole through the board.
- **`Booth`** — wall, window, glass and sill. The wall is drawn as **four rects around the opening** — a genuine hole, not a frame laid over a picture — so whoever stands in `booth.opening` is cropped by the wall in front of them and nothing has to be masked. **It does not paint the opening**; see above.
- **`Customer`** — the figure at the glass, an image of a man in a suit cropped at the chest by the wall. **All the drawing is in `_draw()`**, so the art pass is a rewrite of one method and no other file learns the figure's proportions — which is exactly what let the blocked-Graphics silhouette become a sprite without anything else changing. `HEIGHT` and `HALF_WIDTH` are a **box the image is fitted into**, bottom-centre on the local origin, with the fit preserving the source's aspect; the local origin is the floor line at the figure's centre, below the sill, so the wall crops the artwork's own lower edge out of sight. `accepts(item)` reads that box and is a plain overlap test, deliberately *not* `Dropzone`'s rounded origin: rounding exists because `machineAdjacency.js` compares edges with `===`, and nothing on the delivery path does an equality test.
- **`Monitor`** — the terminal on the desk, and **where the request lives now**. An image (`/assets/monitor.png`), standing bottom-centre on the desk's surface, left of the customer and 100px forward of the wall — it began flat against the back edge, which read as hung on the wall rather than standing on the desk. **It is the only thing in this room drawn after the `Desk`**, and it has to be: it stands *on* the surface, so the desk drawn over it would bury the casing and drawn under it would swallow the drop shadow that is what makes it sit there. Three things it owns that nothing else does:
  - **`EDGES` is why `MONITOR.x` is derived rather than chosen.** The casing is inset from the file's box by 151px of transparent margin either side of 1536, so placing the *image* twenty pixels off the left of the board would leave the monitor sitting sixty off it. `layout.js` imports this class for `leftEdgeOffset` — the second of that file's two deliberate imports, and for the same reason as the first: the number belongs to the thing that knows it.
  - **`screen` is a container whose origin is the centre of the lit area**, and where that is is a property of a *file*: `SCREEN` holds the four edges as fractions of the texture, measured off the source art — a solid light rectangle at x 221–1314, y 104–678 of a 1536 × 1024 image, with no other light pixels in it. So the drawn width can change and nothing else moves. Until the texture lands there is nowhere to put anything, which is why `booth.js` awaits `Monitor.preload()` along with the other two.
  - **`BASE` is where it stands, and it is not the texture's bottom edge.** The solid art ends at y 959 of 1024 and the last 65px are the drop shadow. Anchoring at 1.0 hangs the monitor sixteen drawn pixels off the desk with its shadow resting on the surface; anchoring at 0.937 stands it on the desk and lets the shadow fall *across* it, which is the whole reason the shadow is in the file. Both the screen box's offsets are measured from the anchor for that reason — either fact can move without breaking the other.
  - **`fit()` is the one thing on this board that resizes to its content**, and it is not a reflow — nothing moves, the display only shrinks. A screen is a hard edge in a way nothing else in this room is: a request wider than the glass is *cut off* by the bezel rather than merely crowded, and how wide a request is depends on how many boxes it names. It only ever shrinks, because a two-box request blown up to fill a monitor would be a different drawing of the same thing. Callers say when — `CounterScene` does, after every `setRequest`, and **after** setting `visible`, since bounds skip a hidden subtree.
- **`RequestBubble`** — the request in glyphs, built from `UnitTile` and `Crate` rather than from marks invented for it. A request stated in the parts the run is made of asserts the collection model before the player builds anything, and it needs no key of its own — though nothing on the board says what a carrier is worth either, now that no page draws a `Legend`.
  - **It is not a bubble any more and the name is now the stale part.** It used to float over the opening with a tail pointing back at the customer — them saying what they wanted. It is a typed-up order on a terminal instead: the room takes the order, and what you read is the record of it rather than the person. `CounterScene` builds it with **`bubble: false`** and hands it to the `Monitor`, so the rounded body and the tail are dead code on the live path. A screen is already the thing containing the row; a speech bubble drawn inside one would be saying the monitor was talking.
  - `bubble: true` and `_drawBubble` are kept and unused — by either of its callers now, see below.
  - **It lives at the top of `components/` and not here any more.** It reached into `../units/` for its carriers and knew nothing else about the room — no `Desk`, no `Customer` — so it was never really booth-specific; it was only built here first. Once `components/schematics/RequestNote.js` wanted to draw the same row a second time, in the schematic's own corner, the fix was moving the one drawing rather than growing two that could drift apart. `CounterScene` imports it from `../RequestBubble.js` now; nothing else here changed.
- **`Desk`** — a surface running away from the wall, and a front face falling off the bottom of the board. **The surface is nearly all of it, and it did not used to be.** It was a 26px lit lip with 304px of front face under it, which put the docket — at 571–699 on a board where the desk starts at 470 — seventy-five pixels *below* the edge line and lying on the part that is supposed to be vertical. It read as a wall because it mostly was one. The proportions are swapped: `DESK.surfaceDepth` is 290, so the surface runs 470–760 and the front face is the last 40px, and **`surfaceDepth` has to keep clearing whatever lies on the desk** — the docket is the binding constraint at 61px of margin.
  - **Depth is stated with an edge, not with shading.** A gradient down the surface and a soft contact band at the wall were both tried and both pulled: in a room with no other modelling anywhere they read as a lighting effect laid over the drawing rather than as a surface. **The desk stays flat with the rest of the room.** What does the job is the **back edge** — a hard, opaque, 3px line in `roomDeep` where the wall meets the surface, stroked on the origin so half of it falls on the wall's side, because a joint belongs to both planes. It is the only mark saying those two near-valued planes are two planes at all, so it is the one edge in here that has to be *seen* rather than felt. The near edge, where the surface turns down into the front face, stays quiet at 1.5px and 0.45 alpha — it separates two values that are already far apart.
- **`Docket`** — a `Tile` at 128px (authored against a 64-unit box) drawn as a **miniature of the schematic sheet**, and the only line-art object in a blocked-colour room. Tapping it lifts the drawing; dragging it to the customer delivers.

### Two gestures the room has to teach

**`showTutorial` on a request turns both on, and only the first request has it.** Everything else on this board is meant to be learned by experimenting; these two are the exceptions because neither leaves a mark on the drawing to experiment *with*. The rule that new affordances should be shapes and states rather than captions is intact — both are shapes.

- **`Docket.pulse()` / `stopPulse()`** — a rounded ring standing 10px off the docket, swelling and fading on a loop. It lives on the `Docket` for the same reason `VariableLegend`'s ring lives on the legend: it is a ring around *this* thing, it travels with it, and it is destroyed with it — and the docket is remade for every attempt, so anything holding a separate ring would have to track that. It is a **sibling of `_visual`**, because `Tile.setColor` clears and repaints that to wash the docket with a verdict. `CounterScene` starts it as each docket arrives and stops it on `dockettapped` — a hint outliving the action it asked for would be asking again. A retry gets it back; the arrow does not.
- **`DeliveryHint`** — a faded arrow lying on the desk, drifting along its own line and fading, over and over. **Drift and not a pulse in place**: the gesture is a *drag*, so the hint has to have a direction in it, and a shape growing where it stood would only repeat what the docket's own ring says. Drawn along its vector rather than along +X and rotated, so the head sits square on the end without a rotation to undo. It is neither the docket's nor the customer's because it **spans** them; `CounterScene` owns both, so it owns this. Under the docket layer, so a docket in flight passes over it. It stops on the docket's `pointerdown` — the drag beginning is the hint being acted on.
- **`booth.js` decides when the arrow appears, and it has to.** The trigger is *coming back from the drawing*, which neither scene can see: `CounterScene` does not know the schematic exists and `SchematicScene` does not know who asked. It latches (`deliveryHinted`), so a retry on the same request does not ask twice.
- Both loops check `destroyed` on every beat, and `_clearDocket` stops the ring **before** the destroy — a loop breaks at its next beat, but a tween already in flight would go on writing to a destroyed `Graphics` for the rest of that beat.

### The docket is the hinge

- **Tap and drag are told apart in `Docket`, not in `Tile`.** `Tile` emits `tiledragend` on every `pointerup`, so a click is a zero-distance drag. `Docket._onDragEnd` measures travel against `TAP_SLOP` (screen pixels — `event.global` is renderer space) and emits `dockettapped` *or* `tiledragend`, never both. It repeats Tile's three lines of cleanup rather than calling `super`, because super would emit `tiledragend` before this could decide it was a tap — and a tap that also read as a drop would grade as handing over an untouched docket.
- **The docket has to look like what it becomes**, or the lift reads as substitution rather than approach. That is why it is a small drawing sheet and not a folded page, and it is what makes the room's different visual register pay for itself.

## Known rough edges

Deliberate prototype-stage gaps in the room and the loop, listed so they are not mistaken for bugs
to fix incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md).
- **The tutorial teaches two gestures and nothing else.** The ring says *open this* and the arrow says *take it to them*; nothing in the room says what the drawing is for, that a machine is dragged into a cell, or that the lever runs it. Those are all learned on the other side of the lift, where there is no equivalent of `showTutorial` at all — `SchematicScene` has no hint of any kind. Whether it needs one is open, and the honest reading of the current state is that the two easiest gestures got help and the hard ones did not.
- **The run itself still has no verdict.** Reaching the exit cell does nothing; grading happens only when the docket is handed over, and only on the booth page. `game.html` runs the belt and stops.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else — the customer waits indefinitely and a fresh docket appears. Whatever pressure the loop eventually carries (a queue, a clock, a consequence) is an open design question, and the reference game's answer to it is not automatically this game's.
