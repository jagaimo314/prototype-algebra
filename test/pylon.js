import { Application, Container, Graphics, Rectangle } from 'pixi.js';
import { Consist } from '../components/schematics/Consist.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Crate } from '../components/units/Crate.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { ParenthesisLink } from '../components/parenthesis/ParenthesisLink.js';
import { ParenthesisPylon } from '../components/parenthesis/ParenthesisPylon.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, GRID_MAJOR_EVERY, GRID_UNIT_SIZE, SHEET } from '../layout.js';

// **The mockup for the parenthesis pylon.** Nothing is dragged and nothing is
// placed — `test/parenthesis.html` is where the gesture lives. This page answers one
// question: **does a Tesla-coil pylon read, standing in a run that already has a
// conveyor and two machines in it?**
//
// It is `(1 + 3) × 2` drawn as a still: `1` in the first cell, a `+3` and a `×2` in
// the stations, and a pair of pylons at the run's left end and at the `+3` machine's
// right edge. That second one is the whole argument for the drawing — precedence has
// the `×2` reaching back over the `+3` to fold its operand, and the pylon is
// standing in the only gap it could reach through.
//
// ------------------------------------------------------------------ the extent
//
// **The column is the anchor and this page checks what hangs off it.**
//
//   - **the column's top**, `COLUMN_RISE` (20) above a machine's port stub — which is
//     itself exactly one crate above the deck, because the port is cut to a crate and
//     a crate stands on the deck. 52 above the deck. Look along the run: the column
//     tops should stand a clear, equal margin over the inlet and outlet flanges
//     either side of them.
//   - **top**, the column's top less the coil assembly, which is a **fixed** stack —
//     109.6 above the deck. The winding never resizes when a clearance moves; the
//     crown rides up or down instead.
//   - **foot**, `FOOT_CLEARANCE` (45) below the belt's band underside — 89 below.
//
// 198.6 in all. **The hopper no longer sets the top** and this is where that gets
// looked at: the crown now lands 50.1 above a machine's mouth as a consequence
// rather than as a rule. The middle machine carries a `+3`, so three boxes stand 96px
// out of its throat, and the pylon still does not clear *those* — the mouth is a
// fixed place on the run and what is loaded into it is not; a pylon sized to the load
// would be three times the height beside a `+3` that it is beside a `×2`, and the run
// would have no consistent skyline at all.
//
// ------------------------------------------------------------------ the depth
//
// **The pylons are frontmost — over the belt, over the machines — and the column's
// inner rail is drawn with the belt cut out of it.** One line runs straight through,
// the other stops at the deck and picks up again at the band underside, so the shaft
// reads as passing *through* the run without a mask, a reparent or a second layer.
// That is the thing to look at hardest on this page: at a machine join the pylon now
// stands clear in front of the outlet flange, and the illusion has to survive it.
//
// ------------------------------------------------------------------ the pair
//
// **A `ParenthesisLink` joins the two**: a tie leaving the side of each footing
// plate, and a zig-zag struck crown to crown. It goes in **before** the pylons, so
// the paper fills of the plates and the spheres cover its four ends. The `Span`
// button walks the closing pylon along the run's joins — the arc's pitch is fixed
// and its count follows the distance, so this is where that is worth watching.
//
// **The tie is permanent and the arc is not.** `Arc` toggles `link.active`: the
// apparatus is bolted together whether or not anything is happening, but it only
// discharges while the bracket is doing its job. The toggle is a `visible` flag and
// no rebuild, which is what it has to be once a run is flipping it as each machine
// takes its turn. This page opens **active**, which is the opposite of the
// component's own default — the resting state is idle; the arc is what is being
// looked at here.

// ----------------------------------------------------------------- the drawing

const DECK_Y = 288;
const PITCH = MachineTile.SIZE;
const R = ConveyorBelt.OUTER_RADIUS;

const RUN = {
  x: 40,
  cells: 7,
  machines: [
    { cell: 1, operator: '+', number: 3 },
    { cell: 3, operator: '×', number: 2 },
  ],
};

const CARGO = { crates: 0, units: 1 };

// The opening pylon stands at the run's own left end. The closing one walks these:
// the `+3`'s left edge, its right edge (which is `(1 + 3) × 2`, the case), the `×2`'s
// left edge and its right, and the far end of the run.
const OPENING = 0;
const CLOSINGS = [1, 2, 3, 4, 7];

const MACHINE_TOP = Math.round(DECK_Y - Crate.HEIGHT / 2 - MachineTile.portOffset());

// A pair on the table below the sheet, at 1:1, standing on the two ends of a
// three-cell stub. It is where the broken rail is read on its own, with nothing
// else in the way.
const SPECIMENS = { deckY: 690, cells: 3 };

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

// A flat fill rather than a `CaseInterior`, the same call `test/inverse.js` and
// `test/parenthesis.js` make: this bench is about a drawing on the paper, and the
// component would only add a rim these benches have no use for. It used to say
// `DraftingTable` and mean the wood grain; the ground is the press's own interior
// now, so what is skipped is the edge rather than a texture.
board.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.pressInterior));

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

// **The layer order is part of the claim.** Belt, cargo, machines — and the pylons
// last, over all of it. The column's broken rail is what buys that: nothing needs to
// be behind anything for the shaft to read as passing through the run.
const beltLayer = new Container();
const cargoLayer = new Container();
const runLayer = new Container();
const pylonLayer = new Container();
paper.addChild(beltLayer, cargoLayer, runLayer, pylonLayer);

// The specimen pair lies on the **board**, below the paper — a bench aid, not part
// of the drawing.
const tableLayer = new Container();
board.addChild(tableLayer);

// -------------------------------------------------------------------- the parts

function cellCentreX(cell) {
  return RUN.x + R + (cell + 0.5) * PITCH;
}

// Where boundary `b` of the run stands, in sheet coordinates. A seam consumes
// exactly one pitch, so this is the same place whether a conveyor or a machine is
// standing on either side of it — which is why a pylon needs to know nothing about
// what it is standing between.
function boundaryX(boundary) {
  return RUN.x + R + boundary * PITCH;
}

function addSegment(from, count) {
  const belt = new ConveyorBelt({ cells: count, cellPitch: PITCH });
  belt.position.set(RUN.x + from * PITCH, DECK_Y);
  beltLayer.addChild(belt);
  return belt;
}

function addMachine({ cell, operator, number }) {
  const machine = new MachineTile(app.stage, { legs: false, operand: true, mounted: true });
  machine.addMachineFunction(new MachineFunction({ operator, number }));
  machine.eventMode = 'none';
  machine.position.set(Math.round(cellCentreX(cell) - MachineTile.SIZE / 2), MACHINE_TOP);
  runLayer.addChild(machine);
  return machine;
}

// A pair, joined. **The link goes in first**, so both pylons' paper fills cover its
// ends — that is what makes the tie leave the side of a plate and the arc leave the
// side of a sphere rather than either of them being drawn on top.
function addPair(layer, leftX, rightX, deckY) {
  const link = new ParenthesisLink({ span: rightX - leftX, active });
  link.position.set(leftX, deckY);
  layer.addChild(link);

  for (const [side, x] of [['left', leftX], ['right', rightX]]) {
    const pylon = new ParenthesisPylon({ side });
    pylon.position.set(x, deckY);
    layer.addChild(pylon);
  }

  links.push(link);
  return link;
}

// ------------------------------------------------------------------- the board

let closing = 2;
let specimens = true;

// **The page opens on the active state**, which is the opposite of the component's
// own default. `ParenthesisLink` defaults to inactive because that is the resting
// state of a bracket on a board nobody is driving; this bench opens with the arc
// struck because the arc is the thing being looked at.
let active = true;

// Both pairs on the page — the one in the run and the one in the specimen row — so
// the toggle reaches them without a rebuild.
let links = [];

function build() {
  for (const layer of [beltLayer, cargoLayer, runLayer, pylonLayer, tableLayer]) {
    layer.removeChildren().forEach((child) => child.destroy({ children: true }));
  }
  links = [];

  // The run, broken at each machine and nowhere else.
  const occupied = new Set(RUN.machines.map((machine) => machine.cell));
  let from = null;
  for (let cell = 0; cell <= RUN.cells; cell++) {
    const open = cell < RUN.cells && !occupied.has(cell);
    if (open && from === null) from = cell;
    if (!open && from !== null) {
      addSegment(from, cell - from);
      from = null;
    }
  }

  for (const machine of RUN.machines) addMachine(machine);

  const consist = new Consist(app.stage, { label: 'x' });
  consist.position.set(cellCentreX(0), DECK_Y);
  consist.setContents(CARGO);
  cargoLayer.addChild(consist);

  addPair(pylonLayer, boundaryX(OPENING), boundaryX(closing), DECK_Y);

  if (specimens) buildSpecimens();
}

// A pair at 1:1 on its own stub of conveyor, standing on the stub's two barrel
// axes — a pylon goes on a boundary and never in the middle of a cell, so a
// specimen straddling one would be showing the drawing somewhere it can never be.
function buildSpecimens() {
  const span = SPECIMENS.cells * PITCH;
  const stub = new ConveyorBelt({ cells: SPECIMENS.cells, cellPitch: PITCH });

  const leftX = Math.round((BOARD.width - span) / 2);
  stub.position.set(leftX - R, SPECIMENS.deckY);
  tableLayer.addChild(stub);

  addPair(tableLayer, leftX, leftX + span, SPECIMENS.deckY);
}

// ------------------------------------------------------------------ the controls

const spanButton = document.getElementById('span');
const arcButton = document.getElementById('arc');
const specimenButton = document.getElementById('specimens');

function syncSpanLabel() {
  spanButton.textContent = `Span: ${OPENING} → ${closing}`;
}

spanButton.addEventListener('click', () => {
  const next = (CLOSINGS.indexOf(closing) + 1) % CLOSINGS.length;
  closing = CLOSINGS[next];
  syncSpanLabel();
  build();
});

// **No rebuild.** The arc is a fixed drawing at a fixed place, so activating a
// bracket is a `visible` flag and nothing more — which is what it will have to be
// once a run is flipping it as each machine takes its turn.
arcButton.addEventListener('click', () => {
  active = !active;
  for (const link of links) link.active = active;

  arcButton.textContent = `Arc: ${active ? 'active' : 'idle'}`;
  arcButton.setAttribute('aria-pressed', String(active));
});

specimenButton.addEventListener('click', () => {
  specimens = !specimens;
  specimenButton.textContent = `Specimens: ${specimens ? 'on' : 'off'}`;
  specimenButton.setAttribute('aria-pressed', String(specimens));
  build();
});

syncSpanLabel();
build();

// ------------------------------------------------------------ stage scaling

function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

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
  build,
  boundaryX,
  get closing() { return closing; },
  set closing(next) { closing = next; syncSpanLabel(); build(); },
  get links() { return links; },
  get active() { return active; },
  set active(next) {
    active = Boolean(next);
    for (const link of links) link.active = active;
  },
  extent: {
    top: ParenthesisPylon.topY(),
    portTop: ParenthesisPylon.portTopY(),
    columnTop: ParenthesisPylon.columnTopY(),
    beltBottom: ParenthesisPylon.beltBottomY(),
    foot: ParenthesisPylon.footY(),
    height: ParenthesisPylon.totalHeight(),
    assembly: ParenthesisPylon.assemblyHeight(),
    hopperClearance: ParenthesisPylon.hopperClearance(),
    crown: ParenthesisPylon.crownY(),
    tie: ParenthesisPylon.tieY(),
  },
};
