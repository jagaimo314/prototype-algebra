import { Container, Graphics } from 'pixi.js';
import { DraftingTable } from '../components/DraftingTable.js';
import { Sheet } from '../components/Sheet.js';
import { ConveyorBelt } from '../components/ConveyorBelt.js';
import { Dropzone } from '../components/Dropzone.js';
import { MachineCard } from '../components/MachineCard.js';
import { MachineTile } from '../components/MachineTile.js';
import { MachineFunction } from '../components/MachineFunction.js';
import { MachinationsWindow } from '../components/MachinationsWindow.js';
import { Crate } from '../components/Crate.js';
import { Consist } from '../components/Consist.js';
import { DriveLever } from '../components/DriveLever.js';
import { Ledger } from '../components/Ledger.js';
import { SheetPin } from '../components/SheetPin.js';
import { RequestBubble } from '../components/RequestBubble.js';
import { UnitTile } from '../components/UnitTile.js';
import { Operand } from '../components/Operand.js';
import { tween } from '../utils/animate.js';
import { nextOperation, foldedNumber } from '../utils/precedence.js';
import {
  BOARD,
  GRID_UNIT_SIZE,
  GRID_MAJOR_EVERY,
  SHEET,
  BELT,
  CRATE_CELL,
  LEDGER,
  LEVER,
  PIN,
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
// view, which is the job game.js used to do at module scope. Two pages mount it
// — game.html on its own, and booth.html as the drawing a customer's docket
// opens — so nothing here may reach for a global to find the stage or decide
// what the run was for. It is handed a request and it emits what happened.
//
// Events:
//   runcomplete      — the drive finished; payload is the final contents
//   schematicclosed  — the pin was pulled (only when `closable`)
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

  // A fold: the boxes leaving one machine, arriving at the next, and coming back
  // multiplied. Slower than a cell of travel because it is the part of the run
  // that has to be *read* — it is the whole of why the order came out the way it
  // did.
  static FOLD_TRAVEL_MS = 520;
  static FOLD_STAGGER_MS = 70;
  static FOLD_SETTLE_MS = 240;

  // Which way the deck runs. Only the rotation arrows change — the whole point
  // of the apparatus is that the inverse costs nothing to draw.
  static RUN_DIRECTION = 1;

  // What the board plays when nobody hands it a request: the unknown going in,
  // both operators on offer. This is what game.html has always shown, and it is
  // here so that harness stays a two-line file.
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
  // is legible. `applyMachine` has had the same switch under the name
  // `showMachinationWindow` since main.js; this is the conveyor's own, because
  // the conveyor does not go through `applyMachine`.
  constructor(stage, {
    request = SchematicScene.DEFAULT_REQUEST,
    closable = false,
    ledger = false,
    machinations = false,
  } = {}) {
    super();

    this._machinations = machinations;

    // Tile follows a drag with a listener on the **stage**, not on itself, so
    // every tile this scene builds needs the stage handed to it.
    this._stage = stage;
    this._request = request;

    this.cells = ledger ? BELT.cells : BELT.cellsWithoutLedger;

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

    this.exitCell = this.cells - 1;

    this._homePositions = new Map();
    this._driving = false;
    this._consistClip = null;

    this._buildTable();
    this._buildRun();
    if (ledger) this._buildLedger();
    this._buildLever();
    this._buildWorkOrder();
    if (closable) this._buildPin();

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

  // ------------------------------------------------------------------ setup

  _buildTable() {
    this.addChild(new DraftingTable({ width: BOARD.width, height: BOARD.height }));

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
  // But an *empty* station is not a break. Breaking there left a 52px hole in the
  // run with a dashed outline hanging over it, which reads as damage rather than
  // as a place something goes. So the conveyor runs straight through every open
  // cell, and the drawing is rebuilt the moment a machine lands in one.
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
    this.beltLayer = new Container();
    this.sheet.addChild(this.beltLayer);

    this.runLayer = new Container();
    this.sheet.addChild(this.runLayer);

    this.stations = this.stationCells.map((cell) => {
      const origin = this._stationOrigin(cell);

      const zone = new Dropzone({
        size: MachineTile.SIZE,
        height: STATION_HEIGHT,
        portY: MachineTile.portOffset(),
      });
      zone.position.set(origin.x, origin.y);
      this.runLayer.addChild(zone);

      return { cell, zone, origin, machine: null };
    });

    this.segments = [];
    this._rebuildSegments();

    // Stands on the deck, so it goes on after everything the deck is made of.
    this.consist = new Consist(this._stage, { label: this._request.label ?? 'x' });
    this.sheet.addChild(this.consist);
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
  // coordinate conversion beyond the one `Operand.detach` already does.
  _operandAnchor(station) {
    return {
      x: station.origin.x + MachineTile.SIZE / 2,
      y: station.origin.y - MachineTile.OPERAND_LIFT,
    };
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

    this.lever.on('driverthrown', () => this.runDrive());
  }

  // The request, restated on the drawing itself: the same row of glyphs the
  // customer's bubble carries, minus the bubble, pinned in the top margin.
  //
  // Without it the player has to put the drawing down to remember what they are
  // building. The top margin is exactly the band the sheet reserves for its key,
  // and a target is a key — so this is the part that actually retires "nothing
  // on the board states the goal". The bubble alone only states it in the other
  // room.
  _buildWorkOrder() {
    this.workOrder = new RequestBubble(this._stage, { bubble: false });
    this.workOrder.position.set(Math.round(SHEET.width / 2), Math.round(SHEET.topMargin / 2));
    this.sheet.addChild(this.workOrder);
  }

  // The way out, when there is somewhere to go back to. A pin rather than a
  // button for the same reason the drive is a lever: the board carries no words,
  // so the shape has to say it. Parented to the sheet, like the legend, so it
  // travels with the paper.
  _buildPin() {
    this.pin = new SheetPin();
    this.pin.position.set(PIN.x, PIN.y);
    this.sheet.addChild(this.pin);

    this.pin.on('pinpulled', () => this.emit('schematicclosed', this));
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

    this._driving = false;

    // A run abandoned part-way through a machine leaves the row masked. Nothing
    // else puts the clip back, and a board that loads with one still on it draws
    // no cargo at all.
    this._unclipConsist();

    this._clearPlaced();
    this._buildTray(request.tray ?? []);

    // Crates take their label when they are made, so the row has to be emptied
    // before the new label can take effect.
    this.consist.setContents({ crates: 0, units: 0 });
    this.consist.label = request.label ?? 'x';

    this._contents = { ...request.in };
    this.consist.setContents(this._contents);

    this.consist.position.set(this._cellX(CRATE_CELL), BELT.deckY);

    // A fold leaves the segment it crossed running backwards, so a retry has to
    // put every drive the right way round again.
    for (const { belt } of this.segments) belt.setDirection(SchematicScene.RUN_DIRECTION);

    // A run with nothing to hit is not a goal, so a board that was handed no
    // target states none. That is game.html's case, and it is why the margin is
    // empty there rather than carrying an arrow pointing at nothing.
    this.workOrder.visible = Boolean(request.out);
    if (request.out) this.workOrder.setRequest(request);

    this._resetLedger();
    this.lever.reset();
    this.pin?.reset();

    // A chain the player was given rather than built. Nothing produces these
    // yet; the option exists so that when a docket arrives with a machine
    // already on it, it goes in through the same door a dropped one does.
    for (const spec of machines) this._placeGiven(spec);
  }

  // The drawing has been put back on the desk. Called once the lift has finished
  // running backwards, so anything undone here is undone off-screen.
  //
  // The pin is the reason this exists. It latches when it is pulled — that is
  // what makes a thrown control stay visibly thrown — so without something to
  // push it back in, it works exactly once and the second close does nothing.
  // `load` resets it too, but `load` only runs on a delivery, and closing the
  // drawing is not delivering it.
  putAway() {
    this.pin?.reset();
  }

  _clearPlaced() {
    let emptied = false;

    for (const station of this.stations) {
      if (station.machine) {
        station.machine.removeFromParent();
        station.machine.destroy({ children: true });
        station.machine = null;
        emptied = true;
      }
      station.zone.visible = true;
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

    // Centred on the sheet, so the row stays balanced whatever the machine
    // count is — two cards on offer sit as squarely as four.
    const rowWidth = specs.length * CARD.width + Math.max(0, specs.length - 1) * CARD.gap;
    let cardX = SHEET.x + Math.round((SHEET.width - rowWidth) / 2);

    for (const spec of specs) {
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

      this._homePositions.set(machineTile, home);
      cardX += CARD.width + CARD.gap;
    }
  }

  _onMachineDrop(machineTile) {
    const station = this.stations.find(
      (candidate) => !candidate.machine && candidate.zone.accepts(machineTile),
    );

    if (!station) {
      const home = this._homePositions.get(machineTile);
      tween(machineTile, { x: home.x, y: home.y }, SchematicScene.RETURN_DURATION_MS);
      return;
    }

    this._placeInCell(machineTile, station);
  }

  _placeInCell(machineTile, station) {
    station.machine = machineTile;

    // Committed. Taking a machine back out is the next mechanic to build — it
    // means reparenting to the scene again, which is why this is not just a
    // matter of leaving the tile interactive. Until then, a player who wants a
    // different chain gets a fresh board from `load`.
    machineTile.eventMode = 'none';

    // In the run it is a machine, not a card, so the backing goes away.
    machineTile.shedCard();

    // Over the belt, so its body closes the stretch it interrupts. The tray and
    // the sheet are different spaces, so the origin is the station's own.
    this.runLayer.addChild(machineTile);
    machineTile.position.set(station.origin.x, station.origin.y);

    station.zone.visible = false;

    // The cell is no longer open, so the belt that was running through it breaks
    // in two around the machine now standing there.
    this._rebuildSegments();

    this._recordPlacements();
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
  // Throwing the lever starts the drive — but **the belt is no longer the
  // sequence.** It is a written expression: the consist standing in the first
  // cell is the leading operand, and each machine is an operator holding its own
  // operand. So operations happen in precedence order, and `1 + 3 × 2` multiplies
  // before it adds, the way it would on paper.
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
    this._driving = true;

    // Nothing may be placed once the run is moving — a chain that changed under
    // a travelling consist would make the ledger a lie.
    for (const machineTile of this._homePositions.keys()) machineTile.eventMode = 'none';

    // The expression, left to right. `number` is tracked here rather than read
    // off the machine each time because a fold changes it mid-run.
    const chain = this.stations
      .filter((station) => station.machine)
      .map((station) => ({
        station,
        operator: station.machine.machineFunction.operator,
        number: station.machine.machineFunction.number,
        spent: false,
      }));

    let step;
    while ((step = nextOperation(chain))) {
      await pause(SchematicScene.DWELL_MS);

      if (step.kind === 'fold') await this._fold(step.target, step.source);
      else await this._applyToConsist(step.machine, chain);

      await pause(SchematicScene.DWELL_MS);
    }

    // Out the far end, whatever happened on the way.
    await this._travelConsistTo(this.exitCell);

    this._driving = false;
    this.emit('runcomplete', this.contents);
  }

  // Distance-proportional, so crossing three cells takes three cells' worth of
  // time and the run keeps one speed however far apart the machines are.
  async _slideConsistTo(x, { rate = SchematicScene.TRAVEL_MS } = {}) {
    const distance = Math.abs(x - this.consist.x);
    if (distance < 1) return;

    await tween(this.consist, { x }, (rate * distance) / BELT.cellPitch);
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

  // **A machine acting on the running collection — one turn of the run.**
  //
  // The row does not sail across the machine's face any more. It goes *in*:
  //
  //   1. up to the inlet, then through it, each member vanishing at the mouth
  //   2. once the whole row is inside, the board decides whether to show the work
  //   3. the window plays, if there is one
  //   4. what the machine made of it comes back out of the outlet
  //   5. and carries on down the run, to the next machine or to the exit
  //
  // Steps 2 and 3 are the only optional part, and `machinations` is what makes
  // them so. Everything else happens on every turn.
  async _applyToConsist(link, chain) {
    const station = link.station;
    const machine = station.machine;

    const inletX = this._inletX(station);
    const outletX = this._outletX(station);

    // 1 — up to the pipe, then in. Two moves rather than one: arriving at a
    // machine and being taken into it are different events, and the row is fed
    // slower than it travels.
    //
    // The clip goes on before the approach rather than after it. It has nothing
    // to cut while the row is still short of the mouth, and putting it on early
    // means there is no frame where it is switched on over a row that is already
    // touching the machine.
    this._clipConsistLeftOf(inletX);
    await this._slideConsistTo(inletX - this.consist.consistWidth / 2);
    await this._feedInto(inletX);

    // 2 and 3 — the machine now holds both operands and nothing is standing on
    // the deck. This is the only moment a window could play, because it is the
    // only moment the belt has nothing to say.
    if (this._machinations) await this._showMachinations(machine);

    // 4 — what comes out. The operand empties as the new row is built: the boxes
    // the machine was holding are the ones about to stand on the deck.
    this._contents = applyOperator(this._contents, link.operator, link.number);
    machine.operand?.setCount(0);
    await this._emergeFrom(outletX);

    await this._spend(link);
    this._recordCarried(station);

    // 5 — on down the run.
    await this._slideConsistTo(this._nextStopX(link, chain));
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

  // **The row is masked while it is passing through a machine.**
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
  // Masking the consist rather than reparenting it is what keeps the row on the
  // deck in front of the run, where it has to be — it travels over everything the
  // deck is made of, so "behind the drawing" was never available to it the way it
  // is to a single tile in a MachineTile's contentLayer.
  _clipConsistLeftOf(x) {
    this._clipConsist(x - SchematicScene.CLIP_SPAN, x);
  }

  _clipConsistRightOf(x) {
    this._clipConsist(x, x + SchematicScene.CLIP_SPAN);
  }

  _clipConsist(fromX, toX) {
    this._unclipConsist();

    const { CLIP_RISE, CLIP_DROP } = SchematicScene;

    // A sibling of the consist, not a child: the whole point is that it stays
    // still while the row moves through it.
    const clip = new Graphics()
      .rect(fromX, BELT.deckY - CLIP_RISE, toX - fromX, CLIP_RISE + CLIP_DROP)
      .fill(0xffffff);

    this.sheet.addChild(clip);
    this.consist.mask = clip;
    this._consistClip = clip;
  }

  _unclipConsist() {
    if (!this._consistClip) return;

    this.consist.mask = null;
    this._consistClip.removeFromParent();
    this._consistClip.destroy();
    this._consistClip = null;
  }

  // Where the row runs to once a machine is done with it: up to the next machine
  // that still has to act, or off the end if none has. Read off the chain rather
  // than the stations, because "still has to act" is a fact about the run in
  // progress and not about what was placed.
  //
  // The consist only ever moves right, so this can take the first match — see the
  // ordering property in runDrive.
  _nextStopX(link, chain) {
    const ahead = chain.find(
      (other) => !other.spent && other.station.cell > link.station.cell,
    );

    if (!ahead) return this._cellX(this.exitCell);
    return this._inletX(ahead.station) - this.consist.consistWidth / 2;
  }

  // The machine thinking, for a board that wants the work shown as well as done.
  //
  // **This is the base bubble and its three dots, not the operator's own
  // machinery.** `AdditionWindow` and `MultiplicationWindow` are written around a
  // single `Tile` they take ownership of, and what arrives here is a `Consist` —
  // a collection whose head is a `Crate`, which is not a `Tile` at all. Teaching
  // those two to take a row is the open piece of work; see the rough edges. Until
  // then this is the seam, and it is a real one: the flag, the timing and the
  // place in the sequence are all settled, and what changes is what gets drawn
  // inside the bubble.
  async _showMachinations(machine) {
    // runLayer sits at the sheet's own origin, so a machine's position needs no
    // conversion to hang a bubble over it. Added to the sheet rather than the
    // layer so nothing on the run can cover it.
    const bubble = new MachinationsWindow(this._stage, null, machine);
    bubble.position.set(
      Math.round(machine.x + machine.unitSize / 2 - MachinationsWindow.WIDTH / 2),
      Math.round(machine.y - MachinationsWindow.HEIGHT),
    );
    this.sheet.addChild(bubble);

    await bubble.showMachinations();

    bubble.removeFromParent();
    bubble.destroy({ children: true });
  }

  // **The fold — precedence made physical.**
  //
  // A `×` downstream of a `+` binds tighter, so it acts on what the `+` is
  // holding rather than on the cargo: the boxes come out of the `+`, travel to
  // the `×`, are multiplied, and go back. `1 + 3 × 2` leaves a machine reading
  // `+6` standing where `+3` was, and the consist never moved.
  //
  // This is the whole reason an operand had to become a collection of boxes
  // rather than a number on a plate. You cannot extract three of a numeral.
  async _fold(target, source) {
    const product = foldedNumber(target, source);

    const holder = target.station.machine;

    const pickUp = this._operandAnchor(source.station);
    const putBack = this._operandAnchor(target.station);

    // Out of the machine that was holding them, onto the run layer where they
    // can cross the gap between the two.
    const taken = holder.operand.detach(this.runLayer);

    await Promise.all(taken.map((box, i) => this._carry(box, pickUp, i)));
    for (const box of taken) box.destroy();

    // What the multiplier makes of them. A fresh block rather than the same
    // boxes moved around: the count has changed, and the whole point is that
    // more come back than went in.
    const produced = new Operand(product);
    produced.position.set(pickUp.x, pickUp.y);
    produced.alpha = 0;
    this.runLayer.addChild(produced);

    await tween(produced, { alpha: 1 }, SchematicScene.FOLD_SETTLE_MS);

    // Handing them back is the run going the other way, and a still drawing has
    // no way to say so but the rotation arrows.
    const crossed = this._segmentsBetween(target.station.cell, source.station.cell);
    for (const { belt } of crossed) belt.setDirection(-SchematicScene.RUN_DIRECTION);

    await tween(produced, { x: putBack.x, y: putBack.y }, SchematicScene.FOLD_TRAVEL_MS);

    for (const { belt } of crossed) belt.setDirection(SchematicScene.RUN_DIRECTION);

    produced.destroy({ children: true });

    // Plate and boxes together — the machine now genuinely is `+6`.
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

  async _carry(box, to, index) {
    await pause(index * SchematicScene.FOLD_STAGGER_MS);
    await tween(box, { x: to.x, y: to.y }, SchematicScene.FOLD_TRAVEL_MS);
  }

  // Run and done. A spent machine fades and is never chosen again — what it did
  // is part of the expression, so it stays on the drawing rather than leaving.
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
// A machine's port line always sits at half its own height, and a crate's centre
// always sits at half its own height above the deck. So standing a machine in a
// cell is one subtraction, and its inlet lands on the crate's centreline by
// construction — no per-machine offset, and it still holds if either part is
// ever resized.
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

// `x`, `x+3`, `2x+6` — the row written the way it would be on paper. A row with
// no crates left is a plain number.
function expressionOf({ crates, units }, label = 'x') {
  const unknowns = crates === 0 ? '' : crates === 1 ? label : `${crates}${label}`;

  if (!unknowns) return `${units}`;
  return units === 0 ? unknowns : `${unknowns}+${units}`;
}

// Addition puts more ones on the belt whatever arrived; multiplication copies
// the whole collection, unknowns and ones alike. Both are the collection model
// stated directly — there is no coefficient anywhere, because two crates side by
// side already are 2x.
function applyOperator({ crates, units }, operator, number) {
  switch (operator) {
    case '+':
      return { crates, units: units + number };
    case '×':
      return { crates: crates * number, units: units * number };
    default:
      return { crates, units };
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
