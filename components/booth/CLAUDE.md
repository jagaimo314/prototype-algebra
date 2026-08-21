# CLAUDE.md — `components/booth/`

**The room the drawing is looked at from.** A service window at night, somebody on
the other side of the glass handing you something and an order for what to make of
it, a desk, and the press standing on it that the board lives inside.

**The loop this folder carries is physical now.** It used to be two gestures — tap
the docket, hand it back. It is five: the goods and the work order come across the
sill, the goods go into the press's hopper, the case swings up and the drawing
comes out of it, the case comes down and the plunger prints, and what the press
made is handed back. Every one of them is a thing done to an object rather than a
state change announced, and `Printer` is the object all but one of them is done to.

Read `../../CLAUDE.md` first. In particular: the room is drawn from `ROOM` in
`theme.js`, a third colour group spread into **both** palettes with identical
values — the sheet changes stock when the palette switches, the room the sheet is
lying in does not.

## The register is the point

Everything else in `components/` is **patent-style line art on paper**: outlines,
hatching, no fills. This folder is **flat blocked colour** and deliberately not
paper and ink. That contrast is doing work rather than decorating: it is what makes
the schematic read as *a drawing you pick up* rather than as another screen.

**Where the contrast falls has moved, and moving it is the point.** The line art
used to be an object lying on the desk — the `Docket`, the only paper-and-ink thing
in a blocked-colour room, and visibly the thing to touch for exactly that reason.
It is now **inside the press's lid**: the chassis is taupe like the desk and the
wall, and the platen is paper. So the register still says *this is the drawing* —
it just says it when the case comes open rather than from across the room. Two
things still cross the line deliberately: the `RequestNote`, which is paper because
it is paper, and the `Parcel`, which holds real carriers because the goods are made
of the same boxes the belt runs on.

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
| `DeliveryHint` | the tutorial arrow — used twice now, parcel → hopper and parcel → customer |
| `Desk` | the surface the press stands on, and the front face under it |
| `Parcel` | **the goods** — a tray of carriers, in through the window and out of the slot |
| `Printer` | **the press** — the clamshell machine the drawing lives inside |
| `Docket` | **retired** — the miniature sheet that used to lie on the desk |
| `Monitor` | **retired** — the terminal the request used to be displayed on |

- **`CounterScene`** (`../../scenes/CounterScene.js`) — composition, not drawing.
  It owns the parcel's whole life (destroyed and remade for every leg of the loop),
  the feed, and the delivery test, because it owns the customer and the machine. It
  does **not** own whether a delivery was right, and it does not work out what the
  press prints — it is *handed* that. Everything about the loop — the transition,
  the grading, the request list — is the root file's.
- **`Tile`** (`../Tile.js`) — `Parcel` extends it, and so did `Docket`. The drag base
  sits outside every folder because three of them extend it.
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
  - **It is full size here** — `CounterScene.NOTE_SCALE` is 1, so this is the same 200 × 150 the schematic pins in its own corner. Not two sizes, not one drawing at two distances: *the same sheet of paper*, which is the strongest form of the claim the single class exists to make. It was halved for a while and the reason it went back is that the reason it was halved stopped being true — at full size it did read as the subject of a desk whose only other object was a 240-wide docket, and the desk now carries a 400-wide press standing in the middle of it. The note never needed to be smaller; it needed to stop competing with something that no longer exists. `NOTE_ARRIVAL.scale` is still a fraction *of* the constant, which is why the constant stays.
  - **A full-size note is what sizes this desk.** Turned two degrees off true it occupies about 205 × 157, and at `DESK_NOTE.rest` both of its coordinates are pinned: `y` is as low as it can sit before its shadow reaches the desk's near edge at 760 (fifteen clear), and `x` is as far right as it can sit without leaving the board — and it has to be that far right to clear `PARCEL_OUT` at 1016. The far right of this desk is now exactly a note wide.
  - **The heading is the board's one printing exception to "almost no words".** `WORK ORDER:` says what the piece of paper *is*, the way a real docket carries its own name — printing on the prop, not the game explaining itself. The request under it is still said entirely in carriers. See the root [`CLAUDE.md`](../../CLAUDE.md)'s design direction for the test that admits it.
  - **It is handed over, not faded up.** `_handOverNote` starts it on the customer's centreline at the window's sill (`DESK_NOTE.from`), small and turned further off true than it will land, and travels it down onto the desk (`DESK_NOTE.rest`) over `NOTE_MS` with `EASE.out` — position, alpha, rotation and scale together. It is drawn after the `Desk`, so on the way it passes *in front of* the wall, which is what a thing crossing a counter does.
  - **It comes across with the goods, in parallel, and the two part at the sill.** That pairing is the point: two things cross at one moment — what to work on, and what is wanted of it — and they go opposite ways, the goods sliding **left** to the machine's feed side and the paperwork settling to the right. Neither waits on the other. The note used to arrive alongside a blank docket instead, which was the same moment stated with only one object in it.
  - **It rests at the far right of the desk now**, clear of the parcel rather than tucked over its corner. The tuck was worth having when the thing beneath it was a *drawing of the sheet* — it echoed the note's place in the sheet's own corner across the lift — and there is nothing left on this desk for it to echo against: the drawing is inside the machine. It stays `eventMode: 'none'`, so a tray dragged across it keeps its whole reach and the request stays a statement rather than something the player can pick up and lose.
  - **A refusal keeps it and an acceptance takes it.** `refuse()` leaves the note alone — same request, and handing it over twice would say the customer had changed their mind. `accept()` fades it out with the tray as the customer leaves.
- **`RequestBubble`** — the request in carriers, built from `UnitTile`, `NegativeUnitTile` and `Crate` rather than from marks invented for it. A request stated in the parts the run is made of asserts the collection model before the player builds anything, and it needs no key of its own — though nothing on the board says what a carrier is worth either, now that no page draws a `Legend`. Nothing in this folder imports it any more; `RequestNote` composes it, `bubble: false`.
  - **It is not a bubble any more and the name is now the stale part.** It used to float over the opening with a tail pointing back at the customer. The tail went when the request became a terminal record, and it has not come back now the request is a note — because a note is a *thing on the desk*, not the person talking, and the paper `RequestNote` draws is already the body a bare row would otherwise be missing. `bubble: true` and `_drawBubble` are kept and unused by every caller.
  - **Both its counts are signed now.** A negative `units` is that many `NegativeUnitTile`s and a negative `crates` is that many `Crate`s drawn `negative` — red, brace leaning the other way. So a customer can hand over, or ask for, something *owed*, which the old loops silently drew as nothing.
  - **It lives at the top of `components/` and not here any more.** It reached into `../units/` for its carriers and knew nothing else about the room — no `Desk`, no `Customer` — so it was never really booth-specific; it was only built here first. `RequestNote` has since made the same journey, out of `schematics/`, for the same reason and in the same direction.
- **`Desk`** — a surface running away from the wall, and a front face falling off the bottom of the board. **The surface is nearly all of it, and it did not used to be.** It was a 26px lit lip with 304px of front face under it, which put the docket — at 571–699 on a board where the desk starts at 470 — seventy-five pixels *below* the edge line and lying on the part that is supposed to be vertical. It read as a wall because it mostly was one. The proportions are swapped: `DESK.surfaceDepth` is 290, so the surface runs 470–760 and the front face is the last 40px, and **`surfaceDepth` has to keep clearing whatever lies on the desk** — the *request note* is still the binding constraint and is now a much tighter one — full size and turned two degrees off true it reaches 584–741, with its shadow at 745, leaving **fifteen**. The press stands 528–700 (708 with its contact shadow) and both parcel rests sit at 556–640, both comfortable. (The 571–699 figures above are the docket's old place, kept because they are what the 26px lip got wrong.)
  - **The press is the one thing on this desk that is not lying on it.** It has feet and a contact shadow, and `Desk` is unchanged — depth is still stated with an edge and never with shading, so the machine's shadow is the only soft mark in the room and it is a mark rather than a wash.
  - **Depth is stated with an edge, not with shading.** A gradient down the surface and a soft contact band at the wall were both tried and both pulled: in a room with no other modelling anywhere they read as a lighting effect laid over the drawing rather than as a surface. **The desk stays flat with the rest of the room.** What does the job is the **back edge** — a hard, opaque, 3px line in `roomDeep` where the wall meets the surface, stroked on the origin so half of it falls on the wall's side, because a joint belongs to both planes. It is the only mark saying those two near-valued planes are two planes at all, so it is the one edge in here that has to be *seen* rather than felt. The near edge, where the surface turns down into the front face, stays quiet at 1.5px and 0.45 alpha — it separates two values that are already far apart.
- **`Printer`** — **the press**, and the object this whole folder now turns on. A clamshell machine 400 × 172 standing on the desk, hinged at its own back edge, with a hopper cut in the deck, a plunger and a delivery slot on the front face, and **the schematic drawing inside its lid**. It replaced the `Docket`, and the argument for the swap is worth keeping: a docket was a *drawing of the board* lying on a desk, and it worked, but it made the schematic a piece of paper the player looks at and nothing in the room ever did anything with what the drawing said. A press makes the drawing **the inside of a machine** — what you build on the sheet is its plans, what the customer handed over is what those plans act on, and the output is a physical thing that comes out of a slot. The loop closes in the room instead of in the grading.
  - **The register still does the work, and it moved rather than went.** The chassis is blocked colour like the desk and the wall; the platen is paper and ink. So the line art is no longer an object lying in the room — it is what you find when you **open** something, which is a better thing for a lid to do than a tap on a card.
  - **It is gray where the room is taupe**, and that is the second register split. `theme.js`'s `PRESS` group is a cool gray shell in two steps with hard dark recesses and a dark plinth, borrowed from a large-format office printer. Painted in the room's own browns the machine read as *furniture* — a thing the desk is made of rather than a thing set down on it — and it is the one object in here the player operates. Two orderings hold: the shell stays lighter than the desk (it is the object, the desk is the ground), and the **platen stays lighter than the shell**, because what is inside the case is paper.
  - **It stands in the middle of the board and the desk reads left to right through it.** Goods in on the left, machine, print out on the right — which is the same sentence the belt inside the case is. `PRINTER.x` is derived from `BOARD.width` rather than typed, so the centring is a fact rather than a coincidence.
  - **Two notches, one drawing, mirrored.** A recess running in from the *end* of the chassis, dark inside, with a lit lip along its floor and its inner wall. Flush with the outside edge is what makes it a notch rather than a slot: it breaks the silhouette, which a rectangle in the middle of a face never does. Square corners for the same reason — `roundRect` rounds all four, and the two meeting the outside edge must not be. `notchCentre(left)` is the one place either mouth comes from, so `hopperMouth`, `slotMouth`, `accepts` and the drawing cannot drift apart.
  - **`accepts` is measured off the notch, not the chassis.** Reaching the machine's full width and adding forgiveness on top leaves the accept box ending within a nudge of where the tray is lying; a parcel swallowed because the player shifted it sixty pixels is worse than one that has to be aimed. Notch plus `HOPPER_REACH` on both axes still takes the whole left half of the machine, and stops a hundred short of `PARCEL`.
  - **The platen is the board's own rectangle, and that is not a taste.** `booth.js` lifts the drawing by scaling the whole board to `Printer.PLATEN_WIDTH / BOARD.width`, so the thing coming out of the case is 1280 × 800 at that scale. Unless the platen is that shape exactly, what comes out is a different rectangle from what was lying in there — the one claim the transition rests on. `Printer.ASPECT` must equal `BOARD.width / BOARD.height`; the class carries the ratio rather than importing `BOARD` (no component reads `layout.js`), and `booth.js` throws if the two disagree. This is the `Docket.ASPECT` contract, inherited whole.
  - **The lid is drawn, not transformed, and one number does it.** Pixi has no third axis, so `_drawLid(angle)` recomputes the plate every frame from where its front edge lands: `_frontEdge` is `DECK_FORESHORTEN · L · cos θ − L · sin θ`. Shut, the plate lies in the deck's plane and reads only `DECK_FORESHORTEN` of its true length, extending *forward*; upright it faces us square and reads its whole length, extending *up*. It sweeps through edge-on in between, which is where the sign flips — and that is exactly what a lid does. The two faces take **different values** (`pressLight` shut, `pressFrame` open), because a case that kept one colour through the swing reads as a flap. The open face being `pressFrame` is where the lift's continuity lives: it is the same key `CaseInterior` draws the board's own 15px bezel in, so what frames the platen in the room is what frames the paper on the board — bezel to bezel, rather than the ground-to-ground pairing it started as.
  - **The bezel foreshortens with the plate**, so the frame stays an even margin at every angle instead of the drawing crawling out of it as the case comes up. The platen is a `Container` scaled in y only; its ink is authored once at full size.
  - **`platenCentre()` reads the platen as it is standing**, not recomputed from the angle. `OPEN_ANGLE` is a couple of degrees *past* upright — a lid resting on its hinge stop, not a screen bolted to the back — which foreshortens the drawing very slightly taller than authored, and a second derivation of that would be a second opinion about where the lift starts.
  - **The swing is animated through a setter.** `tween` writes numeric properties on whatever it is handed, so `_swingTo` hands it a small object whose `angle` setter redraws. That is how a drawing that is *recomputed* rather than transformed gets animated by the one tween this codebase has.
  - **What is drawn on the platen is the opening board**, and it is the retired docket's `_paintRun` at twice the authored size (a 128 × 80 box rather than 64 × 40, so the ink weights stay right at 368px wide). Belt as `ConveyorBelt` draws one — closed stadium, barrel at each end, deck as its top edge, paper-filled because the loop's interior is frame; the request's own `in` standing in the first cell, crates then units, capped at three; an **empty station** beside it, dashed the way `Dropzone` is, dropped rather than squeezed if the row leaves no room. **Deliberately no machine**: the player has not placed one, and a case showing one would be a picture of an answer.
  - **Five states, and the order is the loop.** `EMPTY` → `LOADED` (something in the hopper; the case can be opened) → `OPEN` → `ARMED` (shut on plans worth running; the plunger lights) → `PRINTED`. `_syncControls` is the single place that decides what is live, built on the same three things `DebugButton.enabled` manages — hit-testing, cursor, and a wash — so no transition has to remember to dim anything.
  - **Two lamps say which of those it is in, and the pair is a state machine you can read at a glance.** Left lights when there is something in the hopper, right when there are plans worth running. One light means *I have your goods*; two mean *and I can make something of them*; none means the press is waiting. **The order is the meaning, which is why they share one colour** — a second hue would be a key nobody was handed, and this board carries no legend. The **load lamp is the one that was missing**, and the gap it closes is real: a press with a full hopper looked exactly like one with an empty hopper, so the only evidence the feed had worked was that the tray was no longer on the desk, which is an absence and the weakest signal a room can give. It reads `state !== EMPTY` rather than `state === LOADED`: the goods stay in the machine through the case being opened, through the print and through a refusal, and a lamp tied to the state that happens to share the name would blink off the moment the lid came up. During `print()` only the **right** lamp beats — what is flickering is the machine *working*, and the goods do not stop being inside it for half a beat at a time.
  - **`arm()` only latches.** It is called on the way back from the drawing, while the case is still *open* — lighting the plunger then would put a live control under a drawing — and `closeCase()` reads the latch and lands the state. What it is called *with* is `schematic.chainReady`, the same `requiresFilledStations` rule the lever obeys, so a press that would print an untouched board is refused by the rule that already exists rather than by a second copy of it. `reload()` is the refusal path: the print is undone, the feed is not.
  - **The plunger does not run the chain — it asks what the chain comes to.** `CounterScene` emits `printing` before the machine starts working and `booth.js` answers it with `schematic.evaluate()`, which is the drive with the animation taken out. That is the whole reason the schematic no longer *has* to be run: see [`../../scenes/CLAUDE.md`](../../scenes/CLAUDE.md).
  - **No words on it, and the plunger is why that was affordable.** `DriveLever`'s `RUN` is a standing debt (see the root design direction). A thing that is round, proud, sunk in a collar and lights up when it can be used does not need to be told what it is. The lid says the same thing the same way: a **grab lip** along its front edge while it is shut, and nothing while it is open.
- **`Parcel`** — **the goods**: a shallow open tray, 116 × 80, with real `Crate` / `UnitTile` / `NegativeUnitTile` drawings standing in it. A `Tile`, and the only draggable thing in the room.
  - **It is the one object here that is a *thing* rather than a statement.** The note says what is wanted; the parcel *is* what was given, and later what was made. That distinction is the whole reason the request now arrives as two items: a work order is paper and a unit is cargo, and feeding the paper into the press would be printing the question.
  - **A tray and not a sealed carton**, because a closed box would have to carry a printed count and that is the one thing this board never does. Open, the goods are simply visible — and they are the *same* carriers the belt runs on, so what crosses the sill is literally what will be standing in the first cell.
  - **The cargo is a layer, not paint.** `Tile.setColor` clears and repaints `_visual` for the verdict wash, so the carriers live beside it: the crate the player made does not turn red, the tray it was refused in does.
  - **Contents shrink to fit and never grow** — the same rule `RequestNote` follows. Courses of three, then the whole block scales down, which is what keeps a ten-unit answer inside the same tray a one-unit gift arrived in. `contents` comes in through `_createVisual` for the reason `Docket`'s `cargo` did: `Tile` paints from its own constructor, before any subclass field exists.
  - **`sink` and `eject` are the same move twice.** Scale is the whole of the perspective — a tray going into a slot gets smaller because it is going *away*, which is the trick the lift plays with the drawing.
- **`Docket`** — **retired, and kept in the tree** for the reason `Monitor` is: it is a finished drawing with a worked-out argument attached, and the argument is the expensive half. It was a `Tile` at 240 × 150 drawn as a miniature of the schematic sheet, tapped to lift the drawing and dragged to the customer to deliver. Two of its claims are still live and both moved into `Printer` rather than dying with it — **the small thing and the big thing have to be the same thing** (`ASPECT`), and **the miniature board** (`_paintRun`, now `_paintPlaten`). The third, `TAP_SLOP` and the tap-versus-drag split in `_onDragEnd`, has **no live equivalent**: the press is opened by a tap on a thing nobody drags, and the parcel is dragged by a thing nobody taps, so the one object that ever had to be both is gone. If a tappable sheet of paper comes back, it comes back from here.

### Three gestures the room has to teach

**`showTutorial` on a request turns all three on, and only the first request has it.** Everything else on this board is meant to be learned by experimenting; these are the exceptions because none of them leaves a mark on the drawing to experiment *with*. The rule that new affordances should be shapes and states rather than captions is intact — all three are shapes.

**They are staged, not shown at once**, and the staging is the teaching. Three arrows on a desk at the same moment is a diagram; one arrow at the moment it applies is an instruction.

- **The feed** (`loadHint`, a `DeliveryHint` from the goods across to the left-hand notch) — shown as soon as the customer has slid the goods over. It is first because a press with an empty hopper looks exactly like a press with a full one, and the case does not open until something is in it. It runs level and short, because the gesture is: the tray is set down beside the opening it belongs in.
- **The case** (`Printer.pulse()` / `stopPulse()`) — a rounded ring standing 12px off **the lid**, swelling and fading on a loop. Started by `_feed` **after** the tray has gone in, never before: a ring around an empty machine would be asking for a thing that does nothing. It lives on the `Printer` for the reason `VariableLegend`'s ring lives on the legend — it is a ring around *this* thing and it travels with it — and it is stopped on `caseopened`, because a hint outliving the action it asked for is asking again.
  - **It rings the lid because the lid is what answers a touch.** It used to surround the whole chassis, which said *this thing is what to press* about an object three-quarters of which does nothing when pressed — the pulse and the hit area disagreed, and the pulse was the one making the promise. Both are now drawn off `Printer.GRIP_HEIGHT`, one number, so the ring **is** the target and the two cannot come apart again.
- **The delivery** (`deliveryHint`) — shown when the printed tray clears the slot, which is the one moment the player has just watched something happen and is looking at the same desk they were looking at before. Nothing about a tray says it now has somewhere to go.
- **Both hints are the same class**, and `DeliveryHint` never cared what was at either end of it — it is an arrow that drifts along its own vector and fades, drawn along that vector rather than along +X and rotated so the head sits square without a rotation to undo. **Drift and not a pulse in place**: the gesture is a *drag*, so the hint has to have a direction in it, and a shape growing where it stood would only repeat what the case's ring says.
- **They are drawn over the press and under the parcels.** Over, because the feed arrow's head lands on the hopper and an arrow pointing at a machine from behind it is pointing at nothing; under, because a tray in flight should pass over the arrow that asked for the drag.
- **The room decides all three now, and it could not before.** The old delivery arrow had to be triggered by `booth.js`, because the trigger was *coming back from the drawing* and neither scene can see that. The trigger is now *the press finished printing*, which happens inside `CounterScene` — so the seam moved back where it belongs, and `booth.js` no longer holds a `deliveryHinted` latch at all.
- Every loop checks `destroyed` on each beat, and the ring is stopped **before** anything is destroyed — a loop breaks at its next beat, but a tween already in flight would go on writing to a destroyed `Graphics` for the rest of that beat.

### The case is the hinge

- **Opening it and printing with it are the two ends of the same object.** Everything the room does between the customer arriving and the customer leaving is done to the press: fed, opened, shut, run, emptied. The drawing is what is *inside* it, which is why the transition is a lid coming up and not a view changing.
- **The lid comes up before the drawing comes out, and shuts after it goes back in.** `booth.js` awaits `openCase()` and then grows the board out of `platenCentre()`; on the way back it shrinks into the same rectangle and then awaits `closeCase()`. They are two moves and not one — a board growing out of a shut lid is a board coming out of nowhere — and the state the machine ends the transition in *is* the next instruction: a press has to be closed to print.
- **The platen has to look like what it becomes**, or the lift reads as substitution rather than approach. That is the `Docket` argument, unchanged; only what it is a property of has moved.

## Known rough edges

Deliberate prototype-stage gaps in the room and the loop, listed so they are not mistaken for bugs
to fix incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md).
- **The tutorial teaches three gestures and nothing else.** Feed it, open it, take it to them. Nothing in the room says what the drawing is for, that a machine is dragged into a cell, or that the lever runs it — those are all learned on the other side of the lift, where there is no equivalent of `showTutorial` at all and `SchematicScene` has no hint of any kind. The press made this gap *wider*, not narrower: there are more room gestures now and the same zero drawing gestures.
- **The plunger is a control the room cannot explain.** It lights when there are plans worth running and is dim before, which is honest, but nothing says *pressing this makes the thing*. The ring and the two arrows all cover drags; the one gesture that is a **press** has no tutorial affordance at all. The two panel lamps carry that whole job on the assumption that a lit round button beside a lit lamp is self-evident.
- **The press prints a wrong answer as willingly as a right one, and that is deliberate — but it is also unmarked.** `booth.js` hands the room `schematic.contents` whatever they are, so the tray that comes out is a faithful picture of what the chain made. Nothing in the room distinguishes "the machine worked" from "the machine worked and you built it wrong", and the only place that ever says so is the customer.
- **The run itself still has no verdict.** Reaching the exit cell does nothing; grading happens only when the tray is handed over, and only on the booth page. `game.html` runs the belt and stops.
- **The note is handed over but cannot be handled.** It arrives as a physical thing crossing the counter and then becomes furniture: `eventMode: 'none'`, lying at the right of the desk, ignored by every gesture. That is still the right call — the parcel is the thing to pick up, and a second draggable sheet would be an invitation to drag the wrong one at the customer — but the room makes a promise with the animation it does not keep afterwards. **The parcel is what closed half of this gap**: the thing that arrives *and* can be handled now exists, and it is the goods.
- **The goods are only ever handled once.** A parcel that has gone into the hopper cannot be taken back out, and there is no gesture for changing your mind about the feed. Nothing needs one today — the feed has one legal destination and the machine keeps the goods through a refusal — but "put it in, and that is that" is a rule the room never advertises.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else — the customer waits indefinitely and the press simply goes back to loaded. Whatever pressure the loop eventually carries (a queue, a clock, a consequence) is an open design question, and the reference game's answer to it is not automatically this game's.
