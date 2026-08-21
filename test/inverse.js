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
import { VariableLegend } from '../components/schematics/VariableLegend.js';
import { VariableTile } from '../components/units/VariableTile.js';
import { Wall } from '../components/schematics/Wall.js';
import { EASE, tween } from '../utils/animate.js';
import { CONVERT, dropWall, openCarrier, raiseWall } from '../utils/convertVariable.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, GRID_MAJOR_EVERY, GRID_UNIT_SIZE, LEGEND, SHEET } from '../layout.js';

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
//     exactly where the drawing area does, so the first view stops at the answer. The second
//     run stands well past the frame, and no part of it can be seen until the drawing brings
//     it in.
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
// ------------------------------------------------------------------ the handoff
//
// **`Run` gives the fifteen back.** It appears when the drawing has finished scrolling —
// there is nothing to run until the second belt is on the paper — and it discharges the
// scale into it: the plate rises a course at a time, the boxes leave through the return
// bore, and the run carries them off to a crate standing at the end of it.
//
// **One clock, one speed, and the rows hold their shape.** A course of five standing on the
// plate is already a row of five — five contiguous slots — so it is handed back whole and
// started on one beat, and its boxes travel the entire run as a rigid block. Every box on the
// deck moves at the rate of every other one, which is why all of this is drawn with
// `EASE.linear`: a conveyor has one speed, and under easing a course that started later would
// briefly be moving faster than the one in front of it, so the gap between two rows would open
// and close on the way down the belt. Nothing on this page is staggered by a chosen number —
// what paces the courses is the plate, which cannot rise until the course standing on it is
// clear of it.
//
// **The machine works.** The row is carried to the inlet and cut off at it, so it feeds in and
// the deck empties; the machine holds everything for a beat; and the answer is built *inside*
// the machine and pushed out of the outlet, so it is never seen to appear, only to arrive.
// That is `SchematicScene`'s own sequence — `_clipConsistLeftOf`, `applyOperator`,
// `_emergeFrom` — done with loose boxes rather than a `Consist`. **New boxes come back, not
// the same ones moved along**: the count has changed, and a `÷` that returned what it was
// handed would be saying the opposite of what it did.
//
// **The operator is whatever the player put in the station.** Flipped, the `÷3` gives back
// five and `x` is answered. Left as it was, the `×3` gives back forty-five — which is the
// truthful drawing of putting the machine back the way it came, and it runs off the edge of
// the paper, because that is what forty-five boxes do.
//
// **The crate is where the run stops.** It stands on a plate at the head of the belt and is
// drawn *over* the cargo layer, so a box arriving at it is simply behind it: the row closes up
// into it one box at a time and the board needs no notion of a box being consumed.
//
// **And then the answer is written down.** A spent `VariableLegend` stands in the sheet's
// top-right margin from the first frame — compacted, with nothing to show — and what the run
// delivers is what gets written into it. That is `convertVariable` run backwards, beat for
// beat, and it is the last thing on this page that had only ever run one way. See
// `writeAnswer`.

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
// `layout.js` gives it — and the scale it carries ends exactly where the drawing area does
// (`TALLY_WIDTH` below is built to guarantee that, whatever the sheet's own width is).
// **That is what stops the first view showing anything past the answer.**
const RULE_X = 768;
const TALLY_WIDTH = SHEET.width - SHEET.margin - RULE_X;

// **The second wall**, on the far side of the scale. The fifteen stand *between* two of them:
// the `=` they came out of, and the `=` they are about to go back through — `3x = 15` on one
// side and `15 ÷ 3 = 5` on the other. It carries a bore like the first because the boxes have
// to leave the same way they arrived.
//
// It stands one box clear of the plate's far edge, so the pipe's strokes do not run over the
// pile the way the first wall's deliberately do. **Derived, not written down** — the plate's
// far edge is `RULE_X + TALLY_WIDTH`, and that sum already tracks the live board's own sheet
// width (see `layout.js`), so this stays right if the sheet ever changes size again.
const RETURN_RULE_X = RULE_X + TALLY_WIDTH + UnitTile.SIZE;

// The second run, past the frame entirely. Two stations, one offered: a lone open cell reads
// better with conveyor either side of it. **48 clear of the second wall** — the same gap this
// always stood off it by, carried forward from the old fixed `RETURN_RULE_X` (992) so the run
// keeps its place relative to the wall it stands past however wide the sheet is.
const RUN_B = { x: RETURN_RULE_X + 48, cells: 5, stationCell: 1 };

// **Where the run stops: a crate on a plate at the head of the belt.**
//
// The board has never drawn an *end* to a run — the scale was the end, and the scale is now
// something the cargo comes back out of. A crate standing off the last barrel is the plainest
// statement of somewhere for it to go, and it is the same crate the run carries, which is the
// point: what comes off the belt is what went onto it.
//
// It stands one box clear of the belt's own extremity, so the plate reads as a separate piece
// of equipment set beside the conveyor rather than as part of its frame.
const OUTFEED_GAP = Crate.WIDTH;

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

// ------------------------------------------------------------- the discharge
//
// **The deck has one speed and it never changes.** Quoted per cell, the way
// `SchematicScene.TRAVEL_MS` is, so a caller says where a box is going and the distance
// decides how long — which is what makes it a *speed* rather than a duration, and what lets
// two boxes that started at different moments still be travelling at the same rate.
//
// **Everything on the run moves linearly** (`EASE.linear`), and that is not a preference. A
// conveyor runs at one rate; an eased move does not. A course of five leaving the plate is a
// rigid row, and under ease-out its five boxes — which start together and travel together —
// would be fine, but a course that started later would briefly be moving faster than the one
// in front of it, and the gap between two courses would open and close on the way down the
// belt. The rows have to hold their shape, so the deck has to hold its speed.
const DECK_MS = 420;

// One box of travel at deck speed. Every distance on this page is measured in these.
function deckMs(distance) {
  return (DECK_MS * Math.abs(distance)) / PITCH;
}

// **The one beat in the discharge when nothing moves.** The row is inside the machine, the
// deck is empty, and the answer has not come back out yet — which is the only moment on the
// page that reads as the machine *working* rather than as material passing behind a drawing.
// The same moment `SchematicScene` gives to `drainLoad` and the machinations window.
const WORK_MS = 520;

// The window a row is masked to while it is going into a mouth or coming out of one. A hard
// edge at one x and far enough out on the other three to be irrelevant — the same shape, and
// the same reason, as `SchematicScene.CLIP_SPAN`.
const CLIP = { span: 2000, rise: 200, drop: 40 };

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

// The table. A flat fill rather than a `CaseInterior` — this bench is about what happens on
// the paper, and the component would only add a rim these benches have no use for. It used to say `DraftingTable` and mean the wood grain; the ground is the press's own interior now, so what is skipped is the edge rather than a texture.
board.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.pressInterior));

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
//
// **Cargo goes between the two**, which is the same order `SchematicScene` keeps and the
// whole of what makes the discharge read: a box coming off the scale passes *behind* the
// return wall's pipe, behind the machine it goes through, and behind the crate at the end of
// the run — so arriving at the crate and being taken by it are the same event, and nothing
// has to be destroyed to say so.
const beltLayer = new Container();
const cargoLayer = new Container();
const runLayer = new Container();
scroll.addChild(beltLayer, cargoLayer, runLayer);

// The tray sits on the **board**, not on the paper, so a released card does not scroll away.
const tableLayer = new Container();
board.addChild(tableLayer);

// **The sheet's margin, which is not part of the drawing.** It is outside the drawing area, so
// it is neither scrolled nor clipped by the opening — the paper's own band, where the paper's
// own key stands. On the paper rather than on the board, because it is printed on the sheet.
const marginLayer = new Container();
paper.addChild(marginLayer);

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

// The far extremity of a run's drawing — past the last cell and past the barrel beyond it.
// Read off the run spec rather than off a belt, because a run that has been broken at a
// machine is two belts and this has to be the same number either way.
function runEndX(run) {
  return run.x + run.cells * PITCH + R * 2;
}

// **Where the run stops: a crate standing on a plate.**
//
// The plate is the scale's own plate — same lip, same thickness, same weight of line — because
// it is the same kind of object, a surface a box stands on that is not the deck. The post
// takes down to the belt's own underside rather than to a picked number, so the two pieces of
// equipment stand on one line; `ConveyorBelt.depth` is what it reads to find it.
//
// Returns where the crate stands, which is the only thing about it the discharge needs.
function addOutfeed(run, belt) {
  const { PLATE_LIP, PLATE_THICKNESS, POST_WIDTH, FOOT_THICKNESS, OUTLINE_WIDTH } = Tally;

  const x = Math.round(runEndX(run) + OUTFEED_GAP + Crate.WIDTH / 2);
  const footY = belt.depth - FOOT_THICKNESS;

  const stand = new Graphics();
  stand.position.set(x, DECK_Y);

  // **The mechanism first, the plate over the top of it** — the order `Tally` draws in, and
  // for the same reason: the plate is the surface, so it is what closes the top of the post
  // rather than something the post is drawn across.
  //
  // The post is hatched the way the scale's is, and its foot is a crate wide, so the stand
  // reads as a column under the box rather than as a tripod beside it.
  const postTop = PLATE_THICKNESS;
  const postHeight = footY - postTop;
  stand.rect(-POST_WIDTH / 2, postTop, POST_WIDTH, postHeight).fill(theme.sheet);
  stand.rect(-POST_WIDTH / 2, postTop, POST_WIDTH, postHeight).stroke({ width: OUTLINE_WIDTH, color: theme.line });

  // Clipped by arithmetic rather than by a mask, exactly as `Tally._drawMechanism` does it.
  for (let d = -postHeight; d <= POST_WIDTH; d += Tally.HATCH_STEP) {
    const from = Math.max(0, -d);
    const to = Math.min(postHeight, POST_WIDTH - d);
    if (to <= from) continue;
    stand.moveTo(-POST_WIDTH / 2 + d + from, postTop + from).lineTo(-POST_WIDTH / 2 + d + to, postTop + to);
  }
  stand.stroke({ width: Tally.HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

  stand.rect(-Crate.WIDTH / 2, footY, Crate.WIDTH, FOOT_THICKNESS).fill(theme.sheet);
  stand.rect(-Crate.WIDTH / 2, footY, Crate.WIDTH, FOOT_THICKNESS).stroke({ width: OUTLINE_WIDTH, color: theme.line });

  // The plate, its surface flush with the deck — so the crate on it stands at exactly the
  // height the belt would have carried it to, and a box arriving needs no lift.
  const plateWidth = Crate.WIDTH + PLATE_LIP * 2;
  stand.rect(-plateWidth / 2, 0, plateWidth, PLATE_THICKNESS).fill(theme.sheet);
  stand.rect(-plateWidth / 2, 0, plateWidth, PLATE_THICKNESS).stroke({ width: OUTLINE_WIDTH, color: theme.line });

  runLayer.addChild(stand);

  // **It is the unknown, and it is drawn as one.** What ends up in here is what `x` was worth
  // all along — the run is the working, and this is the term it was working towards — so the
  // carrier standing at the end of it is the same drawing of an unknown the board uses
  // everywhere else. A plain crate would be a box with something in it; this is the question.
  //
  // `VISUAL` rather than `SYMBOLIC`: the panel is crossed corner to corner instead of carrying
  // a stencilled `x`, so it reads as **sealed** rather than as labelled — which is the state it
  // is actually in. Nothing has said what is inside it yet. The legend is what says so, and it
  // says so in the margin a moment later.
  //
  // A `Tile` hangs from its top-left where a `Crate` stands on its own base, so this is the one
  // place on the page that has to convert between the two. It takes no pointer: nothing on the
  // belt is draggable, the same refusal `VariableLegend` makes for its key.
  const crate = new VariableTile(app.stage, { displayMode: VariableTile.DISPLAY.VISUAL });
  crate.eventMode = 'none';
  crate.position.set(x - VariableTile.SIZE / 2, DECK_Y - VariableTile.SIZE);
  runLayer.addChild(crate);

  return { x, crate };
}

// **The claim, already spent, standing where the sheet keeps its claims.**
//
// The board's own legend says what an unknown is worth and then hands its units over to the
// crate that was standing for them — the statement is *made* and the paper carries the
// evidence. Here it is the other way round: the claim was spent before the page opened, so
// what stands in the margin is a compacted legend with nothing to show, and the run is what
// fills it in. **That is what makes the top-right corner the question rather than the answer.**
//
// Placed the way `SchematicScene._buildVariableLegend` places it — right-aligned on
// `LEGEND.right`, centred in the band the ruled border actually leaves — with one difference
// that matters. It is aligned on the **opened** row, which `legendWidth` reports even while
// the legend is compacted, so the key stands where it will still be standing once the row is
// out. Aligning on the collapsed width would put the key hard against the right edge and send
// every box it gives back off the paper.
//
// It is a child of the **paper and not the drawing**: the top margin is outside the drawing
// area, the drawing scrolls and the sheet does not, and a key that slid away with the run
// would be a key to something that is no longer there.
function addLegend() {
  const legend = new VariableLegend(app.stage, { units: ANSWER / FACTOR, compacted: true });

  legend.position.set(
    Math.round(LEGEND.right - legend.legendWidth),
    Math.round((Sheet.BORDER_INSET + SHEET.topMargin - legend.legendHeight) / 2),
  );

  marginLayer.addChild(legend);

  // **Cut to the paper**, because a wrong answer is allowed to run off the sheet and is not
  // allowed to run across the table. `setUnits` will take whatever the run delivered, and
  // forty-five boxes reach a long way past the right edge — the drawing area already stops the
  // run's own overrun at the frame, and this is the same statement for the margin.
  const edge = new Graphics().rect(0, 0, SHEET.width, SHEET.height).fill(0xffffff);
  marginLayer.addChild(edge);
  legend.mask = edge;

  return legend;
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

// Run B's own segments, kept because they are the ones that get relaid when a machine is
// placed. Run A's are laid once and never touched again.
let runBBelts = [];

// **Run B's conveyor, laid whole or broken at a station.**
//
// A run breaks exactly where something stands in it — that is what puts a machine's body
// across the gap it interrupts, and it is how run A is drawn from the start. So placing a
// machine here **relays the belt** rather than setting a drawing down on top of an unbroken
// one, which is the same thing `SchematicScene._rebuildSegments` does on every drop and the
// reason `ConveyorBelt.destroy` bothers to stop its own ticker.
//
// A seam consumes exactly one pitch, so neither segment has to be told anything about the
// other: each stands at its own cell and the rhythm carries across the gap by construction.
function layRunB(brokenAt = null) {
  // A relay in the middle of a discharge must not stop the deck: the drums were turning
  // because there is cargo on the run, and that is still true of the belts that replace them.
  const turning = runBBelts.some((belt) => belt.isTurning);

  for (const belt of runBBelts) belt.destroy({ children: true });

  const spans =
    brokenAt === null
      ? [[0, RUN_B.cells]]
      : [
          [0, brokenAt],
          [brokenAt + 1, RUN_B.cells - brokenAt - 1],
        ];

  // A station at either end of the run leaves nothing on one side of it, and a belt of no
  // cells is not a belt.
  runBBelts = spans.filter(([, count]) => count > 0).map(([from, count]) => addSegment(RUN_B, from, count));
  for (const belt of runBBelts) belt.setTurning(turning);

  return runBBelts;
}

function build() {
  beltLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  cargoLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  runLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  tableLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
  marginLayer.removeChildren().forEach((child) => child.destroy({ children: true }));

  // The clear above already destroyed them; holding the dead references would have `layRunB`
  // destroy each one twice.
  runBBelts = [];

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
  const [belt] = layRunB();
  const station = addStation(RUN_B, RUN_B.stationCell);

  // And the end of it. The crate goes on after the station so it is drawn over the cargo
  // layer, which is the whole of how a box arriving is taken by it.
  const { x: crateX, crate } = addOutfeed(RUN_B, belt);

  state = {
    machine,
    tally,
    returnWall,
    station,
    crate,
    legend: addLegend(),
    // Where a box stops: its own left edge half a crate back from the crate's centre, so the
    // two stand in exactly the same place and the box is simply behind it.
    stowX: crateX - UnitTile.SIZE / 2,
    placed: false,
    card: null,
    discharging: false,
  };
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

  // **The run breaks where the machine stands.** Until now run B was one unbroken belt with a
  // station drawn over it, so a machine landing in it sat on top of a deck that carried
  // straight on underneath — the one place on this page where a machine was beside the run
  // rather than in it. Relaying the belt in two is what makes the drop mean something.
  layRunB(RUN_B.stationCell);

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

// One box travelling the deck. **Every move a box makes on this page goes through here**, so
// there is exactly one speed on the run and exactly one easing, and no call site is in a
// position to disagree with either.
function carry(box, to) {
  return tween(box, { x: to }, deckMs(to - box.x), EASE.linear);
}

// A stretch of the deck a row is masked to, in drawing coordinates. **A mask has exactly one
// owner**, which is why the boxes going into a mouth travel inside a container and the
// container is what gets cut — the same reason `SchematicScene` masks the consist rather than
// its members.
function deckClip(layer, fromX, toX) {
  const clip = new Graphics()
    .rect(fromX, DECK_Y - CLIP.rise, toX - fromX, CLIP.rise + CLIP.drop)
    .fill(0xffffff);

  cargoLayer.addChild(clip);
  layer.mask = clip;

  return clip;
}

function unclip(layer, clip) {
  layer.mask = null;
  clip.destroy();
}

// Where the run takes cargo in and where it gives the answer back, or null when the station is
// still empty — a run with no machine in it carries what it was handed straight through.
function mouths(current) {
  if (!current.placed) return null;

  const { x } = stationOrigin(RUN_B, RUN_B.stationCell);
  return {
    inlet: Math.round(x + MachineTile.inletOffset()),
    outlet: Math.round(x + MachineTile.outletOffset()),
  };
}

// **The scale gives its load back, a course at a time, and every course is already a row.**
//
// Five boxes standing in five contiguous slots on the plate *are* a row of five — there is
// nothing to form up, and nothing to stagger. The whole course is handed back and started
// together, so its five boxes move as one rigid block for the entire length of the run.
//
// **What paces the courses is the plate, not a chosen number.** A course cannot leave until
// the plate can rise under the next one, and the plate cannot rise until the course standing
// on it is clear of it — so the wait is exactly the width of the plate the course has to get
// off, in deck travel. Everything after that is arithmetic the drawing does for itself: at one
// speed, two rows that started a fixed distance apart stay that distance apart.
async function unload(current, into, to, travels) {
  while (current.tally.count > 0) {
    // A course is five, except the top one when the scale is holding a number that is not a
    // multiple of five.
    const size = current.tally.count % Tally.PER_COURSE || Tally.PER_COURSE;

    const course = [];
    for (let i = 0; i < size; i++) {
      // The first of these rises the plate and is awaited for it; the rest are immediate, so
      // the course is handed over whole and starts on one beat.
      course.push(await current.tally.release(into, { ease: EASE.linear }));
      if (current !== state) return false;
    }

    for (const box of course) travels.push(carry(box, to));

    if (current.tally.count === 0) break;

    // Clear of the plate — its own deck plus the lip — and then the plate is free to rise.
    await pause(deckMs(current.tally.deckWidth + Tally.PLATE_LIP));
    if (current !== state) return false;
  }

  return true;
}

// **The machine acting on what the run brought it.**
//
// The row is already inside — every box was carried to the inlet and cut off at it, so the
// deck is empty and nothing is standing across the machine's face. What comes back out is
// **new boxes, not the same ones moved around**: the count has changed, and a `÷` that gave
// back the boxes it was handed would be saying the opposite of what it did.
//
// It is built inside the machine and pushed out of the outlet, so the row is never seen to
// appear — only to arrive. That is `SchematicScene._emergeFrom`, and the clip is what makes
// it true: the row stands wholly short of the mouth until the mouth gives it back.
async function operate(current, mouth, into, inClip) {
  const { operator, number } = current.machine.machineFunction;

  // The machine's own arithmetic, on the only thing this run carries: a count of units. What
  // went in is counted rather than assumed — the scale's own load is what the run was given.
  const taken = into.children.length;
  const product = operator === '÷' ? Math.round(taken / number) : taken * number;

  // Cleared while the clip is still on, so there is never a frame with the old row standing
  // across the machine's face — the same order `_emergeFrom` keeps, and for the same reason.
  for (const box of into.removeChildren()) box.destroy({ children: true });
  unclip(into, inClip);

  await pause(WORK_MS);
  if (current !== state) return null;

  const width = product * UnitTile.SIZE;
  const clip = deckClip(into, mouth.outlet, mouth.outlet + CLIP.span);

  // Standing inside the machine that made it, its leading edge on the mouth it is about to
  // come back out of — so the first thing the player sees of the answer is its head clearing
  // the outlet.
  const row = [];
  for (let i = 0; i < product; i++) {
    const box = new UnitTile(app.stage);
    box.eventMode = 'none';
    box.position.set(mouth.outlet - width + i * UnitTile.SIZE, DECK_Y - UnitTile.SIZE);
    into.addChild(box);
    row.push(box);
  }

  // Out by its own width, which is exactly the travel that puts the whole row past the mouth
  // — so lifting the clip afterwards changes nothing that can be seen.
  await Promise.all(row.map((box) => carry(box, box.x + width)));
  if (current !== state) return null;

  unclip(into, clip);

  return row;
}

// **The conversion run backwards, which is the answer being written down.**
//
// Forward, `convertVariable` spends a legend on a carrier: the legend pulses and packs itself
// away, the crate pulses, its side drops, and the units it was worth come out. **Every one of
// those beats is here and none of them is new** — what is different is the direction they
// point in and the order they come in.
//
// Forward the legend states the value and the crate receives it. Here the *crate* has the
// value — the run just put it there — and the legend is what receives it. So the crate says
// its piece first and the legend answers, which is the same two statements with the claim
// travelling the other way.
//
//   1  **the crate has taken the run's whole answer.** It happened on the deck: the row closed
//      up into the crate a box at a time, and there is nothing standing beside it.
//   2  **the crate pulses** — `openCarrier` with nothing to stage, because the boxes it is
//      about to speak for are already inside it. Forward, this is the beat before a crate
//      gives something up; here it is the beat before it says what it got.
//   3  **the legend's crate pulses**, after the same rest `spendLegend` leaves between the two
//      halves of a conversion, and for the same reason: a legend that opened straight away
//      would read as a consequence of the crate's pulse rather than as the same claim landing
//      somewhere else.
//   4  **its side drops and the units come out.** `dropWall` is the crate's own door, and
//      `expand` is the legend's own packing run backwards — furthest box first, because they
//      are all standing on one square and the one with the longest way to go has to leave
//      before anything can stand in its path.
//
// The carriers are **not retired**. Forward, a spent crate fades: it has given up what it was
// worth and the row standing beside it is the value now. Backwards, both of them are the
// answer — the crate holds it and the legend states it — so there is nothing here that has
// stopped being true.
async function writeAnswer(current, taken) {
  // What the legend is worth is what the run delivered, not what the page assumed. It is
  // compacted, so the row is standing on the key with the key drawn over it: this changes what
  // comes out and nothing that is on the paper.
  current.legend.setUnits(taken);

  await openCarrier(current.crate, { count: 0, stage: app.stage });
  if (current !== state) return;

  await pause(CONVERT.beatMs);
  if (current !== state) return;

  const { box } = await openCarrier(current.legend.key, { count: 0, stage: app.stage });
  if (current !== state) return;

  const wall = await dropWall(current.legend.key, box);
  if (current !== state) return;

  await current.legend.expand();
  if (current !== state) return;

  // And the door shuts. The unknown has been read, so the crate that was standing for it is a
  // crate again rather than something left hanging open — the one beat of this sequence that
  // has no counterpart in the forward conversion, because forward the carrier is spent and
  // fades, and here it is the answer and stays.
  await raiseWall(wall);
}

// **Giving the fifteen back**, which is the move the whole page was built to reach.
//
// One clock and one speed. Every box that is on the deck is moving, all of them at the rate of
// all the others, and the only thing that ever differs between two boxes is where they
// started and where they stop. Travels are launched rather than awaited so that stays true —
// a row that had to wait its turn would not be a row.
async function discharge() {
  const current = state;
  if (!current || current.discharging || current.tally.count === 0) return;

  current.discharging = true;

  // The deck is live for as long as there is something on it. `layRunB` carries this across a
  // relay, so dropping the machine mid-discharge does not stop the drums.
  for (const belt of runBBelts) belt.setTurning(true);

  const mouth = mouths(current);

  // Cargo travels inside a layer of its own so the mouth has something it can cut. Without a
  // machine there is no mouth and nothing to cut with: the run carries the load to the crate,
  // which takes it by standing in front of it.
  const feed = new Container();
  cargoLayer.addChild(feed);
  const feedClip = mouth ? deckClip(feed, mouth.inlet - CLIP.span, mouth.inlet) : null;

  const travels = [];
  const unloaded = await unload(current, feed, mouth ? mouth.inlet : current.stowX, travels);
  if (!unloaded) return;

  await Promise.all(travels);
  if (current !== state) return;

  if (mouth) {
    const row = await operate(current, mouth, feed, feedClip);
    if (!row) return;

    // And on to the end of the run. Each box stops where the crate stands, so the row closes
    // up behind it one box at a time — which is the crate taking them, drawn by the only means
    // this board uses for it.
    await Promise.all(row.map((box) => carry(box, current.stowX)));
    if (current !== state) return;
  }

  // Nothing is on the deck any more, so the run stops before the answer is written down: the
  // two statements that follow are the sheet's, and a belt still turning under them would say
  // there was something left to carry.
  for (const belt of runBBelts) belt.setTurning(false);

  // Everything the run delivered is standing inside the crate — the layer holds exactly what
  // the crate took, whether that came out of a machine or straight off the scale.
  await writeAnswer(current, feed.children.length);
  if (current !== state) return;

  current.discharging = false;
}

async function play() {
  const current = build();
  showRun(false);

  await pause(SETTLE_MS);
  if (current !== state) return;

  current.card = await release(current.machine);
  if (current !== state) return;

  await scrollToAnswer();
  if (current !== state) return;

  // **Only now is there anything to run.** The second belt is off the paper until the drawing
  // brings it in, and a control offering to send the answer somewhere that cannot be seen is
  // offering the player a move they have no way to read.
  showRun(true);
}

function showRun(visible) {
  runButton.hidden = !visible;
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const runButton = document.getElementById('run');

// One shot: the scale is empty afterwards and there is nothing left to give back, so the
// control goes rather than standing there doing nothing. `Replay` is what puts it back.
runButton.addEventListener('click', () => {
  showRun(false);
  discharge();
});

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
  cargoLayer,
  get state() { return state; },
  get runBelts() { return runBBelts; },
  play,
  release,
  scrollToAnswer,
  discharge,
  writeAnswer,
  layRunB,
  onDrop,
};
