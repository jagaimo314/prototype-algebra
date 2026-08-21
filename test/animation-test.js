import { Application, Container } from 'pixi.js';
import { AdditionWindow } from '../components/machine/AdditionWindow.js';
import { Consist } from '../components/schematics/Consist.js';
import { DivisionWindow } from '../components/machine/DivisionWindow.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MultiplicationWindow } from '../components/machine/MultiplicationWindow.js';
import { SubtractionWindow } from '../components/machine/SubtractionWindow.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A standalone harness for debugging the machination bubbles in isolation, without
// dragging tiles through the full game.
//
// **Four rigs, one cargo, four operators.** Every rig is handed the *same* row —
// `{ crates: 3, units: 2 }`, which reads `3x + 2` — and a machine set to the same
// number, so the only thing that differs between the four quadrants is the operation.
// That is the whole point of the page: four sequences that have to be told apart are
// laid out where they can be watched against each other rather than one at a time.
//
//   `+2`  extrudes two units beside what arrived           → `3x + 4`
//   `×2`  presses two copies of each section               → `6x + 4`
//   `−2`  annihilates against the two units on the belt    → `3x`
//   `÷2`  measures each kind against the gate                → `1.5x + 1`
//
// **The `÷2` quadrant is the one to watch, and it is the newest drawing on the page.** Its
// gate is the press's own shell — same size, same inlet and outlet — with **two ghosted
// slots** in the window instead of a tally: one per box the measure takes, so the slot
// count *is* the divisor. They fill as material crosses the mouth; a full set collapses the
// readout to nothing and one box leaves the outlet.
//
// The two units fill both slots once and one unit comes out. Then the three crates fill
// them once for a whole crate — and the third crate fills only one slot, so the other pulses
// and goes **dashed** (nothing is coming), the gate fires anyway, and **half a crate**
// leaves. That part-box is the only place in the codebase a `PartBox` is drawn by anything
// that runs.
//
// It used to hold its bubble open forever instead: `_measure` demanded that every member of
// the row be exactly a `UnitTile`, and a row with crates in it fell back to a promise
// nothing resolved.
//
// **Every rig is a row rig**, which is a change from the three this page used to
// carry. Three consequences worth knowing, all of them coverage this page gave up:
//
//   - **`checkMachineAdjacency` has no caller left anywhere.** It was already
//     deprecated and this page was its last one. Nothing here needs it — a `Consist`
//     has no `unitSize` for it to read — so the cargo is handed straight to the
//     window, the same way `SchematicScene` walks a row in itself.
//   - **Nothing exercises `_emergeFromMachine` any more.** A bubble handed a row owns
//     nothing (see `MachinationsWindow`), so no rig here reaches the delivery out
//     through the machine's outlet. That path is only taken with a single `Tile`,
//     which nothing on this page now builds.
//   - **Nor the single-tile clone.** `MultiplicationWindow._cloneOf`'s
//     `new tile.constructor(...)` branch is still exercised — the row's two units go
//     through it — but a `ValueTile` and a `VariableTile` going through it are not.
//     The row's crates cover the *other* branch, the one a constructor cannot do.
const CARGO = { crates: 3, units: 2 };
const LABEL = 'x';

// Which bubble plays which operator. The same map `SchematicScene` keeps, written out
// here rather than imported because that one is a module-private of a scene — and this
// page's whole subject is the four of them side by side.
const MACHINATION_WINDOWS = {
  '+': AdditionWindow,
  // U+2212 MINUS SIGN and U+00D7 / U+00F7, not a hyphen and not the letter x. The
  // plate and this map read the same string off the same `MachineFunction`.
  '−': SubtractionWindow,
  '×': MultiplicationWindow,
  '÷': DivisionWindow,
};

// **The quadrants, and the JS owns them.** A bubble is 320 x 200 and opens directly
// above its machine, so a rig's whole footprint is that bubble, the 96px machine under
// it, and the button under that — about 320 x 340. Nothing on this page scales the
// stage, so these are CSS pixels as well as stage pixels, which is what lets one set of
// numbers place both the machine *and* its button. The page used to hand-align its
// captions in the stylesheet and say so; this is that comment's fix rather than a
// second copy of it.
const RIGS = [
  { buttonId: 'reset-addition', operator: '+', number: 2, x: 200, y: 240 },
  { buttonId: 'reset-multiplication', operator: '×', number: 2, x: 700, y: 240 },
  { buttonId: 'reset-subtraction', operator: '−', number: 2, x: 200, y: 600 },
  { buttonId: 'reset-division', operator: '÷', number: 2, x: 700, y: 600 },
];

// **One specimen, and it is the one the rigs cannot draw.** This was a row of three —
// `+3`, `−3` and `+−3` — from before the page had a live `−`. Two of those three now
// stand in the quadrants above with their hoppers loaded and draining, so keeping still
// copies of them beside the running ones is the redundancy this cleanup was for.
//
// **`+−3` is the one nothing else builds**: a plus plate over three *negative* boxes,
// which computes what `−3` computes and is not the same machine. It is the whole
// argument for drawing the operator and the operand in two different places, and it
// cannot run — nothing downstream knows the sign (see the rough edges). So it stays as
// a drawing to look at, which is all it ever was.
const SPECIMEN = { operator: '+', number: -3, x: 1080, y: 600 };

// How far under a machine its Reset button sits, and how far under the specimen its
// caption does. The specimen's is further because a caption is type and a button is a
// control, and type wants more air than a box does.
const BUTTON_DROP = 10;
const CAPTION_DROP = 14;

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
app.stage.hitArea = app.screen;

// Nothing scales the stage on this harness, so a label only has to keep up with
// the display's own density — no board scale to multiply in.
setTextResolution(app.renderer.resolution, app.stage);
app.renderer.on('resize', () => setTextResolution(app.renderer.resolution, app.stage));
watchDevicePixelRatio(app);

// **The cargo is built fresh for every run**, never cloned from a template. A window
// takes the row apart — `detachLeading`, `setContents`, members destroyed outright — so
// a shared one would come back to the next rig already spent.
function createCargo() {
  const row = new Consist(app.stage, { label: LABEL });
  row.setContents(CARGO);
  return row;
}

// **The same order `applyMachine` runs in**, minus the adjacency walk that got a loose
// carrier to the machine in the first place: drain the hopper, play the bubble, empty
// whatever the machine was still holding.
//
// The drain is why this is worth mirroring rather than just calling `showMachinations`.
// A `+` or a `−` stands its operand in its throat as boxes, and those go down the
// throat *before* the bubble opens — the machine cannot be thinking with material still
// in its mouth. Only a `HopperLoad` drains, and the `×2` and `÷2` rigs hold a `Magazine`
// on the tile instead (nothing here passes `operand: true`), so both calls are no-ops for
// the right-hand column.
async function runRig(machineTile, bubble) {
  await machineTile.drainLoad();

  // Reset destroys the whole rig, and the drain above is a real interval to be reset
  // during. `tween` resolves rather than throws on a destroyed target precisely so the
  // caller can make this check, which is where the decision belongs.
  if (bubble.destroyed) return;

  await bubble.showMachinations();

  if (machineTile.destroyed) return;
  machineTile.emptyLoad();
}

function spawnRig({ operator, number, x, y }) {
  const container = new Container();
  container.x = x;
  container.y = y;
  app.stage.addChild(container);

  const machineTile = new MachineTile(app.stage);
  container.addChild(machineTile);
  machineTile.addMachineFunction(new MachineFunction({ operator, number }));

  // **The cargo is handed straight to the window.** `checkMachineAdjacency` only ever
  // walked a single `Tile` in — it reads `unitSize` and reparents into `contentLayer`,
  // and a `Consist` has neither — and it is deprecated besides. `SchematicScene` does
  // that walk itself with a mask and a stop line; a harness whose whole subject is the
  // bubble does not need to.
  const Window = MACHINATION_WINDOWS[operator];
  const bubble = new Window(app.stage, createCargo(), machineTile);
  bubble.x = machineTile.x + machineTile.unitSize / 2 - Window.WIDTH / 2;
  bubble.y = machineTile.y - Window.HEIGHT;
  container.addChild(bubble);

  runRig(machineTile, bubble);

  return { container, machineTile };
}

// A machine and nothing else — no cargo and no window, so it never runs.
function spawnSpecimen({ operator, number, x, y }) {
  const machineTile = new MachineTile(app.stage);
  machineTile.position.set(x, y);
  app.stage.addChild(machineTile);
  machineTile.addMachineFunction(new MachineFunction({ operator, number }));

  // Nothing here is draggable: a specimen is a drawing to look at, and a machine
  // that follows the cursor off the row it was laid out in is only in the way.
  machineTile.eventMode = 'none';

  return machineTile;
}

// Each button stands under its own rig rather than in a strip at the top of the page.
// Four sequences meant to be compared are four things to start where you are already
// looking, and a strip put every control as far as possible from three of them.
function placeControl(element, { x, y, drop }) {
  element.style.left = `${x}px`;
  element.style.top = `${y + MachineTile.SIZE + drop}px`;
}

const rigsByButtonId = new Map();

function resetRig(config) {
  const previous = rigsByButtonId.get(config.buttonId);
  if (previous) previous.container.destroy({ children: true });

  rigsByButtonId.set(config.buttonId, spawnRig(config));
}

for (const config of RIGS) {
  const button = document.getElementById(config.buttonId);
  placeControl(button, { ...config, drop: BUTTON_DROP });
  button.addEventListener('click', () => resetRig(config));

  resetRig(config);
}

// Built once and never reset — there is nothing for a reset to undo.
spawnSpecimen(SPECIMEN);
placeControl(document.getElementById('specimen-caption'), { ...SPECIMEN, drop: CAPTION_DROP });
