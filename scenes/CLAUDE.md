# CLAUDE.md — `scenes/`

**A class that composes components into a playable view.** These are Containers
too, so the "does it draw itself" test alone does not separate them from
`components/` — what does is that a scene is a **composition root**, the job an
entry script used to do at module scope. There are two, and something had to hold
both, which is the whole reason this folder exists.

Read `../CLAUDE.md` first: the fixed board, the collection model and the palette are
there, and the components a scene composes are documented in their own folders
(`../components/machine/`, `../components/schematics/`, `../components/units/`,
`../components/booth/`).

## A scene is handed what it needs and emits what happened

- **`SchematicScene`** takes the stage (because `Tile` follows drags with a
  stage-level listener) and a request. It emits `runcomplete` and `schematicclosed`.
  **It does not know who asked or whether the answer was right.**
- **`CounterScene`** owns the customer, the press and the goods, and emits
  `caseopened`, `printing` and `parceldelivered`. **It does not know any
  arithmetic** — `printing` is it saying *I am about to make something*, and
  whoever knows sets `counter.result` in the handler. That one exchange is the
  whole of the seam: the room ejects a faithful tray of whatever the chain made,
  right or wrong, and has no opinion about which.
  - **It also speaks, and that is still not knowledge of the game.** A request may
    name a script (`../scripts.js`); `_say(cue)` fires at each moment of the loop
    and puts one line in the `DialogBubble`. The room does not read what it says —
    a cue is a moment, not a fact — and a request naming no script resolves to
    `null`, which every cue reads as silence. The one place it consults state is
    `returned`, skipped when the press comes back unarmed, because telling the
    player to press a dark button would be the room lying. See
    [`../components/booth/CLAUDE.md`](../components/booth/CLAUDE.md).
- `booth.js` is the only file that knows both. It owns the stage, the transition and
  the grading, and nothing else. That loop — the lift, the retry, the request list —
  stays in the root file, because it is the game rather than the scene.

## The chain is read, not run

**`SchematicScene.evaluate()` works the board out with nothing moving**, and it is
what the booth's plunger asks. The lever used to be the only thing that could turn
a board into an answer — so `booth.js` armed the press on `runcomplete`, RETURN
stayed dim until the lever was thrown, and watching the run was a toll on the way
to the customer rather than something worth doing.

Four things fall out of the change, and they are all in that direction:

- **`evaluate` is the drive with the drawing taken out.** Same `nextOperation`,
  same `foldedNumber`, same `applyOperator`. Deliberately not a second
  implementation of the arithmetic: two would drift, and the one that drifted would
  be this one, because the drive is the one the player watches.
- **It ends where the drive ends, which on a resolving board is past the wall.**
  `discharged(contents, worth)` is the last step: every crate opens into what the
  legend claims, so what comes back is units and no unknowns. It did not used to,
  and that was the one place the two paths genuinely disagreed — request 4
  (`x → 1`, worth 4) printed a crate and three owed units, where the board's own
  answer to the same chain is **one**. The press was printing the expression
  instead of its value.
  - **It graded correctly the whole time, which is why it survived.**
    `isSatisfied` reads what a collection *comes to*, and `x − 3` at a worth of
    four comes to one — so the tray was accepted while holding something the
    customer never asked for. The failure was visible only in the goods, never in
    the verdict, which is the shape of bug this seam is most likely to produce
    again.
  - **`resolve: false` still ends at the exit cell**, because that board has no
    wall to cross. Requests 1–3 want the *shape* of the expression, and `x + 2`
    resolved to a number is the one answer they must not give.
  - `discharged` is `valueOf`'s own arithmetic on purpose: grading uses `valueOf`,
    and the press must not print a collection the verdict would score differently.
- **It starts from `_opening`, not `_contents`.** `_contents` is what is standing on
  the deck now and a drive rewrites it at every step; `_opening` is what `load` put
  there. That is the property that makes the two paths one answer — evaluating gives
  the same result whether or not the lever was ever thrown.
- **RETURN is open from the first frame**, and the press is armed on
  `schematic.chainReady` — the same `requiresFilledStations` rule the lever obeys,
  read off the scene rather than copied into the root file so the two controls can
  never disagree about whether there is an expression on the paper.
- **RESET is `load` on the current request**, standing beside RETURN in the same
  row and drawn with `GLYPH.CYCLE` rather than a word. It is `_buildReset`, and it
  is deliberately **not gated on `closable`**: a board with no way out is
  `game.html`'s, and starting over is if anything more useful there than in the
  booth, which at least has a refusal to clear a board with. **It is the one
  control disabled for the duration of a drive** — RETURN survives the freeze
  because leaving merely hides a board that goes on animating, while this destroys
  what the drive is animating; `runDrive` takes it down and gives it back, and
  `load` re-enables it explicitly the way it does RETURN.

`runcomplete` is still emitted and nothing in the game listens. It is the only way
anything outside can know the **animation** has ended, which is a different question
from what the chain comes to.

Everything below is `SchematicScene`: what the board is, how a run happens, and why
it happens in that order.

## The conveyor board


**This is the game.** `game.js` composes it, and the mode is **building an expression and running a consist through it** — later, solving for an unknown by **rebuilding the chain with the inverse operations**, rather than reversing the drive and inverting each machine in place. That is a deliberate change of plan: reversal-in-place was cheap precisely because the run was a strictly sequential pipeline, and precedence order ends that. Making the player build the undo is more interaction and more of the actual lesson, so it is worth the trade rather than a consolation for it.

There is no separate place to compose a chain. **The cells of the run are the stations**: a machine is dragged out of the tray on the table and dropped straight into an empty cell. What the player builds is the thing that runs.

- **The run, and the control that starts it** — `ConveyorBelt` (variable length in **cells**, broken where a machine stands, drums that turn), `Consist` (the row it carries, with a **signed** unit count) and `DriveLever` — are in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md). Three facts the board leans on: a belt's origin is the left barrel's axis **at deck level**, so `cellCentre(i)` needs no vertical offset; `ConveyorBelt.SEAM_GAP`'s arithmetic means a run broken anywhere is exactly as wide as an unbroken one, which is what lets `_rebuildSegments` redraw everything on every placement without moving anything; and **the alternation is why cells are odd** — k operations costs `2k + 1` cells.
- **Placing a machine in a cell** is one subtraction, in `SchematicScene.js`:

  ```js
  const MACHINE_TOP = BELT.deckY - Crate.HEIGHT / 2 - MachineTile.portOffset();
  ```

  A machine's port line always sits at half its own *width* (`MachineDrawing.PORT_Y` is the midpoint of the NOMINAL box, and the box is authored square), and a crate's centre always sits at half its own height above the deck. So the inlet lands on the crate's centreline **by construction** — no per-machine offset, and it still holds if either part is resized. Don't hardcode the resulting number.
  - **A belt-mounted machine is drawn with `legs: false, mounted: true`.** Its feet would land inside the conveyor loop on top of the idlers, so they come off; and the body is carried down past the deck to the belt's own underside, so the machine closes the stretch of run it interrupts rather than floating over a hole in it.
  - **`mounted` is the one thing that makes a `MachineTile` non-square.** Its width is still `SIZE` (96) because that is the cell pitch, but `tileHeight` is `MachineDrawing.RUN_HEIGHT` (108) — and like the mouth, that is **derived, not declared**: `PORT_Y + (Crate.HEIGHT / 2 + ConveyorBelt.OUTER_RADIUS * 2) × NOMINAL / RUN_SIZE`. Half a crate takes it to the deck, the belt's depth takes it to the underside, and the `NOMINAL/RUN_SIZE` factor is there for the same reason it is on `PORT_HEIGHT`. `MachineDrawing` imports `ConveyorBelt` for this; the cycle runs one way only.
  - Anything that needs the tile's box reads `tileHeight` rather than assuming `unitSize` on both axes — the two hitAreas, and `MachineCard.inset(width, height)`, which centres the machine on its tray card.
  - **Four layers, and their order is the whole of "cargo travels *through* a machine rather than over it".** `beltLayer` (chain, idlers, barrels), then `stationLayer` (the dashed outline of an empty cell), then `_cargoLayer` (the consist and everything that leaves it), then `runLayer` (the machines). A mounted machine still covers the ends of the segments it stands between, and it now covers the cargo standing inside it too.
    - **A machine hides what is inside it by being drawn on top of it**, which is what `MachineDrawing`'s paper-coloured fills have always been for. Body, hopper and the two port stubs are opaque across exactly `inletMouth()` to `outletMouth()` in the band a carrier travels — so the occlusion starts and stops precisely at the mouths, the same edge `_clipConsistLeftOf` cuts on, arrived at by construction rather than by arithmetic.
    - **The reordering is what makes travel consistent.** The clips only ever covered the machine a row was being fed *into*; a row travelling on from a spent machine, or lying across one it had not reached, was drawn straight over the front of it. A spent machine is still fully opaque — `spend()` clears what it was carrying and dims nothing — so it has every right to hide what is inside it. Now every machine does, always.
    - **The clips stay**, because layering cannot do their job: they hide the part of a row that is *wider than the machine* and would otherwise be seen sticking out of the far side while it is still going into the near one.
    - **The station outline is under the cargo, deliberately.** An open station is a gap in the run, and a box passing through a gap is not behind anything; dashes drawn over it would read as a box behind a machine that is not there.
- **The three drawings of what a machine is holding** — `Operand`, `HopperLoad` and `Magazine` — and **`SignalMast`**, how a machine says its turn has come, are all in [`components/machine/CLAUDE.md`](components/machine/CLAUDE.md). What matters from the board's side: an operand is a **collection**, which is what lets a `×` reach back and act on it (you cannot extract three of a numeral); a `+` or a `−` stands its operand in its hopper instead and drains it once the cargo is inside; and every placed machine carries a signal that `_applyToConsist` and `_fold` light.
- **The record, the wall and the scale** — `Ledger`, `Wall` and `Tally` — are in [`components/schematics/CLAUDE.md`](components/schematics/CLAUDE.md). What the board has to know: the ledger and the tally both want the sheet's **right-hand column and only one may have it** (`SchematicScene` throws if both are asked for), turning either on costs the run two cells, and the scale holds thirty boxes and throws past it.

## The run: the belt is an expression, not a pipeline

This is the most important thing on the board and the easiest to get backwards. A machine used to be a **unary function** — `+3` meant "add three to whatever arrives" — so the belt was a chain of functions and the order the player placed them in *was* the order they happened. That reads left to right, which means the board claimed `2 + 3 × 3` was 15. It is 11.

A machine is now a **binary operator holding its own right-hand operand.** The consist standing in the first cell is the leading operand; each machine is `op` plus a value it is holding, drawn as `Operand`'s outline boxes. So the belt is a written infix expression, and operations happen in **precedence order**.

- **`utils/precedence.js`** is the whole ordering rule and has no Pixi in it. `nextOperation(chain)` takes the highest-precedence unspent machine, leftmost on a tie (which is what makes `1 × 2 × 3` left-associative), and returns one of two kinds:
  - **`consist`** — it binds the running collection, the way every machine used to.
  - **`fold`** — the chosen `×` binds the operand of an unspent `+` on its left and multiplies it in place. `1 + 3 × 2` turns `+3` into `+6`, and *then* adds. **The material is visible across the pipe whatever the `+` was showing** — see `_fold`: the two hopper legs are conditional on the hopper actually holding something, the pipe legs never are, because a value moving between machines invisibly is the numeral this apparatus exists to replace.
- **A `+` or a `−` can only ever bind the consist.** They are the lowest precedence, so neither is chosen while anything sits unspent to its left. Only a `×` or a `÷` can reach back (`BINDS`), and only over an unspent `+` or `−` (`FOLDABLE`). That is the entire case analysis.
- **`÷` ranks with `×`, and `foldedNumber` divides for it.** The rank is arithmetic rather than a choice — `1 + 4 ÷ 2` is 3, so the `÷` binds before the `+`, and at any lower rank it would also be chosen while something to its left was unspent and break the invariant below. The fold has to ask the *source's* operator: a `×` multiplies what the target holds and a `÷` divides it, so `1 + 4 ÷ 2` turns `+4` into `+2`. Multiplying in both cases — which is what it did while `×` was the only binder — would have made it 9. A `÷` fold can leave a **fraction** on the plate (`1 + 1 ÷ 2` gives `+½`), which `MachineFunction.GLYPHS` can set and `Operand` cannot draw.
- **`−` has to rank *with* `+`, and `FOLDABLE` has to include it.** An operator missing from `PRECEDENCE` ranks 0, below everything, so a `−` would be chosen last — and that breaks the invariant below rather than merely reordering: `x − 2 + 2` would pick the `+` first, which is not the leftmost unspent machine, and the consist would have to travel to the second station and then back to the first. Equal rank plus leftmost-on-a-tie is what makes `+` and `−` left-associative, which is what they are. The same applies to the fold: a `×` right of a `−` multiplies what it holds (`1 − 3 × 2` turns `−3` into `−6`, giving −5), and leaving `−` out of `FOLDABLE` would return `consist` for a machine that isn't leftmost and break the invariant the same way.
- **The consist never travels backwards.** Whenever the rule says `consist` the chosen machine is provably the leftmost unspent one, so the cargo still walks the run left to right exactly once. All the out-of-order motion is operands moving between machines, over their heads. This is what keeps the run readable, and it is worth not breaking. It is also what lets `_nextStopX` take the *first* unspent machine ahead of the one just spent without checking anything else.

## A machine's turn, in six steps

`_applyToConsist`. The row does not sail across the machine's face — it goes in one pipe and comes out the other, and before it does, the machine says it is the one about to take it:

1. **The claim.** `_announce` lights the machine's `SignalMast` and sends its three pulses. **Nothing else on the board moves while it does**, and that ordering is the point rather than pacing: precedence is settled before any cargo travels — in `1 + 3 × 2` the `×` binds before the consist has moved at all — so the only honest way to say which machine chose itself is into a still drawing.
2. **The work, three things on one beat.** The stretch feeding this machine starts turning (`_setFeedTurning`), the row travels up to the inlet and then through it (`_bringInTo` — two moves, because arriving and being taken in are different events and the feed is slower), and the signal goes dark. Starting them together is what says they are one event. The signal is much the shortest of the three, which is right: it was the claim, not the work. The deck stops the moment the row is inside — nothing is being carried, so nothing is running.
3. **The hopper drains.** `machine.drainLoad()`. A `+` or a `−` stands its operand in its throat, and the boxes go down after the thing they are about to be added to. It happens *here* rather than at the top of the turn because a machine drops its charge onto cargo that has arrived, not into an empty body — and **before** the window, because a bubble is the machine thinking and it cannot be thinking with material still standing in its mouth. A no-op for a `×` or a `÷`, which hold an `Operand` instead.
4. **Show the work, or don't.** `machinations` decides. This is the only optional step, and this is the only moment it could happen: the machine now holds both operands and the deck and the hopper are both empty, so it is the one point in the run where the belt has nothing to say.
5. **Out.** The contents are applied, the operand block empties, and `_emergeFrom` rebuilds the row *while it is still inside*, stands it at the outlet and pushes it out.
6. **And the turn ends there — the row is not run on.** It used to be sent up to the next machine's mouth, which was harmless while nothing announced itself and is fatal now: the next machine would make its claim over a row already standing at its pipe and step 2 would have nothing left to move. **The approach belongs to the machine being approached.** `runDrive` runs the row out to the exit once the whole chain is spent, which is the only case step 6 ever had to cover on its own; `_nextStopX` is gone with it.

- **Only the stretch between the active machine and the one before it turns.** `_feedSegments` finds it — the nearest machine standing to the left, spent or not, because a machine in the run is a break in it either way. Everything downstream holds still, and everything upstream of the previous machine was that machine's business. Between this and the signal a turn says both halves of what it means: **the rings pick out which machine, the moving belt picks out what it is about to take.** That is what the rejected `SignalArm` was trying to say on its own, at no cost in furniture over the deck.
  - **The run-out and the discharge use the same rule**, via `_exitStation()` — a `{ cell }` shim, since `_feedSegments` only ever asks a station for its cell. The wall is simply the last thing the belt feeds, so the stretch that carries the row into it is found by the same expression rather than by a second one that could disagree.
  - **A fold announces too, and it is the case that most needs it** — a fold acts on a machine the consist never visits, so without a signal the only evidence that machine chose itself is a number changing on its neighbour's plate. The **source** claims, not the target: the target is the one being reached into. The segments crossed turn while the material is on them and reverse in the middle of it, which costs nothing extra — `_spin` reads `direction` every tick.
  - `load` stops every belt as well as squaring up its direction, so a board handed a fresh request looks like one nothing has happened on yet.

- **The row is masked, not hidden, while it is inside.** A stationary `Graphics` clip on the deck — left of the inlet going in, right of the outlet coming out — so a member is *cut off at the mouth* rather than winking out whole. Toggling each member's `visible` against its own edges gets the bookkeeping right and the drawing wrong: the leading member is already touching the mouth when the feed begins, so it disappears on the first frame without ever being seen to enter anything. `MachinationsWindow._emergeFromMachine` masks its exit lane for exactly this reason.
  - **The clip is masked onto the consist rather than the consist being reparented.** The row has to stay in one container to be laid out and slid as one, and the clip's edge is a place on the *sheet* rather than a place in the tree. Reparenting into a `MachineTile`'s `contentLayer` — what `machineAdjacency.js` does to a single tile — has never been available to a whole row. Being *behind* the drawing is, and now is: see the four layers above.
  - **It is not lifted between step 2 and step 5.** Between going in and coming out the row still exists, standing across the machine's face at its fed-in position. `load` clears it too, since a run abandoned mid-machine would otherwise reload a board that draws no cargo at all.
  - `Consist.setContents(..., { fade: false })` is what step 5 rebuilds with. A row arriving on open deck should fade up; one about to be pushed out of a pipe is revealed by where it is, and a fade running underneath would have it materialising twice.
- **A spent machine goes empty and is never chosen again — it does not fade.** `MachineTile.spend()` leaves the machine fully opaque and clears what it was carrying: the operator plate goes blank and the operand block empties. That is literally what happened, and it is the reading the old behaviour got wrong — fading the whole tile said "absent" or "disabled", when the machine is still standing in the run and what it did is still part of the expression. Not a colour wash either: `theme.correct`/`theme.incorrect` mean something else, and a machine that has done its job is not a verdict.
  - The plate and the operand are hidden, not destroyed. `machineFunction` is where the operator and number live, and `_recordPlacements` reads them back off spent stations every time it rewrites the ledger.

`SchematicScene` owns the arithmetic as a `{ crates, units }` pair: `+n` adds `n` units whatever arrived, `−n` takes `n` away, `×n` copies the whole collection, `÷n` divides it, unknowns and ones alike. There is no coefficient anywhere, because two crates side by side already **are** `2x`.

**Only exact division is drawable.** The quotient goes straight into the same integer counts everything else uses, so a `÷` that does not divide evenly leaves a fraction in `units` (or `crates`) and `Consist` rounds it up when it lays the row out. The arithmetic stays right — grading reads these numbers and never the drawing — but the row is a lie until a part-box can stand on the deck. `PartBox` is the drawing that would fix it; wiring `Consist` to it is not done.

**`units` is signed, and that is the whole of subtraction.** `x − 2` is a crate and two carriers worth *minus* one, which `Consist` draws from the same signed number — so the player can place the two machines of `x + 2 − 2` in either order and neither needs a case of its own: `−2` first runs the row to −2 and back to 0, `+2` first runs it to 2 and back to 0. One signed number rather than a second count, because the arithmetic is already just addition — `valueOf` needs no case for it and `applyOperator` subtracts by adding a negative. A row is therefore never *mixed*: `[x, 1, −1]` is a state the run passes through inside a machine, where the window cancels it, and never a state it stands in on the deck.

Five cases are worth keeping straight, all verified on live runs: `1 + 3 × 2 = 7`, `1 × 3 + 2 = 5`, `1 × 2 × 3 = 6`, `1 + 2 × 3 + 4 = 11`, `1 × 2 + 3 × 4 = 14`. And with an unknown, `x + 3 × 2` is `x + 6` — **not** `2x + 6`, which is what the old pipeline gave.

## And then out through the wall

`_discharge`, when there is a `Tally` on the sheet. This is the only part of the run where the row is taken apart rather than rebuilt, and it reuses the machine-mouth choreography wholesale rather than inventing a second way for cargo to enter something: the same clip, the same approach, the same `MOUTH_MS`. **One box at a time, and the feed is the pacing** — sliding the row on by exactly one box stands the next member at the entrance, so the loop is "bring one up, send it over" with no per-frame bookkeeping about who has crossed. `Consist.detachLeading` is what hands it over, and it **deliberately does not lay the row out again**: re-centring the survivors after each one would drag the whole row backwards. `Consist.leading` reports what is at the head *without* taking it, because the two kinds of member are no longer handled the same way.

**The stop line is the entrance — a member's leading edge on the pipe's mouth — and the belt never carries anything into the pipe.** It brings a member up to that line and stops; `_crossBore` is the crossing, and a box makes it on its own after leaving the row. That is not a detail of the crate's case, it is why the line is where it is: a crate has to be able to stop somewhere it can open, and a stop line it has already overshot is one it can only reach by backing up. The dividend is that a unit off the row and a unit out of a crate start from *precisely* the same x — the crate stands at the entrance and stages what it gives up on its own centre — so the crossing is one motion at one rate rather than two that resemble each other.

**The entrance is `Tally.mouthX`, read off the pipe rather than picked.** It was briefly one `BOX` back from the bore, which is a number rather than a place — the mouth is wherever the strokes start, by definition, so reading it off `reach` means the stop line follows the drawing if the pipe ever changes. On the live board they are nearly the same number (`reach` is 34 against a 32 box), so this alone changed almost nothing on screen; what it bought was a stop line that means something.

**What actually placed the row wrong was `_runOutX`, not the stop line.** The run used to finish with `_travelConsistTo(this.exitCell)`, and **a cell places the row's centre** — so where its leading edge landed depended on how wide the row happened to be. Anything past three boxes put the head beyond the mouth and lying in the pipe before the discharge began, and since the discharge then advances by a fixed box per member, *every* member inherited that overshoot and came to rest with its middle on the mouth instead of its leading edge. `_runOutX` ends the run on the mouth instead, so the row arrives aligned in one forward move and the head lands on `[702, 734]` whatever the row weighs. The discharge's own approach is then a zero-distance no-op in every normal case; it stays because it states the invariant, and because a row that emerged from the *final* station already lying across the wall has nowhere forward to go and still has to be squared up before any of it can cross.

**A crate does not cross — it opens at the entrance** (`_openAtWall`). The scale counts boxes worth one, and what an unknown is worth is a claim the sheet makes in its `VariableLegend` rather than something the run carries, so a crate never crosses and **never goes anywhere near the pipe to begin with**. It is already standing at the entrance when `_openAtWall` is called — there is no overshoot to correct and nothing to back out of — so it simply opens where the belt left it: the legend spends itself, the crate pulses, and the legend's own count of units comes out one at a time, each making the same crossing from the same line a unit off the row makes. Because the row is laid out crates-first, **every unit is already through before the first crate is reached**, and the crates then open right to left. Four things about it:

- **The row behind never moves while a crate opens.** That is what lets the crates open right to left with nothing on the deck travelling backwards. It costs the branch nothing extra: both branches end by bringing the row on one box, because a crate leaving the row and a unit leaving the row take the same box out of it.
- **The entrance is what makes the crossing visible.** A crate resting against the rule would stage its units already touching it, with nothing to be seen crossing — they would read as vanishing on the spot rather than travelling anywhere. Held off at the mouth, every unit it gives up gets the same full approach and passage the run gives anything else.
- **Nothing here is masked.** The crate and its units are parked in `_cargoLayer` the same brief way anything else is between hops — the same target the plain-unit branch uses — not cargo shown through a mouth. A clip reads as *entering a pipe*, and the rule is **broken at the bore** anyway: a box crossing passes through a genuine gap between the two pipe strokes, so there is nothing there for a mask to be telling the truth about.
- **The legend is spent, not read.** `spendLegend` — the same pulse, compact and beat `convertVariable` always ran before touching a carrier, pulled out so a caller opening several carriers in one sitting can call it once — runs the instant the first crate needs the claim, so the claim and the crate giving it up read as one statement. It is guarded the same way `compact()` guards itself, so a second or third crate in the same discharge finds it already spent and pays nothing for asking again. The board's legend is built once in the constructor and not rebuilt by `load`, so once a discharge has spent it, every retry after a successful run finds it already compacted — the pulse only ever plays on the first crate this legend has ever answered for.

The approach clamps with `Math.max` so the row **never travels right to left**. A row wide enough to reach the wall from the exit cell is already lying across it, and winding it back to line up would be the one moment in the run where the cargo goes backwards; it feeds from where it stands instead, and the boxes already past the rule are cut off by the clip, which is the truth — they are in the pipe.

**This mode keeps the collection model rather than departing from it** — the earlier "one crate carrying a number" sketch is gone. That has a cost the drawing cannot hide: **a collection outgrows its cell almost immediately.** `3x + 9` is 384px against a 96 pitch. The `Tally` answers this at the *end* of the run and nowhere else. See the rough edges.


## Or onto a plane instead of a plate

`_buildPlot` and `_receive`, when a request says `plot`. **Everything above this is
unchanged** — the run-out, the entrance, the crossing, a crate opening at the mouth
and sending what it is worth over one box at a time. What comes off is the **scale
behind the wall**, and nothing else.

So a box that has crossed has nowhere to land. It **goes** — fading where it stands,
because it has already made its crossing and moving it again would be a second
journey to nowhere — and what it leaves behind is a **mark one unit higher on a
plane**. `Tally.weighing = false` is the whole of taking the scale off: the rule and
the bore are the wall, and `boreX` and `mouthX` go on meaning the same thing however
the answer is being read.

**Why a plane says something a scale cannot.** A run is a function evaluated once:
something went in, the chain acted on it, something came out. A scale can only report
how much came out. The mark stands at `(input, count)` — how much came out **of what
went in** — and the clear paper either side of it is the other inputs the same chain
could have been given.

- **Plotting turns resolving *on*.** The boxes crossing the bore are what raise the
  mark, so a plotting request has to discharge; it is a different thing to land on,
  not a different ending. This is the opposite of what the flag looked like it should
  do and is worth not getting backwards.
- **The mark is never filled here.** Open means a coordinate that has been *named*,
  filled means one that has been *met* — and nothing meets it yet, because no line is
  drawn through it. When the chain can be evaluated as a function of x rather than at
  the one value the consist carries, `Plot` will draw that line and ink the mark in as
  the pen reaches it. That mechanism is already built and waiting for a caller; see
  [`components/graphing/CLAUDE.md`](../components/graphing/CLAUDE.md).
- **The box going and the mark rising are one event on one beat**, started together
  rather than in turn — the same way a machine's turn starts its three moves
  together. That is what says the height is where the box went.
- **A negative box lowers the mark**, by the same rule the scale cancels on.
  `Tally.signOf` is the one place that knows what a box crossing is worth, and it is a
  static so both readouts can ask it.
- **It is a rebuild per request, not a `visible` flag.** The window, the unit and the
  mark are derived from *this* request's numbers — a plane wide enough for every
  request would be too small to read any of them — so `load` throws it away and
  remakes it, beside `_buildVariableLegend` and for the same reason.
- **The plane is a corner, not a box: quadrant one only.** The origin stands ten
  inside the drawing area's bottom-right — clear of the wall's rule to its left, clear
  of the bottom of the sheet underneath — and everything is drawn up and to the right
  of it, because a run produces a count and an input and neither is ever negative. An
  axis that *starts* at zero carries no arrowhead there, which is `Axis._endsAt`.
- **The plane carries its own ground.** The sheet's dot grid runs under everything on
  it, and a graph read against two rulings at once is a graph nobody can read — the
  dots fall between the plane's own lines and the eye joins them up. So
  `CoordinatePlane` is asked for `ground: true` and lays a panel of the paper's own
  stock, with a hairline edge, behind itself. The bench does not need one because it
  hides `sheet.grid` outright; a plane sharing a sheet with a run cannot.
- **The panel is placed by measurement, and it is the panel that is ten inside the
  corner rather than the origin.** On a quadrant-one window the numerals hang
  *outside* the ruling on exactly the two sides facing the corner — measured, thirteen
  past the wall's rule and eleven below the drawing area — so an origin placed
  literally ten in puts its own scale on the run's side of the equals sign and in the
  bottom margin. `_plotExtent` reserves generous room for them when sizing, and
  `_buildPlot` then positions off `getLocalBounds()`, because only the built plane
  knows how wide its own figures are. The panel is inset from the drawing area on all
  four sides, not just the two it is anchored to: the sheet frames its drawing with a
  hairline already, and a second one a few pixels inside it reads as a mistake.
- **The unit comes out at 28 on the live board** — just under a carrier. `_plotUnit`
  takes the largest whole pixel that fits and clamps it to `GRID_UNIT_SIZE`, so it is
  derived rather than arranged; what stops it reaching a carrier exactly is the room
  the numerals take out of the corner.
- **The legend stays on the sheet** and has to: it is what a crate opens into, and
  with the readout gone it is the only thing left stating what the unknown is worth —
  which is the x the mark stands at.
- **The mark is not a verdict.** `booth.js` still grades, and it reads `contents`
  rather than looking at the paper. A count past the top rule parks the mark on it
  while `_marked` keeps the true number, the same way the scale's rating caps the
  pile.