import { Application, Container, Graphics } from 'pixi.js';
import { Consist } from '../components/schematics/Consist.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { NegativeUnitTile } from '../components/units/NegativeUnitTile.js';
import { UnitTile } from '../components/units/UnitTile.js';
import { applyMachine } from '../utils/applyMachine.js';
import { tween } from '../utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// The bench for **subtraction**: what a carrier worth minus one looks like, and
// what a machine holding `−3` does to what arrives.
//
// It exists for the same reason `variable-test` does. The board has never drawn a
// negative anything — every collection it carries is boxes held, never boxes owed
// — so there is nowhere to look at the drawing on its own, and no way to run a `−`
// without a request, a consist and a wall around it.
//
// Two specimens rather than one, side by side and untouched by any animation: the
// positive is the thing the negative has to be legible *against*, and the whole
// claim of `NegativeUnitTile` is that the two are the same box with a different
// face. If they don't read as a pair here they won't read as a pair in a row. Both
// are draggable, which is the cheapest check that the negative's `hitArea` covers a
// box with nothing painted inside it.
//
// **Two rigs, and the pair of them is the point.** Both machines hold `−3`; the
// only difference is what arrives, and that is what decides which half of the
// sequence you get to watch:
//
//   left    one negative carrier   nothing to cancel, three charges extruded  → −4
//   right   two positive carriers  two annihilate, one charge survives        → −1
//
// Nothing scales the stage. A carrier is 32px on the real board and it is 32px
// here, so anything that reads at this size reads in the game.

const app = new Application();

// Same renderer settings as the game pages: match the backing store to the
// display rather than letting the browser upscale it, and antialias the line
// art. See game.js.
await app.init({
  background: theme.sheet,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';
// Pixi resizes this rectangle in place, so the stage-level pointermove a drag
// rides on keeps covering the whole window without being re-armed.
app.stage.hitArea = app.screen;

// No board scale to multiply in, so a label only has to keep up with the
// display's own density.
setTextResolution(app.renderer.resolution, app.stage);
app.renderer.on('resize', () => setTextResolution(app.renderer.resolution, app.stage));
watchDevicePixelRatio(app);

// ---------------------------------------------------------------- the specimens
//
// Top-left, out of the way: the centre of the page belongs to the rigs, and a
// specimen that had to be re-placed every time a rig moved would be a specimen of
// the layout rather than of the tile.

const SPECIMEN = { x: 80, y: 100, gap: 24 };

const specimens = [new UnitTile(app.stage), new NegativeUnitTile(app.stage)];

specimens.forEach((tile, i) => {
  tile.position.set(SPECIMEN.x + i * (UnitTile.SIZE + SPECIMEN.gap), SPECIMEN.y);
  app.stage.addChild(tile);
});

// --------------------------------------------------------------------- the rigs

// U+2212 MINUS SIGN, matching the '×' the board already draws. `applyMachine`
// switches on this exact string.
const OPERATOR = '−';
const NUMBER = 3;

// Where the arriving cargo stands before the drive-in, measured back from the
// machine's left edge. Far enough that the approach is a travel and not a nudge.
const APPROACH_GAP = 120;

// A beat before anything moves. Two reasons, and the second is not cosmetic:
// the cargo should be seen standing before it travels, **and** `driveIn`'s
// toGlobal/toLocal round-trip runs on a tree that was assembled this same tick.
// Pixi v8 walks and updates ancestor transforms for that call rather than reading a
// stale `worldTransform`, so it would be correct anyway — but a rig that runs
// before its first render is a thing to stay away from on principle, and the old
// `checkMachineAdjacency` waited here for the same reason.
const START_DELAY_MS = 400;

const ENTER_MS = 1200;
const EXIT_MS = 400;
const EXIT_STAGGER_MS = 150;
const EXIT_LANE_MARGIN = 8;

// The bubble pops a full MachinationsWindow height above the machine, so a rig
// cannot simply sit at the middle of the window on a short screen — the work would
// happen off the top of the page. Centred where there is room, pushed down where
// there isn't.
const BUBBLE_HEADROOM = 220;

// Thirds rather than halves, because a bubble is 320 wide and two of them at the
// centre would overlap. Each rig's own x is the machine's left edge.
const RIGS = [
  {
    buttonId: 'reset-single',
    at: 1 / 3,
    // Nothing to cancel: a negative carrier is not a positive one, so all three
    // charges are extruded and four negatives leave. −1 − 3 = −4.
    //
    // **A single `Tile` is cargo the window owns**, so the bubble is the thing that
    // emits — the same path the retired single-station board took, and the reason
    // this rig needs no scene behind it.
    cargo: () => new NegativeUnitTile(app.stage),
    contents: { units: 0, negatives: 1 },
  },
  {
    buttonId: 'reset-cancel',
    at: 2 / 3,
    // Two positive carriers against three charges: two annihilate, one negative
    // survives. 2 − 3 = −1.
    //
    // **A `Consist` is cargo the window does not own**, so this rig plays the scene
    // — see `emergeFrom` below.
    cargo: () => {
      const consist = new Consist(app.stage);
      consist.setContents({ units: 2 });
      return consist;
    },
    contents: { units: 2, negatives: 0 },
  },
];

// What a `−n` comes to. The same shape `SchematicScene` keeps its own arithmetic
// in, and it lives here for the same reason it lives there: **the bubble is an
// animation, not the source of truth.** A row-carrying window owns nothing and
// emits nothing, so whoever fed it has to know independently what the answer was.
//
// Cancellation is `min(positives, charges)` and everything else falls out of it:
// whatever positives outlast the charges are still held, whatever charges outlast
// the positives are now owed.
function subtract({ units, negatives }, charges) {
  const cancelled = Math.min(units, charges);

  return {
    units: units - cancelled,
    negatives: negatives + charges - cancelled,
  };
}

// **The harness drives the carrier in itself.** `checkMachineAdjacency` used to do
// this and is now deprecated — see the note on it. It only ever handled a single
// `Tile`, which is the shape the board left behind when cargo became a row, and it
// tested flush contact with `===` on coordinates the caller had just set anyway.
//
// Reparenting into the machine's `contentLayer` is what conceals the cargo: the
// drawing's paper-coloured fills are painted over that layer, so a carrier inside
// the body is genuinely hidden rather than trusted to be covered.
async function driveIn(cargo, machineTile) {
  const layer = machineTile.contentLayer;
  const world = cargo.parent.toGlobal(cargo.position);
  layer.addChild(cargo);
  cargo.position.copyFrom(layer.toLocal(world));

  // Centred on the machine's port line — the line the board feeds everything along.
  // A row stands on its deck at its own centre and a tile hangs from its top-left,
  // so each kind gets its own arithmetic against the same line.
  const port = MachineTile.portOffset();
  const target = cargo instanceof Consist
    ? { x: machineTile.unitSize / 2, y: port + UnitTile.SIZE / 2 }
    : { x: (machineTile.unitSize - cargo.unitSize) / 2, y: port - cargo.unitSize / 2 };

  await tween(cargo, target, ENTER_MS);
}

// **The scene's job, done here.** A bubble handed a row owns nothing: the run's
// real cargo never left the machine and `SchematicScene` rebuilds the row at the
// outlet itself. There is no scene on this page, so this is it.
//
// The masked lane is copied from `MachinationsWindow._emergeFromMachine` and the
// duplication is the honest cost of that rule. It is not decoration: the machine is
// line work on a mostly empty box, so a tile parked "behind" it shows through the
// gaps around the body. Clipping to the outlet's open end means the only place a
// box can appear is the mouth of the pipe.
async function emergeFrom(machineTile, board, { units, negatives }) {
  const boxes = [
    ...Array.from({ length: units }, () => new UnitTile(app.stage)),
    ...Array.from({ length: negatives }, () => new NegativeUnitTile(app.stage)),
  ];
  if (!boxes.length) return boxes;

  const port = machineTile.y + Math.round(MachineTile.portOffset());
  const mouthX = machineTile.x + Math.round(MachineTile.outletOffset());

  // Resting places laid end to end from the machine's right edge, each box
  // contributing its own width.
  const targets = [];
  let rowEnd = machineTile.x + machineTile.unitSize;
  for (const box of boxes) {
    targets.push(rowEnd);
    rowEnd += box.unitSize;
  }

  const tallest = Math.max(...boxes.map((box) => box.unitSize));

  const lane = new Container();
  const laneMask = new Graphics()
    .rect(mouthX, port - tallest, rowEnd - mouthX + EXIT_LANE_MARGIN, tallest * 2)
    .fill(0xffffff);
  lane.addChild(laneMask);
  lane.mask = laneMask;
  board.addChildAt(lane, board.getChildIndex(machineTile));

  const lastIndex = boxes.length - 1;

  await Promise.all(boxes.map((box, i) => {
    lane.addChild(box);
    box.eventMode = 'none';
    // Parked just inside the pipe, so leaving is a short push through the outlet
    // rather than a march across the whole machine.
    box.position.set(mouthX - box.unitSize, port - box.unitSize / 2);

    // Same LIFO order the board uses: the box nearest the exit leads.
    const delay = (lastIndex - i) * EXIT_STAGGER_MS;

    return new Promise((resolve) => {
      setTimeout(() => tween(box, { x: targets[i] }, EXIT_MS).then(resolve), delay);
    });
  }));

  // Hand the row back before the lane goes, or everything is clipped the moment
  // the mask leaves.
  const laneIndex = board.getChildIndex(lane);
  for (const box of boxes) {
    const { x, y } = box;
    board.addChildAt(box, laneIndex);
    box.position.set(x, y);
  }

  board.removeChild(lane);
  lane.destroy({ children: true });

  return boxes;
}

function spawnRig(config) {
  const container = new Container();
  app.stage.addChild(container);

  const machineTile = new MachineTile(app.stage);
  container.addChild(machineTile);
  machineTile.addMachineFunction(new MachineFunction({ operator: OPERATOR, number: NUMBER }));

  const cargo = config.cargo();
  container.addChild(cargo);

  // A row stands on its deck at its own centre; a tile hangs from its top-left.
  // Both end up with their right edge `APPROACH_GAP` short of the machine, on the
  // machine's port line.
  const port = MachineTile.portOffset();
  if (cargo instanceof Consist) {
    cargo.position.set(-APPROACH_GAP - cargo.consistWidth / 2, port + UnitTile.SIZE / 2);
  } else {
    cargo.position.set(-APPROACH_GAP - cargo.unitSize, port - cargo.unitSize / 2);
  }

  return { config, container, machineTile, cargo, output: null };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runRig(rig) {
  const { config, container, machineTile, cargo } = rig;

  // Reset destroys the whole rig, and this sequence is fire-and-forget — so every
  // await is a place the thing being animated may have gone. Checked at each one,
  // because tuning an animation means hitting Reset before the last run finished.
  //
  // It only covers *this* function. A reset landing mid-bubble still leaves
  // `MachinationsWindow`'s own tweens running on destroyed objects; cancelling
  // those would mean threading a token through `tween`, which nothing else on the
  // board needs. `animation-test` has the same looseness.
  const gone = () => container.destroyed;

  await wait(START_DELAY_MS);
  if (gone()) return;

  await driveIn(cargo, machineTile);
  if (gone()) return;

  // The bubble gets a row **built to be looked at** when the cargo is a row: the
  // real one is inside the machine and concealed, and the drawing is destroyed with
  // the window. When the cargo is a single tile the window takes the actual tile,
  // because it is the one that leaves through the outlet.
  const shown = cargo instanceof Consist ? config.cargo() : cargo;

  // Through `applyMachine` rather than straight to `applyMachineSubtraction`, so the
  // rig exercises the operator dispatch as well as the sequence — and so what the
  // machine is holding is spent along with the window's gauge, which is the
  // wrapper's job. A `−` holds its operand in its hopper now, so that means the
  // stack **drains down the throat** here, between the cargo arriving and the
  // bubble opening. See `MachineTile.drainLoad`.
  rig.produced = await applyMachine(shown, machineTile);
  if (gone()) return;

  // Only the row case has anything left to do. The single-tile case already put
  // its four negatives on the board on the way out of the bubble.
  if (!(cargo instanceof Consist)) return;

  cargo.removeFromParent();
  cargo.destroy({ children: true });

  rig.output = await emergeFrom(machineTile, container, subtract(config.contents, NUMBER));
}

function placeRig(rig) {
  rig.container.position.set(
    Math.round(app.screen.width * rig.config.at - MachineTile.SIZE / 2),
    Math.max(BUBBLE_HEADROOM, Math.round((app.screen.height - MachineTile.SIZE) / 2)),
  );
}

const rigsByButtonId = new Map();

function resetRig(config) {
  const previous = rigsByButtonId.get(config.buttonId);
  if (previous) previous.container.destroy({ children: true });

  const rig = spawnRig(config);
  rigsByButtonId.set(config.buttonId, rig);
  placeRig(rig);
  runRig(rig);
}

app.renderer.on('resize', () => {
  for (const rig of rigsByButtonId.values()) placeRig(rig);
});

// HTML rather than something drawn: the board carries no words, but a harness is
// not the board — same reason animation-test puts its Reset buttons outside the
// canvas.
for (const config of RIGS) {
  document.getElementById(config.buttonId).addEventListener('click', () => resetRig(config));
  resetRig(config);
}

globalThis.__PROBE__ = {
  app,
  specimens,
  rigs: rigsByButtonId,
  subtract,
  resetRig,
};
