import { Container } from 'pixi.js';
import { DraftingTable } from '../components/DraftingTable.js';
import { Sheet } from '../components/Sheet.js';
import { ConveyorBelt } from '../components/ConveyorBelt.js';
import { Dropzone } from '../components/Dropzone.js';
import { MachineCard } from '../components/MachineCard.js';
import { MachineTile } from '../components/MachineTile.js';
import { MachineFunction } from '../components/MachineFunction.js';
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
  constructor(stage, {
    request = SchematicScene.DEFAULT_REQUEST,
    closable = false,
    ledger = false,
  } = {}) {
    super();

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

    this.segmentCells = [];
    for (let cell = CRATE_CELL; cell < this.cells; cell += 2) this.segmentCells.push(cell);

    this.exitCell = this.cells - 1;

    this._homePositions = new Map();
    this._driving = false;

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

  // Stations and the machines standing in them go down **before** the belt, so
  // the band passes in front of whatever sits below the deck — the same draw
  // order a stand's post used. That is what closes the deck over a machine's
  // base and makes it read as mounted into the run rather than laid on top.
  // **The belt is broken at every station, and the machine bridges the break.**
  //
  // One continuous conveyor could not do what the run now asks of it. Operations
  // happen in precedence order rather than belt order, so at any moment one
  // stretch of the run is working while the rest holds still — and a stretch
  // handing an operand back upstream is genuinely running the other way. A single
  // belt has one direction and one drive; segments have one each.
  //
  // Breaking it costs no width at all. `SEAM_GAP` was chosen so the cell rhythm
  // carries across a join, which means a seam consumes exactly one pitch — so a
  // run broken anywhere is the same `cells * pitch + 44` as an unbroken one. Each
  // segment simply starts at its own cell: `BELT.x + cell * pitch`.
  _buildRun() {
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

    // One cell each. The machine standing over the seam is 96 wide against a
    // 52px gap, so its body closes the join and its inlet stub overlaps the
    // barrel feeding it — the run reads as passing through the machine rather
    // than stopping either side of it.
    this.segments = this.segmentCells.map((cell) => {
      const belt = new ConveyorBelt({
        cells: 1,
        cellPitch: BELT.cellPitch,
        direction: SchematicScene.RUN_DIRECTION,
      });
      belt.position.set(BELT.x + cell * BELT.cellPitch, BELT.deckY);
      this.sheet.addChild(belt);

      return { cell, belt };
    });

    // Stands on the deck, so it goes on after the belts.
    this.consist = new Consist(this._stage, { label: this._request.label ?? 'x' });
    this.sheet.addChild(this.consist);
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
  _segmentsBetween(fromCell, toCell) {
    const low = Math.min(fromCell, toCell);
    const high = Math.max(fromCell, toCell);
    return this.segments.filter(({ cell }) => cell > low && cell < high);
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
    for (const station of this.stations) {
      if (station.machine) {
        station.machine.removeFromParent();
        station.machine.destroy({ children: true });
        station.machine = null;
      }
      station.zone.visible = true;
    }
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
      const machineTile = new MachineTile(this._stage, { legs: false, operand: true });

      // The card hangs off the tile rather than sitting under it, so dragging a
      // machine picks the whole card up with it.
      const card = new MachineCard({ width: CARD.width, height: CARD.height });
      machineTile.attachCard(card);

      const inset = card.inset(machineTile.unitSize);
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

    // Under the belt, so the band closes over its base. The tray and the sheet
    // are different spaces, so the origin is the station's own.
    this.runLayer.addChild(machineTile);
    machineTile.position.set(station.origin.x, station.origin.y);

    station.zone.visible = false;
    this._recordPlacements();
  }

  // A machine that arrived already placed. Same door as a dropped one, minus the
  // card it never had.
  _placeGiven({ cell, operator, number }) {
    const station = this.stations.find((candidate) => candidate.cell === cell);
    if (!station || station.machine) return;

    const machineTile = new MachineTile(this._stage, { legs: false, operand: true });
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
      else await this._applyToConsist(step.machine);

      await pause(SchematicScene.DWELL_MS);
    }

    // Out the far end, whatever happened on the way.
    await this._travelConsistTo(this.exitCell);

    this._driving = false;
    this.emit('runcomplete', this.contents);
  }

  // Distance-proportional, so crossing three cells takes three cells' worth of
  // time and the run keeps one speed however far apart the machines are.
  async _travelConsistTo(cell) {
    const to = this._cellX(cell);
    const distance = Math.abs(to - this.consist.x);
    if (distance < 1) return;

    await tween(this.consist, { x: to }, (SchematicScene.TRAVEL_MS * distance) / BELT.cellPitch);
  }

  // A machine acting on the running collection. The consist travels *through* it
  // — out the far side, into the next conveyor — and the machine hands over what
  // it was holding as it passes.
  async _applyToConsist(link) {
    await this._travelConsistTo(link.station.cell + 1);

    this._contents = applyOperator(this._contents, link.operator, link.number);

    // The operand empties as the row grows, which is the delivery: the boxes the
    // machine was holding are now standing on the deck.
    link.station.machine.operand?.setCount(0);
    await this.consist.setContents(this._contents, { animate: true });

    await this._spend(link);
    this._recordCarried(link.station);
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
