import { Application, Container, Graphics, Rectangle } from 'pixi.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Crate } from '../components/units/Crate.js';
import { Dropzone } from '../components/schematics/Dropzone.js';
import { Grid } from '../components/schematics/Grid.js';
import { MachineCard } from '../components/schematics/MachineCard.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { Tally } from '../components/schematics/Tally.js';
import { UnitTile } from '../components/units/UnitTile.js';
import { Wall } from '../components/schematics/Wall.js';
import { tween } from '../utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, GRID_MAJOR_EVERY, GRID_UNIT_SIZE, SHEET } from '../layout.js';

// **The bench for solving an unknown** — chapters 3–5, and the first thing on this board that
// runs backwards.
//
// The board opens on a factory that has already run: an unknown went in, a `×3` acted on it,
// and fifteen boxes are standing on the scale. That is `3x = 15` drawn rather than written.
//
// **The answer is a gesture, not a calculation.** You take the `×3` back off the run, turn it
// over into `÷3`, and apply it to the *result* instead of to the input. Fifteen through a
// `÷3` is five, so `x` is five. Undoing an operation by inverting it and running it on the
// answer is the whole of the lesson, and every step of it can be made physical.
//
// ------------------------------------------------------------------ the window
//
// **The drawing is longer than the paper, and the paper does not move.** The sheet is exactly
// the size it is on the real board — same width, same margins, same frame — and the run,
// the wall and the scale live in a **scroll layer clipped to the drawing area**. Sliding that
// layer feeds the drawing past a fixed opening the way a roll feeds past a window: what
// leaves on the left is *gone*, and what was never there arrives from the right.
//
// Two things fall out of it that a sliding sheet could not give:
//
//   - **Nothing beyond the scale is visible until it is scrolled to.** The scale's plate ends
//     at 960, which is exactly where the drawing area does, so the first view stops at the
//     answer. The second run stands at 1040 — past the frame, and no part of it can be seen
//     until the drawing brings it in.
//   - **The frame stays where the eye left it.** A window has to be still to be a window; a
//     border sliding past the table's edge is a different statement, and a busier one.
//
// The paper's own ruling scrolls with the drawing rather than staying with the frame, which
// is what keeps it a roll of paper and not a drawing dragged across a light table. `Sheet`
// builds a grid to its own width, so this hides that one and lays a long one in the scroll
// layer beside the run.
//
// ------------------------------------------------------------------ the gestures
//
// Three moves that had never existed, and this page is where they are staged:
//
//   1  **a machine comes back off the belt.** `SchematicScene` commits a placed machine —
//      `eventMode` goes to `'none'` and there is no way out — so releasing one to the table
//      is new. It lands as a card, and the card is **flippable**.
//   2  **the card can be turned over.** `MachineCard({ flippable: true })` draws a rotation
//      arrow in its corner; tapping it swaps the plate through `MachineFunction.INVERSE`.
//      Only a card can flip: a machine standing in the run is committed.
//   3  **the drawing scrolls**, until the wall is at the left of the opening and a second
//      conveyor with one open station has come in from the right.
//
// **This is a bench, composed directly rather than through `SchematicScene`.** The scene
// assumes one run, one consist, one fixed sheet and `layout.js` absolutes; a second section
// and a scrolling drawing are a restructure, not an option. Both live pages mount that scene,
// so the safe order is to make the gesture read here and fold it back afterwards.
//
// **What is deliberately not built yet: the handoff.** The fifteen stay on the scale. Giving
// them back — out through the bore and onto the second belt, which is how it should go — is
// the next step, and it needs a `Tally` that can release what it weighed.

// ----------------------------------------------------------------- the drawing
//
// Sheet-local coordinates, exactly like `layout.js`'s belt and tally — and for the first
// section, exactly the same *numbers*, because the first view is the real board's own
// geometry with the tally on. What is new is only that the drawing carries on past the frame.

// The opening: the drawing area inside the sheet's ruled border.
const DRAW = {
  left: SHEET.margin,
  top: SHEET.topMargin,
  width: SHEET.width - SHEET.margin * 2,
  height: SHEET.height - SHEET.topMargin - SHEET.margin,
};

const DECK_Y = 288;
const PITCH = MachineTile.SIZE;
const R = ConveyorBelt.OUTER_RADIUS;

// The run that already happened: the unknown in the first cell, the `×3` standing in the
// station, and the exit it left by. Seven cells, which is the real board's length with the
// wall in place.
const RUN_A = { x: 40, cells: 7, machineCell: 1 };

// The wall. At 768 its strokes reach back 34 to the run's last barrel — the same reach
// `layout.js` gives it — and the scale it carries ends at 960, which is exactly where the
// drawing area does. **That is what stops the first view showing anything past the answer.**
const RULE_X = 768;
const TALLY_WIDTH = SHEET.width - SHEET.margin - RULE_X;

// **The second wall**, on the far side of the scale. The fifteen stand *between* two of them:
// the `=` they came out of, and the `=` they are about to go back through — `3x = 15` on one
// side and `15 ÷ 3 = 5` on the other. It carries a bore like the first because the boxes have
// to leave the same way they arrived.
//
// It stands one box clear of the plate's far edge, so the pipe's strokes do not run over the
// pile the way the first wall's deliberately do.
const RETURN_RULE_X = 992;

// The second run, past the frame entirely. Two stations, one offered: a lone open cell reads
// better with conveyor either side of it.
const RUN_B = { x: 1040, cells: 5, stationCell: 1 };

// How long the drawing is, for the ruling that scrolls with it.
const DRAWING_WIDTH = 1700;

// `3x = 15`, and the two numbers the page is about.
const FACTOR = 3;
const ANSWER = 15;

// Where the drawing comes to rest: the wall at the left of the opening.
const SCROLL_TO = DRAW.left - RULE_X;

const MACHINE_TOP = Math.round(DECK_Y - Crate.HEIGHT / 2 - MachineTile.portOffset());
const STATION_HEIGHT = DECK_Y - MACHINE_TOP;

// The table below the paper, where a released machine lands. **Board coordinates, not
// sheet-local** — a card lies on the table, so it must not travel with the drawing.
const TRAY_Y = 596;

const SETTLE_MS = 2000; // how long the finished factory stands before anything moves
const RELEASE_MS = 700;
const CARD_FADE_MS = 260;
const SCROLL_MS = 1400;
const RETURN_MS = 220;

// ---------------------------------------------------------------------- the app

const app = new Application();

await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

const board = new Container();
app.stage.addChild(board);

// The table. A flat fill rather than a `DraftingTable` — this bench is about what happens on
// the paper, and the grain would only be one more thing under it.
board.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.table));

// The paper, at exactly the size and place it has on the real board, and it **does not move**.
const paper = new Sheet({
  width: SHEET.width,
  height: SHEET.height,
  margin: SHEET.margin,
  topMargin: SHEET.topMargin,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: GRID_MAJOR_EVERY,
});
paper.position.set(SHEET.x, SHEET.y);
board.addChild(paper);

// The sheet's own ruling belongs to the paper, and here the paper is the window. The drawing
// carries its own, long enough to scroll.
paper.grid.visible = false;

// **The scroll layer, clipped to the opening.** Everything drawn on the sheet lives in here,
// so one coordinate — `scroll.x` — is the whole of the motion, and the clip is what makes it
// a window rather than a drawing sliding over a table.
const scroll = new Container();
const opening = new Graphics()
  .rect(DRAW.left, DRAW.top, DRAW.width, DRAW.height)
  .fill(0xffffff);

paper.addChild(scroll, opening);
scroll.mask = opening;

const ruling = new Grid({
  unitSize: GRID_UNIT_SIZE,
  width: DRAWING_WIDTH,
  height: DRAW.height,
  style: 'dots',
  lineColor: theme.line,
  lineAlpha: theme.gridDotAlpha,
  majorEvery: GRID_MAJOR_EVERY,
  majorColor: theme.line,
  majorAlpha: theme.gridMajorAlpha,
});
ruling.position.set(DRAW.left, DRAW.top);
scroll.addChild(ruling);

// The run goes on before the machines and the wall, so a mounted machine covers the ends of
// the segments it stands between and a box crossing the bore passes behind the pipe.
const beltLayer = new Container();
const runLayer = new Container();
scroll.addChild(beltLayer, runLayer);

// The tray sits on the **board**, not on the paper, so a released card does not scroll away.
const tableLayer = new Container();
board.addChild(tableLayer);

// -------------------------------------------------------------------- the parts

// A cell's centre, in drawing coordinates. Same arithmetic `SchematicScene._cellX` does,
// taken per run because this page has two of them.
function cellCentreX(run, cell) {
  return run.x + R + (cell + 0.5) * PITCH;
}

function stationOrigin(run, cell) {
  return { x: Math.round(cellCentreX(run, cell) - MachineTile.SIZE / 2), y: MACHINE_TOP };
}

// One conveyor covering `count` cells starting at `from`. **A seam consumes exactly one
// pitch**, so a segment standing at `run.x + from * PITCH` puts its own `cellCentre(i)` at
// `cellCentreX(run, from + i)` — which is why the run can be broken at a machine without
// anything else moving.
function addSegment(run, from, count) {
  const belt = new ConveyorBelt({ cells: count, cellPitch: PITCH });
  belt.position.set(run.x + from * PITCH, DECK_Y);
  beltLayer.addChild(belt);
  return belt;
}

function addMachine(run, cell, { operator, number }) {
  const machine = new MachineTile(app.stage, { legs: false, operand: true, mounted: true });
  machine.addMachineFunction(new MachineFunction({ operator, number }));
  machine.eventMode = 'none';

  const origin = stationOrigin(run, cell);
  machine.position.set(origin.x, origin.y);
  runLayer.addChild(machine);

  return machine;
}

function addStation(run, cell) {
  const zone = new Dropzone({
    size: MachineTile.SIZE,
    height: STATION_HEIGHT,
    portY: MachineTile.portOffset(),
  });

  const origin = stationOrigin(run, cell);
  zone.position.set(origin.x, origin.y);
  runLayer.addChild(zone);

  return zone;
}

// ------------------------------------------------------------------- the board
//
// Rebuilt whole by `Replay`, the way `animation-test` resets a rig: the sequence moves a
// machine between two parents and scrolls the drawing, and unwinding that step by step is
// more code than starting over.

let state = null;

function build() {
  beltLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  runLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  tableLayer.removeChildren().forEach((child) => child.destroy({ children: true }));

  scroll.x = 0;

  // **Run A: the factory that already ran.** Broken at the machine, which is the only place
  // the run breaks — the other stations are plain conveyor because nothing stands in them.
  addSegment(RUN_A, 0, RUN_A.machineCell);
  addSegment(RUN_A, RUN_A.machineCell + 1, RUN_A.cells - RUN_A.machineCell - 1);

  // The unknown, standing where it went in. It is a *diagram* of `3x = 15` rather than a
  // frozen run-state: the run is over, and this is the term it started from.
  const unknown = new Crate({ label: 'x' });
  unknown.position.set(cellCentreX(RUN_A, 0), DECK_Y);
  runLayer.addChild(unknown);

  const machine = addMachine(RUN_A, RUN_A.machineCell, { operator: '×', number: FACTOR });

  // **The wall, with the answer already weighed.** `preload` stands the boxes in the slots
  // `admit` would have landed them in — courses of five, right to left, the plate dropped a
  // box per closed course — with none of the travel, because the travel already happened.
  const tally = new Tally({
    rise: DECK_Y - DRAW.top,
    depth: DRAW.top + DRAW.height - DECK_Y,
    width: TALLY_WIDTH,
    reach: RULE_X - (RUN_A.x + RUN_A.cells * PITCH + R),
    capacity: ANSWER,
  });
  tally.position.set(RULE_X, DECK_Y);
  runLayer.addChild(tally);

  tally.preload(Array.from({ length: ANSWER }, () => {
    const box = new UnitTile(app.stage);
    box.eventMode = 'none';
    return box;
  }));

  // The far side of the scale. Its reach is the same as the first wall's, so both apertures
  // are cut to the same glyph and a box leaving reads exactly like a box that arrived.
  const returnWall = new Wall({
    rise: DECK_Y - DRAW.top,
    depth: DRAW.top + DRAW.height - DECK_Y,
    reach: RULE_X - (RUN_A.x + RUN_A.cells * PITCH + R),
  });
  returnWall.position.set(RETURN_RULE_X, DECK_Y);
  runLayer.addChild(returnWall);

  // **Run B: where the inverse goes.** Unbroken, because nothing stands in it yet — and
  // wholly outside the opening until the drawing brings it in.
  addSegment(RUN_B, 0, RUN_B.cells);
  const station = addStation(RUN_B, RUN_B.stationCell);

  state = { machine, tally, returnWall, station, placed: false, card: null };
  return state;
}

// -------------------------------------------------------------------- the drop
//
// **What the board has never let a player do**: put a machine back into a run. The card is on
// the table and the station is inside the scrolled drawing, so the two are in different spaces
// — which is exactly what `Dropzone.accepts` and `getOriginIn` exist to reconcile, via a
// global round-trip that holds whatever either object's parents are doing.

function onDrop(machine) {
  const current = state;
  if (!current || current.placed || machine !== current.machine) return;

  if (!current.station.accepts(machine)) {
    // Home again, to the middle of the table.
    const inset = machine.card ? machine.card.inset(MachineTile.SIZE, machine.tileHeight) : { x: 0, y: 0 };
    tween(machine, {
      x: Math.round((BOARD.width - MachineCard.WIDTH) / 2) + inset.x,
      y: TRAY_Y + inset.y,
    }, RETURN_MS);
    return;
  }

  current.placed = true;

  // Into the drawing, at the station's own origin — so it scrolls with the run from here on,
  // which is the whole difference between a machine on the table and one in the belt.
  const origin = stationOrigin(RUN_B, RUN_B.stationCell);
  runLayer.addChild(machine);
  machine.position.set(origin.x, origin.y);

  // Committed: in the run it is a machine and not a card, so the backing goes — and with it
  // the flip control, because a machine standing in a run may no longer be turned over.
  machine.eventMode = 'none';
  machine.cursor = 'default';
  machine.shedCard();

  current.station.visible = false;
}

// ---------------------------------------------------------------- the sequence

// **A machine coming back off the run**, which the board has never been able to do. It
// crosses from the drawing to the table, so the `toGlobal`/`toLocal` round-trip is not
// optional — and it has to happen *before* the drawing scrolls, or the machine would be
// leaving from somewhere it no longer is.
async function release(machine) {
  const world = machine.parent.toGlobal(machine.position);
  tableLayer.addChild(machine);
  machine.position.copyFrom(tableLayer.toLocal(world));

  const card = new MachineCard({ flippable: true });
  const inset = card.inset(MachineTile.SIZE, machine.tileHeight);
  const home = {
    x: Math.round((BOARD.width - MachineCard.WIDTH) / 2) + inset.x,
    y: TRAY_Y + inset.y,
  };

  await tween(machine, { x: home.x, y: home.y }, RELEASE_MS);

  // The card arrives under the machine rather than travelling with it: what came off the belt
  // is a machine, and it becomes something you can hold once it has landed.
  machine.attachCard(card);
  card.alpha = 0;
  await tween(card, { alpha: 1 }, CARD_FADE_MS);

  // Back in the player's hands: draggable again, its corner arrow live, and a station to aim
  // at. `Tile` emits `tiledragend` on every pointerup, so this is where a drop is judged.
  machine.eventMode = 'static';
  machine.cursor = 'grab';
  machine.on('tiledragend', onDrop);

  return card;
}

// **The drawing feeds past the opening**, until the wall stands at its left edge. One
// coordinate, and the clip does the rest: the first run leaves on the left and the second
// arrives from the right, neither of them ever crossing the frame.
function scrollToAnswer() {
  return tween(scroll, { x: SCROLL_TO }, SCROLL_MS);
}

async function play() {
  const current = build();

  await pause(SETTLE_MS);
  if (current !== state) return;

  current.card = await release(current.machine);
  if (current !== state) return;

  await scrollToAnswer();
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

document.getElementById('replay').addEventListener('click', play);
play();

// ------------------------------------------------------------ stage scaling

// Same fixed-board scaling as the game pages. The board is what gets scaled; the drawing
// moving inside its opening is one coordinate underneath that and not a change to how the
// page is laid out.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // Expressed in the stage's own scaled space, or `Tile`'s stage-level pointermove stops
  // firing the moment a drag leaves the board.
  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );

  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = {
  app,
  paper,
  scroll,
  get state() { return state; },
  play,
  release,
  scrollToAnswer,
  onDrop,
};
