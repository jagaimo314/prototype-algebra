import { Application, Container, Rectangle } from 'pixi.js';
import { DraftingTable } from './components/DraftingTable.js';
import { Sheet } from './components/Sheet.js';
import { ConveyorBelt } from './components/ConveyorBelt.js';
import { Dropzone } from './components/Dropzone.js';
import { MachineCard } from './components/MachineCard.js';
import { MachineTile } from './components/MachineTile.js';
import { MachineFunction } from './components/MachineFunction.js';
import { Crate } from './components/Crate.js';
import { Consist } from './components/Consist.js';
import { DriveLever } from './components/DriveLever.js';
import { Ledger } from './components/Ledger.js';
import { tween } from './utils/animate.js';
import { theme } from './theme.js';
import {
  BOARD,
  GRID_UNIT_SIZE,
  GRID_MAJOR_EVERY,
  SHEET,
  BELT,
  CRATE_CELL,
  STATION_CELLS,
  LEDGER,
  LEVER,
  CARD,
} from './layout.js';

// The board. One conveyor, a crate standing in the first cell, open cells
// downstream, and a tray of machines on the table below the sheet.
//
// There is no separate place to compose a chain: the cells of the run *are* the
// stations, so a machine is dragged out of the tray and dropped straight into
// one. What the player builds is the thing that runs.
//
// The belt still doesn't move. Placement and the drawing are what this file
// does; the drive, the machination and the verdict are not wired up yet.

// Which way the deck runs. Only the rotation arrows change — the whole point of
// the apparatus is that the inverse costs nothing to draw.
const RUN_DIRECTION = 1;

// What the crate goes in as.
const UNKNOWN = 'x';

// The machines on offer. More than there are cells, so a level is never solved
// by taking the only cards on the table.
//
// Only `+` and `×` for now: those are the two the collection model below grows
// under without ever needing a fraction or a negative. `−` and `÷` shrink a
// collection and can break both, so they arrive with the level generator that
// guarantees they can't — see the constraints section of the design doc.
const TRAY = [
  { operator: '+', number: 3 },
  { operator: '×', number: 2 },
  { operator: '+', number: 1 },
  { operator: '×', number: 3 },
];

// How long the consist takes to cross one cell, and how long it stands at a
// machine before and after the work.
const TRAVEL_MS = 620;
const DWELL_MS = 320;

// Which ledger column is which. The table itself is generic; these are this
// board's use of it.
const COLUMN = { did: 0, undo: 1, carried: 2 };

const OPENING_ROW = 0;

const RETURN_DURATION_MS = 260;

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

const app = new Application();
await app.init({ background: theme.backdrop, resizeTo: window });
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

const table = new DraftingTable({ width: BOARD.width, height: BOARD.height });
app.stage.addChild(table);

const sheet = new Sheet({
  width: SHEET.width,
  height: SHEET.height,
  margin: SHEET.margin,
  topMargin: SHEET.topMargin,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: GRID_MAJOR_EVERY,
});
sheet.position.set(SHEET.x, SHEET.y);
app.stage.addChild(sheet);

// ------------------------------------------------------------------ the run
//
// Stations and the machines standing in them go down **before** the belt, so the
// band passes in front of whatever sits below the deck — the same draw order a
// stand's post used. That is what closes the deck over a machine's base and
// makes it read as mounted into the run rather than laid on top of it.

const runLayer = new Container();
sheet.addChild(runLayer);

const belt = new ConveyorBelt({
  cells: BELT.cells,
  cellPitch: BELT.cellPitch,
  direction: RUN_DIRECTION,
});
belt.position.set(BELT.x, BELT.deckY);

// Where a machine standing in cell `i` has its top-left corner, in sheet
// coordinates. Integer, because a placement target that reports fractions is
// what the rounding trap in Dropzone.getOriginIn exists to prevent.
function stationOrigin(cell) {
  return {
    x: Math.round(BELT.x + belt.cellCentre(cell).x - MachineTile.SIZE / 2),
    y: MACHINE_TOP,
  };
}

const stations = STATION_CELLS.map((cell) => {
  const origin = stationOrigin(cell);

  const zone = new Dropzone({
    size: MachineTile.SIZE,
    height: STATION_HEIGHT,
    portY: MachineTile.portOffset(),
  });
  zone.position.set(origin.x, origin.y);
  runLayer.addChild(zone);

  return { cell, zone, origin, machine: null };
});

sheet.addChild(belt);

// ------------------------------------------------------------ what it carries
//
// A value is a collection, not a number written on one thing: the crate carries
// the unknown and unit tiles are worth one each, so the row *is* the quantity.
// `contents` is the arithmetic — crates are how many `x`, units are how many
// ones — and the Consist is only ever told the counts.
//
// It stands on the deck, so it goes on after the belt.
let contents = { crates: 1, units: 0 };

const consist = new Consist(app.stage, { label: UNKNOWN });
consist.setContents(contents);
const startAt = belt.cellCentre(CRATE_CELL);
consist.position.set(BELT.x + startAt.x, BELT.deckY + startAt.y);
sheet.addChild(consist);

// `x`, `x+3`, `2x+6` — the row written the way it would be on paper. A row with
// no crates left is a plain number.
function expressionOf({ crates, units }) {
  const unknowns = crates === 0 ? '' : crates === 1 ? 'x' : `${crates}x`;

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

// --------------------------------------------------------------- the ledger
//
// An opening row for what went in, one row per cell that can hold an operation,
// and a footing for what comes out. One cell is one row, which is the whole
// reason the pitch is a machine wide.

const ledger = new Ledger({
  columns: [34, 34, 56],
  rows: STATION_CELLS.length + 2,
  header: Ledger.HEADER_HEIGHT,
  footing: true,
});
ledger.position.set(LEDGER.x, LEDGER.y);
sheet.addChild(ledger);

// The two columns run in opposite directions, and saying so is the only thing
// on the sheet that explains the game.
ledger.placeInHeader(COLUMN.did, Ledger.directionMark({ down: true }));
ledger.placeInHeader(COLUMN.undo, Ledger.directionMark({ down: false }));

// The opening balance is drawn, not written: the same crate, small enough to sit
// in a cell of the table. `place` centres what it is given, and a Crate is drawn
// upward from its base, so it needs nudging down by half its height.
const openingCrate = ledger.place(OPENING_ROW, COLUMN.did, new Crate({ label: null, width: 14, height: 11 }));
openingCrate.y += openingCrate.crateHeight / 2;

ledger.setCell(OPENING_ROW, COLUMN.carried, UNKNOWN, {
  italic: true,
  size: Ledger.SMALL_FONT_SIZE,
});

// An empty cell leaves ruled space rather than a placeholder, so the record
// visibly fills as the run is built.
function recordPlacements() {
  stations.forEach((station, i) => {
    const machineFunction = station.machine?.machineFunction;

    ledger.setCell(
      OPENING_ROW + 1 + i,
      COLUMN.did,
      machineFunction ? `${machineFunction.operator}${machineFunction.number}` : null,
      { bold: true },
    );
  });
}

recordPlacements();

// ----------------------------------------------------------------- the tray
//
// The machines live on the stage rather than on the sheet while they are still
// cards, so a drag never crosses coordinate spaces mid-gesture. They are drawn
// legless like every other part here: nothing on this board stands on a floor,
// because the board has no ground line.

const homePositions = new Map();

const rowWidth = TRAY.length * CARD.width + (TRAY.length - 1) * CARD.gap;
let cardX = SHEET.x + Math.round((SHEET.width - rowWidth) / 2);

for (const spec of TRAY) {
  const machineTile = new MachineTile(app.stage, { legs: false });

  // The card hangs off the tile rather than sitting under it on the stage, so
  // dragging a machine picks the whole card up with it.
  const card = new MachineCard({ width: CARD.width, height: CARD.height });
  machineTile.attachCard(card);

  const inset = card.inset(machineTile.unitSize);
  const home = { x: cardX + inset.x, y: CARD.y + inset.y };
  machineTile.position.set(home.x, home.y);
  machineTile.on('tiledragend', handleMachineDrop);
  app.stage.addChild(machineTile);
  machineTile.addMachineFunction(new MachineFunction(spec));

  homePositions.set(machineTile, home);
  cardX += CARD.width + CARD.gap;
}

function handleMachineDrop(machineTile) {
  const station = stations.find((candidate) => !candidate.machine && candidate.zone.accepts(machineTile));

  if (!station) {
    returnToTray(machineTile);
    return;
  }

  placeInCell(machineTile, station);
}

function placeInCell(machineTile, station) {
  station.machine = machineTile;

  // Committed. Taking a machine back out is the next mechanic to build — it
  // means reparenting to the stage again, which is why this is not just a matter
  // of leaving the tile interactive.
  machineTile.eventMode = 'none';

  // In the run it is a machine, not a card, so the backing goes away.
  machineTile.shedCard();

  // Under the belt, so the band closes over its base. Both spaces are the
  // sheet's, so the origin carries across unchanged.
  runLayer.addChild(machineTile);
  machineTile.position.set(station.origin.x, station.origin.y);

  station.zone.visible = false;
  recordPlacements();
}

function returnToTray(machineTile) {
  const home = homePositions.get(machineTile);
  tween(machineTile, { x: home.x, y: home.y }, RETURN_DURATION_MS);
}

// ------------------------------------------------------------------ the run
//
// Throwing the lever starts the drive. The consist walks the run a cell at a
// time and every machine it meets acts on it as it passes, so the order the
// player put the machines in is the order the operations happen — the belt is
// the sequence.

const lever = new DriveLever();
lever.position.set(LEVER.x, LEVER.y);
sheet.addChild(lever);

lever.on('driverthrown', runDrive);

function cellX(cell) {
  return BELT.x + belt.cellCentre(cell).x;
}

// The lever won't throw twice, but the drive is worth guarding on its own: two
// overlapping runs apply every machine twice and the ledger records it once, so
// the board would quietly disagree with itself.
let driving = false;

async function runDrive() {
  if (driving) return;
  driving = true;

  // Nothing may be placed once the belt is moving — a chain that changed under
  // a travelling crate would make the ledger a lie.
  for (const machineTile of homePositions.keys()) machineTile.eventMode = 'none';

  for (let cell = CRATE_CELL + 1; cell < BELT.cells; cell++) {
    await tween(consist, { x: cellX(cell) }, TRAVEL_MS);

    const station = stations.find((candidate) => candidate.cell === cell);
    if (!station?.machine) continue;

    await pause(DWELL_MS);
    await workAt(station);
    await pause(DWELL_MS);
  }

  driving = false;
}

// One machine's worth of work. The counts change first, then the row is laid out
// again so the new members appear where they belong; the ledger's carried column
// takes what the row is now worth.
async function workAt(station) {
  const { operator, number } = station.machine.machineFunction;

  contents = applyOperator(contents, operator, number);

  await consist.setContents(contents, { animate: true });

  station.machine.emptyMagazine();

  ledger.setCell(
    OPENING_ROW + 1 + stations.indexOf(station),
    COLUMN.carried,
    expressionOf(contents),
    { size: Ledger.SMALL_FONT_SIZE },
  );
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ------------------------------------------------------------ stage scaling

// Same fixed-board scaling as main.js: drawn once at 1280 x 800 and scaled to
// fit, so nothing above has to account for the window.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // hitArea is interpreted in the stage's own (now scaled) space, so the whole
  // window has to be expressed there — otherwise Tile's stage-level pointermove
  // stops firing as soon as a drag leaves the board.
  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );
}

fitStage();
app.renderer.on('resize', fitStage);

globalThis.__PROBE__ = {
  app,
  sheet,
  belt,
  stations,
  consist,
  lever,
  ledger,
  runDrive,
  get contents() { return contents; },
};
