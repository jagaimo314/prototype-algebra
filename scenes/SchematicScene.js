import { Container, Graphics } from 'pixi.js';
import { CaseInterior } from '../components/schematics/CaseInterior.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Dropzone } from '../components/schematics/Dropzone.js';
import { MachineCard } from '../components/schematics/MachineCard.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachinationsWindow } from '../components/machine/MachinationsWindow.js';
import { AdditionWindow } from '../components/machine/AdditionWindow.js';
import { DivisionWindow } from '../components/machine/DivisionWindow.js';
import { MultiplicationWindow } from '../components/machine/MultiplicationWindow.js';
import { SubtractionWindow } from '../components/machine/SubtractionWindow.js';
import { Crate } from '../components/units/Crate.js';
import { Consist } from '../components/schematics/Consist.js';
import { DriveLever } from '../components/schematics/DriveLever.js';
import { Ledger } from '../components/schematics/Ledger.js';
import { PartBox } from '../components/units/PartBox.js';
import { Tally } from '../components/schematics/Tally.js';
import { snap } from '../utils/rational.js';
import { RequestNote } from '../components/RequestNote.js';
import { CoordinatePlane } from '../components/graphing/CoordinatePlane.js';
import { PlotPoint } from '../components/graphing/PlotPoint.js';
import { DebugButton } from '../components/DebugButton.js';
import { VariableLegend } from '../components/schematics/VariableLegend.js';
import { UnitTile } from '../components/units/UnitTile.js';
import { VariableTile } from '../components/units/VariableTile.js';
import { HopperLoad } from '../components/machine/HopperLoad.js';
import { SignalMast } from '../components/machine/SignalMast.js';
import { ParenthesisCard } from '../components/parenthesis/ParenthesisCard.js';
import { ParenthesisPylon } from '../components/parenthesis/ParenthesisPylon.js';
import { ParenthesisSpan } from '../components/parenthesis/ParenthesisSpan.js';
import { tween } from '../utils/animate.js';
import { openCarrier, retireCarrier, spendLegend } from '../utils/convertVariable.js';
import { bracketDepth, nextOperation, foldedNumber } from '../utils/precedence.js';
import { valueOf } from '../utils/request.js';
import {
  BOARD,
  GRID_UNIT_SIZE,
  GRID_MAJOR_EVERY,
  SHEET,
  BELT,
  CRATE_CELL,
  LEDGER,
  TALLY,
  LEGEND,
  LEVER,
  RESET,
  RETURN,
  REQUEST_NOTE,
  CARD,
} from '../layout.js';

// The board. One conveyor, a consist standing in the first cell, open cells
// downstream, and a tray of machines on the table below the sheet.
//
// There is no separate place to compose a chain: the cells of the run *are* the
// stations, so a machine is dragged out of the tray and dropped straight into
// one. What the player builds is the thing that runs.
//
// This is a **scene**, not a drawing: it composes components into a playable
// view. Two pages mount it — game.html on its own, and booth.html as what is
// inside the press's case — so nothing here may reach for a global to find the
// stage or decide what the run was for. It is handed a request and it emits what
// happened.
//
// **The chain can be read without being run**, and that is `evaluate()`. The lever
// used to be the only thing that could turn a board into an answer; the booth's
// press asks this instead, so throwing the lever is now *watching what the chain
// does* rather than the toll for leaving. Same ordering rule, same arithmetic,
// nothing moving — see `evaluate`, and `_buildReturn` for the control that stopped
// being gated on it.
//
// Events:
//   runcomplete      — the drive finished; payload is the final contents.
//                      **Nothing in the game listens any more** — the booth reads
//                      `evaluate()` at the moment the plunger is pressed. It is
//                      still emitted because it is the only way anything outside
//                      can know the *animation* has ended, which is a different
//                      question from what the chain comes to.
//   schematicclosed  — RETURN was pressed (only when `closable`)
export class SchematicScene extends Container {
  // How long the consist takes to cross one cell, and how long it stands at a
  // machine before and after the work.
  static TRAVEL_MS = 620;
  static DWELL_MS = 320;

  // Feeding a row into a machine's mouth and pushing the result back out. Quoted
  // per cell like TRAVEL_MS, so it is a *speed* and the distance is whatever the
  // row happens to be wide — but slower than open-deck travel, because this is
  // the stretch where the operation actually happens and it has to be read.
  static MOUTH_MS = 900;

  // The clip a row is masked to while it passes through a machine. Wide enough to
  // reach past either end of the run, and tall enough to clear the tallest thing
  // that can stand on the deck — it is a hard edge at one x and unbounded
  // everywhere else, so only the mouth line it is built around matters.
  static CLIP_SPAN = 2000;
  static CLIP_RISE = 200;
  static CLIP_DROP = 40;

  static RETURN_DURATION_MS = 260;

  // How near a bracket half's centre has to land for an edge to take the drop,
  // measured per axis the way `Dropzone.accepts` measures rather than as a radius.
  // `x` is a little over half a cell pitch, so the run is covered with no gaps and
  // the small overlap is settled by taking the nearest; `y` is generous because
  // there is one run and one deck, so the vertical carries no choice.
  static BRACKET_ACCEPT = { x: 56, y: 140 };

  static BRACKET_SPEND_MS = 260;

  // How long a closed pair takes to dim once the expression it encloses has
  // finished running — the pylons' own `RESOLVED_ALPHA`, arrived at rather than
  // snapped to.
  static BRACKET_RESOLVE_MS = 400;

  // A fold: the boxes leaving one machine, arriving at the next, and coming back
  // multiplied. Slower than a cell of travel because it is the part of the run
  // that has to be *read* — it is the whole of why the order came out the way it
  // did.
  static FOLD_TRAVEL_MS = 520;
  static FOLD_SETTLE_MS = 240;

  // Down the hopper and back up it. Short legs — a couple of dozen pixels — so
  // this is a duration rather than a speed, unlike the horizontal ones.
  static FOLD_HOPPER_MS = 300;

  // Which way the deck runs. Only the rotation arrows change — the whole point
  // of the apparatus is that the inverse costs nothing to draw.
  static RUN_DIRECTION = 1;

  // **The other way of reading what came off the run.** A request says `plot`,
  // the scale comes off the wall, and every box that crosses the bore raises a
  // mark on a plane instead of landing on a plate. See `_buildPlot`.
  static PLOT = {
    // How far the **panel** stands inside the drawing area's bottom-right corner:
    // this much clear of the wall's rule on the left, and this much clear of the
    // bottom of the sheet underneath.
    //
    // **The panel's edge and not the origin**, which is a deliberate reading of
    // "ten in". The numerals of a quadrant-one plane hang *outside* the ruling on
    // exactly the two sides that face the corner — measured, thirteen past the
    // wall's rule and eleven below the sheet's drawing area — so an origin placed
    // literally ten in puts its own scale on the run's side of the equals sign
    // and in the bottom margin. Ten from the panel is what "ten in" looks like.
    originGap: 10,

    // Room the numerals and the panel's margin take outside the ruling, on the
    // two sides that face the corner. **Only used for sizing**: where the plane
    // actually lands is measured off its own bounds once it is built, so these
    // have to be generous rather than exact.
    reserve: { left: 34, bottom: 32 },

    // Clear paper past the two values that have to be on the window, in units.
    // The y padding is the larger because the answer is what the eye goes to, and
    // a mark on the top rule reads as one that ran out of paper.
    xPad: 1,
    yPad: 2,

    // Graph paper's own zones, and the numerals land on them.
    majorEvery: 5,

    // Under this a numeral has no room to stand, so the figures thin out to the
    // heavy lines — see `_buildPlot`.
    crowdedUnit: 20,

    // The floor on the unit. Below this the drawing is illegible whatever the
    // zone spacing, and the plane should be refused rather than drawn.
    minUnit: 10,

    // What one box crossing is worth in time. The box fades and the mark rises
    // over the same beat, which is what makes them one event.
    riseMs: PlotPoint.MOVE_MS,
  };

  // What the board plays when nobody hands it a request: the unknown going in,
  // both operators on offer. It lives here so game.html stays a two-line file.
  static DEFAULT_REQUEST = {
    label: 'x',
    in: { crates: 1, units: 0 },
    out: null,
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 2 },
      { operator: '+', number: 1 },
      { operator: '×', number: 3 },
    ],
  };

  // `ledger` is off by default. The record is a reading aid, not part of the
  // apparatus — the belt says what happened by what is standing on it — and the
  // sheet is worth more as run than as bookkeeping. Turning it on costs the run
  // a cell, which is the honest price: see BELT in layout.js.
  // `machinations` is the flag for step 2 of a machine's turn: once the row has
  // gone in, does the board *show* the work, or does it just come back out?
  //
  // Off by default, and that is not a placeholder — the belt already shows the
  // work by what stands on it, and a bubble over every machine on a four-machine
  // run is a lot of interruption for a board whose whole argument is that the run
  // is legible. `applyMachine` carries the same switch as `showMachinationWindow`;
  // this is the conveyor's own, because the conveyor does not go through it.
  // `cells` overrides how long the run is. It is normally derived — the full
  // nine, or seven when something is standing in the sheet's right-hand column —
  // because the board's length is a property of the board and not of the request
  // it happens to be playing. A caller passes it to ask for a *shorter* run than
  // the paper allows: a lesson with two operations in it wants two stations, and
  // four open stations with two machines on the table reads as three things
  // missing rather than as two things to place.
  //
  // It goes through the same odd-count check as the derived value, so an
  // impossible run still fails loudly rather than drawing a seam at the end.
  constructor(stage, {
    request = SchematicScene.DEFAULT_REQUEST,
    closable = false,
    ledger = false,
    tally = false,
    machinations = false,
    cells,
    stations,
  } = {}) {
    super();

    // The ledger and the tally both stand in the sheet's right-hand column and
    // there is one of it. Said here rather than drawn wrong: a board that cannot
    // be composed should fail like an even cell count does.
    if (ledger && tally) {
      throw new Error('The ledger and the tally both take the sheet\'s right-hand column; pick one');
    }

    // The page's default. **Whether a bubble plays is the request's to say** —
    // see `load` — and this is only what a request that does not say gets. Unlike
    // the tally it costs the board nothing structurally, so there is no reason it
    // could not vary per request; it is an option here purely so a harness can
    // turn every bubble on without editing a request list.
    this._machinationsDefault = machinations;

    // Tile follows a drag with a listener on the **stage**, not on itself, so
    // every tile this scene builds needs the stage handed to it.
    this._stage = stage;
    this._request = request;

    this.cells = cells ?? (ledger || tally ? BELT.cellsWithColumn : BELT.cells);

    // **The run alternates: belt, station, belt, station, … belt.** A station is
    // a seam where one conveyor ends and the next begins, and a seam needs belt
    // on both sides of it — so stations are the odd cells and conveyors are the
    // even ones, and the count has to be odd for the run to start and end on
    // belt. k operations costs 2k+1 cells, which is why nine cells is four
    // stations and not seven.
    if (this.cells % 2 === 0) {
      throw new Error(`A run alternates belt and station, so it needs an odd cell count, got ${this.cells}`);
    }

    // Derived rather than listed, so a longer run is one number and not several
    // places to keep in step.
    this.stationCells = [];
    for (let cell = CRATE_CELL + 1; cell < this.cells - 1; cell += 2) this.stationCells.push(cell);

    // **Fewer operations is fewer stations, never a shorter run.** Open stations
    // read as places something is missing rather than as places something could
    // go, so a lesson with two operations in it wants two — but the belt still
    // has to reach the wall, and the wall does not move. So the surplus cells
    // stay in the run and simply stop being stations: they are plain conveyor,
    // and the deck between the last machine and the equals sign is where the
    // answer lies while it is being read.
    //
    // **They are taken from the middle of the run, not the head of it.** A lone
    // station at the first cell leaves the whole belt trailing off to its right
    // and reads as the start of a chain that was never finished; the same
    // station in the centre reads as the one place something goes, with an
    // approach on one side and a run-out on the other. On a seven-cell run that
    // puts it at cell 3, which is the belt's own midpoint.
    //
    // **Every station is built; how many are *offered* is a property of the
    // request.** Capping the list here instead would make the count a fact about
    // the board and fix it for the board's lifetime — and a booth cycling through
    // lessons needs one request asking for a single operator and the next asking
    // for an order, on the same board. So this is only the default for a request
    // that does not say, and `load` is what actually decides.
    this._defaultStations = stations;

    this.exitCell = this.cells - 1;

    this._homePositions = new Map();

    // The two torn halves on the table, and the outlines standing where either of
    // them may go. Both are rebuilt from scratch by `load`; they live here so the
    // constructor's own `load` finds them defined.
    this._bracketCards = [];
    this._ghosts = [];

    this._driving = false;
    this._consistClip = null;

    this._buildInterior();
    this._buildRun();

    // The consist first, then the wall on top of it: the pipe's strokes are the
    // heaviest line on the sheet and a box crossing reads *against* them, so the
    // wall has to be the thing in front. It still goes on before the ledger, the
    // lever and the legend — the legend's row shares the top margin with the
    // rule's upper end, and it is the legend that should win there.
    this._buildConsist();
    if (tally) this._buildTally();

    if (ledger) this._buildLedger();
    this._buildLever();
    if (closable) this._buildReturn();

    // **Not gated on `closable`.** A board with no way out is `game.html`'s, and
    // starting over is if anything more useful there than in the booth — the room
    // has a refusal to clear a board with and the bare page has nothing.
    this._buildReset();

    this._buildRequestNote();

    // No legend here: `load` builds it, because what an unknown is worth belongs
    // to the request. It is added to the sheet last either way, which is the
    // z-order it wants.

    this._trayLayer = new Container();
    this.addChild(this._trayLayer);

    this.load(request);
  }

  // ------------------------------------------------------------------ what it
  // carries. A value is a collection, not a number written on one thing: crates
  // are how many `x`, units are how many ones, and the row *is* the quantity.
  get contents() {
    return { ...this._contents };
  }

  get request() {
    return this._request;
  }

  get driving() {
    return this._driving;
  }

  // **Whether the chain may be evaluated at all.** Public because the booth's
  // press is gated on it the way the lever is — see `_chainReady`, which is the
  // rule itself. A caller outside the scene cannot reach a private, and a second
  // copy of the rule in `booth.js` would be a rule that could disagree with the
  // one the lever obeys.
  get chainReady() {
    return this._chainReady;
  }

  // ------------------------------------------------------------- the answer,
  // worked out rather than run.
  //
  // **What the chain on the sheet comes to, with nothing moving.** The same
  // ordering rule and the same arithmetic `runDrive` uses — `nextOperation`,
  // `foldedNumber`, `applyOperator` — with every step that draws something taken
  // out of the loop. It is the drive with the animation removed, and deliberately
  // not a second implementation of the arithmetic: the two would drift, and the
  // one that drifted would be this one, because the drive is the one the player
  // watches.
  //
  // It exists because **the run stopped being the way to get an answer.** The
  // press in the room is what produces a result now: the player builds the plans,
  // shuts the case and presses the plunger, and this is what the plunger asks. The
  // lever is still there and still runs the belt, but it is now *the way to watch
  // what the chain does* rather than the only way to make it do it — which is the
  // right relationship between a demonstration and a machine.
  //
  // **It starts from the opening load, not from `_contents`.** A drive that has
  // already happened has left `_contents` holding the answer, and evaluating from
  // there would apply the whole chain a second time. `_opening` is what `load` put
  // on the belt, so this returns the same thing whether or not the lever was ever
  // thrown — which is the property that makes the two paths one answer.
  //
  // **And it ends where the drive ends, which on a resolving board is past the
  // wall.** This used to stop at the exit cell and hand back the folded row — so
  // request 4 (`x → 1`, worth 4) printed a crate and three owed units, where the
  // board's own answer to the same chain is **one**. That was a real disagreement
  // between the two paths rather than a cosmetic one: the run carries the row
  // through the bore, every crate opens into what the legend claims, and the plate
  // counts what arrives. A press that skipped that step was printing the
  // expression instead of its value.
  //
  // It graded *correctly* the whole time, which is why it survived: `isSatisfied`
  // reads what a collection comes to, and `x − 3` at a worth of four comes to one.
  // So the tray was accepted while showing something the customer did not ask for
  // — the failure was visible only in the goods, never in the verdict.
  //
  // `resolve: false` still ends at the exit cell, because on that board there is
  // no wall to cross: requests 1–3 want the *shape* of the expression, and `x + 2`
  // resolved to a number is the one answer they must not give.
  //
  // Pure: it reads the board and writes nothing to it. The links it builds are its
  // own, so nothing here spends a machine or moves a plate.
  evaluate() {
    const bracket = this.bracket;

    const chain = this.stations
      .filter((station) => station.machine)
      .map((station) => ({
        operator: station.machine.machineFunction.operator,
        number: station.machine.machineFunction.number,
        spent: false,
        depth: bracketDepth(station.cell, bracket, CRATE_CELL),
      }));

    let contents = { ...this._opening };

    // A fold spends its source and rewrites its target's number; a `consist` step
    // spends the machine and moves the collection. Both are exactly what
    // `runDrive` does either side of its own drawing, and `nextOperation` returns
    // null once everything is spent — so the loop ends on its own, one step per
    // machine.
    let step;
    while ((step = nextOperation(chain))) {
      if (step.kind === 'fold') {
        step.target.number = foldedNumber(step.target, step.source);
        step.source.spent = true;
      } else {
        contents = applyOperator(contents, step.machine.operator, step.machine.number);
        step.machine.spent = true;
      }
    }

    return this._resolving ? discharged(contents, this.unknownWorth) : contents;
  }

  // ------------------------------------------------------------------ setup

  _buildInterior() {
    // **The interior is handed where the paper is**, because the frame it draws is
    // a 15px bezel *around* the sheet and everything else on the board is measured
    // off that. No component reads `layout.js` — the scene is what knows where the
    // sheet goes, so the scene is what says.
    this.addChild(new CaseInterior({
      width: BOARD.width,
      height: BOARD.height,
      opening: { x: SHEET.x, y: SHEET.y, width: SHEET.width, height: SHEET.height },
    }));

    this.sheet = new Sheet({
      width: SHEET.width,
      height: SHEET.height,
      margin: SHEET.margin,
      topMargin: SHEET.topMargin,
      unitSize: GRID_UNIT_SIZE,
      majorEvery: GRID_MAJOR_EVERY,
    });
    this.sheet.position.set(SHEET.x, SHEET.y);
    this.addChild(this.sheet);
  }

  // **The run is broken where a machine stands, and nowhere else.**
  //
  // The belt has to be able to break at all. Operations happen in precedence
  // order rather than belt order, so at any moment one stretch of the run is
  // working while the rest holds still — and a stretch handing an operand back
  // upstream is genuinely running the other way. A single belt has one direction
  // and one drive; segments have one each.
  //
  // But an *empty* station is not a break. Breaking there would leave a 52px hole
  // in the run with a dashed outline hanging over it, which reads as damage rather
  // than as a place something goes. So the conveyor runs straight through every
  // open cell, and the drawing is rebuilt the moment a machine lands in one.
  //
  // What makes that free is the arithmetic `SEAM_GAP` was chosen for: a belt of
  // n cells standing at `BELT.x + from * pitch` puts its own `cellCentre(i)` at
  // exactly `_cellX(from + i)`. A seam consumes exactly one pitch, so a run
  // broken anywhere is the same width as an unbroken one and every cell keeps its
  // place whether the run is one belt or five. Nothing downstream of `_cellX`
  // needs to know which it is.
  //
  // Machines go down **after** the belt. A mounted machine carries its body to
  // the belt's own underside, so it is what closes the stretch it interrupts —
  // and the barrel each neighbouring segment ends on is centred on the machine's
  // edge, so the machine covers its inner half and the run reads as plugged into
  // rather than laid over.
  _buildRun() {
    // **Four layers, and their order is the whole of "cargo travels *through* a
    // machine rather than over it".**
    //
    //   beltLayer     the run itself — chain, idlers, barrels.
    //   stationLayer  the dashed outline of an empty cell. **Under** the cargo: an
    //                 open station is a gap in the run, and a box passing through a
    //                 gap is not behind anything. Dashes drawn over it would read
    //                 as a box behind a machine that is not there.
    //   _cargoLayer   the consist, and everything that leaves it on the way to the
    //                 scale. Above the deck it stands on, below anything standing
    //                 in the deck.
    //   runLayer      the machines.
    //
    // **A machine hides the cargo inside it by being drawn on top of it**, which is
    // what `MachineDrawing`'s paper-coloured fills are for. Between them the body,
    // the hopper and the two port stubs are opaque across exactly `inletMouth()` to
    // `outletMouth()` in the band a carrier travels — so the occlusion begins and
    // ends precisely at the mouths, the same edge `_clipConsistLeftOf` cuts on,
    // arrived at by construction instead of by arithmetic.
    //
    // **Layering is what makes every machine hide what is inside it, always** —
    // whether or not it is the one working. A spent machine is fully opaque
    // (`MachineTile.spend` clears what it was carrying and dims nothing), so a row
    // travelling on past one, or lying across one it has not reached, goes behind
    // it like any other.
    //
    // The clips do a job layering cannot: they hide the part of a row that is
    // *wider than the machine* and would otherwise stick out of the far side while
    // it is still being fed into the near one.
    this.beltLayer = new Container();
    this.stationLayer = new Container();
    this._cargoLayer = new Container();
    this.runLayer = new Container();

    // **A fifth layer, over all of it: the bracket.** A parenthesis is notation
    // about the run rather than part of it, and it is meant to be in front — a
    // `ParenthesisPylon` draws its column's inner rail with the belt cut out of it,
    // so the shaft reads as passing *through* the run without needing to be behind
    // anything. The ghosts share the layer for the duller reason that an outline
    // showing where a tower will stand has to be drawn where the tower will be.
    this.bracketLayer = new Container();

    this.sheet.addChild(
      this.beltLayer,
      this.stationLayer,
      this._cargoLayer,
      this.runLayer,
      this.bracketLayer,
    );

    // Replaced wholesale by `load`; null until then so `_clearBracket` has
    // something to test.
    this.span = null;

    this.stations = this.stationCells.map((cell) => {
      const origin = this._stationOrigin(cell);

      const zone = new Dropzone({
        size: MachineTile.SIZE,
        height: STATION_HEIGHT,
        portY: MachineTile.portOffset(),
      });
      zone.position.set(origin.x, origin.y);
      this.stationLayer.addChild(zone);

      // `offered` is whether this request is using the cell. An unoffered
      // station is not a station at all this time round: no outline, and a
      // machine dropped on it goes home. `load` sets it.
      //
      // `signal` is the `SignalMast` a placed machine carries — see `_placeInCell`.
      // Null while the cell is empty, which is also what makes `_announce` safe on
      // a station nothing is standing in.
      return { cell, zone, origin, machine: null, signal: null, offered: true };
    });

    this.segments = [];
    this._rebuildSegments();
  }

  // Stands on the deck, above everything the deck is made of and **below anything
  // standing in it** — the layer itself is cut in `_buildRun`, where its place in
  // the stack is the point and can be read against the three around it.
  //
  // Still **under the wall**, which is added after the whole run and draws over it.
  //
  // Everything that travels the deck shares this one band: the row itself, and
  // whatever leaves it on the way to the scale. A box crossing the bore has to
  // pass *behind* the pipe's strokes — they are the heaviest line on the sheet
  // and they are what the crossing is read against — so a member detached
  // mid-discharge has to land here. Handing it to `this.sheet` instead would
  // `addChild` it on top of the very wall it is supposed to be going through.
  _buildConsist() {
    this.consist = new Consist(this._stage, { label: this._request.label ?? 'x' });
    this._cargoLayer.addChild(this.consist);
  }

  // **The far side of the equals sign.** A rule across the sheet with a pipe
  // through it, and the scale the run's output is weighed on. See Tally.
  //
  // Everything it needs is the paper it has to fit in: how far the rule runs
  // above and below the deck, how much sheet is left to its right, and how far
  // the pipe has to reach back to meet the run.
  _buildTally() {
    this.tally = new Tally({
      rise: BELT.deckY - SHEET.topMargin,
      depth: SHEET.height - SHEET.margin - BELT.deckY,
      width: SHEET.width - SHEET.margin - TALLY.x,
      reach: TALLY.x - this._lastAxisX(),
      capacity: TALLY.capacity,
    });

    this.tally.position.set(TALLY.x, BELT.deckY);
    this.sheet.addChild(this.tally);
  }

  // The axis of the barrel at the very end of the run. The pipe's mouth reaches
  // back to it, which is the same relationship a mounted machine's inlet stub
  // has with the barrel feeding it — so cargo is inside the pipe before it runs
  // out of belt, on a board that draws no ground for it to cross.
  _lastAxisX() {
    return BELT.x + this.cells * BELT.cellPitch + ConveyorBelt.OUTER_RADIUS;
  }

  // **The scale taken off, and a plane put behind the bore in its place.**
  //
  // The wall stays and so does the hole in it: a box still runs out to the
  // entrance, still crosses, and a crate still opens at the mouth and sends what
  // it is worth over one box at a time. What changes is only what a box lands
  // *on*. A scale takes it and stands it in a course; a plane has nowhere to put
  // a box — a mark is a place, not a pile — so the box goes and the **mark rises
  // by one**.
  //
  // **Why a plane says something a scale cannot.** A run is a function evaluated
  // once: something went in, the chain acted on it, something came out. A scale
  // can only report how much came out. The mark stands at `(input, count)`, so
  // it says how much came out **of what went in** — and the clear paper either
  // side of it is the other inputs the same chain could have been given, which is
  // the whole of why this is worth drawing.
  //
  // **The mark is never filled here.** Open means a coordinate that has been
  // named and filled means one that has been *met*, and nothing on this board
  // meets it yet: there is no line drawn through it. When the chain can be
  // plotted as a function of x rather than evaluated at the one value the consist
  // carries, the line will pass through this point and `Plot` will ink it in —
  // which is the mechanism already sitting in that component waiting for a
  // caller. Until then the run marks a place and does not claim to have met it.
  //
  // Three consequences:
  //
  // - **Plotting needs the bore, so it turns resolving *on*** rather than off
  //   (see `_setResolving`). The boxes crossing are what raises the mark; a
  //   plotting request that did not discharge would have nothing to count.
  // - **The window depends on the request**, so this is a rebuild and not a
  //   `visible` flag: a plane wide enough for every request would be too small to
  //   read any of them. `_buildVariableLegend` is remade per request for the same
  //   reason and this sits beside it in `load`.
  // - **The legend stays on the sheet** and has to. It is what a crate opens
  //   into, and with the readout gone it is also the only thing left stating what
  //   the unknown is worth — which is the x the mark stands at.
  _buildPlot(request) {
    this.plane?.removeFromParent();
    this.plane?.destroy({ children: true });
    this.plane = null;
    this.mark = null;
    this._marked = 0;

    this._plotting = Boolean(request.plot);

    // The rule and the bore either way; the post, the plate and the readout only
    // when something is being weighed on them. See `Tally.weighing`.
    if (this.tally) this.tally.weighing = !this._plotting;
    if (!this._plotting) return;

    if (!this.tally) {
      throw new Error('A plotted answer is read off boxes crossing the bore, and this board has no wall');
    }

    const window = this._plotWindow(request);
    const unit = this._plotUnit(window);

    this.plane = new CoordinatePlane({
      xRange: [window.xMin, window.xMax],
      yRange: [window.yMin, window.yMax],
      unit,
      majorEvery: SchematicScene.PLOT.majorEvery,

      // A numeral at every unit needs room for one. Below `crowdedUnit` they stop
      // being a scale and become a ruled band of type, so the figures thin out to
      // the heavy lines and the graduations carry the counting.
      labelEvery: unit >= SchematicScene.PLOT.crowdedUnit ? 1 : SchematicScene.PLOT.majorEvery,

      // **The paper under it.** The sheet's dot grid runs beneath everything on
      // it, and a graph read against two rulings at once is a graph nobody can
      // read — the dots fall between the plane's own lines and the eye joins them
      // up. The bench does not need this because it hides the sheet's grid
      // outright; a plane sharing a sheet with a run cannot.
      ground: true,
    });

    // **Placed by measurement, against the panel rather than the origin.** Only
    // the built plane knows how wide its own numerals are — and on a quadrant-one
    // window they hang outside the ruling on exactly the two sides that face the
    // corner. Measured here rather than reserved exactly, so the drawing lands
    // where it is meant to whatever the figures come out at.
    const corner = this._plotCorner();
    const bounds = this.plane.getLocalBounds();

    this.plane.position.set(
      Math.round(corner.left - bounds.x),
      Math.round(corner.bottom - (bounds.y + bounds.height)),
    );
    this.sheet.addChild(this.plane);

    // The mark, standing on the axis at the input with nothing counted yet. It
    // exists before the run because the run is what *moves* it: a value starting
    // at zero and climbing is the drawing, and a mark that appeared part-way up
    // would be an answer arriving rather than one being counted out.
    this.mark = new PlotPoint({ plane: this.plane, x: this._plotInput(), y: 0 });
    this.plane.addChild(this.mark);
  }

  // **Where the plane stands, and it is a corner rather than a box.** The
  // drawing area's bottom-right, brought in by `originGap` on both sides: clear
  // of the wall's rule to the left of it, clear of the bottom of the sheet
  // underneath. Everything the plane draws is up and to the right of here, which
  // is the whole reason the window is quadrant one — a run produces a count and
  // an input, and neither of them is ever negative.
  //
  // **This is the panel's bottom-left corner, not the origin's** — see
  // `PLOT.originGap`. The plane is positioned against it by measurement in
  // `_buildPlot`, because only the built plane knows how wide its own numerals
  // are.
  _plotCorner() {
    const { originGap } = SchematicScene.PLOT;

    return {
      left: TALLY.x + originGap,
      bottom: SHEET.height - SHEET.margin - originGap,
    };
  }

  // The paper the *ruling* has to grow into.
  //
  // **The panel is inset `originGap` from the drawing area on all four sides**,
  // not only the two it is anchored to: the sheet frames its drawing with a
  // hairline of its own, and a second one a few pixels inside it reads as a
  // mistake rather than as a panel. Off that, the panel's own margin and the
  // arrowheads come off the far sides, and the reserved numerals off the near
  // ones.
  _plotExtent() {
    const { reserve, originGap } = SchematicScene.PLOT;
    const corner = this._plotCorner();
    const clear = CoordinatePlane.OVERSHOOT + CoordinatePlane.GROUND_PAD;

    return {
      width: SHEET.width - SHEET.margin - originGap - corner.left - reserve.left - clear,
      above: corner.bottom - reserve.bottom - (SHEET.topMargin + originGap) - clear,
    };
  }

  // What goes in, as a number. A run is a function of what the consist starts
  // as, so this is the x the mark stands at — for a request that hands over one
  // crate, it is what the legend says the crate is worth.
  _plotInput() {
    return valueOf(this._request.in, this.unknownWorth);
  }

  // **The window is derived from the request, then widened to fill the paper.**
  //
  // Two values have to be on it — what goes in, and what was asked for — each
  // with a margin of clear paper past it. That gives a window that is tall and
  // thin, because a run turns a small input into a larger answer: for `x -> 10`
  // with the unknown worth two it is three units across and twelve up.
  //
  // So the **height decides the unit** and the leftover width is given back to
  // the x range rather than left as margin. That is not only cosmetic — the extra
  // room is other inputs the same chain could have been given, which is the one
  // thing a plane can say and a scale cannot.
  _plotWindow(request) {
    const { xPad, yPad } = SchematicScene.PLOT;

    const input = this._plotInput();
    const target = request.out ? valueOf(request.out, this.unknownWorth) : 0;

    const window = {
      xMin: 0,
      xMax: Math.max(1, Math.ceil(input) + xPad),
      yMin: 0,
      yMax: Math.max(1, Math.ceil(target) + yPad),
    };

    const across = Math.floor(this._plotExtent().width / this._plotUnit(window));
    window.xMax = Math.max(window.xMax, across);

    return window;
  }

  // The largest whole pixel that fits the window in that corner, and **never
  // larger than a carrier**: one unit is one box is what the rest of the board
  // counts in, and a plane whose squares were bigger than the things it counts
  // would be claiming a scale it does not have. On the live board it comes out at
  // 28 — just under a carrier, and what is left of the corner once the numerals
  // have their room.
  _plotUnit(window) {
    const { minUnit } = SchematicScene.PLOT;
    const { width, above } = this._plotExtent();

    // Quadrant one, so each span is its own maximum. A window with no extent on
    // an axis constrains nothing there.
    const per = (room, units) => (units > 0 ? room / units : Infinity);

    const unit = Math.min(per(width, window.xMax), per(above, window.yMax));

    return Math.max(minUnit, Math.min(GRID_UNIT_SIZE, Math.floor(unit)));
  }

  // **What becomes of a box once it is through the bore**, and the one line where
  // the two readouts differ. Everything up to here — the run-out, the entrance,
  // the crossing, a crate opening at the mouth — is the same on both boards.
  _receive(box) {
    if (!this._plotting) return this.tally.admit(box);

    return this._raiseMark(box);
  }

  // **The box going and the mark rising are one event on one beat**, which is
  // what says the height is where the box went. Started together rather than in
  // turn, the same way a machine's turn starts its three moves together.
  //
  // A negative box lowers the mark, and a **part-box moves it part of the way**, by the
  // same rule the scale weighs on: `Tally.valueOf` is the one place that knows what a box
  // crossing is worth, and it is a static so that both readouts can ask it. It was
  // `signOf` — which is the right question for *which way* and the wrong one for *how
  // much*, and the two stopped being the same number when a box could be worth part of one.
  async _raiseMark(box) {
    this._marked = snap(this._marked + Tally.valueOf(box));

    // **The paper is the cap**, the way the scale's rating is — a count past the
    // top rule parks the mark on it rather than climbing off the drawing.
    // `_marked` still holds the true number, and nothing reads the mark to grade:
    // `booth.js` reads `contents`.
    const height = Math.min(this._marked, this.plane.yMax);

    await Promise.all([
      this._retire(box),
      this.mark.moveTo(this.mark.coordinate.x, height, { duration: SchematicScene.PLOT.riseMs }),
    ]);
  }

  // A box that has been counted, going. It fades where it stands rather than
  // travelling anywhere: it has already made its crossing, and moving it again
  // would be a second journey to nowhere.
  async _retire(box) {
    await tween(box, { alpha: 0 }, SchematicScene.PLOT.riseMs);

    box.removeFromParent();
    box.destroy({ children: true });
  }

  // Redraws the run as one belt per unbroken stretch of open cells. An empty
  // board is a single conveyor the whole length of the run; a machine in a cell
  // splits the belt it was standing on in two.
  //
  // Called whenever occupancy changes, which is cheap enough to do wholesale: a
  // run is at most five belts and nothing is placed while the drive is turning.
  _rebuildSegments() {
    for (const { belt } of this.segments) {
      belt.removeFromParent();
      belt.destroy({ children: true });
    }
    this.segments = [];

    const occupied = new Set(
      this.stations.filter((station) => station.machine).map((station) => station.cell),
    );

    // One pass, closing the current stretch at every machine and at the end of
    // the run. `cell === this.cells` is the sentinel that closes the last one.
    let from = null;
    for (let cell = 0; cell <= this.cells; cell++) {
      const open = cell < this.cells && !occupied.has(cell);

      if (open && from === null) from = cell;

      if (!open && from !== null) {
        this.segments.push(this._buildSegment(from, cell - from));
        from = null;
      }
    }
  }

  _buildSegment(from, count) {
    const belt = new ConveyorBelt({
      cells: count,
      cellPitch: BELT.cellPitch,
      direction: SchematicScene.RUN_DIRECTION,
    });
    belt.position.set(BELT.x + from * BELT.cellPitch, BELT.deckY);
    this.beltLayer.addChild(belt);

    return { from, count, belt };
  }

  // The centre of cell `i` in sheet coordinates. Computed against the run as a
  // whole rather than asked of any one segment, so a cell has the same place
  // whether a conveyor is standing in it or a machine is.
  _cellX(cell) {
    return BELT.x + ConveyorBelt.OUTER_RADIUS + (cell + 0.5) * BELT.cellPitch;
  }

  // Where a machine standing in cell `i` has its top-left corner, in sheet
  // coordinates. Integer, because a placement target that reports fractions is
  // what the rounding trap in Dropzone.getOriginIn exists to prevent.
  _stationOrigin(cell) {
    return {
      x: Math.round(this._cellX(cell) - MachineTile.SIZE / 2),
      y: MACHINE_TOP,
    };
  }

  // Where a machine's operand block stands, in the run layer's own space. Both
  // the machine and the travelling boxes live there, so a fold needs no
  // coordinate conversion beyond the one `detach` already does.
  //
  // **Read off the live block, not rebuilt from constants.** There are two
  // drawings of a held value and they rest in different places — an `Operand`
  // clears the tile's top edge by `OPERAND_LIFT`, a `HopperLoad` stands on the
  // hopper's lip — so asking the machine where it put the thing is the only
  // answer that stays true for both. The fallback is the `Operand` position, for
  // a station whose machine holds a value with no drawing (a fractional `+½`).
  _operandAnchor(station) {
    const block = station.machine?.operand;

    return {
      x: station.origin.x + (block ? block.x : MachineTile.SIZE / 2),
      y: station.origin.y + (block ? block.y : -MachineTile.OPERAND_LIFT),
    };
  }

  // **The stretch of run that feeds a machine**: everything between it and the
  // nearest machine standing to its left, or the head of the run if there is none.
  //
  // That is the deck that turns while this machine takes its turn — the run it is
  // about to take its left-hand operand off. Everything downstream is holding
  // still, and everything upstream of the previous machine was dealt with by the
  // previous machine. Between the signal and this, a turn of the run says both halves
  // of what it means: the rings pick out *which* machine, and the moving belt picks
  // out *what it is about to take*.
  //
  // **The nearest machine to the left, spent or not.** A machine standing in the
  // run is a break in it whether or not it has already acted, so this reads
  // `stations` rather than the chain.
  _feedSegments(station) {
    const previous = this.stations
      .filter((other) => other.machine && other.cell < station.cell)
      .pop();

    const from = (previous ? previous.cell : -1) + 1;
    const to = station.cell - 1;

    return this.segments.filter(({ from: at, count }) => at <= to && at + count - 1 >= from);
  }

  _setFeedTurning(station, turning) {
    for (const { belt } of this._feedSegments(station)) belt.setTurning(turning);
  }

  // The conveyors strictly between two stations — the stretch an operand travels
  // over, and so the stretch that has to be seen running backwards when it is
  // handed back.
  //
  // A segment spans a range of cells rather than sitting in one, so this is an
  // overlap test. Both ends are stations holding a machine (that is what a fold
  // is), so neither can fall inside a segment and the strictness takes care of
  // itself.
  _segmentsBetween(fromCell, toCell) {
    const low = Math.min(fromCell, toCell);
    const high = Math.max(fromCell, toCell);
    return this.segments.filter(({ from, count }) => from < high && from + count - 1 > low);
  }

  // An opening row for what went in, one row per cell that can hold an
  // operation, and a footing for what comes out. One cell is one row, which is
  // the whole reason the pitch is a machine wide.
  _buildLedger() {
    this.ledger = new Ledger({
      columns: [34, 34, 56],
      rows: this.stationCells.length + 2,
      header: Ledger.HEADER_HEIGHT,
      footing: true,
    });
    this.ledger.position.set(LEDGER.x, LEDGER.y);
    this.sheet.addChild(this.ledger);

    // The two columns run in opposite directions, and saying so is the only
    // thing on the sheet that explains the game.
    this.ledger.placeInHeader(COLUMN.did, Ledger.directionMark({ down: true }));
    this.ledger.placeInHeader(COLUMN.undo, Ledger.directionMark({ down: false }));
  }

  _buildLever() {
    this.lever = new DriveLever();
    this.lever.position.set(LEVER.x, LEVER.y);
    this.sheet.addChild(this.lever);

    // **The lever is a demonstration now, not the way out.** It used to be the only
    // thing that could produce an answer, so leaving was gated on having thrown it;
    // the answer is worked out by `evaluate` and printed by the press in the room,
    // so throwing it is *watching what the chain does* rather than doing it. RETURN
    // is open from the first frame — see `_buildReturn`.
    this.lever.on('driverthrown', () => this.runDrive());
  }

  // **What an unknown is worth**, in the sheet's top-right, stated in carriers
  // rather than in a sentence about carriers: one variable carrier, an equals
  // sign, and the five it stands for.
  //
  // This is the sheet's *key*, which is the band's job. Only one thing fits in
  // this margin, and between "what you are aiming at" and "what the thing on the
  // belt is worth", only the second is unavailable anywhere else — the customer is
  // still holding the request up at the window.
  //
  // Right-aligned off its own measured row rather than a typed-in x, because the
  // row's length depends on the `=` glyph's metrics.
  //
  // **Rebuilt for every request, not built once.** Two reasons, and either alone
  // would be enough: what an unknown is worth is the request's to say, and a
  // legend that has been *spent* stays spent — `compact()` is one-way, so a
  // board that kept its first legend would greet every later request with a
  // claim already made and never state it again.
  //
  // It is hidden outright when no crate appears on either side of the request, or
  // when the request is not being resolved. A key for something that is not on
  // the paper is worse than no key: the third lesson is about the order two
  // machines run in, and an unknown standing in the corner of it is a question
  // nobody asked. The same is true of what an unknown is *worth* on a request
  // that never opens one — a crate never reaches the wall, so a number in the
  // corner would be answering a question this request doesn't ask, on a board
  // whose whole third lesson is that the two shapes can be told apart without it.
  // `unknownWorth` still reads off this legend regardless — grading needs the
  // number whether or not it is drawn — so the legend is still built with the
  // right claim, only kept off the paper.
  _buildVariableLegend() {
    this.variableLegend?.removeFromParent();
    this.variableLegend?.destroy({ children: true });

    this.variableLegend = new VariableLegend(this._stage, {
      displayMode: this._request.displayMode ?? VariableTile.DEFAULT_DISPLAY_MODE,
      ...(this._request.worth === undefined ? {} : { units: this._request.worth }),
      ...(this._request.label === undefined ? {} : { symbol: this._request.label }),
    });

    const hasCrate =
      (this._request.in?.crates ?? 0) > 0 || (this._request.out?.crates ?? 0) > 0;

    this.variableLegend.visible = hasCrate && (this._request.resolve ?? true);

    // Measured off the **drawn row**, not the container's bounds: a legend
    // reserves padding around itself for the attention ring, which is invisible
    // until it is pulsed and would otherwise push the row off the top of the
    // paper and in from the right by ten on each side.
    const last = this.variableLegend.units.at(-1);
    const rowWidth = last ? last.x + last.unitSize : this.variableLegend.width;
    const rowHeight = this.variableLegend.key.unitSize;

    // Centred in the band the border actually leaves, not in the whole margin:
    // the ruled border and its zone ticks occupy the first few pixels of the
    // paper, so measuring from 0 puts the row through them.
    this.variableLegend.position.set(
      Math.round(LEGEND.right - rowWidth),
      Math.round((Sheet.BORDER_INSET + SHEET.topMargin - rowHeight) / 2),
    );
    this.sheet.addChild(this.variableLegend);
  }

  // The way out, when there is somewhere to go back to.
  //
  // **It is a button on the table, not a control on the drawing.** A wordless
  // control in the sheet's own corner would read as part of the apparatus, which
  // is what a board carrying no words is supposed to achieve — but it would also
  // put a way of leaving *inside* the thing you are working on, in a corner the
  // variable legend already wants. Off the paper it says what it is by where it
  // stands, which is what let it drop its own last word: a caret, not `RETURN`.
  //
  // **Top centre**, clear of the sheet on every side rather than boxed into the
  // table at its right — `layout.js` opened the strip above the paper for
  // exactly this. It still reads as tooling and not apparatus; only which side
  // of the paper it stands clear on has changed.
  //
  // Added to the scene rather than the sheet, so it stays on the table and does
  // not travel with the paper the way the legend and the lever do.
  //
  // **It is open from the first frame, and it used to be gated on the drive.**
  // While the lever was the only thing that could produce an answer, leaving
  // without throwing it meant leaving with `contents` still equal to `request.in`,
  // so RETURN staying dim was the honest statement that there was nothing to hand
  // over yet. That is no longer true: the chain is worked out by `evaluate` the
  // moment anything asks, so a board with a machine on it has an answer whether or
  // not anybody watched it run — and a control that refused to let the player leave
  // until they had watched an animation would be charging them for the
  // demonstration.
  _buildReturn() {
    this.returnButton = new DebugButton({
      glyph: DebugButton.GLYPH.CARET,
      width: RETURN.width,
      height: RETURN.height,
    });
    this.returnButton.position.set(RETURN.x, RETURN.y);
    this.addChild(this.returnButton);

    this.returnButton.on('pressed', () => this.emit('schematicclosed', this));
  }

  // **Put the board back the way the request handed it over.** It is `load` on the
  // same request — every machine back to the tray, stations re-shown, consist
  // reloaded, ledger cleared, lever and bracket reset — which is exactly what a
  // refused delivery already did from the room. The board could only be cleared by
  // *failing* until now, and a player who put the wrong machine down had to hand
  // the wrong answer over to get their board back.
  //
  // **It stands beside RETURN, and that pairing is the argument for both.** Same
  // row, same height, same register: tooling on the table, off the paper. One
  // leaves, one starts over, and neither is part of the drawing — which is what
  // lets them carry a mark at all (see `_buildReturn`).
  //
  // **The glyph is the whole of it.** RETURN dropped its own word for a caret; a
  // reset that came back carrying `RESET` would be reopening a question this board
  // has already answered. A circle that does not quite close, with a head where it
  // comes back on itself, says *put this back* without a caption.
  //
  // **It is the one control that must not survive the drive.** RETURN can be
  // pressed mid-run because leaving only hides a board that goes on animating;
  // this *destroys* what the run is animating — `_clearPlaced` takes the machine
  // tiles with it — so it is disabled for the duration and `load` gives it back,
  // the same explicit restore RETURN gets.
  _buildReset() {
    this.resetButton = new DebugButton({
      glyph: DebugButton.GLYPH.CYCLE,
      width: RESET.width,
      height: RESET.height,
    });
    this.resetButton.position.set(RESET.x, RESET.y);
    this.addChild(this.resetButton);

    this.resetButton.on('pressed', () => {
      if (this._driving) return;
      this.load(this._request);
    });
  }

  // A reminder of what the customer asked for, stuck to the table in the
  // sheet's own corner. Built once and always present, the way the lever and
  // the legend are; `load` is what keeps it in step with whichever request is
  // current, and hides it outright for a request with no `out` — `game.html`'s
  // own default request is exactly that, a board nobody is asking anything of.
  //
  // Added to the scene rather than the sheet for the same reason RETURN is:
  // it is table furniture, not part of the drawing, and it should not travel
  // if the sheet ever does.
  _buildRequestNote() {
    this.requestNote = new RequestNote(this._stage);
    this.requestNote.position.set(REQUEST_NOTE.x, REQUEST_NOTE.y);
    this.addChild(this.requestNote);
  }

  // ------------------------------------------------------------------- state
  //
  // Everything a request changes about the board, in one place. Called from the
  // constructor and again for every retry and every new customer, so it has to
  // put the board back to a state the player can start from — it may never
  // assume the board is already empty, because the commonest caller is a retry
  // on a chain that failed.
  load(request, { machines = [] } = {}) {
    this._request = request;

    // Hidden outright for a request with no `out` — the note is a reminder of
    // what was asked, and a board asking nothing (`game.html`'s own default
    // request) has nothing for it to say.
    if (this.requestNote) {
      this.requestNote.visible = Boolean(request.out);
      if (request.out) this.requestNote.setRequest(request);
    }

    this._driving = false;

    // A run abandoned part-way through a machine leaves the row masked. Nothing
    // else puts the clip back, and a board that loads with one still on it draws
    // no cargo at all.
    this._unclipConsist();

    // Which cells this one opens, and what its unknown is worth. Both are the
    // request's to say and both have to be settled before the board is dressed:
    // `_clearPlaced` puts every zone back to whatever is offered *now*, and the
    // legend is what the run will spend when a crate reaches the wall.
    this._setOfferedStations(request.stations ?? this._defaultStations);
    this._buildVariableLegend();

    // **Whether the answer is plotted rather than weighed.** After the legend,
    // which is where what an unknown is worth is stated — the plane's window is
    // measured in units and a crate is only worth something once the legend says
    // so — and before `_setResolving`, which it overrules.
    this._buildPlot(request);

    // **Whether this request is resolved, or only built.** See `_setResolving`.
    // It has to come after the legend, because what the scale is asked for is
    // stated in units and a crate is only worth something once the legend says
    // so.
    this._setResolving(request);

    // **Whether a machine shows its working.** Read here rather than held from the
    // constructor so a lesson can ask for the bubble and the ones after it can
    // decline: the first sight of an operator wants the mechanism spelled out, and
    // the fourth time the player meets it the bubble is a delay. Costs the board
    // nothing either way — unlike the tally, there is no geometry riding on it.
    this._machinations = request.machinations ?? this._machinationsDefault;

    this._clearPlaced();
    this._clearBracket();
    this._buildTray(request.tray ?? []);

    // The scale keeps what it weighed until somebody asks for something else.
    this.tally?.clear();

    // Crates take their label **and their face** when they are made, so the row
    // has to be emptied before either can take effect.
    this.consist.setContents({ crates: 0, units: 0 });
    this.consist.label = request.label ?? 'x';
    this.consist.displayMode = request.displayMode ?? VariableTile.DEFAULT_DISPLAY_MODE;

    // **Kept beside `_contents`, and they are not the same thing.** `_contents` is
    // what is standing on the deck *now* and the drive rewrites it at every step;
    // `_opening` is what the request put there, and nothing touches it until the
    // next `load`. `evaluate` needs the second, so that working the chain out gives
    // the same answer whether or not the lever has already been thrown.
    this._opening = { ...request.in };

    this._contents = { ...request.in };
    this.consist.setContents(this._contents);

    this.consist.position.set(this._cellX(CRATE_CELL), BELT.deckY);

    // A fold leaves the segment it crossed running backwards, and a turn of the run
    // leaves the stretch it was feeding on, so a retry has to put every drive the
    // right way round and stop it. Both matter for the same reason: a board handed
    // a fresh request should look like one nothing has happened on yet.
    for (const { belt } of this.segments) {
      belt.setDirection(SchematicScene.RUN_DIRECTION);
      belt.setTurning(false);
    }

    this._resetLedger();
    this.lever.reset();

    // RETURN is not gated on anything any more (see `_buildReturn`), but a retry
    // still has to *re-enable* it: `runDrive` freezes the board and the button is
    // the one control that has to survive that, so a request loaded on top of a
    // spent run gets it back explicitly rather than by having never lost it.
    if (this.returnButton) this.returnButton.enabled = true;

    // And RESET, which loses it for a different reason: it is disabled *for* the
    // drive because it would tear down what the drive is animating. A load is the
    // end of that, whether the run finished or the player never started one.
    if (this.resetButton) this.resetButton.enabled = true;

    // A chain the player was given rather than built. Nothing produces these
    // yet; the option exists so that when a docket arrives with a machine
    // already on it, it goes in through the same door a dropped one does.
    for (const spec of machines) this._placeGiven(spec);

    // After the given machines, and after `lever.reset()` put the handle back —
    // reset re-enables it, so this has the last word on whether it may be thrown.
    this._syncLever();
  }

  // **Whether the drive may be thrown at all.**
  //
  // A request may say `requiresFilledStations`, which means the run is not an
  // expression until every cell it opened holds a machine. That is what stops a
  // request whose answer is the identity — `x → x`, where a `+2` and a `−2` undo
  // each other — from being satisfied by throwing the lever on an empty board.
  // Grading cannot be what catches it: `utils/request.js` deliberately never looks
  // at what was placed, because `1 → 4` is `×4` or `+3` or `×2` twice and refusing
  // the long way round would be a rule the board never advertised.
  //
  // **It gates the lever rather than refusing the run**, so the board says it with
  // a mechanism instead of a message: an unloaded run has nothing to drive, the
  // handle does not move, and the cursor stops offering. A disabled lever has no
  // distinct *drawing*, which is the thing to watch when playing it — see the
  // rough edges.
  get _chainReady() {
    if (!this._request?.requiresFilledStations) return true;
    return this.stations.every((station) => !station.offered || station.machine);
  }

  _syncLever() {
    const ready = this._chainReady;

    this.lever.enabled = ready && !this.lever.thrown;
    this.lever.cursor = this.lever.enabled ? 'pointer' : 'default';
  }

  // **Which of the run's cells this request opens.** Undefined means all of
  // them; a count takes that many from the middle, for the reason the station
  // cells are derived from the middle in the first place — a lone open cell at
  // the head of the run reads as a chain that was never finished.
  //
  // Nothing about the belt changes. An unoffered cell is plain conveyor, which
  // is exactly what an offered-but-empty one is too: the run only breaks where a
  // machine actually stands.
  _setOfferedStations(count) {
    const all = this.stations.length;
    const offered = count === undefined ? all : Math.max(0, Math.min(all, count));
    const from = Math.floor((all - offered) / 2);

    this.stations.forEach((station, i) => {
      station.offered = i >= from && i < from + offered;
    });
  }

  // **Whether this request is resolved, or only built.**
  //
  // `resolve: false` takes the whole far side of the equation off the paper —
  // the rule, the bore and the scale behind it, all of which are one `Tally` —
  // and the run simply ends at the exit cell. `resolve: true` puts them back and
  // the answer is carried through the bore and counted onto the plate.
  //
  // **It is a request's to say, unlike the tally itself.** Whether the board
  // *has* a scale is fixed when the scene is built, because the wall costs the
  // run two cells and `load` cannot rebuild the belt, the segments, the stations
  // and the dropzones. Whether a request *uses* the one that is there costs
  // nothing: the run is seven cells either way, and the cells the wall paid for
  // stay paid whether or not it is drawn. So a page opts in to the apparatus and
  // a request opts in to the act.
  //
  // **The default is on**, so a board handed a request that says nothing keeps
  // the scale it was built with — `game.html` and the harnesses have never said
  // anything and should not have to start.
  //
  // The scale is then asked for exactly what the customer asked for, in boxes:
  // `valueOf` is the same arithmetic grading does, so the denominator under the
  // foot and the verdict can never quote two different numbers. A request with
  // no `out` (the default one) states no target and the readout falls back to
  // the scale's rating.
  // **Plotting turns resolving on rather than off.** The mark is raised by boxes
  // crossing the bore, so a plotting request has to discharge — it is a different
  // thing to land *on*, not a different ending. What comes off instead is the
  // scale behind the wall; see `_buildPlot` and `Tally.weighing`.
  _setResolving(request) {
    this._resolving = (this._plotting || (request.resolve ?? true)) && Boolean(this.tally);

    if (!this.tally) return;

    this.tally.visible = this._resolving;
    this.tally.setTarget(request.out ? valueOf(request.out, this.unknownWorth) : null);
  }

  // What the sheet says an unknown is worth, for whoever is grading. Read off
  // the legend rather than off the request, because the legend is the thing
  // making the claim — and it is the same number the wall opens a crate into.
  get unknownWorth() {
    return this.variableLegend?.unitCount ?? 0;
  }

  _clearPlaced() {
    let emptied = false;

    for (const station of this.stations) {
      if (station.machine) {
        station.machine.removeFromParent();
        station.machine.destroy({ children: true });
        station.machine = null;
        // Destroyed with the tile it hangs off, but the station must stop pointing
        // at it — `_announce` guards on this being there.
        station.signal = null;
        emptied = true;
      }
      station.zone.visible = station.offered;
    }

    // Every cell is open again, so the run closes back up into one belt. Guarded
    // because the constructor's own `load` runs against a board that was never
    // built on, and redrawing five belts to arrive at the same five is waste.
    if (emptied) this._rebuildSegments();
  }

  _resetLedger() {
    if (!this.ledger) return;

    // The opening balance is drawn, not written. What goes in the cell depends
    // on what went in: a crate when the run starts on an unknown, a carrier when
    // it starts on plain ones.
    this.ledger.place(OPENING_ROW, COLUMN.did, this._openingGlyph());
    this.ledger.setCell(OPENING_ROW, COLUMN.carried, expressionOf(this._contents, this.consist.label), {
      italic: this._contents.crates > 0,
      size: Ledger.SMALL_FONT_SIZE,
    });

    for (let i = 0; i < this.stations.length; i++) {
      this.ledger.setCell(OPENING_ROW + 1 + i, COLUMN.carried, null);
    }

    this._recordPlacements();
  }

  // `place` centres what it is given, and a Crate is drawn upward from its base,
  // so it needs nudging down by half its height. A unit is a plain square drawn
  // at the size the table has room for — the same mark the Legend puts a `= 1`
  // beside, which is what says what it is worth.
  _openingGlyph() {
    if (this._contents.crates > 0) {
      const crate = new Crate({ label: null, width: 14, height: 11 });
      crate.y = crate.crateHeight / 2;
      return crate;
    }

    const unit = new UnitTile(this._stage);
    unit.eventMode = 'none';
    unit.scale.set(11 / UnitTile.SIZE);
    unit.pivot.set(UnitTile.SIZE / 2, UnitTile.SIZE / 2);
    return unit;
  }

  // An empty cell leaves ruled space rather than a placeholder, so the record
  // visibly fills as the run is built.
  _recordPlacements() {
    if (!this.ledger) return;

    this.stations.forEach((station, i) => {
      const machineFunction = station.machine?.machineFunction;

      this.ledger.setCell(
        OPENING_ROW + 1 + i,
        COLUMN.did,
        machineFunction ? `${machineFunction.operator}${machineFunction.number}` : null,
        { bold: true },
      );
    });
  }

  // -------------------------------------------------------------- the tray
  //
  // The machines live outside the sheet while they are still cards, so a drag
  // never crosses coordinate spaces mid-gesture. They are drawn legless like
  // every other part here: nothing on this board stands on a floor, because the
  // board has no ground line.

  _buildTray(specs) {
    this._trayLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    this._homePositions.clear();

    // Destroyed with the layer above, so this only has to stop pointing at them.
    this._bracketCards = [];

    // Centred on the sheet, so the row stays balanced whatever the machine
    // count is — two cards on offer sit as squarely as four.
    const rowWidth = specs.length * CARD.width + Math.max(0, specs.length - 1) * CARD.gap;
    let cardX = SHEET.x + Math.round((SHEET.width - rowWidth) / 2);

    for (const spec of specs) {
      // **A bracket takes a whole card's slot and puts two halves in it.** They are
      // authored as halves rather than as a card that tears (see `ParenthesisCard`),
      // so nothing is created or reparented mid-drag — which is the constraint every
      // handover on this board is shaped around.
      if (spec.parenthesis) {
        this._buildBracketCards(cardX);
        cardX += CARD.width + CARD.gap;
        continue;
      }

      // Drawn mounted here in the tray, not only once it lands: what the player
      // picks up has to be what they place, or the shape changes under their
      // hand mid-gesture.
      const machineTile = new MachineTile(this._stage, { legs: false, operand: true, mounted: true });

      // The card hangs off the tile rather than sitting under it, so dragging a
      // machine picks the whole card up with it.
      const card = new MachineCard({ width: CARD.width, height: CARD.height });
      machineTile.attachCard(card);

      const inset = card.inset(machineTile.unitSize, machineTile.tileHeight);
      const home = { x: cardX + inset.x, y: CARD.y + inset.y };
      machineTile.position.set(home.x, home.y);
      machineTile.on('tiledragend', this._onMachineDrop, this);
      this._trayLayer.addChild(machineTile);
      machineTile.addMachineFunction(new MachineFunction(spec));

      // **On the table a machine names what it holds; in the run it draws it.**
      // A card is a part being chosen, so `+3` is the whole statement — boxes
      // standing in a throat are a quantity nothing is being done to yet, and on
      // a 168px card a `+3` stood sixty pixels off the top edge. The material
      // comes back the moment it is dropped into a cell, where the row is about
      // to meet it. See `MachineTile.setLoadVisible`.
      machineTile.setLoadVisible(false);

      this._homePositions.set(machineTile, home);
      cardX += CARD.width + CARD.gap;
    }
  }


  // ------------------------------------------------------------- the bracket
  //
  // **The one piece of notation on this board.** The run happens in precedence
  // order and says so by doing it — `x + 3 × 2` is `x + 6`, because the `×` folds
  // the `+`'s operand before the consist has moved — and a bracket is how the
  // player says *do the `+` first anyway*. The drawings are all in
  // `components/parenthesis/`; what lives here is where one may go, what happens
  // when one is dropped, and what a placed one does to the order of the run.
  //
  // **A closed span changes exactly one thing: `bracketDepth`.** Everything else —
  // the belt, the stations, the cargo, the ledger, the grading — is untouched, and
  // a board with no bracket card in its tray runs precisely as it did.

  // The two torn halves, laid in one machine card's slot. The left one opens the
  // bracket and the right one closes it, and **the closer is inert until the opener
  // is down**, because a bracket that closes before it opens is not one.
  _buildBracketCards(cardX) {
    const left = new ParenthesisCard(this._stage, { side: 'left' });
    const right = new ParenthesisCard(this._stage, { side: 'right' });

    left.home = { x: cardX, y: CARD.y };
    right.home = { x: cardX + ParenthesisCard.HALF_WIDTH, y: CARD.y };

    for (const half of [left, right]) {
      half.position.set(half.home.x, half.home.y);

      // Picking a half up is what asks the board where its bracket may go. `Tile`
      // emits nothing on drag start — only on the drop — so the question is hung on
      // the pointer event, which fires after `Tile`'s own listener and so cannot
      // disturb the grab offset it just measured. **The ghosts live only for the
      // span of that drag**: a stage `pointermove` starts tracking which one the
      // card is over the instant they're raised, and stops the instant `Tile` says
      // the drag is over — so nothing on the paper is ever a candidate, highlighted
      // or not, while nothing is actually being dragged.
      const onHover = () => this._updateBracketHover(half);

      half.on('pointerdown', () => {
        this._showBracketCandidates(half.side);
        this._stage.on('pointermove', onHover);
      });

      half.on('tiledragend', () => {
        this._stage.off('pointermove', onHover);
        this._onBracketDrop(half);
      });

      this._bracketCards.push(half);
    }

    // The right half goes down first, so the left's stock covers the seam rather
    // than the right's being drawn over the tear the two share.
    this._trayLayer.addChild(right, left);

    right.eventMode = 'none';
    right.cursor = 'default';
  }

  // **Where a boundary of the run stands**, in sheet coordinates: half a pitch back
  // from the cell whose left edge it is. Same arithmetic `_cellX` does and for the
  // same reason — a seam consumes exactly one pitch, so a boundary keeps its place
  // whether the run is one belt or five, and a bracket standing on one does not move
  // when a machine is placed beside it.
  _boundaryX(boundary) {
    return this._cellX(boundary) - BELT.cellPitch / 2;
  }

  // **Where a bracket may go, as cell boundaries.**
  //
  // The run is a row of parts — belt, station, belt, station, belt — and a bracket
  // lands on a part's own outer edge: an opening one on the left side of a belt or
  // the left edge of a machine, a closing one on the right side of a belt or the
  // right edge of a machine. **Those are the same places**, because a mounted machine
  // closes the seam it interrupts, so its left edge *is* the preceding belt's right
  // edge. What the two rules decide is which side each place is offered to: every
  // join can open a bracket and can close one, and the two ends of the run are one of
  // each. So the whole anchor set is the sorted list below, minus its last entry for
  // an opening bracket and minus its first for a closing one.
  //
  // **It is computed from the *offered stations*, not from what is standing in
  // them**, and that is the important part. Deriving it from `this.segments` would
  // make the legal positions depend on placement order: on an empty board the run is
  // one unbroken belt with exactly two edges, so a player who reached for the bracket
  // first could only ever enclose the entire run. An offered station is a place a
  // part *will* be, which is the honest reading and makes the set stable — the same
  // joins are on offer before the machines go down as after.
  //
  // A boundary in the middle of an unbroken stretch is still not an edge, which is
  // what keeps a span enclosing **whole parts**: `(x + 3) × 2` is expressible and
  // `(x +) 3 × 2` is not.
  _bracketBoundaries() {
    const boundaries = new Set([0, this.cells]);

    for (const station of this.stations) {
      if (!station.offered) continue;
      boundaries.add(station.cell);
      boundaries.add(station.cell + 1);
    }

    return [...boundaries].sort((a, b) => a - b);
  }

  // The edges on offer for one side of a bracket. An opening one may stand anywhere
  // but the run's far end; a closing one anywhere but its start.
  _bracketEdges(side) {
    const boundaries = this._bracketBoundaries();
    const usable = side === 'right' ? boundaries.slice(1) : boundaries.slice(0, -1);

    return usable.map((boundary) => ({
      side,
      boundary,
      x: this._boundaryX(boundary),
      deckY: BELT.deckY,
    }));
  }

  // **The affordance is a shape, and the shape is the tower itself.** Every edge a
  // bracket may go on stands the pylon that would land there, stroked and not
  // filled — `Dropzone`'s own idiom (an unoccupied station is an outline of what
  // fits) applied to the drawing that will occupy it.
  //
  // Indicators only: no `hitArea`, no pointer. Both halves are *dragged* onto their
  // edge, so a ghost is never clicked.
  _showBracketCandidates(side) {
    if (this._driving || !this.span) return;
    if (this.span.isClosed) return;
    if (side === 'left' && !this.span.isEmpty) return;
    if (side === 'right' && !this.span.isOpen) return;

    this._clearBracketCandidates();

    // A closing bracket has to stand to the right of the one that opened — a
    // parenthesis that closes before it opens, or on the spot where it opened, is
    // not one.
    const after = side === 'right' ? this.span.from.x : -Infinity;

    for (const edge of this._bracketEdges(side)) {
      if (edge.x <= after) continue;

      const ghost = new ParenthesisPylon({ side, ghost: true });
      ghost.position.set(edge.x, edge.deckY);
      ghost.edge = edge;

      this.bracketLayer.addChild(ghost);
      this._ghosts.push(ghost);
    }
  }

  _clearBracketCandidates() {
    for (const ghost of this._ghosts) {
      ghost.removeFromParent();
      ghost.destroy({ children: true });
    }
    this._ghosts = [];
  }

  // In range on both axes, then **nearest along x** — x is the only axis carrying a
  // choice, and two ghosts can both be in range where their zones overlap.
  //
  // A half's centre is also its pylon's own centreline, since the pylon is centred
  // on the half. The card lies on the table and the edges are on the paper, so this
  // is the `toGlobal`/`toLocal` round-trip every handover here makes.
  _nearestGhost(card) {
    const world = card.parent.toGlobal({
      x: card.x + card.cardWidth / 2,
      y: card.y + card.cardHeight / 2,
    });
    const centre = this.bracketLayer.toLocal(world);

    let best = null;
    let bestDistance = Infinity;

    for (const ghost of this._ghosts) {
      const dx = Math.abs(ghost.edge.x - centre.x);
      const dy = Math.abs(ghost.edge.deckY - centre.y);

      if (dx > SchematicScene.BRACKET_ACCEPT.x || dy > SchematicScene.BRACKET_ACCEPT.y) continue;
      if (dx >= bestDistance) continue;

      best = ghost;
      bestDistance = dx;
    }

    return best;
  }

  // **Hover asks the same question the drop does, on every move instead of once at
  // the end.** Whichever ghost is nearest is the one the card would actually land
  // on if released right now, so that is the one that brightens — the highlight
  // never promises an edge the drop itself would refuse.
  _updateBracketHover(card) {
    const nearest = this._nearestGhost(card);
    for (const ghost of this._ghosts) {
      ghost.hovered = ghost === nearest;
    }
  }

  // **One handler for both halves**, because the gesture is the same twice: drop a
  // half on a ghost of its own side. What differs is only which door of the span it
  // goes through, and the guards in `_showBracketCandidates` mean a half can never
  // be holding ghosts of the wrong kind.
  _onBracketDrop(card) {
    if (this._driving || !this.span) return;

    const opening = card.side === 'left';
    if (opening ? !this.span.isEmpty : !this.span.isOpen) return;

    const chosen = this._nearestGhost(card);

    if (!chosen) {
      this._clearBracketCandidates();
      tween(card, { x: card.home.x, y: card.home.y }, ParenthesisCard.RETURN_MS);
      return;
    }

    // **The tower replaces the ghost rather than growing out of it.** The span
    // builds its own full-size pylon at the edge, so every ghost — the one that was
    // aimed at included — is cleared away.
    const edge = chosen.edge;
    this._clearBracketCandidates();
    this._spendBracketCard(card);

    if (opening) {
      this.span.open(edge);

      // The run now carries an unbalanced expression, so the board wakes the other
      // half up rather than leaving it dead — but its ghosts stay off the paper
      // until it is actually picked up, the same as the half that just landed.
      const closer = this._bracketCards.find((half) => half.side === 'right');
      if (closer) {
        closer.eventMode = 'static';
        closer.cursor = 'grab';
      }

      return;
    }

    // **Closing builds the `ParenthesisLink`, and builds it idle.** The tie between
    // the two footings appears — a placed parenthesis is one piece of
    // bolted-together apparatus — and the arc across the top does not, because an
    // arc says *this bracket is doing its job right now*. Nothing throws it yet.
    this.span.close(edge);
    this._syncLever();
  }

  // A half is spent the moment its tower is down: what it carried is on the paper,
  // and a piece of card still lying on the table would read as another bracket to
  // place.
  _spendBracketCard(card) {
    card.eventMode = 'none';
    card.cursor = 'default';

    this._bracketCards = this._bracketCards.filter((half) => half !== card);

    tween(card, { alpha: 0 }, SchematicScene.BRACKET_SPEND_MS).then(() => {
      card.removeFromParent();
      card.destroy({ children: true });
    });
  }

  // A fresh span for a fresh request. The old one is destroyed with its towers and
  // its link; a retry has to put the paper back to a board nothing has happened on.
  _clearBracket() {
    this._clearBracketCandidates();

    this.span?.removeFromParent();
    this.span?.destroy({ children: true });

    this.span = new ParenthesisSpan();
    this.bracketLayer.addChild(this.span);
  }

  // **What a placed bracket means to the run**, in the terms `precedence.js` reads:
  // the two cell boundaries it stands between. Null while it is unplaced or still
  // open — a bracket that has not been closed says nothing about the order yet.
  //
  // Boundaries rather than pixels, because a boundary is a cell index and survives
  // the run being re-segmented under it, which happens every time a machine is
  // placed or lifted.
  get bracket() {
    if (!this.span?.isClosed) return null;
    return { from: this.span.from.boundary, to: this.span.to.boundary };
  }

  // **Lifting a machine out of the cell it is standing in**, on the first
  // `pointerdown` after it was placed. The cell opens, the run closes back up, and
  // from here the drag is indistinguishable from one that started in the tray —
  // which is the point: `_onMachineDrop` needs no case for where the machine came
  // from.
  //
  // **Nothing is reparented here, and that is load-bearing.** `Tile._onDragStart`
  // has already run by the time this fires — listeners go in registration order and
  // `Tile` registers its own in the constructor — and it computed the grab offset
  // against `this.parent`, which is `runLayer`. Moving the tile to another
  // container now would leave every `_onDragMove` resolving that offset in a space
  // it was never measured in, and the machine would jump out from under the cursor.
  // So it keeps dragging inside `runLayer` and the handover happens on the drop,
  // where there is no offset left to invalidate.
  _onPlacedGrab(station) {
    if (this._driving) return;

    station.machine = null;

    // The signal is a child of the tile, so it would travel with the machine and
    // still be marking a cell it no longer stands in. It is rebuilt by the
    // next `_placeInCell`, so this is the only place it has to go.
    station.signal?.removeFromParent();
    station.signal?.destroy({ children: true });
    station.signal = null;

    station.zone.visible = station.offered;

    // The cell is open again, so the two belts either side of it become one.
    this._rebuildSegments();
    this._recordPlacements();
    this._syncLever();
  }

  _onMachineDrop(machineTile) {
    const station = this.stations.find(
      (candidate) => candidate.offered && !candidate.machine && candidate.zone.accepts(machineTile),
    );

    if (station) {
      this._placeInCell(machineTile, station);
      return;
    }

    this._returnToTray(machineTile);
  }

  // Back to the card it came off. A machine dropped anywhere that is not an open
  // station goes home, whether it was dragged out of the tray or off the belt.
  //
  // **Two things have to be undone, and only for a machine coming off the belt.**
  // It is standing in `runLayer`, which is a child of the sheet, while home is a
  // position in `_trayLayer`, which is a child of the scene — so it needs the
  // `toGlobal`/`toLocal` round-trip every handover on this board makes, or it
  // jumps the width of the sheet's own origin before it starts travelling. And it
  // shed its card when it was placed, so it gets a new one: a machine standing on
  // the table without one would be the only thing there that is not on a card.
  _returnToTray(machineTile) {
    const home = this._homePositions.get(machineTile);

    if (machineTile.parent !== this._trayLayer) {
      const world = machineTile.getGlobalPosition();
      this._trayLayer.addChild(machineTile);
      machineTile.position.copyFrom(this._trayLayer.toLocal(world));
    }

    if (!machineTile.card) {
      machineTile.attachCard(new MachineCard({ width: CARD.width, height: CARD.height }));
    }

    // Back on a card, so back to naming what it holds rather than drawing it —
    // the same swap `_placeInCell` makes in the other direction.
    machineTile.setLoadVisible(false);

    tween(machineTile, { x: home.x, y: home.y }, SchematicScene.RETURN_DURATION_MS);
  }

  _placeInCell(machineTile, station) {
    station.machine = machineTile;

    // **A placed machine can be picked back up.** It stays interactive, and
    // grabbing it lifts it out of the cell — see `_onPlacedGrab`. That is what
    // makes a chain something the player can rearrange rather than something they
    // commit to one machine at a time, and it is why a wrong order no longer costs
    // the whole board.
    //
    // Registered once per placement and removed on the lift, so a machine that is
    // picked up and put down again has exactly one of these however many times it
    // has been moved.
    machineTile.once('pointerdown', () => this._onPlacedGrab(station));

    // In the run it is a machine, not a card, so the backing goes away. It comes
    // back if the machine ever returns to the tray — see `_returnToTray`.
    machineTile.shedCard();

    // And it now states what it holds in material rather than on its plate: it is
    // standing in the run, holding an operand the row is about to meet. The card
    // named it; the cell draws it.
    machineTile.setLoadVisible(true);

    // Over the belt, so its body closes the stretch it interrupts. The tray and
    // the sheet are different spaces, so the origin is the station's own.
    this.runLayer.addChild(machineTile);
    machineTile.position.set(station.origin.x, station.origin.y);

    // **How this machine will say its turn has come.** A child of the tile, so it
    // takes the machine's position and its NOMINAL-authored geometry lands where
    // the drawing's does — and so `_clearPlaced`, which destroys the tile with its
    // children, takes it away again without knowing it is there. Stowed until
    // `_announce` raises it, so a board that is never driven never draws one.
    station.signal = new SignalMast({ size: MachineTile.SIZE });
    machineTile.addChild(station.signal);

    station.zone.visible = false;

    // The cell is no longer open, so the belt that was running through it breaks
    // in two around the machine now standing there.
    this._rebuildSegments();

    this._recordPlacements();

    // This may have been the machine the drive was waiting for.
    this._syncLever();
  }

  // A machine that arrived already placed. Same door as a dropped one, minus the
  // card it never had.
  _placeGiven({ cell, operator, number }) {
    const station = this.stations.find((candidate) => candidate.cell === cell);
    if (!station || station.machine) return;

    const machineTile = new MachineTile(this._stage, { legs: false, operand: true, mounted: true });
    machineTile.addMachineFunction(new MachineFunction({ operator, number }));
    this._placeInCell(machineTile, station);
  }

  // -------------------------------------------------------------- the run
  //
  // Throwing the lever starts the drive — but **the belt is not the sequence.**
  // It is a written expression: the consist standing in the first cell is the
  // leading operand, and each machine is an operator holding its own operand. So
  // operations happen in precedence order, and `1 + 3 × 2` multiplies before it
  // adds, the way it would on paper.
  //
  // The ordering rule itself is in utils/precedence.js, with nothing Pixi in it.
  // What is left here is the choreography for the two things it can ask for.
  //
  // One property worth knowing, because it is what keeps this readable: whenever
  // the rule says `consist`, the machine it picked is the leftmost unspent one.
  // **The consist therefore never travels backwards** — it still walks the run
  // left to right exactly once. All the out-of-order motion is operands moving
  // between machines, over their heads.

  async runDrive() {
    if (this._driving) return;

    // The lever is already gated on this, so nothing on the board can get here with
    // an unfinished chain. Checked anyway, because `runDrive` is public and the
    // probe calls it — a rule enforced only by the control that happens to be wired
    // to it is a rule that stops holding the moment something else drives the run.
    if (!this._chainReady) return;

    this._driving = true;

    // **RESET goes down with them.** Clearing the board mid-run would destroy the
    // very machine tiles the drive is animating, which is a different order of
    // problem from a placement changing under a travelling consist — it is not a
    // ledger that becomes a lie, it is a tween writing into something that no
    // longer exists. It comes back in `load`.
    if (this.resetButton) this.resetButton.enabled = false;

    // Nothing may be placed once the run is moving — a chain that changed under
    // a travelling consist would make the ledger a lie. The bracket's halves freeze
    // for the same reason, and any ghost still standing goes: an outline saying
    // *a bracket may go here* while the run is under way is offering something the
    // board is no longer accepting.
    for (const machineTile of this._homePositions.keys()) machineTile.eventMode = 'none';
    for (const half of this._bracketCards) half.eventMode = 'none';
    this._clearBracketCandidates();

    // **What the bracket does, and the whole of what it does.** A closed span gives
    // each machine a depth, and `nextOperation` ranks depth before precedence — so
    // a machine inside the bracket runs before every machine outside, and a `×`
    // outside cannot fold a `+` inside. With no bracket every depth is zero and the
    // rule is exactly the one that has always run.
    const bracket = this.bracket;

    // The expression, left to right. `number` is tracked here rather than read
    // off the machine each time because a fold changes it mid-run.
    const chain = this.stations
      .filter((station) => station.machine)
      .map((station) => ({
        station,
        operator: station.machine.machineFunction.operator,
        number: station.machine.machineFunction.number,
        spent: false,
        depth: bracketDepth(station.cell, bracket, CRATE_CELL),
      }));

    // **The arc says the bracket has priority, and only while it is being spent.**
    // `bracketActive` flips on the moment `nextOperation` first chooses a step
    // inside it — a fold reaching in or a machine standing in it — and off once
    // every link at depth 1 is spent, which is the one condition that can only
    // become true from inside a live drive. `bracketResolved` guards the fade so
    // it fires exactly once.
    let bracketActive = false;
    let bracketResolved = false;

    let step;
    while ((step = nextOperation(chain))) {
      await pause(SchematicScene.DWELL_MS);

      if (bracket && !bracketActive) {
        const activeLink = step.kind === 'fold' ? step.target : step.machine;
        if (activeLink.depth > 0) {
          this.span.active = true;
          bracketActive = true;
        }
      }

      if (step.kind === 'fold') await this._fold(step.target, step.source);
      else await this._applyToConsist(step.machine);

      await pause(SchematicScene.DWELL_MS);

      // **Resolved, not just spent.** The bracket's own job was priority — running
      // its contents before anything outside them — and that job ends the instant
      // nothing inside it is left unspent. The pair dims rather than fading out:
      // it is still standing apparatus, the way a spent machine still is.
      if (bracketActive && !bracketResolved && chain.every((link) => link.depth === 0 || link.spent)) {
        bracketResolved = true;
        this.span.active = false;

        for (const pylon of this.span.pylons) {
          tween(pylon, { alpha: ParenthesisPylon.RESOLVED_ALPHA }, SchematicScene.BRACKET_RESOLVE_MS);
        }
      }
    }

    // Out the far end, whatever happened on the way — and through the wall, if
    // there is one to go through. **This is the only run-out.** A machine's turn
    // does not send the row on to the next machine, because that machine has to be
    // able to announce itself *before* the cargo travels to it. See the end of
    // `_applyToConsist`.
    //
    // The stretch carrying it turns for the whole of it, discharge included, found
    // by the same rule that finds the stretch feeding a machine — the wall is
    // simply the last thing this belt feeds.
    const exit = this._exitStation();
    this._setFeedTurning(exit, true);

    await this._slideConsistTo(this._runOutX());
    if (this._resolving) await this._discharge();

    this._setFeedTurning(exit, false);

    this._driving = false;

    // **A spent chain is exactly when starting over is worth having.** The drive
    // freezes every machine and they stay frozen, so a board that has run can only
    // be edited by being reloaded — which is what this button is.
    if (this.resetButton) this.resetButton.enabled = true;

    this.emit('runcomplete', this.contents);
  }

  // Distance-proportional, so crossing three cells takes three cells' worth of
  // time and the run keeps one speed however far apart the machines are.
  _slideConsistTo(x, { rate = SchematicScene.TRAVEL_MS } = {}) {
    return this._slideTo(this.consist, x, rate);
  }

  // `rate` is quoted per cell, so it is a speed and the caller only has to say
  // where — a move of three cells takes three cells' worth of time.
  async _slideTo(object, x, rate) {
    const distance = Math.abs(x - object.x);
    if (distance < 1) return;

    await tween(object, { x }, (rate * distance) / BELT.cellPitch);
  }

  _travelConsistTo(cell) {
    return this._slideConsistTo(this._cellX(cell));
  }

  // Where a machine's two mouths are, in sheet coordinates.
  _inletX(station) {
    return Math.round(station.origin.x + MachineTile.inletOffset());
  }

  _outletX(station) {
    return Math.round(station.origin.x + MachineTile.outletOffset());
  }

  // The lip of the hopper, and the process line the two pipes are cut on. Both
  // are read off the machine rather than assumed, the same way the mouths are.
  _hopperMouthY(station) {
    return Math.round(station.origin.y + MachineTile.hopperOffset());
  }

  _portY(station) {
    return Math.round(station.origin.y + MachineTile.portOffset());
  }

  // **A machine acting on the running collection — one turn of the run.**
  //
  // The row does not sail across the machine's face. It goes *in*, and before it
  // does, the machine says it is the one about to take it:
  //
  //   1. the signal lights, and sends three pulses — *my turn*
  //   2. the feeding deck starts, the row comes up to the inlet and goes through
  //      it, and the signal goes dark — all on the same beat
  //   3. once the whole row is inside, the hopper drains down after it
  //   4. the window plays, if there is one
  //   5. what the machine made of it comes back out of the outlet
  //   6. and, if nothing else has a turn coming, out to the exit
  //
  // Step 4 is the only optional part, and `machinations` is what makes it so.
  // Everything else happens on every turn — step 3 costs nothing on a machine with
  // nothing in its throat.
  //
  // **The whole of step 1 finishes before anything moves**, and that ordering is
  // the claim rather than pacing. Precedence is settled before any cargo travels —
  // in `1 + 3 × 2` the `×` binds before the consist has moved at all — so the only
  // honest way to say which machine chose itself is into a still drawing.
  //
  // A turn needs only the link whose turn it is: the row goes nowhere afterwards,
  // so there is nothing to look up in the rest of the chain.
  async _applyToConsist(link) {
    const station = link.station;
    const machine = station.machine;

    const inletX = this._inletX(station);
    const outletX = this._outletX(station);

    // 1 — the claim.
    await this._announce(station);

    // 2 — the work. Three things start together and that is what says they are one
    // event: the stretch feeding this machine starts running, the row travels up
    // to the pipe and through it, and the signal goes dark over the top of it. The
    // signal is much the shortest of the three, which is right — it is the claim,
    // not the work.
    //
    // The approach and the feed are two moves rather than one: arriving at a
    // machine and being taken into it are different events, and the row is fed
    // slower than it travels.
    //
    // The clip goes on before the approach rather than after it. It has nothing
    // to cut while the row is still short of the mouth, and putting it on early
    // means there is no frame where it is switched on over a row that is already
    // touching the machine.
    this._clipConsistLeftOf(inletX);
    this._setFeedTurning(station, true);

    await Promise.all([this._standDown(station), this._bringInTo(inletX)]);

    // The row is inside. Nothing is being carried, so nothing is running.
    this._setFeedTurning(station, false);

    // 3 — the hopper drains. The row is inside and the deck is empty, so the only
    // thing left moving is what the machine was holding going in after it: a `+`
    // or a `−` stands its operand in its throat (see `HopperLoad`) and the boxes go
    // down it once the thing they are about to be added to has arrived.
    //
    // **Before the window, not after.** The bubble is the machine thinking, and it
    // cannot be thinking with material still standing in its mouth — by the time
    // the work is shown, everything the machine is working on is inside it. A `×`
    // or a `÷` holds an `Operand` instead and this is a no-op for it.
    await machine.drainLoad();

    // 4 — the machine now holds both operands and nothing is standing on the deck
    // or in the hopper. This is the only moment a window could play, because it is
    // the only moment the belt has nothing to say.
    if (this._machinations) await this._showMachinations(machine);

    // 5 — what comes out. The operand empties as the new row is built: the boxes
    // the machine was holding are the ones about to stand on the deck.
    this._contents = applyOperator(this._contents, link.operator, link.number);
    machine.operand?.setCount(0);
    await this._emergeFrom(outletX);

    await this._spend(link);
    this._recordCarried(station);

    // **And the turn ends there — the row is not run on.** Sending it up to the
    // next machine's mouth from here would leave that machine making its claim over
    // a row already standing at its pipe, with nothing left for its step 2 to move.
    // **The approach belongs to the machine being approached**, so the row stays
    // where the outlet put it until that machine has said its piece.
    //
    // The one case that needs no approaching machine — running out to the exit
    // once the whole chain is spent — is `runDrive`'s.
  }

  // **The end of the run, as a station.** `_feedSegments` only ever asks a station
  // for its `cell`, so the wall is the last thing the run feeds and the stretch
  // that carries the row out is found by the same rule that finds the stretch
  // feeding a machine — rather than by a second one that could disagree with it.
  _exitStation() {
    return { cell: this.cells };
  }

  // **The claim, made into a still drawing.** The signal lights and sends its three
  // pulses, and nothing else on the board moves while it does — which is the whole
  // point, because precedence is decided before any cargo travels.
  //
  // Safe on a station with no machine in it, so callers do not have to ask.
  async _announce(station) {
    if (!station.signal) return;

    await station.signal.activate();
    await station.signal.run();
  }

  _standDown(station) {
    return station.signal ? station.signal.stop() : Promise.resolve();
  }

  // Up to the pipe, then through it — the row's half of step 2, pulled out so it
  // can be started on the same beat as the deck and the signal without an inline
  // async function in the middle of the sequence.
  async _bringInTo(inletX) {
    await this._slideConsistTo(inletX - this.consist.consistWidth / 2);
    await this._feedInto(inletX);
  }

  // **Through the wall and onto the scale.**
  //
  // The last thing that happens, and the only part of the run where the row is
  // taken apart rather than rebuilt. It reuses the machine-mouth choreography
  // wholesale rather than inventing a second way for cargo to enter something:
  // the same clip, the same approach, the same mouth rate.
  //
  // **One box at a time, and the feed is the pacing.** Sliding the row on by
  // exactly one box brings the next member's leading edge onto the bore and
  // carries the one in front of it clear — so the loop is "push one through,
  // hand it over" and there is no per-frame bookkeeping about who has crossed.
  //
  // The admission is awaited too, which keeps the plate's drop a discrete event
  // with nothing else moving. That is the slower reading of the two and the
  // deliberate one; overlapping the feed with the slide is the knob to turn if a
  // long answer ever drags.
  async _discharge() {
    const boreX = this.tally.boreX;

    this._clipConsistLeftOf(boreX);

    // Stand the head of the row at the **entrance** — its leading edge on the
    // pipe's mouth, wholly outside the pipe.
    //
    // Normally this has already happened: `_runOutX` is where the run's last
    // move put it, so this is a zero-distance no-op that `_slideTo` returns from
    // without tweening. It stays because it is what *states* the invariant the
    // loop below runs on, and because one case still needs it — a row that
    // emerged from the final station already lying across the wall has nowhere
    // forward to go and has to be squared up against the pipe before any of it
    // can cross. That is the collection having outgrown the deck it is standing
    // on, which the scale narrows rather than solves; see the rough edges.
    await this._slideConsistTo(this._runOutX());

    // **The invariant is that the leading member stands at the entrance** — its
    // leading edge on the pipe's mouth, whatever kind it is — established by the
    // approach above and restored by every turn below. The restoring move is
    // exactly one box, because every member is one box wide.
    //
    // **The belt never carries anything into the pipe.** It brings a member up
    // to that line and stops; the crossing is something a box does on its own,
    // after it has left the row. That is the whole reason the line is the
    // entrance and not the bore: a crate has to be able to stop somewhere it can
    // open, and a stop line it has already overshot is one it can only reach by
    // backing up. What the two kinds do differently is only what happens *at*
    // the entrance — a unit leaves and crosses, a crate opens and sends what it
    // is worth across in its place — and both end by bringing the row on one
    // box, which stands the next member in exactly the same spot.
    while (this.consist.members.length) {
      if (opensAtWall(this.consist.leading)) await this._openAtWall();
      else await this._crossFromRow(boreX);

      if (this.consist.members.length) await this._feedOn();
    }

    this._unclipConsist();
  }

  // One box of travel at the mouth rate, which stands the next member at the
  // entrance — the pacing of the whole discharge. There is no per-frame
  // bookkeeping about who has crossed because a box is exactly what one move is
  // worth.
  _feedOn() {
    return this._slideConsistTo(this.consist.x + Tally.BOX, { rate: SchematicScene.MOUTH_MS });
  }

  // A unit leaving the row at the entrance and going over on its own.
  //
  // Parked in the sheet for the moment between leaving the row and being taken
  // on by the scale, which reparents it again into the pan. Both hops do the
  // round-trip, so neither is visible.
  async _crossFromRow(boreX) {
    const unit = this.consist.detachLeading(this._cargoLayer);
    await this._crossBore(unit, boreX);
    await this._receive(unit);
  }

  // **The crossing itself**, and the one move every box that reaches the scale
  // makes: from the entrance, through the pipe, to wholly past the rule — two
  // boxes of travel at the mouth rate, so the scale's own slide brings the box
  // out of the wall rather than out of nothing.
  //
  // A unit off the row and a unit out of a crate start from precisely the same
  // line, because a crate stands at the entrance and stages what it gives up on
  // its own centre — so this is one motion with one rate, not two that happen to
  // look alike.
  _crossBore(box, boreX) {
    return this._slideTo(box, boreX, SchematicScene.MOUTH_MS);
  }

  // **An unknown opening at the entrance.**
  //
  // A crate cannot be weighed. The scale counts boxes worth one, and what an
  // unknown is worth is a claim the sheet makes in its `VariableLegend` rather
  // than something the run carries — so a crate never crosses, and **never goes
  // anywhere near the pipe to begin with.** It is already standing at the
  // entrance when this is called: the run stops every member with its leading
  // edge on the pipe's mouth, so there is no overshoot to correct and nothing to
  // back out of. It simply opens where the belt left it — the legend spends
  // itself, the crate pulses, and the legend's own count of units comes out of
  // it one at a time, each making the same crossing from the same line a unit
  // off the row makes. The row behind never moves while a crate opens, which is
  // what lets crates open right to left without anything on the deck travelling
  // backwards.
  //
  // **The entrance is what makes the crossing visible.** A crate resting against
  // the rule would stage its units already touching it, with nothing to be seen
  // crossing — they would read as vanishing on the spot rather than travelling
  // anywhere. Held off at the mouth, every unit it gives up gets the same full
  // approach and passage the run gives anything else. Nothing here is masked: the
  // crate and its units are parked in `_cargoLayer` the same brief way anything
  // else is between hops, not cargo shown through a mouth.
  async _openAtWall() {
    const boreX = this.tally.boreX;

    const crate = this.consist.detachLeading(this._cargoLayer);

    // Spends the legend's claim the moment the first crate needs it, so the
    // claim and the crate giving it up read as one statement. A second or third
    // crate in the same discharge finds it already spent — `spendLegend` is the
    // same no-op guard `compact()` always was — and goes straight to its own
    // half.
    await spendLegend(this.variableLegend);

    // **A part of a crate is worth a part of what a whole one is.** Half a crate against a
    // legend claiming four is worth two; half against a legend claiming three is worth one
    // and a half, and `openCarrier` lays out a whole unit and a half one. A whole crate
    // asks for the legend's count unchanged, which is what this always did.
    const share = crate instanceof PartBox ? crate.fraction : 1;

    const { units } = await openCarrier(crate, {
      count: snap(this.variableLegend.unitCount * share),
      stage: this._stage,
    });

    // The same crossing a unit off the row makes, from the same line — the crate
    // stands at the entrance and stages what it gives up on its own centre, so
    // these start exactly where a member of the row would have.
    //
    // The order they leave in does not matter: they are identical drawings
    // stacked on one spot, so which one goes is not a thing the run can see.
    // Where each one *lands* is `Tally.admit`'s business, and the scale fills
    // its courses right to left so that nothing ever crosses anything.
    for (const unit of units) {
      await this._crossBore(unit, boreX);
      await this._receive(unit);
    }

    await retireCarrier(crate);
    crate.removeFromParent();
    crate.destroy({ children: true });
  }

  // The row going into the inlet. It ends with the whole row past the mouth: the
  // consist's own position is now inside the machine, which is invisible and
  // correct — the clip is still on, so there is nothing there to see.
  //
  // The clip is deliberately *not* lifted here. Between going in and coming out
  // the row still exists, standing at its fed-in position right across the
  // machine's face; unmasking it at any point before it has been rebuilt and
  // moved to the outlet would show the old row sitting on top of the drawing.
  async _feedInto(mouthX) {
    await this._slideConsistTo(mouthX + this.consist.consistWidth / 2, {
      rate: SchematicScene.MOUTH_MS,
    });
  }

  // ...and the result coming back out of the outlet. Rebuilt while it is still
  // inside and clipped away, stood at the mouth, then pushed out — so the row is
  // never seen to appear, only to arrive.
  async _emergeFrom(mouthX) {
    // No fade: this row is revealed by the outlet giving it back, not by
    // materialising. See Consist.setContents.
    this.consist.setContents(this._contents, { fade: false });

    const width = this.consist.consistWidth;

    // Swapped before the jump, so the row is never unclipped while it is still
    // standing inside the machine. The jump itself costs nothing to look at —
    // there is nothing visible to jump.
    this._clipConsistRightOf(mouthX);
    this.consist.x = mouthX - width / 2;

    await this._slideConsistTo(mouthX + width / 2, { rate: SchematicScene.MOUTH_MS });

    // Wholly out, so lifting the clip changes nothing — which is the point of
    // ending the move exactly on the mouth.
    this._unclipConsist();
  }

  // **The row is masked while it is passing through a machine — as well as being
  // behind it.**
  //
  // The two do different jobs and both are needed. **Layering** (see `_buildRun`)
  // is what makes a machine hide what is inside it, always, whether or not it is
  // the machine working — a row travelling on past a spent one is covered by it
  // the same way. **This clip** is what hides the part of a row that is *wider
  // than the machine* and would otherwise be seen sticking out of the far side
  // while it is still going into the near one, which no amount of stacking can do.
  //
  // A stationary window on the deck, so a member is cut off at the mouth as it
  // feeds in and uncovered at the mouth as it comes out — it goes *into* the
  // pipe rather than winking out whole. Testing each member's own edges and
  // toggling `visible` gets the bookkeeping right and the drawing wrong: the
  // leading member is already touching the mouth when the feed starts, so it
  // vanishes on the first frame without ever being seen to enter anything.
  //
  // This is the same promise `MachinationsWindow._emergeFromMachine` makes with
  // its masked exit lane, for the same reason: a mask is the only way to say that
  // the pipe is the *only* place cargo can appear.
  //
  // **Masked rather than reparented**: the row has to stay in one container to be
  // laid out and slid as one, and the clip's edge is a place on the *sheet* rather
  // than a place in the tree. Reparenting into a `MachineTile`'s `contentLayer` —
  // what `machineAdjacency.js` does to a single tile — is not available to a whole
  // row.
  _clipConsistLeftOf(x) {
    this._clipConsist(x - SchematicScene.CLIP_SPAN, x);
  }

  _clipConsistRightOf(x) {
    this._clipConsist(x, x + SchematicScene.CLIP_SPAN);
  }

  _clipConsist(fromX, toX) {
    this._unclipConsist();
    this._consistClip = this._deckClip(this.consist, fromX, toX);
  }

  // The window itself: a stretch of the deck between two x's, reaching high
  // enough to clear the tallest thing that can stand on it. **A mask has exactly
  // one owner**, so anything else travelling the same line — a crate opening at
  // the wall, and the units it gives up — needs its own cut on the same edge
  // rather than a share of the consist's.
  _deckClip(object, fromX, toX) {
    const { CLIP_RISE, CLIP_DROP } = SchematicScene;

    return this._clip(object, {
      x: fromX,
      y: BELT.deckY - CLIP_RISE,
      width: toX - fromX,
      height: CLIP_RISE + CLIP_DROP,
    });
  }

  _unclipConsist() {
    this._consistClip = this._unclip(this.consist, this._consistClip);
  }

  // Masks `object` to a fixed rectangle of the sheet. The clip is a **sibling**,
  // not a child: the whole point is that it stands still while the thing moves
  // through it, so the edge it cuts on stays where the machine's mouth is.
  //
  // Only one edge of the rectangle usually matters — the mouth line — so the
  // other three are pushed far enough out to be irrelevant.
  _clip(object, { x, y, width, height }) {
    const clip = new Graphics().rect(x, y, width, height).fill(0xffffff);

    this.sheet.addChild(clip);
    object.mask = clip;

    return clip;
  }

  // Always returns null, so a caller can write `this._x = this._unclip(o, this._x)`
  // and not be left holding a destroyed Graphics.
  _unclip(object, clip) {
    if (!clip) return null;

    object.mask = null;
    clip.removeFromParent();
    clip.destroy();

    return null;
  }

  // Everything above a line — the mouth of a hopper.
  _clipAbove(object, lineY) {
    const { CLIP_SPAN } = SchematicScene;
    return this._clip(object, {
      x: -CLIP_SPAN,
      y: lineY - CLIP_SPAN,
      width: CLIP_SPAN * 2,
      height: CLIP_SPAN,
    });
  }

  // The open run between two pipe mouths — everything outside one machine and
  // not yet inside the other. One rectangle does both ends, which is the whole
  // reason a fold's horizontal leg needs no second clip: the boxes come out of
  // the left edge and go in at the right one.
  _clipBetween(object, fromX, toX, aroundY) {
    const { CLIP_RISE } = SchematicScene;
    return this._clip(object, {
      x: fromX,
      y: aroundY - CLIP_RISE,
      width: toX - fromX,
      height: CLIP_RISE * 2,
    });
  }

  // **Where the run ends**: the pipe's mouth when there is a wall to go through,
  // and the exit cell when there is not.
  //
  // A cell places the row's **centre**, so where its leading edge lands depends
  // on how wide the row happens to be — and past three boxes that puts the head
  // beyond the mouth and lying in the pipe before the discharge has begun. Since
  // the discharge then advances the row by a fixed box per member, every member
  // after it inherits the same overshoot: each one comes to rest with its middle
  // on the mouth instead of its leading edge, and crosses from there.
  //
  // Standing the row on the mouth instead makes the last move of the run the
  // same move the discharge would otherwise have to make — so the row arrives
  // aligned, in one forward move, and nothing has to come back for it.
  // A request that is not being resolved ends at the exit cell even on a board
  // that has a wall — the wall is hidden, and running the row out to a mouth
  // nobody can see would leave it standing off the end of the drawing.
  _runOutX() {
    if (!this._resolving) return this._cellX(this.exitCell);
    return this.tally.mouthX - this.consist.consistWidth / 2;
  }

  // The machine thinking, for a board that wants the work shown as well as done.
  //
  // **All four operators play their own machinery now.** Each window takes the
  // `Consist` the run carries; anything without an entry in `MACHINATION_WINDOWS`
  // still falls through to the base bubble's three dots.
  async _showMachinations(machine) {
    // runLayer sits at the sheet's own origin, so a machine's position needs no
    // conversion to hang a bubble over it. Added to the sheet rather than the
    // layer so nothing on the run can cover it.
    const bubble = this._machinationsWindow(machine);
    bubble.position.set(
      Math.round(machine.x + machine.unitSize / 2 - MachinationsWindow.WIDTH / 2),
      Math.round(machine.y - MachinationsWindow.HEIGHT),
    );
    this.sheet.addChild(bubble);

    await bubble.showMachinations();

    bubble.removeFromParent();
    bubble.destroy({ children: true });
  }

  // **The row in the bubble is a copy, and it has to be.** The run's own cargo
  // is inside the machine and masked — the scene puts it back on the deck itself
  // at step 5, after applying the operator — so handing it to a window would mean
  // lending out the one thing the run is holding, and taking it back mid-flight.
  // What goes in instead is a `Consist` loaded with the same contents, built to
  // be looked at and destroyed with the bubble. That is also why `AdditionWindow`
  // skips its exit: nothing in here is the output.
  _machinationsWindow(machine) {
    // `+` and `−` are one window parameterised on what its extruder makes and what
    // that cancels — see AdditionWindow. `×` and `÷` are each their own, and both
    // take a row: the press clones a section at a time, the gate measures one.
    const Window = MACHINATION_WINDOWS[machine.machineFunction?.operator];
    if (!Window) return new MachinationsWindow(this._stage, null, machine);

    // The same face the cargo has. A bubble showing the run's value in a
    // different drawing of the unknown than the deck is carrying would read as a
    // different value.
    const row = new Consist(this._stage, {
      label: this.consist.label,
      displayMode: this.consist.displayMode,
    });
    row.setContents(this._contents);

    return new Window(this._stage, row, machine);
  }

  // **The fold — precedence made physical.**
  //
  // A `×` downstream of a `+` binds tighter, so it acts on what the `+` is
  // holding rather than on the cargo: the boxes come out of the `+`, travel to
  // the `×`, are multiplied, and go back. `1 + 3 × 2` leaves a machine reading
  // `+6` standing where `+3` was, and the consist never moved.
  //
  // This is the whole reason an operand is a collection of boxes rather than a
  // number on a plate. You cannot extract three of a numeral.
  // **The boxes travel through the machines, not over them.**
  //
  // The operand is a physical thing the `+` is holding, so moving it has to look
  // like moving it: down its own hopper, out of its outlet, along the process
  // line, in at the `×`'s inlet — and back the same way, in reverse, once the
  // multiplier has had it. Six legs, each one a mask away from a straight line
  // between two anchors.
  //
  // **The material is visible across the pipe whatever the machine is showing.**
  // A `+` states its operand in its hopper only while the count is one a throat can
  // hold (`HopperLoad.statesInBoxes`); past that it hands the number to its plate
  // and stands nothing in its mouth. That is a fair thing for a machine at rest to
  // do and an unacceptable thing for a fold to do — a value moving from one machine
  // to another invisibly is the numeral this whole apparatus exists to replace. So
  // the two hopper legs are **conditional** and the pipe legs are **not**: the row
  // that crosses is always drawn, every box of it, however many.
  //
  // It crosses as a `HopperLoad.ROW` rather than a column for a second and
  // independent reason: a pipe is one carrier tall, so a column cannot come out of
  // it. The turn happens inside the machine, hidden, which is the only place this
  // board reformats anything.
  //
  // The masks are what make it read. `_clipAbove` at the hopper's mouth means the
  // block is cut off at the lip as it goes down rather than sliding over the
  // drawing; `_clipBetween` the two pipe mouths does *both* ends of the horizontal
  // leg with one rectangle — out of the left edge and into the right one.
  //
  // Between legs the parcel is repositioned while it is still hidden by whichever
  // clip is up, so every jump costs nothing to look at. That is not luck: the
  // fed-in position after each leg is outside the *next* clip as well, which is
  // worth checking if these are ever reordered.
  async _fold(target, source) {
    const product = foldedNumber(target, source);

    const holder = target.station.machine; // the '+', on the left, holding them
    const rest = this._operandAnchor(target.station);

    const hopperY = this._hopperMouthY(target.station);
    const outletX = this._outletX(target.station);
    const inletX = this._inletX(source.station);
    const portY = this._portY(target.station);

    // The stretch the material crosses — both the run that has to be seen turning
    // while the boxes are on it and the run that has to be seen reversed while they
    // come back, so it is worked out once here.
    const crossed = this._segmentsBetween(target.station.cell, source.station.cell);

    // 0 — **the `×` announces itself, and this is the case that most needs it.** A
    // fold acts on a machine the consist never visits: without a signal, the only
    // evidence that this machine chose itself is a number changing on its
    // neighbour's plate. It is the source that claims, not the target — the target
    // is being reached into.
    await this._announce(source.station);

    // 1 — the work begins. The deck between them starts running, the signal goes
    // dark, and the boxes go down the hopper, all on the same beat — the same three
    // things step 2 of a consist's turn starts together, for the same reason.
    //
    // The hopper leg plays **only if there is anything standing in the throat.** A
    // machine whose plate is carrying the number (`+12`, `+½` — see
    // `HopperLoad.statesInBoxes`) has nothing above the lip to send down, and the
    // value is already inside it. Skipping it is the truthful drawing, not a
    // shortcut: nothing was standing there to be seen going anywhere.
    for (const { belt } of crossed) belt.setTurning(true);

    await Promise.all([
      this._standDown(source.station),
      this._lowerHeldValue(holder, rest, hopperY),
    ]);

    // 2 — out of this machine's outlet, across, and in at the next one's inlet.
    //
    // **A row, not a column, and it is always drawn.** Two reasons and they are
    // separate. A pipe is `MachineDrawing.PORT_HEIGHT` — one carrier — so a column
    // three boxes tall cannot come out of a mouth it is three times the height of;
    // laid flat it fits exactly, which is what the mouth is cut for. And a machine
    // may keep its operand to itself while it is *sitting* there, but it may not
    // hand it to another machine invisibly: a fold is the one thing on this board
    // that exists to show a held value being acted on, so the material has to be
    // material the whole way across. `HopperLoad.ROW` is both of those.
    //
    // The turn from column to row happens **inside the machine**, hidden by the
    // clip swap — the same place the run reformats a consist, and the only place
    // this board reformats anything.
    const parcel = holder.operand.like(target.number, { layout: HopperLoad.ROW });
    const width = parcel.blockWidth;
    const height = parcel.blockHeight;

    this.runLayer.addChild(parcel);
    const clip = this._clipBetween(parcel, outletX, inletX, portY);
    parcel.position.set(outletX - width / 2, portY + height / 2);
    await this._slideTo(parcel, inletX + width / 2, SchematicScene.FOLD_TRAVEL_MS);

    // 3 — the multiplication. A fresh block rather than the same boxes moved
    // around: the count has changed, and the whole point of a fold is that more
    // come back than went in.
    parcel.destroy({ children: true });

    // Still a row — it has the same pipe to come back through. Built before it is
    // measured, because the block is what knows its own size.
    const produced = holder.operand.like(product, { layout: HopperLoad.ROW });
    const grown = produced.blockWidth;
    const grownHeight = produced.blockHeight;

    // Standing *inside* the machine that made it — to the right of the inlet it
    // is about to come back out of, not in the gap short of it.
    produced.position.set(inletX + grown / 2, portY + grownHeight / 2);
    this.runLayer.addChild(produced);
    produced.mask = clip;

    await pause(SchematicScene.FOLD_SETTLE_MS);

    // 4 — back out of the inlet it went in by, and in at the outlet it came out
    // of. Going back upstream is the run running the other way, and the drums turn
    // that way with it: `_spin` reads `direction` every tick, so reversing the
    // arrows reverses the motion and there is nothing extra to keep in step.
    for (const { belt } of crossed) belt.setDirection(-SchematicScene.RUN_DIRECTION);

    await this._slideTo(produced, outletX - grown / 2, SchematicScene.FOLD_TRAVEL_MS);

    for (const { belt } of crossed) belt.setDirection(SchematicScene.RUN_DIRECTION);

    this._unclip(produced, clip);
    produced.destroy({ children: true });

    // The material is off the deck and back inside the `+`, so the stretch between
    // them stops. The hopper leg below is inside a machine and carries nothing on
    // the run.
    for (const { belt } of crossed) belt.setTurning(false);

    // 5 — and back up the hopper, **when the new count is one the throat can
    // state.** When it is not, the material stays inside the machine it was just
    // put back into and the plate takes the number instead — the same handoff
    // `statesInBoxes` makes everywhere else, arrived at by motion. The result is
    // delivered visibly either way: a row of twelve is seen going back in.
    await this._raiseHeldValue(holder, product, rest, hopperY);

    // Plate and boxes together — the machine genuinely is `+6` from here on. The
    // real operand comes back exactly where the parcel was standing, so the
    // handover is a swap of identical drawings in place.
    holder.setNumber(product);
    target.number = product;

    await this._spend(source);
    this._recordPlacements();

    // The multiplier is gone from the expression but the machine is still
    // standing there, so the record has to say which one folded into which.
    this.ledger?.setCell(
      OPENING_ROW + 1 + this.stations.indexOf(source.station),
      COLUMN.carried,
      `→${target.operator}${product}`,
      { size: Ledger.SMALL_FONT_SIZE },
    );
  }

  // **A fold's hopper legs, which only play when the hopper has something to say.**
  //
  // Both are no-ops when the machine's block draws nothing — a `+12` or a `+½`
  // states its number on its plate and stands nothing in its throat, so there is
  // nothing above the lip to be seen going down and nothing that could arrive
  // there. The material still travels; it travels through the pipe, which is the
  // leg that is never skipped. See `_fold`.
  //
  // Down: the boxes the machine was holding, taken out of it as one parcel, then
  // lowered until the top of the block is under the lip. They stand at the same
  // place and are drawn the same way at the moment of handover, so nothing appears
  // to change hands — the machine simply stops being the thing that owns them.
  async _lowerHeldValue(holder, rest, hopperY) {
    const height = holder.operand.blockHeight; // before the detach empties it
    if (height === 0) return;

    const parcel = new Container();
    parcel.position.set(rest.x, rest.y);
    this.runLayer.addChild(parcel);
    holder.operand.detach(parcel);

    const clip = this._clipAbove(parcel, hopperY);
    await tween(parcel, { y: hopperY + height }, SchematicScene.FOLD_HOPPER_MS);

    this._unclip(parcel, clip);
    parcel.destroy({ children: true });
  }

  // Up: a fresh column rising out of the lip to stand where the old one did. It is
  // built here rather than handed in because only this knows whether there is one
  // to build, and `like` with no layout keeps it the machine's own column.
  async _raiseHeldValue(holder, product, rest, hopperY) {
    const column = holder.operand.like(product);
    const height = column.blockHeight;

    if (height === 0) {
      column.destroy({ children: true });
      return;
    }

    column.position.set(rest.x, hopperY + height);
    this.runLayer.addChild(column);

    const clip = this._clipAbove(column, hopperY);
    await tween(column, { y: rest.y }, SchematicScene.FOLD_HOPPER_MS);

    this._unclip(column, clip);
    column.destroy({ children: true });
  }

  // Run and done, and never chosen again. **The machine itself does not fade** —
  // `MachineTile.spend` leaves it fully opaque and empties what it was carrying,
  // because what it did is still part of the expression and a dimmed machine would
  // read as absent or disabled instead.
  async _spend(link) {
    link.spent = true;
    await link.station.machine.spend();
  }

  _recordCarried(station) {
    this.ledger?.setCell(
      OPENING_ROW + 1 + this.stations.indexOf(station),
      COLUMN.carried,
      expressionOf(this._contents, this.consist.label),
      { size: Ledger.SMALL_FONT_SIZE },
    );
  }
}

// ------------------------------------------------------- the placement rule
//
// A machine's port line always sits at half its own **width** — `PORT_Y` is the
// midpoint of the NOMINAL box and the box is authored square, so this holds for a
// mounted machine too, which is taller than it is wide. A crate's centre always
// sits at half its own height above the deck. So standing a machine in a cell is
// one subtraction, and its inlet lands on the crate's centreline by construction —
// no per-machine offset, and it still holds if either part is ever resized.
//
// Everything below the machine's body ends up under the deck, which is why a
// belt-mounted machine is drawn without its legs: they would stand inside the
// conveyor loop, on top of the idlers.
const MACHINE_TOP = Math.round(BELT.deckY - Crate.HEIGHT / 2 - MachineTile.portOffset());

// A station is the part of that footprint above the deck, and no more.
const STATION_HEIGHT = BELT.deckY - MACHINE_TOP;

// Which ledger column is which. The table itself is generic; these are this
// board's use of it.
const COLUMN = { did: 0, undo: 1, carried: 2 };

const OPENING_ROW = 0;

// Which operators have a bubble that can take a whole row. Anything absent gets
// the base window's three dots — see `_machinationsWindow`.
//
// **All four are here now.** `×` was the last one out, and it was the last one out
// because cloning a row is harder than adding to one: `MultiplicationWindow` feeds
// the row into a press one *kind* at a time and runs off copies of each section, so
// a crate is copied as a crate and a unit as a unit. That matters on this board more
// than anywhere — every `machinations: true` request in `requests.js` carries a `×`
// in its tray, so this is the operator the player is being asked to tell apart from
// the `+` beside it, and until now it was the one showing three dots.
//
// `÷` is here too, but note what it costs if a request ever offers one alongside a
// crate: `DivisionWindow` **holds open** for a case it cannot draw (a row with a
// crate in it), and a bubble that never resolves stalls the run. No request offers a
// `÷` at all, so nothing reaches it today.
const MACHINATION_WINDOWS = {
  '+': AdditionWindow,
  '−': SubtractionWindow,
  '×': MultiplicationWindow,
  '÷': DivisionWindow,
};

// `x`, `x+3`, `x-2`, `2x+6` — the row written the way it would be on paper. A row
// with no crates left is a plain number.
//
// `units` is signed, so the sign is already in the number and the joining `+` has
// to be left off when it is negative — `x-2`, never `x+-2`.
function expressionOf({ crates, units }, label = 'x') {
  const unknowns = crates === 0 ? '' : crates === 1 ? label : `${crates}${label}`;

  if (!unknowns) return `${units}`;
  if (units === 0) return unknowns;
  return units < 0 ? `${unknowns}${units}` : `${unknowns}+${units}`;
}

// Addition puts more ones on the belt whatever arrived and subtraction takes them
// away; multiplication copies the whole collection, unknowns and ones alike. All
// three are the collection model stated directly — there is no coefficient
// anywhere, because two crates side by side already are 2x.
//
// **Subtraction is addition of the opposite, and `units` going negative is how it
// says so.** `x − 2` is a crate and two carriers worth minus one, which `Consist`
// draws from the same signed number. That is what lets the player place the two
// machines of `x + 2 − 2` in either order: `−2` first gives −2 and then 0, `+2`
// first gives 2 and then 0, and neither needs a case of its own here.
// **Every result is snapped to its own fraction on the way out**, and that is not
// tidying. `isSatisfied` compares with `===`, and float division leaves chains that are
// arithmetically correct a hair off: `x ÷49 ×49` comes back `0.9999999999999999` and
// `x ÷3 +1 −1 ×3` comes back `0.9999999999999998`. Both would grade as **wrong**.
//
// It is also what recovers the **denominator** a float has thrown away. `0.75` is three
// quarters or six eighths, and `PartBox` has to know which — `parts` is how many cut marks
// it draws. So a box halved and halved again is a quarter wearing four marks rather than a
// box wearing two sets of halving marks, and that question answers itself once the value
// carries its own fraction. See `utils/rational.js`.
// **What has to open at the wall rather than cross it.** A crate cannot be weighed — what
// an unknown comes to is a claim the sheet makes, not something the box carries — so it
// opens into what the legend says and sends *that* across instead.
//
// **A part-crate is not an `instanceof Crate`.** `PartBox` is a `Container` that draws a
// crate rather than a subclass of one, so the test the discharge used to make sent half a
// crate across the bore as though it were a unit. Asked by kind here, in one place, because
// it is the same question in both.
function opensAtWall(member) {
  return member instanceof Crate || member?.kind === PartBox.KIND.CRATE;
}

// **What the wall does to a row, as arithmetic.** Every crate opens at the bore
// into what the legend claims it is worth, so what carries on to the plate is a
// number of units and no unknowns at all. The animated path draws that one box at
// a time (`_discharge`, `Tally.admit`); this is the same step with nothing moving,
// and it is the last thing `evaluate` does on a resolving board.
//
// It is deliberately `valueOf`'s arithmetic — `crates * worth + units` — because
// grading uses `valueOf` and the press must not print a collection the verdict
// would score differently. A fractional crate falls out for free: half a crate
// against a legend of three is a unit and a half, which is what a part-crate
// crossing the bore lays out.
//
// `snap` for the same reason `applyOperator` uses it: `×` and `÷` leave floats a
// hair off whole, and a discharge is where they would surface as a tray holding
// 6.999999999 units.
function discharged({ crates = 0, units = 0 } = {}, worth = 0) {
  return { crates: 0, units: snap(units + crates * worth) };
}

function applyOperator(contents, operator, number) {
  const { crates, units } = snapContents(contents, operator, number);
  return { crates: snap(crates), units: snap(units) };
}

function snapContents({ crates, units }, operator, number) {
  switch (operator) {
    case '+':
      return { crates, units: units + number };
    case '−':
      return { crates, units: units - number };
    case '×':
      return { crates: crates * number, units: units * number };
    // **A quotient is a rational, and the counts carry it.** `Consist` splits each into
    // whole boxes plus at most one `PartBox`, so `{ crates: 3, units: 2 } ÷ 2` is
    // `{ 1.5, 1 }` and stands on the deck as a crate, half a crate and a unit. It used to
    // round up when it laid the row out, which graded right and drew wrong.
    case '÷':
      return { crates: crates / number, units: units / number };
    default:
      return { crates, units };
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
