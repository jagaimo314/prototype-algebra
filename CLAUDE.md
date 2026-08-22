# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — production build
- `npm run preview` — preview the production build

There is no test suite, linter, or type checker configured in this project. `vite.config.js` names three entry points — `index.html`, `booth.html` and `game.html` — so `npm run build` bundles all three, and **a build is the only check this repo has**: it resolves every import those three pull in, which is both scenes and every component. The thirteen `test/` harnesses are deliberately left out of it (dev-server only, per `test/CLAUDE.md`), so a harness that no longer imports cleanly will not fail the build. `.claude/launch.json` has `autoPort` enabled, so the dev server may land on a port other than 5173.

## Entry points

Fifteen separate pages, each with its own script, sharing the same component modules. **The harnesses live in `test/` and the game's own front doors sit at the root** — that split is the whole reason the folder exists, and the thirteen harnesses are documented in [`test/CLAUDE.md`](test/CLAUDE.md) rather than here.

| Page | Script | Purpose |
| --- | --- | --- |
| `index.html` | `main.js` | **The front door.** A splash image with a `START` button, which opens a popup over a darkened scrim — a small paper-stock panel holding one button per `requests.js` request set, each going to `booth.html?set=<key>` opened on that lesson's first request. A placeholder for a start screen rather than a finished one — this page used to be an older single-station board, and that board is gone. |
| **the thirteen `test/` harnesses** | *see [`test/CLAUDE.md`](test/CLAUDE.md)* | **One page, one thing on it, no board around it** — the cheapest way to see a new component. Each is still the only place to look at its subject without a run, a request and a wall around it. Listed and argued in [`test/CLAUDE.md`](test/CLAUDE.md). |
| `game.html` | `game.js` | **The board, on its own.** A run of conveyor segments broken at each station, a consist standing in the first cell, open cells a machine can be dropped straight into, and a drive lever that runs it in precedence order. Nobody is asking for anything: no request, no goal, no verdict. |
| `booth.html` | `booth.js` | **The game.** A customer at a service window hands you something and an order for what to make of it; the press on the desk is the machine you configure, and the board you configure it on is inside its case. |

`game.js` and `booth.js` mount the *same* `SchematicScene` — the board is one implementation with two front doors. `game.html` is the place to iterate on the belt without a room around it, which is why it stays.

**There is one board now.** `main.js` used to carry a second, older one — a single station, one operation, levels from `puzzles.js`, a verdict washed over the output row — and it was retired rather than maintained, because two boards meant two answers to every question about how the game works and the older one was the one behind `index.html`. A harness is the cheapest way to see a new component: one page, one thing on it, no board around it.

## Design direction

The board is the **inside of the press's case**, with a **drawing sheet** lying in it. The drawing is patent-style line art: outlines, hatching, no fills and no colour beyond the palette. Machines sit on cards beside the sheet; the player drags one onto it. Three rules the current design follows deliberately:

**It used to be a drafting table, and the surface changed when the fiction did.** While the board was a drawing you picked up off a desk, a full-bleed wood grain was the right ground for it (`DraftingTable`, now retired, and `theme.table` with it). The board is now the plans inside a machine, and a sheet of paper lying on a plank of oak inside a printer is a picture of two unrelated things.

**What replaced it is a frame, not a fill.** `CaseInterior` lays a **20px bezel** around the paper and fills what is left with four large plates: a top rail, two side plates running the board's full height, and a **perforated vent** below, where the machine cards stand. The bezel is itself **four butted plates rather than a mitred ring** — top and bottom run its full width and left and right are let in between them, so the corners belong to the long plates — which is a claim about what the thing is made of: four parts bolted to a chassis, not one moulding cut and folded round. Everything is one value, told apart by seams; a seam is a dark line with a lit edge under it, never a gradient. That composition is what the wood was *really* doing: its grain was fine, but what carried the picture was broad lightness drifting across the board — contrast at a scale larger than a line. A flat fill gave that up; the frame gets it back with nothing that reads as lighting laid over the surface. The perforation is confined to the vent because that band is 200-odd pixels deep against margins of twenty, and it is the only stretch big enough for a fine texture to register. **`theme.pressFrame` is the value the press's own lid takes on its inside**, so what frames the platen in the room is what frames the paper on the board and the lift has no seam in it. Details and the bench that settled it: [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md) and `test/interior.html`.

**The paper leans gray now, not brown.** `sheet` and `stock` were a cream (`0xf4f1e8`, twelve points of red over blue, with an edge at twenty-three) — right for a drawing on a wooden table, wrong for one inside a cool gray machine, where it read as two pictures. Both were swung across to the press's hue at the **same luminance**, which is how this palette has retuned everything it has retuned: move one property deliberately and let the others follow.

**"The table" is still the word for the region off the paper**, and that is deliberate rather than stale: a machine card, the RETURN button and the request note all stand *there* rather than on the drawing, and the register they are in — tooling, not apparatus — is what that word names. Only the surface changed.

- **Almost no words — and the rule is now stated more precisely, because it had to be.** *The learning* is wordless. Nothing explains what a machine does, what order operations happen in, what a crate is worth, or why an answer was wrong; the game is meant to be learned by experimenting, so new affordances on the **drawing** are shapes and states, never captions. What the rule never actually claimed, and what the booth now takes it up on, is that the *game around* the learning has to be silent too.
  - **There are three standing exceptions, and they are different in kind.** `DriveLever`'s `RUN` is the **tooling** exception `DebugButton`'s own header sets out: a control that is not part of the drawing may carry a word, and that one is a debt (a lever said the same thing by its shape and needed no word at all). `RequestNote`'s `WORK ORDER:` is the **printing** exception: a form's heading says what the piece of paper *is*, the way a real work order carries its own name, so it belongs to the prop rather than to the game explaining itself. The request underneath it is still said entirely in carriers. `DialogBubble` is the **speech** exception: a person at the window with something to say, driven by a script the request names (`scripts.js`). It is the newest and the largest, and it is confined to the room — nothing on the sheet says anything.
  - **The test any new words have to pass** is which of those three they are — a label on a control, printing on a thing, or somebody *saying* it — and never the fourth option, which is the board telling the player what to do or what something means. That fourth one is the crutch this rule exists to refuse, and it is why the speech exception is not a loophole: a line that would be equally at home in a caption box at the top of the screen fails the test whether or not a bubble is drawn round it. The practical check on a script is that the board stays playable with the sound off.
- **Fixed layout, scaled — never reflowed.** See below.
- **One palette, two sheets.** Every colour comes from `theme.js`. Nothing hardcodes a hex.

## Architecture

A PixiJS (v8) prototype. There is no framework or state-management abstraction beyond Vite — each entry script wires everything together directly on the Pixi stage.

### Where files live

Eleven places, and the split is by *what a module is*, not by what it's for. **Seven of them carry their own `CLAUDE.md`**, and that is where their detail lives — this file is the map.

- **`components/`** — every class that **draws** itself. After the six subfolders below, four files are left at the top: **`Tile`**, the drag base, which sits outside them all because `MachineTile`, `VariableTile` and `Parcel` alike extend it; **`DebugButton`**; **`RequestBubble`**, what a request looks like stated in carriers; and **`RequestNote`**, the square of paper it is stuck to. The last two are top-level for the same reason and it is the same reason twice: both the room and the drawing show them, and neither folder owns them. The room hands the player a note and the sheet pins the identical one in its corner, so filing it under either would be filing it by where it was first built.
- **`components/machine/`** — **the machine, and everything that is part of one**: the drawing, the tile, the operator plate, the three drawings of a held value, the signal that says whose turn it is, and the five machination windows. [Its own `CLAUDE.md`](components/machine/CLAUDE.md).
- **`components/schematics/`** — **the drawing itself, and everything the drawing is made of**: the ground and the paper (`CaseInterior`, `Sheet`, `Grid`, `SheetPin` — plus `DraftingTable`, the wood surface `CaseInterior` retired), the station outline and tray card (`Dropzone`, `MachineCard`), the run (`ConveyorBelt`, `Consist`), the control (`DriveLever`), the record (`Ledger`), and the equals sign with the scale behind it (`Wall`, `Tally`, `Legend`, `VariableLegend`). The request pinned to the table's own corner is a `RequestNote`, which **used to be filed here** and is now at the top of `components/` — the room lays one on the desk too. [Its own `CLAUDE.md`](components/schematics/CLAUDE.md).
- **`components/units/`** — **the carriers: every box on the deck worth something.** `UnitTile`, `NegativeUnitTile`, `Crate`, `VariableTile`, `ValueTile`, and the part-box drawings (`PartBox`, `CutMarks`). [Its own `CLAUDE.md`](components/units/CLAUDE.md).
- **`components/parenthesis/`** — **the bracket, and everything it is made of**: `ParenthesisCard` (half a torn card), `ParenthesisPylon` (the tower, in three states), `ParenthesisLink` (what joins a pair) and `ParenthesisSpan` (the pair as one thing). Drawn on the sheet in the sheet's own ink, out of numbers derived from a belt and a machine, and still **not** a schematic element — see the fourth line below. [Its own `CLAUDE.md`](components/parenthesis/CLAUDE.md).
- **`components/graphing/`** — **the cartesian plane, and what gets drawn on one**: `CoordinatePlane` (ruled paper about an origin, and the mapping from x and y to pixels), `Axis` (one numbered line, twice), `Plot` (a function, drawn over time) and `PlotPoint` (one marked coordinate, open until a line meets it). The one `components/` folder that imports no sibling at all — a plane is drawn out of `theme.js`, `animate.js` and arithmetic, and does not know the run exists. [Its own `CLAUDE.md`](components/graphing/CLAUDE.md).
- **`components/booth/`** — **the room the drawing is looked at from, and the machine it is looked at *inside***: `Background`, `Booth`, `Customer`, `DeliveryHint`, `DialogBubble` (what the customer says), `Desk`, `Parcel` (the goods) and `Printer` (the press) — plus `Docket` and `Monitor`, both **retired** and kept for the argument and the measurements attached to them. The one folder that is not line art — it is flat blocked colour and painted artwork, and that contrast is what makes the schematic read as a drawing rather than another screen. **Where the contrast falls has moved**: the line art used to be an object lying on the desk and is now what you find when you open the press's case. [Its own `CLAUDE.md`](components/booth/CLAUDE.md).

- **`scenes/`** — a class that **composes** components into a playable view: `SchematicScene`, `CounterScene`. These are Containers too, so the "does it draw itself" test alone doesn't separate them — what does is that a scene is a **composition root**, the job an entry script used to do at module scope. [Its own `CLAUDE.md`](scenes/CLAUDE.md), and it is where the board's whole behaviour lives.
- **`utils/`** — the modules that are a function rather than a class: `animate.js`, `applyMachine.js`, `artwork.js`, `convertVariable.js`, `machineAdjacency.js`, `precedence.js`, `puzzle.js`, `request.js`, `resolution.js`. [Its own `CLAUDE.md`](utils/CLAUDE.md).
- **`test/`** — the harness pages and their scripts, together. A harness is an entry point like any other and Vite serves it the same way; it lives here only so the root stays the game's own front doors. [Its own `CLAUDE.md`](test/CLAUDE.md).
- **the root** — the entry scripts (`main.js`, `game.js`, `booth.js`) beside their HTML, plus the plain-data modules they read: `theme.js`, `layout.js`, `puzzles.js`, `scripts.js`, and `requests.js` with the four JSON files it loads (`ArithmeticRequests.json`, `AlgebraicExpressions.json`, `AlgebraicEquations.json`, `Demo.json`). Those are neither drawings nor behaviour, which is why they stay out of the folders. **`scripts.js` is what the customer *says*** — a table of scripts keyed by name, each a map from a cue in the room's loop to one line, plus `scriptFor(request)`, the two-line resolver that reads a request's `script` field. It stays JS rather than moving to JSON the way the request sets did, because the whole file is an argued exception to the board's own design direction and the argument has to live next to the words; move the data out when there is enough of it that a lesson wants authoring separately.

**Five lines separate the six `components/` folders, and each is worth stating because each has one case that tests it:**

- **A schematic element is drawn *on* the sheet; a carrier is drawn *standing on* one.** `Crate` tests it — only ever seen on a belt, so it reads as part of the run — but `UnitTile.SIZE === Crate.HEIGHT` is an invariant the `Tally` asserts, and filing apart a pair the drawing insists are one thing would be worse than an import. It is a carrier.
- **A machine part is what the machine *is*; a carrier is what it acts on.** `Operand` and `HopperLoad` test it — they draw boxes, and the boxes look like carriers — but they are what the machine is holding, so they are the machine's. `HopperLoad` reaches into `units/` for `NegativeUnitTile.paintBox`, which is exactly why that painter is static.
- **The booth is told apart by its register, not its subject.** `Printer` tests it — its platen is a *miniature of the schematic sheet* drawn in the sheet's own ink, and `Parcel` holds real carriers off `units/`, so by subject both belong elsewhere. They are in `booth/` because they stand on the desk and are only ever handled there; that the case looks like what it opens is the whole mechanism of the lift, not a filing problem. (`Docket` used to test this line the same way and lost the same argument.)
- **A parenthesis is notation; everything else on the sheet is apparatus.** The whole `parenthesis/` folder tests it — it is line art on the paper, in the sheet's own ink, sized off `ConveyorBelt` and `MachineTile`, and by every one of those measures it is a schematic element. It is filed apart because a belt *carries*, a machine *operates*, a lever *drives* and a wall *weighs*, while a bracket says something **about** the expression the rest of them make. The second half of the argument is that its four parts only mean anything together and in one order — card, tower, link, span — which is a folder's worth of coupling and was three buried paragraphs before it got one.
- **A graph is a picture of the relationship; everything else on the sheet is a picture of the machinery.** `graphing/` tests the same line the bracket does and lands on the other side of it. It is not apparatus: nothing in it does anything to a value, there is no cargo and no turn. It is not notation either, though it is closer — a bracket changes what the run *means*, and a graph changes nothing. It is **a second way of saying what the run already says**: the relationship the belt computes one input at a time, stated for every input at once. The practical test is whether a thing needs to know what a `Consist` is; nothing in that folder does, which is why it is the only `components/` subfolder that imports no sibling at all.

**Every subfolder reaches back out with `../` for a sibling component and `../../` for `theme.js` or a util** — the same shape `test/` pays, and the whole cost of the split. A harness also has to be opened through the dev server rather than off disk, because a `file://` page can't resolve `pixi.js`.

A new module goes wherever that test puts it: if it draws, it's a component; if it composes a view, it's a scene; if it exports functions, it's a util. Then one more question — is it part of a **machine**, part of the **schematic**, a **carrier**, **notation** about the run, a **picture of the relationship** the run makes, or part of the **room**? Each has a folder, and its paragraph goes in that folder's own file rather than this one. Only something that is none of the six — the drag base everything extends, a dev control — stays at the top.

**A scene is handed what it needs and emits what happened.** `SchematicScene` takes the stage (because `Tile` follows drags with a stage-level listener) and a request; it emits `runcomplete` and `schematicclosed`. It does not know who asked or whether the answer was right. `CounterScene` owns the customer, the press and the goods, and emits `caseopened` / `parceldelivered`; it does not know any arithmetic — **it is *handed* what the press prints** (`counter.result`) rather than working it out. `booth.js` is the only file that knows both — it owns the stage, the transition and the grading, and nothing else.

### Naming: a machine is not a factory

Moved, with the rest of the machine, to [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md). The short version: **one unit that performs one operation is a `Machine`**, a *factory* is what you get by composing several, and nothing in the codebase is named `Factory` yet because nothing composes.

### Theming

`theme.js` exports two palettes of identical shape — `SCHEMATIC` (ink on off-white paper, the default) and `BLUEPRINT` (pale lines on navy) — plus `theme`, the active one. **Every drawing module imports `theme` and reads colours from it.** Switching the whole board to blueprint stock is a one-line change at the bottom of `theme.js`; adding a hardcoded colour anywhere else breaks that.

Note that palettes are read at module load, so `UnitTile.DEFAULT_COLOR` and friends are resolved once at import time. Swapping palettes at runtime is not supported and would need those statics to become getters.

**`negative` is a carrier colour, not a verdict.** A carrier worth minus one is drawn in red, and that red is its own key in both palettes rather than a reuse of `incorrect` — a board full of negative units is not a board full of wrong answers, and the verdict wash has to keep meaning only that. It is a drawing red on paper (`0xa8322a`, an ink a draftsman would have in the drawer beside the black one) and a pale one on navy (`0xf2938a`), because on blueprint stock the negative has to be *lighter* than the sheet to read at all, the way `line` is.

**The room is a third group, spread into both palettes with identical values.** `ROOM` (`room`, `roomShadow`, `roomLight`, `roomDeep`, `outside`, `glass`, `figure`, `figureEdge`) is the booth's flat blocked colour — deliberately not paper and ink. It is spread into `SCHEMATIC` and `BLUEPRINT` alike because the palettes have to share one shape, and the values are the same in both on purpose: the sheet changes stock when the palette switches, the room the sheet is lying in does not.

**The room's four surfaces are taupe, and the word is doing work.** They were a cool blue-grey slate, which was right while the opening was a hole onto one flat value of night — the interior carried the whole picture and carried it dark. `Background` put a lit beige office behind the glass, and a cold near-black wall around a warm lit opening reads as two unrelated pictures rather than as one room seen from another, so the wall took the brown out of what is through the window and came up with it. A plain brown then read as a *wooden* room rather than a lit one, so each value is now the literal midpoint between that brown and the neutral grey of the same weight — **half the saturation, luminance held exactly**, which is what taupe is. Retune them the same way if they move again: change the *lightness* deliberately and let saturation follow. **Two orderings have to survive any such move:** the interior stays clearly darker than what is through the glass, because the window is the bright thing in this room; and the paper stays brighter than the desk — the note lying on it, and the platen inside the press's case — because paper is what the player is here for.

**The press is a fourth group, and it is gray on purpose.** `PRESS` (`press`, `pressLight`, `pressEdge`, `pressInterior`, `pressDeep`, `pressShadow`, `pressLamp`) is the machine standing on the desk, spread into both palettes with identical values the way `ROOM` is.

**Four keys describe the inside of the case, and each names one part.** `pressInterior` is **the plates** — `CaseInterior` fills the board with it and seams it into a rail, two side plates and a vent. `pressFrame` is **the bezel** the drawing sits in, one step up because it is the face turned squarely to the light, and it is also the inner face of the press's lid. `pressVent` is **the perforated panel** below the drawing, one step down because it is recessed. `pressDeep` is a **recess in the shell** — a notch's wall, the control panel's inset — and has to stay near-black to read as a hole.

They were fewer, and each split had the same cause: **one key doing two jobs pins the loser to the winner's needs.** `pressInterior` and `pressDeep` were one, so the schematic's whole background was pinned to whatever value made a *notch* work and sat far too dark under paper. Then `pressInterior` alone had to be both the plates and the bezel, which is a frame that cannot be a step lighter than what it frames. **The lift's continuity moved with the split**: it used to be ground-to-ground and is now bezel-to-bezel, which is the more honest pairing — what frames the platen in the room is what frames the paper on the board. It is deliberately **cool gray against the room's warm taupe**, because an appliance is a *manufactured object set down in a room*, not a piece of one — painted in the room's own browns the press read as furniture, which is exactly what the thing the player operates must not be. The reference is a large-format office printer: a light shell in two steps (the deck catches the window the way the desk does, the front face sits a stop below), hard dark recesses where anything goes in or out, and a dark plinth along the bottom. **Two orderings have to survive a retune**, and they mirror the room's: the shell stays lighter than the desk it stands on, and the **platen stays lighter than the shell**, because what is inside the case is paper. `pressLamp` is deliberately not `correct` — the panel's lamps say what the machine is *doing*, not whether an answer was right, and the palette's green means only the second. There are two lamps and they share the one colour: what tells them apart is which lights first, not a hue nobody was given a key to.

**`figure` and `figureEdge` are unused now.** They were the drawn customer — a blocked silhouette with a rim of the window's light on it — and that figure is an image. The counter-intuitive part of them is worth keeping written down in case a drawn one ever comes back: **`figure` was lighter than `outside`**, because a silhouette at the same value as the night behind it, with the glass muting both, disappears. The booth's own light falls on whoever is at the glass; the night is not lit. `outside` is still read, by `Background`, as the backstop under its image.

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

- The table, the paper, the station outline and the card a machine is laid on are all in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md). What matters from here: the **`Sheet` owns its `Grid`** and exposes it as `.grid`, and a `Dropzone` is a child of the sheet so it travels with it.
- **`MachineFunction.INVERSE`** is what undoes what — `+ ↔ −`, `× ↔ ÷`, keeping the number. See [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md).
- **RETURN is open from the first frame, and it used to be gated on the drive.** While the lever was the only thing that could produce an answer, leaving without throwing it meant leaving with `contents` still equal to `request.in`, so RETURN staying dim was the honest statement that there was nothing to hand over yet — the same answer `requiresFilledStations` gives the lever. That stopped being true when `evaluate()` arrived: a board with a machine on it has an answer whether or not anybody watched it run, and a control that held the player until they had sat through an animation would be charging them for the demonstration. `load` still re-enables it explicitly, because `runDrive` freezes the board and the button is the one control that has to survive that. `DebugButton.enabled` is what it is built on — `eventMode`, cursor and a shared alpha wash, the same three `DriveLever` already managed by hand on its own wrapped button.
- **`RequestNote`** is what was asked, pinned to the table in the sheet's bottom-right corner — a small square of the same stock the board is drawn on, turned a couple of degrees off true, headed `WORK ORDER:` and holding the wanted collection drawn by `RequestBubble`. **It states `out` alone, and it used to state `in → out`.** The left-hand half was saying something the player is already holding — the goods lie on the desk in the room and stand in the first cell on the drawing, in the same carriers, at the moment the note is legible — and the arrow on top of it implied the paper knew the transformation, which is the one thing the player is there to work out. A work order says what to *make*; what went in is the material, and the material is the thing you can see. `RequestBubble` still knows how to draw the whole sentence (`input: false` is what crops it), because `in → out` is what a request *is* and a row that could only say half of one would be misnamed. **It is the same object the customer handed over**, on the same paper with the same heading: the room lays one on the desk and the sheet pins one in its corner, and the player is meant to read them as one note rather than as two statements of one request. **Both are the authored 200 × 150** (`CounterScene.NOTE_SCALE` is 1) — not one drawing at two distances but the same sheet of paper, which is the strongest form of that claim. The room halved it while its desk held nothing but a 240-wide docket and a full-size note read as the subject of the room; the desk carries a 400-wide press now, and the note went back to size. Both it and `RequestBubble` sit at the top of `components/` for that reason — two folders draw them and neither owns the drawing. See [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md).

### The machine drawing

`MachineDrawing` and the eleven files around it live in `components/machine/` and are documented in [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md) — the 128-unit authoring box, the `mounted` body, the load-bearing paper fills, and the derivations that keep the mouth cut to a crate and the throat cut to a unit.

**The only runtime assets are the room's two images.** The pixel-art machine sprite is retired and nothing on the sheet loads anything — every drawing there writes itself out from `theme.js`. The booth is the exception: `Background` and `Customer` are painted images in `public/assets/`, fetched through `utils/artwork.js`, which is the one module that calls `Assets.load`. It was three until the monitor came off the desk — `monitor.png` is still in `public/assets/` and nothing fetches it. `assets/` still holds the old Aseprite sources and `public/assets/` the retired machine PNGs beside the live ones; no code references those either.

### Placement: the station gate

There is exactly one legal position on the sheet, and the gate that decides it — `Dropzone.accepts`, its forgiveness, and the fact that **nothing on this board snaps to a grid** — is in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md). The consequence that belongs here is the rounding trap below.

### The rounding trap

`Dropzone.getOriginIn(space)` rounds its result. This is not cosmetic. `machineAdjacency.js` compares tile edges with `===`:

```js
const touchesLeftEdge = unitTile.x + unitTile.unitSize === machineTile.x;
```

Once the stage is scaled, an unrounded `toGlobal`/`toLocal` round-trip comes back a hair off whole pixels, the equality fails, and the machine sits perfectly in the station while silently never reading as adjacent. **Any new placement target must produce integer coordinates**, or that comparison has to be loosened.

### Tiles

- **`Tile`** (`components/Tile.js`) is the base class for all draggable objects. **`unitSize` is free-form.** It used to be required to be a power of two, so tiles stayed commensurate with the grid they snapped to; nothing snaps to that grid any more — it is purely visual, and nothing calls `snap.js` at all — so the check was costing the board sizes it wanted and has been removed. A machine in a conveyor cell is 96px because of it. Drag-follow uses a **stage-level** `pointermove` listener (not the tile's own), so drags keep tracking the cursor even when movement outruns the tile's hit area between frames. On `pointerup`/`pointerupoutside` it emits `tiledragend` with itself as the payload. `setColor()` redraws the fill rather than using Pixi's `tint`, which multiplies and so can't produce a true neutral gray.
  - **The carriers** — `UnitTile` (32px, worth one), `NegativeUnitTile` (worth minus one), `ValueTile` and `VariableTile` — are in [`components/units/CLAUDE.md`](components/units/CLAUDE.md), with `Crate` and the part-box drawings. The two facts the rest of the board leans on: **a unit is exactly a crate** (`UnitTile.SIZE === Crate.HEIGHT`, asserted by the `Tally`), so they are told apart by their drawing and never their size; and `VariableTile` **composes** a `Crate` rather than subclassing it, so there is one drawing of the unknown.

### An unknown opening

Two modules, and they do not know about each other — joining them is the util's whole job. **`VariableLegend`** (what an unknown is *worth*, stated in carriers and **spent**) is in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md); **`convertVariable`** (the claim being spent on a carrier — pulse, give the units out, fade the crate away) is in [`utils/CLAUDE.md`](utils/CLAUDE.md).
  - **`MachineTile`** — **96px**, read off `MachineDrawing.RUN_SIZE`, and the one tile on the board that is not square when it is `mounted` (96 wide, 108 tall — `tileHeight` carries that). See [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md).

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

How a machine is driven — `checkMachineAdjacency` (deprecated), `applyMachine`, and the machination windows — is in [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md). What the board itself does instead is "a machine's turn, in six steps" under the conveyor board below.

### Levels

**`puzzles.js` and `utils/puzzle.js` are the retired board's level format. Nothing imports either one, and both are marked DEPRECATED at the top of the file.** `puzzles.js` is a list of `{ math, x, isUnknown, options }` — one operation written against `x` — and `puzzle.js` parses an entry into `{ operator, number, expected, … }` and grades a produced row against it with `rowValue` / `isCorrect`. They are kept for the authoring shape rather than the code: `requests.js` states a request as `{ in, out }` collections, which is the model the board actually runs on, but it says what a *customer wants* and not what a *lesson is*, and a chapter list will need the second. **`components/Legend.js` carries the same marker** for a different reason — see the board front-to-back.

### The conveyor board

**This is the game**, and all of it — the board `game.js` and `booth.js` both mount, how a run happens, and why it happens in that order — is in [`scenes/CLAUDE.md`](scenes/CLAUDE.md) with the rest of `SchematicScene`.

Four things belong here rather than there, because everything else on this board is built against them:

- **The cells of the run are the stations.** There is no separate place to compose a chain: a machine is dragged out of the tray and dropped straight into an empty cell, so what the player builds is the thing that runs.
- **The belt is a written expression, not a pipeline.** A machine is a **binary operator holding its own right-hand operand**, and the consist standing in the first cell is the leading operand — so operations happen in **precedence order**, not belt order. `1 + 3 × 2` is 7, not 15. The ordering rule itself is `utils/precedence.js`, which has no Pixi in it.
- **The consist never travels backwards.** Whenever the rule binds the consist, the machine it picked is provably the leftmost unspent one. All the out-of-order motion is operands moving between machines, over their heads.
- **The arithmetic is one `{ crates, units }` pair, and `units` is signed.** `+n` adds n units whatever arrived, `×n` copies the whole collection. There is no coefficient anywhere, because two crates side by side already **are** `2x` — and a signed count is the whole of subtraction, so `x + 2 − 2` works in either order with no case of its own.

Five cases worth keeping straight, all verified on live runs: `1 + 3 × 2 = 7`, `1 × 3 + 2 = 5`, `1 × 2 × 3 = 6`, `1 + 2 × 3 + 4 = 11`, `1 × 2 + 3 × 4 = 14`. And with an unknown, `x + 3 × 2` is `x + 6` — **not** `2x + 6`, which is what the old pipeline gave.

### The booth

`booth.js` is the game as a loop, and **the loop is a machine being configured**. A customer hands over the goods and a work order; you feed the goods into the press on the desk; you open its case, which is where the drawing is, and build the plans; you shut it and run it; you hand back what it made. Two scenes on the same fixed board, joined by one object — the press.

**Six steps, and every one of them is a thing done to an object.** That is what the press bought and what the `Docket` it replaced could not: a docket was a *drawing of the board* lying on a desk, and nothing in the room ever did anything with what the drawing said. Now what you build on the sheet is a machine's plans, what the customer handed over is what those plans act on, and the output is a physical thing that comes out of a slot.

**The press stands in the middle of the desk and the room reads left to right through it** — goods in on the left, machine, print out on the right, which is the same sentence the belt inside the case is. Both openings are the same drawing mirrored (`Printer.NOTCH`): a recess running in from the *end* of the chassis, flush with the outside edge so it breaks the silhouette. The customer slides the goods leftward across the counter to the feed side, and the work order settles to the right — the two part at the sill.

- **`CounterScene`** (`scenes/CounterScene.js`) — the room. It owns the press, the goods (a `Parcel`, destroyed and remade for each leg of the loop), the feed and the delivery test, because it owns the customer and the machine. It does **not** own whether a delivery was right, and it does not work out what the press prints: it emits `printing` — *I am about to make something* — and `booth.js` answers with `schematic.evaluate()`, so the room stays ignorant of arithmetic while still ejecting a faithful picture of what the chain made, right or wrong.
  - The drawings it composes — `Background`, `Booth`, `Customer`, `DeliveryHint`, `DialogBubble`, `Desk`, `Parcel` and `Printer` — are in [`components/booth/CLAUDE.md`](components/booth/CLAUDE.md). **The customer hands over two things**, and that split is the whole reason the room changed shape: a work order is paper and a unit is cargo, and asking the player to feed the paper into the press would be asking them to print the question. The order is a `RequestNote` — the *same* object the schematic pins in the sheet's own corner, and the third thing to have held the request after a speech bubble and a retired `Monitor`. The goods are a `Parcel`, a tray holding the request's `in` stated in the belt's own carriers, so what crosses the sill is literally what will be standing in the first cell. The register is the other thing to know from here: the room is **flat blocked colour and painted artwork**, deliberately not paper and ink — and **where that contrast falls has moved**. The line art used to be an object lying on the desk; it is now inside the press's lid, so the register says *this is the drawing* when the case comes open rather than from across the room. `Desk`'s surface is the one shaded thing in it, and deliberately the only one. `Background` goes in first and is the backmost layer of the whole scene; `Booth` deliberately paints nothing behind its own glass so that stays true.

**A request may name a script, and then the customer talks.** `scripts.js` maps a script name to a set of **cues** — `arrive`, `handover`, `loaded`, `printed`, `returned`, `accepted`, `refused` — each a moment in the room's own loop, and `CounterScene` fires every one of them whether or not anybody wrote for it. So a request with no `script` field (which is most of them) is a customer who says nothing, and the room needs no branch to handle that. The bubble is a `DialogBubble`, drawn **last in the scene** because speech occludes everything and is occluded by nothing, and it is placed by the point it is *spoken from* (`DIALOG` in `layout.js` is the tail's tip, not a corner).

**A line can point at a carrier.** `{crate}` and `{unit}` in a script's line are replaced by the real drawing — an actual `Crate` or `UnitTile`, shrunk to sit in the type, with the crate wearing the request's own face. That is the wordless rule doing work rather than being bent: *"I have this thing `{crate}`"* says **less** than "I have an unknown" and shows more, because the customer names nothing and holds something up. Pointing is the one kind of specificity a script is allowed. It is also why `DialogBubble` wraps its own text — Pixi's word wrap only knows about glyphs.

Four things about it that are decisions rather than details:

- **`arrive` is the only cue the room waits on.** The handover happens after the greeting has been read — by its own dwell, or by a tap on the bubble from a player who reads faster — because somebody sliding the goods across while still saying hello is two moments at once. Every other line is spoken over an action the player is already free to take and simply stands until something replaces it.
- **`returned` does not fire when the press comes back dark.** A line saying *press that button* over a plunger that is not lit would be the room lying; the dark plunger already says what happened. It is the one place a script consults state at all.
- **A line comes down when nothing will replace it.** A script that writes for none of the cues after the case opens (`fallsSilentAtCase`) has said everything it is going to, so the bubble is hidden on `caseopened` — the moment the player stops listening and starts working. Without it a one-line customer's sentence would hang over the desk for the rest of the job. A script that *does* write for a later cue keeps its line, which is what stops `orientation` going quiet through the one transition it has something to say about.
- **A refusal's line is the one that stays up**, because the customer stays and the press is about to be reloaded. It is replaced by `returned` on the way back out of the case, which is exactly when it stops being true.

**The transition is taking a drawing out of a case, not switching a view.** `booth.js` wraps the schematic in a `focusLayer` that owns the transform — pivoted at the board's centre, tweened from the platen's position and scale up to 1, with a scrim darkening the room behind. Nothing inside the schematic ever sees a scaled coordinate, so `layout.js` stays absolute. Three things this imposes:

- **The lid comes up before the drawing comes out, and shuts after it goes back in.** They are two moves and not one: a board growing out of a shut lid is a board coming out of nowhere. And the state the machine ends the transition in *is* the next instruction — a press has to be closed to print.
- **The platen has to look like what it becomes**, and be the board's own rectangle — see [`components/booth/CLAUDE.md`](components/booth/CLAUDE.md) for why, and for how a lid swings on a stage with no third axis.
- **Input is gated on both scenes during the transition** (`eventMode` *and* `interactiveChildren`). `Tile` follows a drag with a listener on the **stage**, so a tile grabbed while its scene was being scaled would keep tracking the cursor across a moving parent.

**The chain is read, not run — the drive stopped being the way to get an answer.** `SchematicScene.evaluate()` works the board out with nothing moving: the same `nextOperation`, `foldedNumber` and `applyOperator` the drive uses, with every step that draws something taken out of the loop. The plunger asks it at the moment it is pressed. Three consequences:

- **The lever became a demonstration.** It still runs the belt and it is still the only place the arithmetic is *shown*; it is no longer the toll for leaving. RETURN is open from the first frame, where it used to stay dim until the lever was thrown.
- **`evaluate` starts from the opening load, not from `contents`.** A drive that has already happened has left `contents` holding the answer, and evaluating from there would apply the chain twice. `_opening` is what `load` put on the belt — which is what makes the two paths one answer, whether or not anybody watched.
- **And it ends past the wall when the request resolves.** The run carries the row through the bore and every crate opens into what the legend claims, so `evaluate` finishes with `discharged(contents, worth)` — units, and no unknowns. It did not used to, and that was a real disagreement rather than a cosmetic one: request 4 (`x → 1`, worth 4) printed a crate and three owed units where the board's own answer is **one**, i.e. the press printed the expression instead of its value. It **graded right the whole time** — `isSatisfied` reads what a collection comes to, and `x − 3` at a worth of four comes to one — so the tray was accepted while holding something nobody asked for, which is the shape of bug this seam produces. `resolve: false` still ends at the exit cell, because requests 1–3 want the shape of the expression and `x + 2` resolved to a number is the one answer they must not give.
- **The press is armed on `schematic.chainReady`**, the same `requiresFilledStations` rule the lever obeys, read off the scene rather than copied into `booth.js`. A request an untouched board would satisfy is still refused, by the rule that already existed.

Grading moved with it: `deliver` reads the **tray's own** `{ crates, units }` rather than `schematic.contents`, because the run need never have happened and the deck may still be holding the opening load while the thing crossing the desk holds the answer. It is still a collection compared against a collection, and `utils/request.js` still never looks at what was placed.

**A refused delivery keeps the customer, keeps the goods, and resets the board.** The tray is washed and taken away, but the press keeps what it was fed — the goods went in and they were not wrong, and making the player feed the hopper again would be charging them for somebody else's mistake. `Printer.reload()` puts the machine back to loaded-and-shut, so the case opens on a cleared sheet. `SchematicScene.load(request)` is what clears it: every machine back to the tray, stations re-shown, consist reloaded, ledger cleared, lever and pin reset. It used to *have* to, because a placed machine could not be taken back out and a retry on a failed chain would have been unwinnable; now that a machine can be picked back up, the reset is what puts a **spent** chain back rather than the only way to change one. That distinction is real: `runDrive` freezes every machine for the duration and they stay frozen after it, so a chain that has been driven is still only editable by reloading. Rearranging happens *before* the drive, which is where it belongs.

`load` also takes `{ machines }` — a chain the player was *given* rather than built, applied through the same `_placeInCell` a drop uses. Nothing produces those yet; the option exists so that door is already the only door. Correspondingly, `utils/request.js` grades the **output** and never what was placed: `1 → 4` is `×4`, or `+3`, or `×2` then `×2`, and all three are right.

**The request list is data, and it now lives in JSON rather than in `requests.js` itself.** A request is still the same shape `puzzles.js` sketched: `{ label, displayMode, worth, stations, resolve, machinations, requiresFilledStations, in, out, tray }`, where `in` and `out` are `{ crates, units }` — exactly what `Consist.setContents` takes and what the run keeps its arithmetic in, so a request needs no translation to become the belt's opening load. What moved is *where* the array lives: `requests.js` is now the schema doc and a loader, `REQUEST_SETS`, mapping a `key` (`arithmetic`, `expressions`, `equations`, `demo`) to a JSON file and a button `label`. `loadRequests(key)` dynamic-imports the matching file and falls back to `demo` for anything it doesn't recognise — including no key at all, which is what opening `booth.html` with no `?set=` has always meant. `main.js` reads the same `REQUEST_SETS` array to build its four buttons, so a set added there is a button here for free, and `booth.js` reads `?set=` off `window.location.search` to pick which one to await before the scene is built.

**`Demo.json` is the original six-request curriculum**, unchanged, and everything below about "the six requests" is about that file specifically. The other three — `ArithmeticRequests.json` (plain units, no unknown), `AlgebraicExpressions.json` (a crate from the first request on, and it never resolves — the lesson is the *shape* of an expression, not its value), `AlgebraicEquations.json` (a crate with a stated worth, resolved to a number) — are shorter sets built on the same fields, and are not narrated request-by-request here; read them alongside this section; the reasoning that shaped `Demo.json`'s six (matched pairs to isolate one choice, `worth` chosen to avoid two cards reading as equally correct, `requiresFilledStations` only where an untouched board would otherwise win) applies to writing any of them.

**The six requests in `Demo.json` are one learning plan, and they are ordered by what each one adds.** Two ask the same question about ones and then about an unknown; two are about the order machines run in; the next two cannot be answered without reading what the unknown is worth; and the last combines all four into one, with a bracket on top.

| # | asks | in → out | cells | tray |
| --- | --- | --- | --- | --- |
| 1 | which operator? | `1 → 3` | 1 | `+2` `×2` |
| 2 | which order? | `1 → 5` | 2 | `+3` `×1` `×2` `−2` |
| 3 | which operator, on an unknown | `x → x + 2` | 1 | `+2` `×2` |
| 4 | what is the unknown worth? | `x → 1`, worth 4 | 1 | `−3` `+3` |
| 5 | both, and weighed out | `x → 7`, worth 2 | 2 | `×2` `−2` `+3` |
| 6 | all of it, plus a bracket | `x → 10`, worth 2 | 2 | `+3` `×2` `( )` |

- **The matched pair is the mechanism of 1 and 3.** Both cards carry the same number, so the only thing to choose is the operation. That is also why request 1 asks for three rather than four: four is out of reach of `+2`/`×2` from one unit, and the two ways to buy it either break the shared number or make both cards right.
- **Request 2's near miss is the lesson.** `1 ×2 +3` is 5 and `1 +3 ×2` is **7** — the `×` reaches back and folds the `+`'s operand, so the machine that runs first is the one on the right. Read left to right both would give five. `×1` is a deliberate no-op card and `−2` is the only one that can send the run below zero.
- **`worth` may not be two on request 3.** Grading reads what a collection comes to, and `x + 2` weighs `worth + 2` against `2x`'s `2 × worth` — equal exactly at two, which would make both cards correct.
- **Request 6 is the capstone, not a sixth new idea.** Both machines from request 5 are on the table again, in the order that folds one into the other (`+3 ×2` is `x + 6`, not `2x + 6`) — and a bracket is the only way to make the fold *not* happen, which is the one thing nothing before it asked for. It plots rather than weighs the answer (see below). Graded uniquely against every arrangement the tray allows, with the unknown worth two throughout: `+3 ×2` unbracketed is `x + 6` → 8; `×2 +3` is `2x + 3` → 7; bracketing the `×` still gives `2x + 3` → 7 (the fold happens inside the bracket either way); and only bracketing the `+` — `(x + 3) × 2` — gives `2x + 6` → **10**, the one that matches `out`.
- **Nothing in this set uses `requiresFilledStations`**, because no `out` is reachable from the opening load. The flag is for a request an untouched board would satisfy; here the arithmetic already says it.

**Having a scale is the page's decision; using it is the request's.** `resolve` is the second half — false hides the whole `Tally` (rule, bore and scale are one component) and ends the run at the exit cell; true carries the row through the bore and counts it onto the plate. Requests 1–3 are false, 4–6 are true, and it **defaults to true** so a board handed a request that says nothing keeps the scale it was built with. The split is free because the run is built once: the two cells the wall costs are spent whether or not it is drawn, so `load` never has to rebuild the belt, the segments, the stations or the dropzones — which is exactly what turning the tally itself on and off per request *would* require.

**`plot` is the third answer to the same question, and it turns `resolve` *on* rather than off.** A run is a function evaluated once — something went in, the chain acted on it, something came out — and a scale can only report *how much* came out. So a plotting request keeps the wall and the bore exactly as they are (the row runs out to the entrance, each box crosses, a crate opens at the mouth and sends what it is worth over one at a time) and takes off only the **scale behind the wall**: `Tally.weighing = false`. A box that has crossed then has nowhere to land, so it fades where it stands, and what it leaves behind is a **mark one unit higher on a plane** in the bottom-right corner of the sheet. The answer is not announced at the end — it is *counted out*, one box at a time, and the mark ends at `(input, count)`, saying how much came out **of what went in**. The plane is quadrant one only, and it carries **its own opaque ground** — the sheet's dot grid runs under everything on it, and a graph read against two rulings at once is one nobody can read. That panel is what stands ten inside the drawing area's corner, measured off the built plane rather than reserved, because a quadrant-one plane's numerals hang outside its ruling on exactly the two sides facing the corner. **The mark is never filled**: open means named and filled means *met*, and nothing meets it until a line is drawn through it — which is what `Plot` is for, and what the chain cannot yet be evaluated as. Unlike `resolve` this is a rebuild rather than a `visible` flag, because the window is derived from the request's own numbers. It **defaults to false**, and the last request — the bracket, request 6 — turns it on. See [`components/graphing/CLAUDE.md`](components/graphing/CLAUDE.md) and `SchematicScene._buildPlot`.

**The scale's readout is asked for what the customer asked for.** `Tally.setTarget` puts `valueOf(out, worth)` under the foot, so the pile fills towards `0/7` rather than towards the scale's rating of `0/15` — the same arithmetic that grades the delivery, so the two can never quote different numbers. **The rating is still what `admit` enforces**, and that separation is deliberate: a wrong answer routinely lands more than was asked for, and a scale rated at the target would throw mid-discharge instead of showing the overshoot. A pile past the target simply reads `9/7`.

**The booth turns the tally on, and that costs the fourth station.** The wall stands in the sheet's right-hand column and costs the run two cells — nine cells is four stations, seven is three. `cells` is fixed when the scene is built and `TALLY.x` is a fixed place on the sheet, so this is a whole-page decision rather than a per-request one: making it the request's to say means `load` would have to rebuild the run, the segments, the stations and the dropzones. It is on because **resolving an unknown is a thing the board does rather than a thing it grades** — the crate opens at the bore into the number of boxes its legend claims, and requests 4 and 5 are built on that. Nothing asks for more than two stations, so the third is spare and the trade is free.

**One consequence of turning it on is a drawing that lies, and it is request 4.** The winning run ends holding `{ crates: 1, units: −3 }`, and `Tally.admit` weighs any box crossing the bore as one — so the crate opens into four, the three negatives cross, and the scale reads **seven** where the answer is one. Grading is unaffected (it reads `SchematicScene.contents`, never the scale), so the request is graded right and drawn wrong. See the rough edges: the scale weighing a signed count is what closes it.

### Animation and coordinate spaces

`tween` (a minimal dependency-free tween, and the sequencing idiom the whole board is written in), the rAF-throttling trap a backgrounded tab sets, and the `toGlobal`/`toLocal` rule for moving a display object between containers are all in [`utils/CLAUDE.md`](utils/CLAUDE.md).

## Adding a new machine operator

Four steps, in [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md). A new operator costs a string on the machine's plate, not an asset.

## Known rough edges

Deliberate prototype-stage gaps, listed so they aren't mistaken for bugs to fix incidentally.

**Most of them are now filed with the thing they are about**, because a gap is only a trap
while you are working next to it: **14 machine** gaps in [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md),
**9 schematic** ones in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md),
**5** about the bracket in [`components/parenthesis/CLAUDE.md`](components/parenthesis/CLAUDE.md),
**11** about the plane in [`components/graphing/CLAUDE.md`](components/graphing/CLAUDE.md),
**3** about the room and the loop in [`components/booth/CLAUDE.md`](components/booth/CLAUDE.md), and
**1** in [`components/units/CLAUDE.md`](components/units/CLAUDE.md).
Check the relevant one before deciding something there is a bug. What is left here is the nine
that are about the whole board and belong to no single folder.

- **A request can now state a negative, and the belt still cannot carry a negative *crate*.** `RequestBubble`'s two counts are both signed: a negative `units` is that many `NegativeUnitTile`s, and a negative `crates` is that many `Crate`s drawn `negative` — the same box in `theme.negative` with its single brace leaning the other way, which is the lean rule `UnitTile` already states for hatching. So `out: { crates: -1, units: 3 }` draws, and grades (`valueOf` multiplies a signed crate count by `worth` and always did). **What has no drawing yet is a negative crate on the run**: `Consist.setContents` reconciles `crates` with `while (length < crates)`, so a negative count silently yields an empty row, and `Tally.weigh` reads a `Crate` as one thing to open rather than as one thing owed. A request may therefore *ask* for something owed but must not be handed one — `in: { crates: -1 }` would load a belt with nothing on it. Closing that is the same three-place change subtraction needed: the consist, the scale, and the machination windows. `Tally` no longer has the other half of the unit gap: `admit` checks the pile's own most recent arrival, and a box that meets its opposite there cancels against it — moves onto it, both fade, the count drops by one, and the plate rises back up if that undoes a course — rather than joining the pile as though every box were worth one. That is what makes request 4 read right: it ends the run holding `{ crates: 1, units: −3 }`, and the crate opening into four now empties the three minus-ones already standing before the fourth is left to actually land, so the scale reads **one** where the answer is one instead of seven. `RequestBubble`'s half of that gap is closed as of the signed counts above; `Demo.json` still asks for no negative *endpoint*, but it now could.
- **Solving for an unknown doesn't exist yet.** It is the whole of chapters 3–5. The plan is no longer turn-to-invert — see "The run" above: with operations happening in precedence order, reversing the drive no longer just undoes the chain, so the move is **rebuilding it with inverse operations** instead. `OperatorStand`'s two-faced plate was the mechanism for the old plan; it has been deleted along with the plan.
- **Solving for an unknown is staged but not wired.** `test/inverse.html` has the three gestures — release a machine to the table, flip the card to its inverse, slide the paper to the second run — and none of them is in `SchematicScene`, which is where they have to end up. Three things are open. The **handoff**: the fifteen on the scale have to become the second run's cargo, out through the bore and onto the second belt, and `Tally` has no way to release what it weighed. The **second run**: the scene holds one consist and one chain, so a board with two of each is a restructure. And the **scrolling drawing**: `layout.js` is absolute and nothing reflows, so a scroll layer's `x` becomes the first coordinate on this board that moves. It is deliberately one number and the clip does the rest — the sheet, the frame and every position in `layout.js` stay exactly where they are — but it is a hole in the fixed-board rule and it needs to stay one.
- **A part of a box stands on the deck now, and the four things that counted boxes have been taught to measure them.** `÷` divides `crates` and `units` independently, so `3x + 2 ÷ 2` is `{ 1.5, 1 }` — which used to grade right and draw wrong, because `Consist` kept integer counts and rounded up. What changed, in the order it had to:
  - **`utils/rational.js`** recovers the fraction a float is standing in for. It buys **exactness** (`isSatisfied` compares with `===`, and `x ÷49 ×49` came back `0.9999999999999999` and graded as wrong) and the **denominator** (`0.75` is three quarters or six eighths, and `PartBox` has to know which). `splitBoxes` is the shared answer to "what boxes is this count?" — wholes plus **at most one** part, which is arithmetic rather than a simplification and is what makes a fractional row tractable.
  - **`Consist`** holds whole carriers plus one optional `PartBox` per kind, wholes first and the part trailing them. **The row's width stops being the quantity**: a part occupies a whole box's footprint, so `x + ½x` takes two crates of room for one and a half crates of value, and everything measuring a row is measuring *room*. The trade is deliberate — the cell pitch, the machine mouth and the tally's bore are all cut to one box.
  - **`Tally`** keeps two numbers now. `count` is boxes standing (slots, courses, drops — geometry, and a part takes a whole slot); `total` is what they come to, which is what the readout quotes. `Tally.valueOf` replaced `signOf` as the thing that knows what a box crossing is worth, and `SchematicScene._raiseMark` reads it too, so a part-box moves the plot mark part of the way.
  - **The discharge** asks `opensAtWall` rather than `instanceof Crate` — a `PartBox` drawing a crate is not one, so half a crate used to cross the bore as though it were a unit. A part-crate opens into its own share of what the legend claims: half a crate against a legend of three lays out a unit and a half.
  - **`HopperLoad`** states a fractional operand in material, which closes the gap where a `+½` folding under a `×4` sent a row of **nothing** across the pipe and brought a row of two back.
- **`Operand` still cannot draw a fraction, and it is the one place with a real conflict.** Its boxes are **hollow outlines** on purpose — a unit standing on the deck has been delivered, one held in a machine has not — while a `PartBox`'s material is a **solid fill**, which is the only thing that can state *how much* of it there is. So a part-operand is either solid (and stops reading as pending) or hollow (and stops saying how much). `HopperLoad` has no such problem because its boxes *are* the carriers. Nothing reaches it today: it needs a `÷` folding into a `×` or a `÷`, and the plate still carries the true number as a vulgar fraction.
- **The scale cannot draw a partial cancellation.** `Tally.admit` cancels a pair that is equal *and* opposite; a `+½` meeting a `−1` is opposite but not equal, and what should survive is a `−½` — a box neither of them is. Both simply stand instead. The pile's **total is still right**, because it is measured rather than counted; what is wrong is only the drawing, two boxes where the answer is one. Reachable only from a row holding both signs at once, which the machines cancel on contact so the deck never carries.
- **The splash art is a picture of the board this game no longer has.** `SplashScreen.png` shows a cream drawing sheet in a *wooden frame* — right when the board was a drawing pinned to a drafting table, wrong twice over now: there is no table, and the paper is not a cream. Everything else on `index.html` is palette-driven and moved on its own (the START plate and the popup are `theme.stock` on `theme.line`, the backdrop is `theme.backdrop`), so the image is the only thing still holding the old colours, and **the front door is the one place still advertising the drafting table**. The fix is new art; nothing else will do it.
  - **Correcting it in code was tried and pulled.** A `ColorMatrixFilter` graded the warm cast out — desaturate almost to grey, then a per-channel *multiply* to put a cool lean back, which kept the black line art exactly `theme.line` where an additive offset had tinted it blue. Every number landed where it was aimed and it looked **muddy**: taking the colour out of a painting is not the same as changing what colour it is, and what it actually did was flatten every value in the poster towards the middle. It is the lesson the desk's gradient already taught — a correction laid over a drawing reads as a correction — and it is written down in `main.js`'s `createSplash` so it is not proposed twice.
- **`node_modules` is tracked in git** — it came in with the initial commit and has not been cleaned up.
