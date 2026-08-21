import { Application, Container, Graphics, Text } from 'pixi.js';
import { Consist } from '../components/schematics/Consist.js';
import { Crate } from '../components/units/Crate.js';
import { PartBox } from '../components/units/PartBox.js';
import { DivisionWindow } from '../components/machine/DivisionWindow.js';
import { MachinationsWindow } from '../components/machine/MachinationsWindow.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { UnitTile } from '../components/units/UnitTile.js';
import { tween } from '../utils/animate.js';
import { setTextResolution, textResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD } from '../layout.js';

// **The bench for division.** `+`, `−` and `×` all leave the collection model intact:
// each answer is still a row of whole boxes, which is the one property everything
// downstream leans on — the `Tally` weighs in boxes, the `Consist` lays out in box
// widths, and a value *is* the row read across.
//
// **`÷` is the first operator that breaks that**, and `3x + 5 ÷ 2` is the smallest case
// that shows how twice over: neither term divides. So a part of a box has to be a thing
// that can stand on this deck, and this page is the drawing of one.
//
// ------------------------------------------------------------------ the drawing
//
// Three rules, and every box on the page obeys all three whether it is whole or part:
//
//   **1. The outline is always drawn, always full size.** A box that has given material
//   up is still a box-sized space on the deck. That is what keeps a consist a uniform,
//   expected size — the cell pitch, the machine mouth and the tally's bore are all cut
//   to one box, and a row of ragged widths would be a row none of them fits.
//
//   **2. The cut lines are always drawn**, at every `i/n` of the footprint. A whole
//   crate carrying a centre cut says *halves*; the part beside it is one of them. So the
//   denominator is stated by the boxes that survived intact, and it scales — `÷3` scores
//   two lines and the drawing still says which fraction it is.
//
//   **3. The cut side carries no material.** For a crate that means no rails, no brace,
//   no stencil; for a unit it means **no fill at all**. The box is a gauge: the outline
//   is the whole of it, and what is drawn inside is how much of it there is.
//
// Dashed and solid say different things, and that is the whole of the reading:
// **dashed is where the box *could* be cut, solid is where it *was*.** So the division a
// part-box actually stops at gets a solid level line and no dash, and the divisions it
// never reached stay dashed.
//
// ---------------------------------------------------------------- what is on the page
//
// **The band at the top is the still**, `3x + 5 ÷2`, and it does not move.
//
// **The rig below it is the live one**, and it is asking the harder question: `2 ÷ ½`. Two
// positive carriers go in and **four whole boxes come out**, which no amount of dealing a
// collection into piles could ever produce — so it is the case that decides what division
// *means* on this board. See `DivisionWindow` for the argument: `÷n` has to read as "how
// many `n` fit in this", not "share into `n` piles", because only the first survives a
// fractional divisor.
//
// **The bubble measures.** A gate stands a third of the way along its belt with the divisor
// written over it, the row feeds in, and every time a divisor's worth has gone through the
// gate has found one whole piece and triggers the extruder — which the player already learned
// from `+`. Four fills, four boxes. A leftover too small to fill the gate drops a `PartBox`
// instead, the same drawing the still above uses.
//
// **A crate in the row is drawn now.** It used to fall back to holding the bubble open —
// what this window did before it had a sequence — and it no longer does: the gate goes
// through a row one **kind** at a time and puts out the kind that went in, so `3x ÷ 2` is a
// crate and half a crate. `test/animation-test.js`'s `÷2` quadrant is where that runs.
//
// So `Release window` (and `__PROBE__.release()`) now have nothing to trigger them.
// `_hold` / `release` survive on the class as a bench affordance — a way to stop a bubble
// and look at it — rather than as the operator's failure path, because a promise nothing
// resolves stalls `runDrive` and takes the board with it. This button is the bench that
// affordance is for; it is idle until something calls `_hold` deliberately. `Reset ÷½`
// replays.
//
// **Three options drawn here and removed**, so they are not re-proposed: a fraction bar
// under the whole row (the deck line *is* a bar — elegant, and it deferred the arithmetic
// instead of representing it); a machine that refuses an indivisible row; and integer
// division with a remainder down a reject chute. The remainder is the one worth knowing
// why — see the note at the bottom of this file. It is not a drawing problem, it is the
// wrong operation.

// U+00F7 DIVISION SIGN, matching '×' (U+00D7) and '−' (U+2212). Nothing dispatches on it
// yet: `applyMachine` has no case and `precedence.js` has no rank, so a `÷` cannot be
// placed on a run. It is here only so the plate reads correctly.
const OPERATOR = '÷';

const app = new Application();

await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

// The fixed board, scaled to fit — unlike the other harnesses, which sit at 1:1 in the
// window. The bands have to be visible *together* or they are not a comparison.
const sheet = new Container();
app.stage.addChild(sheet);

// Bare paper rather than a `DraftingTable` and a `Sheet`: the furniture would say this is
// a board, and it is two drawings pinned up next to each other.
const paper = new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.sheet);
sheet.addChild(paper);

// ------------------------------------------------------------------ the layout

const COLUMN = { input: 90, machine: 460, output: 620 };
const MARKER_X = 48;

const CAPTION_SIZE = 12;
const MARKER_SIZE = 20;

// ------------------------------------------------------------------- the two kinds
//
// **The drawing itself is `PartBox`**, a component now rather than something this page
// keeps to itself — `DivisionWindow` drops one for the leftover of a division, so the still
// and the sequence have to be the same drawing or they will drift. What is left here is the
// row protocol: every term reports its own width and stands itself on a deck line, because
// the two kinds have opposite origins — a `Crate` is drawn up from its base, a `Tile` hangs
// from its top-left. Same reconciliation `Consist` does.
//
// **Both are full width whatever fraction they carry**, which is rule 1. It costs the board
// a property it has had since the beginning — the row's width is no longer the quantity,
// since `x + ½x` takes two crates of room for one and a half crates of value — and that is
// the price of every box being a box-sized space. See the notes at the bottom.

function standing(node, width) {
  return { node, width, place: (left, deckY) => node.position.set(left + width / 2, deckY) };
}

function hanging(node, width) {
  return { node, width, place: (left, deckY) => node.position.set(left, deckY - UnitTile.SIZE) };
}

function crateBox({ fraction = 1, divisor = 1, label = 'x' } = {}) {
  return standing(
    new PartBox({ kind: PartBox.KIND.CRATE, fraction, parts: divisor, label }),
    Crate.WIDTH,
  );
}

function unitBox({ fraction = 1, divisor = 1 } = {}) {
  return hanging(
    new PartBox({ kind: PartBox.KIND.UNIT, fraction, parts: divisor }),
    UnitTile.SIZE,
  );
}

// --------------------------------------------------------------- the arithmetic

// What `÷n` comes to, per kind: how many whole boxes, and what fraction is left over.
// No Pixi in it, and no notion of a *remainder* — the leftover is a fraction of a box and
// the drawing above is what states it.
function divide({ crates = 0, units = 0 } = {}, divisor) {
  return {
    crates: { whole: Math.floor(crates / divisor), part: (crates % divisor) / divisor },
    units: { whole: Math.floor(units / divisor), part: (units % divisor) / divisor },
  };
}

// --------------------------------------------------------------- laying it out

// `operand: true` rather than a magazine: a magazine says "this many firings left" and a
// divisor is not a number of firings, it is the value the machine is holding.
// `MachineTile.SHOW_OPERAND` is off, so what this draws is the bare machine and its plate.
function standMachine(deckY, divisor) {
  const node = new MachineTile(app.stage, { operand: true });
  node.eventMode = 'none';
  node.addMachineFunction(new MachineFunction({ operator: OPERATOR, number: divisor }));
  node.position.set(COLUMN.machine, deckY - Crate.HEIGHT / 2 - MachineTile.portOffset());
  sheet.addChild(node);
  return node;
}

function layRow(terms, left, deckY) {
  let x = left;

  for (const term of terms) {
    sheet.addChild(term.node);
    term.place(x, deckY);
    x += term.width;
  }

  return { left, right: x, width: x - left };
}

// Crates first, then units, the way a `Consist` reads: the unknowns, then the ones. The
// input carries no cut marks — the machine has not acted on it yet, so `divisor` is 1 and
// `CutMarks` draws nothing.
function arriving({ crates = 0, units = 0 } = {}) {
  return [
    ...Array.from({ length: crates }, () => crateBox()),
    ...Array.from({ length: units }, () => unitBox()),
  ];
}

// The quotient: whole crates, the part crate if there is one, whole units, the part unit
// if there is one. A part of zero is not a box — when a term divides evenly there is
// simply nothing after the whole ones.
function leaving({ crates, units }, divisor) {
  return [
    ...Array.from({ length: crates.whole }, () => crateBox({ divisor })),
    ...(crates.part > 0 ? [crateBox({ fraction: crates.part, divisor })] : []),
    ...Array.from({ length: units.whole }, () => unitBox({ divisor })),
    ...(units.part > 0 ? [unitBox({ fraction: units.part, divisor })] : []),
  ];
}

function label(text, x, y, { size = CAPTION_SIZE, anchor = [0, 0], alpha = 1 } = {}) {
  const node = new Text({
    text,
    style: { fontFamily: 'Arial', fontSize: size, fill: theme.line },
    resolution: textResolution(),
  });
  node.anchor.set(...anchor);
  node.alpha = alpha;
  node.position.set(x, y);
  sheet.addChild(node);
  return node;
}

// ---------------------------------------------------------------------- the still
//
// The band states its own input as well as its divisor, so seeing a different fraction is
// a one-number edit — `÷3` on the same row divides the crates evenly and puts the interest
// on a ⅔ unit; `{ crates: 4, units: 4 }` at `÷3` gives a ⅓ of each kind.

const BAND = {
  divisor: 2,
  input: { crates: 3, units: 5 },
  reads: '3x + 5  ÷2   →   1½x + 2½',
  deckY: 200,
  captionY: 110,
};

label('1', MARKER_X, BAND.deckY, { size: MARKER_SIZE, anchor: [0.5, 1], alpha: 0.35 });
label(BAND.reads, COLUMN.input, BAND.captionY);

layRow(arriving(BAND.input), COLUMN.input, BAND.deckY);
standMachine(BAND.deckY, BAND.divisor);
layRow(leaving(divide(BAND.input, BAND.divisor), BAND.divisor), COLUMN.output, BAND.deckY);

// ------------------------------------------------------------------- the live rig
//
// `1 ÷ ½`: one positive carrier on a consist, walked into a `÷½` machine, and a
// `DivisionWindow` that opens over it and holds.
//
// The deck sits low enough that the bubble — 200 tall, hung a full window height above the
// machine — clears the still above it. The caption goes above the bubble rather than beside
// the row, because the bubble is the thing being looked at and it owns the middle of the
// page.

const RIG = {
  divisor: 0.5,
  input: { crates: 0, units: 2 },
  reads: '2 — 2 ÷ ½   →   4.   the row feeds a gate set to ½; every time the gate fills it triggers the extruder',
  deckY: 620,
  captionY: 330,
};

// Where the cargo stands before the drive-in, measured back from the machine's left edge.
const APPROACH_GAP = 140;

const START_DELAY_MS = 400;
const ENTER_MS = 900;
const EXIT_MS = 400;
const EXIT_STAGGER_MS = 150;
const EXIT_LANE_MARGIN = 8;

label('2', MARKER_X, RIG.deckY, { size: MARKER_SIZE, anchor: [0.5, 1], alpha: 0.35 });
label(RIG.reads, COLUMN.input, RIG.captionY);

let rig = null;

function spawnRig() {
  const container = new Container();
  sheet.addChild(container);

  const machine = new MachineTile(app.stage, { operand: true });
  machine.eventMode = 'none';
  machine.addMachineFunction(new MachineFunction({ operator: OPERATOR, number: RIG.divisor }));
  machine.position.set(
    COLUMN.machine,
    RIG.deckY - Crate.HEIGHT / 2 - MachineTile.portOffset(),
  );
  container.addChild(machine);

  const cargo = new Consist(app.stage);
  cargo.setContents(RIG.input);
  cargo.position.set(COLUMN.machine - APPROACH_GAP - cargo.consistWidth / 2, RIG.deckY);
  container.addChild(cargo);

  return { container, machine, cargo, bubble: null };
}

// The harness drives the cargo in itself — `checkMachineAdjacency` is deprecated and never
// handled a row anyway. Reparenting into the machine's `contentLayer` is what conceals it:
// the drawing's paper-coloured fills are painted over that layer.
async function driveIn(cargo, machine) {
  const layer = machine.contentLayer;
  const world = cargo.parent.toGlobal(cargo.position);
  layer.addChild(cargo);
  cargo.position.copyFrom(layer.toLocal(world));

  // A row stands on its own deck at its centre, so centring it on the machine's port line
  // is half a carrier below that line.
  await tween(
    cargo,
    { x: machine.unitSize / 2, y: MachineTile.portOffset() + UnitTile.SIZE / 2 },
    ENTER_MS,
  );
}

async function runRig(current) {
  const gone = () => current.container.destroyed;

  await wait(START_DELAY_MS);
  if (gone()) return;

  await driveIn(current.cargo, current.machine);
  if (gone()) return;

  // The bubble gets a row **built to be looked at**: the real one is inside the machine and
  // concealed, and this one is destroyed with the window. Same rule as every other
  // window — handed a `Consist`, it owns nothing.
  const shown = new Consist(app.stage);
  shown.setContents(RIG.input);

  const bubble = new DivisionWindow(app.stage, shown, current.machine);
  bubble.position.set(
    Math.round(current.machine.x + current.machine.unitSize / 2 - MachinationsWindow.WIDTH / 2),
    Math.round(current.machine.y - MachinationsWindow.HEIGHT),
  );
  current.container.addChild(bubble);
  current.bubble = bubble;

  // `1 ÷ ½` is a case the sequence can draw, so this resolves when the sequence finishes.
  // Anything it *cannot* draw falls back to holding open — the promise never settles and the
  // bubble stays up for inspection, which is why `Release window` is still on the page and
  // why `÷` is not wired into `applyMachine` or `precedence.js`: a real run that reached an
  // undrawn case would stall here.
  await bubble.showMachinations();
  if (gone()) return;

  bubble.removeFromParent();
  bubble.destroy({ children: true });
  current.bubble = null;

  // **The scene's job, done here.** A bubble handed a row owns nothing — the run's real
  // cargo never left the machine — so the boxes that leave are the harness's to put on the
  // sheet. Same arrangement as `test/negative-unit.js`; see the rough edges in CLAUDE.md.
  await emergeFrom(current.machine, current.container, RIG.input.units / RIG.divisor);
}

// Boxes standing just inside the outlet and pushed out, through a lane clipped to the pipe's
// open end. The mask is not decoration: the machine is line work on a mostly empty box, so a
// tile parked "behind" it shows through the gaps around the body.
async function emergeFrom(machine, container, count) {
  const boxes = Array.from({ length: count }, () => {
    const box = new UnitTile(app.stage);
    box.eventMode = 'none';
    return box;
  });

  const port = machine.y + Math.round(MachineTile.portOffset());
  const mouthX = machine.x + Math.round(MachineTile.outletOffset());
  const rowEnd = machine.x + MachineTile.SIZE + count * UnitTile.SIZE;

  const lane = new Container();
  const laneMask = new Graphics()
    .rect(mouthX, port - UnitTile.SIZE, rowEnd - mouthX + EXIT_LANE_MARGIN, UnitTile.SIZE * 2)
    .fill(0xffffff);
  lane.addChild(laneMask);
  lane.mask = laneMask;
  container.addChildAt(lane, container.getChildIndex(machine));

  await Promise.all(boxes.map((box, i) => {
    lane.addChild(box);
    box.position.set(mouthX - UnitTile.SIZE, port - UnitTile.SIZE / 2);

    // LIFO, the board's own order: the box nearest the exit leads.
    const delay = (count - 1 - i) * EXIT_STAGGER_MS;
    const target = machine.x + MachineTile.SIZE + i * UnitTile.SIZE;

    return new Promise((resolve) => {
      setTimeout(() => tween(box, { x: target }, EXIT_MS).then(resolve), delay);
    });
  }));

  // Hand them back before the lane goes, or everything is clipped the moment the mask leaves.
  const laneIndex = container.getChildIndex(lane);
  for (const box of boxes) {
    const { x, y } = box;
    container.addChildAt(box, laneIndex);
    box.position.set(x, y);
  }

  container.removeChild(lane);
  lane.destroy({ children: true });
}

function resetRig() {
  if (rig) rig.container.destroy({ children: true });

  rig = spawnRig();
  runRig(rig);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

document.getElementById('reset-rig').addEventListener('click', resetRig);
document.getElementById('release-window').addEventListener('click', () => rig?.bubble?.release());

resetRig();

// ------------------------------------------------------------ stage scaling

// Same fixed-board scaling as the game pages: drawn once at 1280 x 800, scaled to fit,
// letterboxed against the backdrop. Text has to be re-baked against the product of the
// renderer's resolution and this scale — see utils/resolution.js.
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
  sheet,
  BAND,
  RIG,
  divide,
  crateBox,
  unitBox,
  get rig() { return rig; },
  get bubble() { return rig?.bubble ?? null; },
  release: () => rig?.bubble?.release(),
  resetRig,
};

// ------------------------------------------------------------------- what it costs
//
// **A part of a box on the board** is three problems downstream, because three things
// count boxes rather than measuring them. `Tally` asserts `UnitTile.SIZE === Crate.HEIGHT`
// and steps its plate one box per box — half a box is not a step, and a course of five
// stops being five of anything. `Consist` keeps `{ crates, units }` as integer counts, so
// a part needs a rational count; given `units` has just gone *signed* for subtraction, a
// rational count is the same kind of move and probably the right one. And `Operand` draws
// its own value as whole outline boxes, which is fine for a divisor and not for a result.
//
// **The row's width is no longer the quantity.** This is the price of rule 1 and it is
// worth naming plainly: the footprint is always full, so `x + ½x` takes two crates of
// room for one and a half crates of value. Everything that measures a row —
// `Consist.consistWidth`, the approach to a machine's mouth, `Tally.mouthX` — would be
// measuring room rather than value. The trade is deliberate: a uniform box is what the
// cell pitch, the mouth and the bore are all cut to, and a row of ragged widths fits none
// of them.
//
// **The marks outlive the operation.** A cut box travelling on down the run still carries
// its lines, so either they are cleared at the next machine or a row accumulates a record
// of every division it has been through. Undecided, and the first thing to settle if this
// drawing is the one — a box that has been halved and then halved again is either a
// quarter-box with one set of marks or a box wearing two.
//
// ------------------------------------------------------- why REMAINDER was removed
//
// Integer division with a remainder — quotient down the run, leftover down a chute — was
// drawn here and taken out, and the reason is worth keeping because it will look
// attractive again.
//
// **`÷` has to be the exact inverse of `×`.** That is not a nicety, it is the whole
// mechanic of chapters 3–5: solving for an unknown means rebuilding the chain with
// inverse operations, so `×2` followed by `÷2` must land back where it started. Remainder
// division does not compose that way. `3x ÷ 2` giving `x` remainder `x` and then `×2`
// gives `2x` — the value is gone, and no amount of choreography puts it back.
//
// It is also the wrong *operation* rather than a rough version of the right one. Euclidean
// division is what clock arithmetic and modular arithmetic are built on; the algebra this
// game is about wants `3x ÷ 2 = 1½x`, full stop. A remainder answers a question nobody at
// the window asked.
//
// And the practical objection stands on its own: the answer stops being one collection.
// `SchematicScene.contents`, `utils/request.js` and the `Tally` all assume a single row,
// so a quotient plus a remainder needs all three to learn about a second one — and there
// is still no account of what the next machine down the run acts on.
