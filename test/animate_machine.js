import { Application, Container, Graphics } from 'pixi.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Consist } from '../components/schematics/Consist.js';
import { Crate } from '../components/units/Crate.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { SignalMast } from '../components/machine/SignalMast.js';
import { tween } from '../utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD } from '../layout.js';

// **The bench for saying which machine is about to act.**
//
// The board runs in **precedence order, not belt order**. With `1 + 3 × 2` on the
// belt the `×` binds first, reaching back over the `+` to multiply what it is
// holding — and there is nothing on the sheet that says so. The drive lever says
// the run has started and the barrels' rotation arrows say the deck is moving, but
// *which of the four machines is the one working right now* is currently a fact the
// player can only recover from the answer. On a board whose whole argument is that arithmetic
// has an order, that is the wrong thing to leave unsaid.
//
// ---------------------------------------------------------------- two states
//
// It is **two** signals and not one, which is the first thing this page is for.
//
//   **activated**  "my turn, and I am taking what is on my left." A claim, made
//                  before anything moves. This is the one that carries precedence:
//                  it is the answer to *why this machine and not that one*.
//   **running**    "working now." A sustained state while the operation happens,
//                  which on the real board is the stretch between the row going in
//                  at the inlet and the result coming out of the outlet.
//
// Collapsing them into one signal loses the interesting half. The claim is what
// teaches the ordering; the run is only what fills the time.
//
// ------------------------------------------------------------ the answer, so far
//
// **`SignalMast`**, and it is the only one on the page. A straight mast telescopes
// up out of the body's right shoulder and sends **three pulses** off its circular
// tip — one ring at a time, each away before the next leaves — then stands there.
// **The standing mast is the running state**; the pulses are the announcement.
// It **broadcasts**: unmistakably *this machine*, and silent about what the machine
// is going to act on.
//
// **A pointing indicator was drawn against it and removed** (`SignalArm`: an arm
// that unfolded out of the left flank, aimed at the cargo, and knocked while it
// worked). It said *this machine, and that cargo* — arguably the whole of what
// precedence means here — but the cost was that it had to live in the one stretch
// of deck the row is about to travel down, and the mast never touches anything.
// Recorded here rather than left in the tree so it is not re-proposed as though it
// had never been tried.
//
// What the mast leaves unsaid is still worth knowing: rings tell a player *which*
// machine woke up, not *why it and not the one before it*.
//
// --------------------------------------------------------------- the sequence
//
// **The announcement finishes before anything moves**, and that ordering is the
// claim. A machine's turn reads as four beats:
//
//   1. **the mast comes up** — *my turn*. Nothing else has happened yet, and that
//      is the point: precedence is settled before any cargo travels, so the claim
//      has to be made into a still drawing.
//   2. **three pulses** — one ring at a time, each away before the next leaves.
//   3. **the deck starts, the cargo comes in, and the mast stands down**, all on
//      the same beat. The announcement is over; what follows is the work, and the
//      mast retracting *while* the belt starts is what says those are the same
//      event rather than two.
//   4. the row is inside the machine, and the deck stops.
//
// **Only the stretch feeding the active machine turns.** A machine taking its turn
// is going to take what is on its left, so the run that does anything is the one
// between it and the machine before it; everything downstream holds still and
// everything upstream of the previous machine has already been dealt with. The
// cargo therefore stands at the head of *that* stretch — a row riding a belt that
// is not moving would be the one thing on the page that cannot be true.
//
// Between them the two say the whole thing without any furniture over the deck: the
// rings pick out the machine, the moving belt picks out what it is about to take.
// That is what the removed pointing arm was trying to say on its own — see above.
//
// ------------------------------------------------------------------- the rig
//
// **Two `×3` machines, in cells 1 and 5**, and the second one is not decoration:
// with a single machine "between the active machine and the preceding one" has no
// preceding machine to be between, and the rule cannot be seen. Activate cell 1 and
// the belt at cell 0 turns; activate cell 5 and the three-cell stretch at cells 2–4
// turns instead, with cells 0 and 6 standing still.
//
// **Cell 3 is left open on purpose.** It is a station with nothing in it, and the
// board runs the conveyor straight through those rather than breaking at them — so
// the second machine gets a real approach to be seen crossing, which two adjacent
// stations could never give it. On the board a row only ever travels *one cell*
// between neighbouring machines, and a row one cell wide starts with its leading
// edge already on the mouth; the first machine here shows exactly that, which is
// truthful rather than a shortcoming.
//
// The run is broken at each machine the way the board breaks it, and the machines
// are mounted, because a signal has to be judged against the drawing it will sit on.
const PITCH = MachineTile.SIZE;
const CELLS = 7;

// Centred on the board: a belt is `cells × pitch + 44` wide, so seven cells is 716
// of the 1280 available.
const BELT_X = 282;

// Odd cells, because stations are the odd cells — see the belt's alternation.
const MACHINE_CELLS = [1, 5];

// The approach, quoted **per cell** so it is a speed and not a duration: the row
// takes three cells' worth of time to cross three cells, which is what makes the
// two machines' approaches read as different lengths of the same journey rather
// than as two animations. Same shape as `SchematicScene._slideTo`.
const TRAVEL_MS_PER_CELL = 620;

// Going *into* the machine is slower than travelling to it — arriving somewhere and
// being taken in are different events, and this is where the operation happens.
// `SchematicScene.MOUTH_MS` makes the same distinction.
const MOUTH_MS_PER_CELL = 900;

// One hard edge at the mouth; the other three sides of the rectangle are pushed far
// enough out to be irrelevant, the way every clip on this board is written.
const CLIP_SPAN = 2000;

// Centred on the paper, so the rings have the same air above the mast as there is
// deck below it and neither edge of the sheet is what stops them.
const DECK_Y = 420;

const app = new Application();

await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

// Nothing on this page is interactive — the controls are HTML and everything on the
// paper is a specimen. See the `eventMode` lines in `buildRig`.
//
// The fixed board, scaled to fit. Bare paper rather than a `DraftingTable` and a
// `Sheet`: the furniture would say this is a board, and it is a bench.
const paper = new Container();
app.stage.addChild(paper);
paper.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.sheet));

function cellX(i) {
  return BELT_X + ConveyorBelt.OUTER_RADIUS + (i + 0.5) * PITCH;
}

// The unbroken stretches of conveyor a set of machines leaves standing — derived
// rather than listed, so moving a machine to another cell does not also mean
// keeping a second list in step. Same rule `SchematicScene._rebuildSegments` runs
// on: the run is broken where a machine stands, and nowhere else.
function conveyorRuns(cells, machineCells) {
  const runs = [];

  for (let cell = 0; cell < cells; cell++) {
    if (machineCells.includes(cell)) continue;

    const open = runs[runs.length - 1];
    if (open && open.from + open.count === cell) open.count += 1;
    else runs.push({ from: cell, count: 1 });
  }

  return runs;
}

// **The stretch that feeds a machine**: everything between it and the machine
// before it, or the head of the run if it is the first. That is the deck that turns
// when this machine takes its turn — the run it is about to take its left-hand
// operand off. An overlap test rather than an index, because the alternation
// happens to make it exactly one segment today and nothing here should depend on
// that.
function feedRuns(runs, cell) {
  const previous = MACHINE_CELLS.filter((c) => c < cell).pop() ?? -1;
  const from = previous + 1;
  const to = cell - 1;

  return runs.filter((run) => run.from <= to && run.from + run.count - 1 >= from);
}

function buildRig(deckY) {
  const layer = new Container();
  paper.addChild(layer);

  // **The drums start still.** Nothing on this deck is running until a machine says
  // it is working, which is the whole rule the page is here to show — see the header.
  const runs = conveyorRuns(CELLS, MACHINE_CELLS);
  for (const run of runs) {
    run.belt = new ConveyorBelt({ cells: run.count, cellPitch: PITCH });
    run.belt.position.set(BELT_X + run.from * PITCH, deckY);
    layer.addChild(run.belt);
  }

  // Cargo before the machines, the way the board layers them: a row travels the deck
  // in front of the belt and **behind** anything standing in it. That is load-bearing
  // here rather than tidy — the row crossing to the second machine passes the first
  // one, and it has to go behind it.
  const consist = new Consist(app.stage, { label: 'x' });
  consist.setContents({ crates: 1, units: 2 });
  // Standing where the first machine's turn would start it, so the page opens on a
  // legal state rather than on a row at x = 0. Every cycle calls `resetCargo`, which
  // moves it to the head of whichever stretch is about to run.
  consist.position.set(cellX(0), deckY);
  // A `Consist` builds real `UnitTile`s and a `Tile` is draggable by default, which
  // on a bench means a box can be pulled off the deck by accident.
  consist.eventMode = 'none';
  layer.addChild(consist);

  const stations = MACHINE_CELLS.map((cell) => {
    // `legs: false, mounted: true` — the belt-mounted variant, so the machine closes
    // the stretch of run it interrupts instead of floating over a hole in it.
    const machine = new MachineTile(app.stage, { legs: false, operand: true, mounted: true });
    machine.position.set(
      Math.round(cellX(cell) - MachineTile.SIZE / 2),
      Math.round(deckY - Crate.HEIGHT / 2 - MachineTile.portOffset()),
    );
    machine.eventMode = 'none'; // a specimen, not something to drag off its run
    layer.addChild(machine);
    machine.addMachineFunction(new MachineFunction({ operator: '×', number: 3 }));

    // A child of the machine, so it takes the machine's position and its own
    // NOMINAL-authored geometry lands where the drawing's does.
    const signal = new SignalMast({ size: MachineTile.SIZE });
    machine.addChild(signal);

    return { cell, machine, signal, feed: feedRuns(runs, cell) };
  });

  return { layer, runs, consist, stations, cargoClip: null };
}

const rig = buildRig(DECK_Y);

// ------------------------------------------------------------------ the sequence

// Rate rather than duration: a move of three cells takes three cells' worth of time.
async function slide(target, x, msPerCell) {
  const distance = Math.abs(x - target.x);
  if (distance < 1) return;

  await tween(target, { x }, (msPerCell * distance) / PITCH);
}

// The row stands at the **head of the stretch that will carry it**, not at a fixed
// cell — the belt about to turn is the one it has to be standing on. Also lifts the
// mask a previous cycle left on it, since the row ended that one inside a machine.
function resetCargo(station) {
  if (rig.cargoClip) {
    rig.consist.mask = null;
    rig.cargoClip.destroy();
    rig.cargoClip = null;
  }

  rig.consist.x = cellX(station.feed[0].from);
}

// Up to the mouth, then through it. Two moves and not one, because arriving at a
// machine and being taken into it are different events and the second is slower.
//
// The clip is a **stationary** window on the deck, so a member is cut off at the
// mouth as it feeds in rather than winking out whole — the same promise
// `SchematicScene._clipConsistLeftOf` makes, and for the same reason.
async function feedInto(station) {
  const inletX = station.machine.x + MachineTile.inletOffset();
  const half = rig.consist.consistWidth / 2;

  rig.cargoClip = new Graphics()
    .rect(inletX - CLIP_SPAN, DECK_Y - CLIP_SPAN, CLIP_SPAN, CLIP_SPAN * 2)
    .fill(0xffffff);
  paper.addChild(rig.cargoClip);
  rig.consist.mask = rig.cargoClip;

  await slide(rig.consist, inletX - half, TRAVEL_MS_PER_CELL);
  await slide(rig.consist, inletX + half, MOUTH_MS_PER_CELL);
}

// **The work: the deck starts, the cargo comes in, and the mast stands down, all on
// the same beat.** Starting them together is the whole of what step 3 says — the
// announcement is over and this is the machine actually taking what is on its left.
// The mast is much the shortest of the three, so it is down long before the row is
// in, which is right: it was the claim, not the work.
async function work(station) {
  for (const run of station.feed) run.belt.setTurning(true);

  await Promise.all([station.signal.stop(), feedInto(station)]);

  // The row is inside. Nothing is being carried, so nothing is running.
  for (const run of station.feed) run.belt.setTurning(false);
}

// One machine's whole turn. Exclusive across both stations rather than per station,
// because there is one consist and two machines cannot both be taking it.
let playing = false;

async function playCycle(index) {
  if (playing) return;
  playing = true;

  const station = rig.stations[index];

  try {
    resetCargo(station);

    await station.signal.activate(); // 1 — my turn
    await station.signal.run(); //      2 — three pulses, and they finish first
    await work(station); //             3 and 4 — deck, cargo, mast down
  } finally {
    playing = false;
  }
}

// `up` is the machine in cell 1, `down` the one in cell 5 — see the HTML. The three
// single-step buttons drive the parts on their own, for holding a state still while
// it is tuned; `Play cycle` is the sequence.
['up', 'down'].forEach((key, index) => {
  const station = rig.stations[index];

  document.getElementById(`${key}-cycle`).addEventListener('click', () => playCycle(index));
  document.getElementById(`${key}-activate`).addEventListener('click', () => station.signal.activate());
  document.getElementById(`${key}-run`).addEventListener('click', () => station.signal.run());
  document.getElementById(`${key}-stop`).addEventListener('click', () => station.signal.stop());
});

function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = {
  app,
  rig,
  paper,
  playCycle,
  cellX,
};
