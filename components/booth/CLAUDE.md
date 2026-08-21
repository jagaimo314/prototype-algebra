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
| `Monitor` | **retired** — the terminal the request used to be displayed on |

- **`CounterScene`** (`../../scenes/CounterScene.js`) — composition, not drawing.
  It owns the docket's whole life (destroyed and remade for every attempt) and the
  delivery test, because it owns the customer. It does **not** own whether a
  delivery was right. Everything about the loop — the transition, the grading, the
  request list — is the root file's.
- **`Tile`** (`../Tile.js`) — `Docket` extends it. The drag base sits outside every
  folder because three of them extend it.
- **`RequestNote`** (`../RequestNote.js`) — **where the request lives now.** The
  square of paper the customer hands through the window and leaves on the desk, and
  the same object the schematic pins in the sheet's own corner. It is not in this
  folder and not in `schematics/` either: two rooms draw it and neither owns it.
  See below.
- **`RequestBubble`** (`../RequestBubble.js`) — what is being asked for, in
  carriers. It used to live in this folder and no longer does: see below. Nothing
  here imports it directly any more — `RequestNote` composes it.

**Imports reach out with `../` for a sibling component, and `../../` for `theme.js`
or a util.** Nothing left in here reaches into `../units/` for a carrier —
`RequestBubble` was the one thing that did, and it has moved.

### The drawings

- **`Background`** — the room beyond the glass, and **the backmost layer in `CounterScene`**: added before the `Booth`, so the wall crops it, the customer stands in front of it and the glass tints it, with no mask anywhere. It is positioned by its **top centre on the window's top centre** and scaled to **cover** the opening from there. Top-centre rather than centre because the window crops from the bottom — the ceiling line and what hangs near it are fixed, and everything the sill takes is taken off the floor; cover rather than contain because the opening has to be full, and the difference is spent below the sill where the wall is already taking it. Under the image it keeps a flat `theme.outside` rect: never seen once the texture lands, kept because a window with nothing behind it should read as a window rather than as a hole through the board.
- **`Booth`** — wall, window, glass and sill. The wall is drawn as **four rects around the opening** — a genuine hole, not a frame laid over a picture — so whoever stands in `booth.opening` is cropped by the wall in front of them and nothing has to be masked. **It does not paint the opening**; see above.
- **`Customer`** — the figure at the glass, an image of a man in a suit cropped at the chest by the wall. **All the drawing is in `_draw()`**, so the art pass is a rewrite of one method and no other file learns the figure's proportions — which is exactly what let the blocked-Graphics silhouette become a sprite without anything else changing. `HEIGHT` and `HALF_WIDTH` are a **box the image is fitted into**, bottom-centre on the local origin, with the fit preserving the source's aspect; the local origin is the floor line at the figure's centre, below the sill, so the wall crops the artwork's own lower edge out of sight. `accepts(item)` reads that box and is a plain overlap test, deliberately *not* `Dropzone`'s rounded origin: rounding exists because `machineAdjacency.js` compares edges with `===`, and nothing on the delivery path does an equality test.
- **`Monitor`** — **retired, and kept in the tree.** It was the terminal on the desk and the screen the request was displayed on: an image (`/assets/monitor.png`), standing bottom-centre on the surface, left of the customer and 100px forward of the wall, and the only thing in this room drawn *after* the `Desk`. Nothing builds one now — `CounterScene` has no `monitor`, `booth.js` no longer preloads the texture, and `layout.js`'s `MONITOR` is marked deprecated beside `PIN`. **The reason it was not deleted is the three measurements below**: each is a fact about a *file* rather than a decision, they cost an afternoon to take with a colour picker, and they cost nothing to keep. What replaced it is the note, further down.
  - **Why the terminal went.** It was the right answer to "the request should not be a speech bubble" and the wrong answer to "what is the player holding?". A screen is a second display in a game whose whole gesture is picking up a piece of paper, and the request being on one meant the request was the one thing in the room that could not be handled, carried, or taken up to the board with the drawing. A note can be all three. It also cost the desk its only clear surface and the page its third texture fetch.
  - Three things it owned that nothing else did:
  - **`EDGES` is why `MONITOR.x` is derived rather than chosen.** The casing is inset from the file's box by 151px of transparent margin either side of 1536, so placing the *image* twenty pixels off the left of the board would leave the monitor sitting sixty off it. `layout.js` imports this class for `leftEdgeOffset` — the second of that file's two deliberate imports, and for the same reason as the first: the number belongs to the thing that knows it.
  - **`screen` is a container whose origin is the centre of the lit area**, and where that is is a property of a *file*: `SCREEN` holds the four edges as fractions of the texture, measured off the source art — a solid light rectangle at x 221–1314, y 104–678 of a 1536 × 1024 image, with no other light pixels in it. So the drawn width could change and nothing else moved. Until the texture landed there was nowhere to put anything, which is why `booth.js` used to await `Monitor.preload()` along with the other two — it does not any more, and the room is now two images rather than three.
  - **`BASE` is where it stands, and it is not the texture's bottom edge.** The solid art ends at y 959 of 1024 and the last 65px are the drop shadow. Anchoring at 1.0 hangs the monitor sixteen drawn pixels off the desk with its shadow resting on the surface; anchoring at 0.937 stands it on the desk and lets the shadow fall *across* it, which is the whole reason the shadow is in the file. Both the screen box's offsets are measured from the anchor for that reason — either fact can move without breaking the other.
  - **`fit()` is the one thing on this board that resizes to its content**, and it is not a reflow — nothing moves, the display only shrinks. A screen is a hard edge in a way nothing else in this room is: a request wider than the glass is *cut off* by the bezel rather than merely crowded, and how wide a request is depends on how many boxes it names. It only ever shrinks, because a two-box request blown up to fill a monitor would be a different drawing of the same thing. Callers say when — `CounterScene` does, after every `setRequest`, and **after** setting `visible`, since bounds skip a hidden subtree.
- **`RequestNote`** (`../RequestNote.js`) — **the request, and the third thing to have held it.** It was a speech bubble over the opening, then a typed-up order on the `Monitor`'s screen, and it is now a square of paper the customer hands through the window and leaves on the desk. `CounterScene` builds one in its constructor, keeps it for the scene's life and re-states it per request; the schematic pins the identical object in the sheet's bottom-right corner.
  - **It is the same note in both places, deliberately.** Same class, same stock, same two-degree tilt, same `WORK ORDER:` heading. The player is handed a note, works on the drawing, and the note is *there*, in the drawing's own corner — which is the same argument the `Docket` makes by being a miniature of the sheet. Two objects that merely looked alike would be one edit from disagreeing.
  - **It is drawn at half size here** — `CounterScene.NOTE_SCALE`, so 100 × 75 against the 200 × 150 the schematic pins. At full size on this desk, beside a 128px docket, it read as the subject of the room rather than as a slip that came with the order. It is a **scale on the container** and never a second size on the class: one drawing, one set of proportions, the same object seen at two distances. `NOTE_ARRIVAL.scale` is a fraction *of* that, so resizing the note does not silently change how far it grows on the way in.
  - **The heading is the board's one printing exception to "almost no words".** `WORK ORDER:` says what the piece of paper *is*, the way a real docket carries its own name — printing on the prop, not the game explaining itself. The request under it is still said entirely in carriers. See the root [`CLAUDE.md`](../../CLAUDE.md)'s design direction for the test that admits it.
  - **It is handed over, not faded up.** `_handOverNote` starts it on the customer's centreline at the window's sill (`DESK_NOTE.from`), small and turned further off true than it will land, and travels it down onto the desk (`DESK_NOTE.rest`) over `NOTE_MS` with `EASE.out` — position, alpha, rotation and scale together. It is drawn after the `Desk`, so on the way it passes *in front of* the wall, which is what a thing crossing a counter does. It goes in parallel with `newDocket()`: one moment, the order being taken.
  - **It rests over the docket's bottom-right corner**, the same relationship it has to the sheet, and it is `eventMode: 'none'` — so the docket underneath keeps its whole reach and the request stays a statement rather than something the player can pick up and lose. `layout.js` places the two as **one composition** centred on the board; the docket is no longer centred on the desk by itself.
  - **A refusal keeps it and an acceptance takes it.** `refuse()` leaves the note alone and re-issues only the docket — same request, and handing the note over twice would say the customer had changed their mind. `accept()` fades it out with the docket as the customer leaves.
- **`RequestBubble`** — the request in carriers, built from `UnitTile`, `NegativeUnitTile` and `Crate` rather than from marks invented for it. A request stated in the parts the run is made of asserts the collection model before the player builds anything, and it needs no key of its own — though nothing on the board says what a carrier is worth either, now that no page draws a `Legend`. Nothing in this folder imports it any more; `RequestNote` composes it, `bubble: false`.
  - **It is not a bubble any more and the name is now the stale part.** It used to float over the opening with a tail pointing back at the customer. The tail went when the request became a terminal record, and it has not come back now the request is a note — because a note is a *thing on the desk*, not the person talking, and the paper `RequestNote` draws is already the body a bare row would otherwise be missing. `bubble: true` and `_drawBubble` are kept and unused by every caller.
  - **Both its counts are signed now.** A negative `units` is that many `NegativeUnitTile`s and a negative `crates` is that many `Crate`s drawn `negative` — red, brace leaning the other way. So a customer can hand over, or ask for, something *owed*, which the old loops silently drew as nothing.
  - **It lives at the top of `components/` and not here any more.** It reached into `../units/` for its carriers and knew nothing else about the room — no `Desk`, no `Customer` — so it was never really booth-specific; it was only built here first. `RequestNote` has since made the same journey, out of `schematics/`, for the same reason and in the same direction.
- **`Desk`** — a surface running away from the wall, and a front face falling off the bottom of the board. **The surface is nearly all of it, and it did not used to be.** It was a 26px lit lip with 304px of front face under it, which put the docket — at 571–699 on a board where the desk starts at 470 — seventy-five pixels *below* the edge line and lying on the part that is supposed to be vertical. It read as a wall because it mostly was one. The proportions are swapped: `DESK.surfaceDepth` is 290, so the surface runs 470–760 and the front face is the last 40px, and **`surfaceDepth` has to keep clearing whatever lies on the desk** — the *request note* is the binding constraint now, not the docket: its lower edge lands at 703 and its shadow at 705, leaving 55px of margin. (The 571–699 figures above are the docket's old place, kept because they are what the 26px lip got wrong; it lies at 528–656 now, and the pair is placed as one composition — see `layout.js`.)
  - **Depth is stated with an edge, not with shading.** A gradient down the surface and a soft contact band at the wall were both tried and both pulled: in a room with no other modelling anywhere they read as a lighting effect laid over the drawing rather than as a surface. **The desk stays flat with the rest of the room.** What does the job is the **back edge** — a hard, opaque, 3px line in `roomDeep` where the wall meets the surface, stroked on the origin so half of it falls on the wall's side, because a joint belongs to both planes. It is the only mark saying those two near-valued planes are two planes at all, so it is the one edge in here that has to be *seen* rather than felt. The near edge, where the surface turns down into the front face, stays quiet at 1.5px and 0.45 alpha — it separates two values that are already far apart.
- **`Docket`** — a `Tile` at **240 × 150**, authored against a 64 × 40 box, drawn as a **miniature of the schematic sheet**, and the only line-art object in a blocked-colour room. Tapping it lifts the drawing; dragging it to the customer delivers.
  - **It is the board's own shape, and that is not a taste.** `booth.js` lifts the drawing by scaling the *whole board* to `Docket.WIDTH / BOARD.width`, so the thing flying out of the docket is 1280 × 800 at that scale. While the docket was square that came to **128 × 80 emerging from a 128 × 128 sheet** — the small thing and the big thing were not the same thing, which is the one claim the transition rests on. `Docket.ASPECT` must equal `BOARD.width / BOARD.height`; the docket carries the ratio rather than importing `BOARD` (no component reads `layout.js`), and `booth.js` throws if the two ever disagree.
  - **One ratio serves both axes**, because the authoring box is the board's proportions rather than a square — `_paintVisual` derives its height from the same ratio instead of reading `tileHeight`, which is what keeps the two from drifting. `unitSize` is the width and `tileHeight` the height, the split `MachineTile` already makes for the one other non-square tile.
  - **What is drawn on it is the work order.** It takes the request's own `in` (`newDocket` reads it off `this._request`, the same way `_tutorial` is read) and stands *that* on its little belt: a crate for an unknown, a unit for a one, crates-then-units in a `Consist`'s own order and capped at three so it stays a drawing rather than a readout. Two requests do not get the same docket, and what is lying on the desk is already a picture of the board it opens onto.
  - **The belt is drawn as `ConveyorBelt` draws one** — a closed stadium wrapped around a barrel at each end, the **deck as its top edge**, paper-filled because the loop's interior is frame rather than background. No idlers and no rotation arrow: at this size they are a smudge, and the two barrel faces are the smallest detail that still says *conveyor* rather than *line*.
  - **The rest of it is the opening board and nothing else**: an **empty station** beside the cargo, dashed the way `Dropzone` is, and the sheet's **key mark** only when there is an unknown for a `VariableLegend` to be about. **Deliberately no machine** — the player has not placed one, and a docket showing one would be a picture of an answer. The station is dropped rather than squeezed if a three-box row leaves no room for it inside the run, because a dashed outline hanging off the end would say there is a station there and there would not be.
  - **The carriers are told apart by the same two marks the press's readout uses** — a crate gets its single diagonal brace, a unit its hatched face, both through `UnitTile.hatchSquare` and neither through `paintBox`. `Crate`'s rails and `UnitTile`'s band would be three concentric squares inside fourteen pixels; what is kept is the mark that survives, which is the same judgement made in `MultiplicationWindow.paintMark` at the same sort of size.
  - **`cargo` comes in through `_createVisual`, not the constructor body.** `Tile` paints its visual *from its own constructor*, before any field of a subclass could be assigned, so `this._cargo = cargo` in the constructor would run too late and the first paint would draw an empty belt. Same trap `MachineTile` takes `legs` through, and the reason `Tile` hands its whole option bag down rather than just the colour. It survives `setColor`, so a verdict wash repaints the drawing with the cargo still on it.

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
- **The note is handed over but cannot be handled.** It arrives as a physical thing crossing the counter and then becomes furniture: `eventMode: 'none'`, resting on the docket's corner, ignored by every gesture. That is the right call today — the docket is the one thing to pick up, and a second draggable sheet on the desk would be an invitation to drag the wrong one at the customer — but it does leave the room making a promise with the animation it does not keep afterwards. If the note is ever meant to be *held* (pinned somewhere by the player, turned over, put aside), that is a real gesture and it is not in here.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else — the customer waits indefinitely and a fresh docket appears. Whatever pressure the loop eventually carries (a queue, a clock, a consequence) is an open design question, and the reference game's answer to it is not automatically this game's.
