# The booth: a counter scene in front of the schematic

> **Status: built.** All five phases have landed and the loop runs end to end on
> `booth.html` with one request (`1 → 4`, choosing between `+3` and `×3`). The plan below
> is kept as the reasoning; where the code diverged from it, see *"What changed on the
> way"* at the bottom.

It adds a second place to stand — a service window with a customer at it — and demotes
the conveyor board to the thing you go and do about what the customer asked for.

Reference: *Papers, Please* — a booth interior, a window framing whoever is next, a desk
with documents on it, and a decision that leaves the desk in your hand.

## What it is

Two scenes on the same fixed 1280 × 800 board:

- **The counter.** A wall with a window in it, a customer on the far side, a desk in
  front of you, and **one** item on the desk: a docket. The customer states a request in
  a speech bubble, in glyphs.
- **The schematic.** The conveyor board that already exists — belt, stations, tray,
  ledger, lever — reached by picking the docket up and focusing on it, left by a close
  control on the sheet.

Two gestures on one object:

| gesture on the docket | what it does |
| --- | --- |
| tap | lifts the drawing to the eye — the schematic |
| drag onto the customer | delivers, and is graded |

That is the whole loop: read the request, go and build it, come back, hand it over. A
delivery the customer refuses puts a fresh docket on the desk and they wait.

## Why it is worth building

It closes the board's biggest stated gap. From the rough edges: *"Nothing on the board
states the goal. The level knows what `math` it wants; the player only finds out by
running a machine and seeing the row go red."* A customer asking for something **is** the
goal statement, in the game's own vocabulary and without a word of HUD copy. The verdict
stops being a colour wash on an unexplained row and becomes a person accepting or
refusing what you handed them.

It also gives the collection model a reason to be visible. A request written as
`▪ → ▪▪▪▪` is the same "a value is a collection of tiles" idea the belt carries, stated
before the player builds anything.

## Decisions

Settled, with what each one costs:

1. **The room is drawn in its own register** — flat blocked colour and light, not patent
   line art. The two scenes are deliberately different media, and that difference is the
   mechanic: the drawing is the only line-art object in the room, so lifting it to the eye
   reads as picking a drawing up rather than as a menu opening. Cost: a second palette
   group, and the transition below has to be built rather than toggled.
2. **The customer has no face**, and no rendered detail beyond a blocked figure. An art
   pass comes after the loop works, so `Customer` keeps all of its drawing behind one
   private method for that pass to replace.
3. **A refused delivery keeps the customer at the window** and puts a fresh docket on the
   desk. This makes `SchematicScene.reset()` load-bearing rather than convenient — see
   "Retry is a reset".
4. **The docket is draggable from the first frame**, whether or not the schematic has been
   touched. Handing over nothing is how a player learns what the gesture is for, and it
   keeps the door open for schematics the player is *given* rather than builds — see
   "Leave room for a schematic you did not build".

### Retry is a reset

A new docket has to come with a cleared board. Placed machines are committed today —
`eventMode` goes to `'none'` and they cannot be pulled back out — so a second attempt on a
chain the player already got wrong would be unwinnable. `reset(request)` therefore has to:

- return every placed machine to its home position in the tray and make it interactive
  again,
- make the stations' `Dropzone`s visible and empty,
- reload the consist from `request.in`,
- clear the ledger's operation rows and carried column,
- `lever.reset()` — the method already exists and swings the arm back to its idle detent.

This does not fix *"a placed machine is committed"*; it routes around it. Rearranging a
chain in place is still the mechanic that wants building, and the retry loop makes that
more obvious rather than less.

### Leave room for a schematic you did not build

Later work wants dockets that arrive with a chain already on them, which the player has to
*read* to work out what comes out. Nothing in this plan should preclude that, and two
cheap shapes preserve it:

- `reset(request, { machines })` — an optional pre-placed chain, applied through the same
  `placeInCell` path a drop uses, so there is one way a machine ends up in a cell.
- Grading looks at the **output**, never at what was placed. Already true in
  `utils/request.js` below; keep it true.

Do not build either now. Just do not write a `reset()` that assumes the board starts
empty because the player emptied it.

## Assumptions

Stated rather than asked, because either reading produces work worth having:

1. **The schematic view is the existing conveyor board** (`game.js`), not a new simplified
   one.
2. **This is a new entry point**, `booth.html` / `booth.js`. `game.html` stays as the
   isolated board harness — the repo's convention is that harnesses diverge on purpose.
   The bulk of the work is extracting the board out of `game.js` so both pages can mount
   it.

Note `npm run build` only bundles `index.html`, so `booth.html` is dev-server only like
the other three, until a `vite.config.js` exists.

## Architecture

### A fourth place for files

`CLAUDE.md` currently says: three places, and the test is what a module *is* — `extends
Container` means `components/`, exports functions means `utils/`, plain data and entry
scripts stay at the root.

A scene passes that test (it is a Container) but it is not a drawing — it is a
composition root, the job `game.js` does today. There are now two of them and something
has to hold both, so the composition root becomes a thing you can have more than one of.

**Add `scenes/`**, and amend `CLAUDE.md`'s "Where files live" with the rule: a module
that *draws* is a component; a module that *composes* components into a playable view is
a scene. Two files go there:

- `scenes/SchematicScene.js` — everything `game.js` builds today.
- `scenes/CounterScene.js` — the room.

`booth.js` then owns only the stage, the scaling, and which scene is showing.

### The extraction (do this first, on its own)

`game.js` is 400 lines of top-level composition against module-scope `const`s. Turn it
into a class with no behaviour change:

```js
export class SchematicScene extends Container {
  constructor(stage, { request }) { … }   // stage, because Tile needs it for drag-follow
  get contents() { … }
  reset(request, { machines } = {}) { … } // see "Retry is a reset"
}
```

Everything module-scope in `game.js` becomes a field: `contents`, `stations`, `consist`,
`ledger`, `driving`, `homePositions`. `app.stage` is passed in — `Tile`'s drag-follow
listens on the stage, and the scene must not reach for a global to find it.

It emits rather than deciding: `runcomplete` with the final `contents`, and
`schematicclosed`. Whether a run satisfied anybody is the counter's business.

`game.js` shrinks to: make an app, make the scene, `fitStage`. That page keeps working
and stays the place to iterate on the belt without the room around it. Land this commit
before any of the counter exists, and verify `game.html` is pixel-identical.

### The transition: picking a drawing up

Not a scene swap. The docket is a small drawing lying on the desk; tapping it brings it to
the eye, and the close control puts it back down. The board is the same 1280 × 800
composition either way — only its transform changes.

Wrap the schematic in a `focusLayer` that owns that transform, so nothing inside it ever
sees a scaled coordinate and `layout.js` stays absolute:

```js
const focusLayer = new Container();
focusLayer.addChild(schematic);
focusLayer.pivot.set(BOARD.width / 2, BOARD.height / 2);   // grow about its own centre
```

Lifting is two tweens run together on that layer — `position` from the docket's centre to
the board's, and `scale` from the docket's size relative to the board up to 1 — with the
counter scene dimming behind it. Closing is the same tweens reversed. `utils/animate.js`
already does exactly this shape: `Promise.all([tween(...), tween(...)])` is the house
idiom for simultaneous motion, and `await` chains the phases.

Three things this imposes:

- **The docket must look like the thing it becomes.** Draw it in the sheet's own stock and
  ink — a miniature drawing sheet with its ruled border — so the lift reads as continuous
  rather than as one object being replaced by another. That is also what makes decision 1
  pay off: one line-art object in a blocked-colour room, and the eye already knows it is
  the odd one out.
- **Input is off during the transition.** Set `eventMode = 'none'` on both scenes for the
  duration and restore on arrival. `Tile` registers `pointermove` on the **stage**, not on
  itself, so a tile grabbed mid-tween would keep tracking the cursor across a moving
  parent.
- **The hidden scene stays built.** Placed machines, the ledger and a thrown lever all
  persist across a close and reopen — `visible = false` plus `eventMode = 'none'`, never a
  rebuild. Only `reset()` clears the board, and only for a retry or the next customer.

Keep the whole transition in one place (`booth.js`, or a small `utils/focus.js` if it
grows past a screen). Neither scene should know it is being scaled.

### Layout and theme

Positions go in `layout.js` under a new `// ---- the counter` section, the way `BELT`,
`LEDGER` and `LEVER` do. Nothing in the new components hardcodes a board coordinate:

```js
export const BOOTH    = { wallY: 0, sillY: 300, windowX: 340, windowWidth: 600 };
export const DESK     = { y: 560, height: 240 };
export const DOCKET   = { x: 240, y: 620 };
export const BUBBLE   = { x: 700, y: 120 };
export const CUSTOMER = { x: 640, floorY: 300 };
```

Colours go in `theme.js`, **added to both `SCHEMATIC` and `BLUEPRINT`** — the palettes
share one shape, and a booth that only exists in one of them breaks the one-line switch.
The room's values can be *identical* in the two palettes, and probably should be: the
sheet changes stock when the palette switches, the room the sheet is lying in does not.
Same keys, same numbers, on purpose.

```js
// the room — flat blocked colour, a different register from the drawing
room:        0x…,   // the wall you are inside
roomShadow:  0x…,   // the reveal of the window opening
roomLight:   0x…,   // the lit face of the desk and sill
outside:     0x…,   // whatever is beyond the glass
glass:       0x…,
figure:      0x…,   // the customer, until the art pass
```

Everything else reuses `line`, `sheet`, `correct`, `incorrect`.

## The components

All of these are drawings, so all of them go in `components/`.

### `Booth.js`

The wall, the window opening with its reveal and sill, and the dark beyond the glass.
Blocked shapes in the room palette — no hatching, no hairlines, none of the sheet's
drawing conventions. Full-bleed like `DraftingTable`, which is still the model for how a
full-board background is built, including its seeded LCG if the wall wants texture.

Draw order, back to front: outside → customer → wall (with the opening cut) → desk →
docket → bubble. The wall is drawn **over** the customer with a hole in it, so the frame
crops them; do not try to clip the customer to the opening.

### `Customer.js`

A figure at the glass — a blocked silhouette, no face, no detail. Local origin at the
floor line, centred, so `customer.position.set(CUSTOMER.x, CUSTOMER.floorY)` stands them
there the way a `Crate` stands in a cell; every origin convention on this board is already
bottom-centre or top-left, and this one should match.

**All of the drawing lives in one private `_draw()`.** The art pass is a rewrite of that
method and nothing else, so no other file should learn the figure's proportions.

It exposes the delivery target:

```js
accepts(item) { … }   // bounds test, modelled on Dropzone.accepts
```

**The rounding trap does not apply here.** `Dropzone.getOriginIn` rounds because
`machineAdjacency.js` compares edges with `===`. Nothing on the delivery path does an
equality test, so a plain overlap test against the customer's bounds is correct and
should say so in a comment — otherwise the next reader copies the rounding for no reason.

Do not make `Customer` a `Dropzone`. A station is a dashed outline of what fits; a person
is not.

### `RequestBubble.js`

The request, stated in glyphs. **This is the piece to get right** — it is the only place
the game says what it wants, and the design rule is that it says it without words.

Build it out of the same vocabulary the belt uses:

- a `UnitTile` with `eventMode = 'none'` is a one (this is exactly what `Consist._makeUnit`
  does)
- a `Crate` with the level's label is an unknown
- an arrow between the input group and the output group

So *"take one, give me four"* draws as one unit tile, an arrow, four unit tiles. Nothing
is written down. The `Legend`'s `= 1` already establishes what a unit tile is worth, which
is why reusing the tile rather than inventing a glyph matters — the legend is doing double
duty for free.

The bubble is the one place the room borrows from the drawing: paper stock and an ink
outline, the same construction as `MachinationsWindow`'s bubble. Against blocked colour
that reads as something being *shown* to the player rather than as part of the room, which
is what a request is. Worth factoring the bubble geometry out of `MachinationsWindow` if
the two end up identical; not worth forcing if they diverge.

**A request will outgrow its bubble on the same schedule the belt does.** Four units is
128px and reads fine; twelve is 384px and does not. That is the same open problem as
*"a collection outgrows the run"*, arriving in a second place. Keep early requests small
and do not solve it here.

### `Desk.js` and `Docket.js`

The desk is the counter surface in the foreground — a lit slab in the room palette, no
ground line (nothing on this board has one).

The docket is the one interactive object in the scene, and the one line-art object in the
room: a miniature drawing sheet, ruled border and all, in `theme.sheet` and `theme.line`.
It has to survive being scaled up into the board it becomes, so draw it as the same
composition in small, not as a generic folded page.

**Make it a `Tile` subclass at 64px.** `Tile` requires a power-of-two `unitSize` and
throws otherwise, which is why `Crate` is not a Tile. 64 satisfies it, and subclassing
buys the drag-follow that already handles the scaled-stage trap correctly. Widening
`Tile` to accept arbitrary sizes is the alternative — `Crate`'s comment argues for it —
but it is a change to the base class every tile shares and this feature does not need it.

**Tap and drag have to be told apart, and `Tile` does not do that.** `Tile` emits
`tiledragend` on every `pointerup`, so a click is a zero-distance drag. Record the
pointer-down position in `Docket` and compare on release:

```js
static TAP_SLOP = 6;   // px in stage space, before scaling
```

Under the slop it is a tap → emit `docketopened`. Over it, it is a drop → the counter
scene decides whether it landed on the customer. Do this in `Docket`; leave `Tile` alone,
since nothing else on the board wants a tap.

A refused delivery destroys the docket and the counter makes a new one, so `Docket`
construction must be cheap and repeatable — no module-scope state, no assumption that
only one has ever existed.

### The close control

The schematic needs a way back, and a labelled button breaks the rule the whole design is
built on. Since the transition is "a drawing you are holding", the control should be the
gesture that puts it down:

1. **A drawing pin in the sheet's corner.** The sheet is pinned to the table; clicking the
   pin unpins it and the drawing goes back to the desk. In fiction, reversible, and it
   reuses the sheet's own furniture.
2. **A dog-eared corner** that lifts on hover and turns the page.

Recommend the pin — it is a shape with two states, the same argument `DriveLever` makes
against a button. Either way it is a small component (`components/SheetPin.js`) parented
to the `Sheet`, so it travels with the paper like `Legend` and `Dropzone` do.

## The request, as data

Follow `puzzles.js`: plain data at the root, no Pixi, so requests can be authored or
generated without touching a drawing.

```js
// requests.js
export const REQUESTS = [
  { in: { crates: 0, units: 1 }, out: { crates: 0, units: 4 } },
  { in: { crates: 0, units: 2 }, out: { crates: 0, units: 6 } },
  { in: { crates: 1, units: 0 }, out: { crates: 1, units: 3 } },  // x → x+3
];
```

`{ crates, units }` is already the shape `game.js` runs on and `Consist.setContents`
takes, so a request needs no translation to become the belt's opening load. When
pre-placed chains arrive, they hang off the same entry as an optional `machines` array —
which is why the request is an object rather than a pair from the start.

`utils/request.js` grades:

```js
export function isSatisfied(request, contents) { … }   // crates and units both match
export function describe(request) { … }                // → what RequestBubble draws
```

Two things it must not do: it must not compare a rendered string, and it must not care
*how* the row was reached. `1 → 4` is `×4`, or `+3`, or `×2` then `×2` — all three are
correct, and refusing the long way round would be a rule the board never advertised. That
last part is also what keeps a schematic the player did not build gradable: the output is
the answer, the chain is only how it got there.

## Wiring it together

`booth.js`, in order:

1. Build the app, both scenes, the `focusLayer`, and `fitStage` (lifted from `game.js`
   unchanged — the `hitArea` recompute in stage space is load-bearing and must not be
   simplified).
2. Take the next request. `counter.present(request)` seats the customer and fills the
   bubble; `schematic.reset(request)` loads the belt's opening consist from `request.in`
   and clears the board.
3. `docket.on('docketopened', …)` → lift the drawing.
4. `schematic.on('schematicclosed', …)` → put it back down.
5. `docket.on('tiledragend', …)` → if `customer.accepts(docket)`, deliver; otherwise tween
   the docket home (the `returnToTray` pattern in `game.js`).
6. **Deliver.** Grade `schematic.contents` against the request.
   - *Satisfied* — wash the docket in `theme.correct`, the customer takes it and leaves,
     the next one steps up with a new request and a reset board.
   - *Refused* — wash it in `theme.incorrect`, the docket goes away, the customer stays at
     the glass, a fresh docket lands on the desk and `schematic.reset(request)` runs with
     the **same** request. Nothing is said about why.

### Show the request on the schematic too

Pin the same `RequestBubble` content into the sheet's top margin beside the `Legend`,
as a work order. Without it the player has to put the drawing down to remember what they
are building, and the top margin is exactly the band the sheet reserves for its key. This
is the part that actually retires *"nothing on the board states the goal"* — the bubble
alone only states it in the other room.

## Order of work

Each phase leaves the repo running.

| phase | what lands | done when |
| --- | --- | --- |
| 0 | `SchematicScene` extracted; `game.js` is a thin harness | `game.html` behaves and looks exactly as before |
| 1 | `booth.html`, `Booth`, `Desk`, `Docket`, the lift/return transition, close pin | tapping the docket lifts the board, the pin puts it down, state survives the round trip |
| 2 | `Customer`, `RequestBubble`, `requests.js`, `utils/request.js` | a customer stands at the glass asking for something in glyphs |
| 3 | request drives the schematic: opening consist, work order in the margin, `reset()` | the belt starts loaded with what was asked for, and can be put back to that state |
| 4 | delivery: drag to customer, grade, accept-and-advance or refuse-and-retry | the loop closes and repeats |

Phase 0 is the one with real risk and no visible reward — it is also the one that makes
the other four small. Do not fold it into phase 1.

`reset()` is written in phase 3 rather than 0, but its **shape** is decided in phase 0:
the extraction has to leave the tray's `homePositions`, the stations and the ledger
reachable as fields, or phase 3 is a second refactor.

## What this does not solve

- **A collection outgrows its space**, now in two places rather than one. A request bubble
  has the same growth problem as a five-cell run. Keep the request list small until that
  is decided.
- **No machination window on the conveyor.** Unchanged by this work; the run still applies
  operators without the bubble animation, because `MachinationsWindow` takes a `Tile` and
  a `Consist` is a collection headed by a `Crate`.
- **A placed machine is still committed.** The retry loop routes around it by clearing the
  board rather than by letting a chain be edited, which makes the missing mechanic more
  conspicuous: a player who wants to change one machine has to start the whole chain over.
- **Turn-to-invert** still waits on migrating `OperatorStand`'s two-faced plate onto
  `MachineTile`.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else. Whatever
  pressure this loop eventually carries — a queue, a clock, a consequence — is a later
  design question, and the reference game's answer to it is not automatically this game's.

## What changed on the way

Four places where the built thing differs from the plan above. Each is a correction, not a
compromise.

1. **`reset()` is called `load()`.** It is the only way state gets into the scene, and it
   runs from the constructor as well as from every retry — "reset" named half of what it
   does. Signature is `load(request, { machines } = {})`.

2. **A request carries its own `tray`.** The plan had the tray fixed by the scene; the
   first puzzle needs exactly `+3` and `×3` on offer and nothing else, because the whole
   question is which operator. `_buildTray` is torn down and rebuilt per request, and the
   row stays centred on the sheet whatever the card count is.

3. **The customer is lighter than the night, not darker.** The plan assumed a silhouette
   against the window. Built and looked at, the figure vanished: at the same value as what
   was behind them, with the glass muting both, there was nothing to see. The booth's own
   light falls on whoever is at the glass — so `theme.figure` is lit and `theme.outside` is
   not. This is noted in `CLAUDE.md` because it reads like a bug and is not.

4. **The ledger's opening row is drawn from the request.** It hard-coded a crate, which is
   a lie when the run starts on plain ones. It now draws a crate for an unknown and a
   carrier for units, and the carried column takes whatever `expressionOf` makes of the
   opening contents.

Unchanged and worth recording: `game.html` came through the extraction identical — same
station origins, same four tray cards at the same coordinates, same `x` opening, no pin and
no work order, because a board nobody handed a target states none.
