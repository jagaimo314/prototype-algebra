import { Application, Container } from 'pixi.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { ValueTile } from '../components/units/ValueTile.js';
import { VariableTile } from '../components/units/VariableTile.js';
import { checkMachineAdjacency } from '../utils/machineAdjacency.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A standalone harness for debugging a single machine's popup animation in
// isolation, without dragging tiles through the full game. Each rig gets its
// own Container so "Reset" can destroy everything the animation spawned
// (window, dropped/stamped tiles, output row) in one shot and replay it.
//
// `createInput` decides what gets fed in, which is how the variable rig checks
// that MultiplicationWindow's `new tile.constructor(...)` stamping preserves
// the tile's class rather than quietly producing blanks.
//
// **The addition rig no longer carries a magazine.** A `+` or a `−` loads its
// operand into its hopper as the carriers themselves — see `HopperLoad` — so the
// `+3` below stands three units in its throat and its plate reads `+` alone. The
// two `×` rigs are unchanged and still show a tube, which is what the magazine
// path is now for.
const RIGS = [
  {
    buttonId: 'reset-addition',
    operator: '+',
    number: 3,
    x: 300,
    y: 380,
    createInput: (stage) => new ValueTile(stage, { value: 5 }),
  },
  {
    buttonId: 'reset-multiplication',
    operator: '×',
    number: 3,
    x: 760,
    y: 380,
    createInput: (stage) => new ValueTile(stage, { value: 5 }),
  },
  {
    buttonId: 'reset-variable',
    operator: '×',
    number: 3,
    x: 1220,
    y: 380,
    createInput: (stage) => new VariableTile(stage),
  },
];

// **The three hopper-loaded faces, standing still.** Nothing is fed into these
// and nothing animates: they are here to be compared, because the whole of the
// change is what a `+` or a `−` looks like at rest and two of the three cases
// cannot be reached any other way — nothing else in the codebase builds a machine
// holding a negative.
//
// **Below the rigs, not above them.** A box in the hopper is a full `UnitTile`
// now that the throat is cut to one, so a stack of three stands 96px over the
// machine — which is exactly the band a rig's machination bubble opens into. The
// specimens went under instead, where nothing is drawn.
//
// Left to right they are the three the plate/hopper split has to keep apart:
//
//   `+3`   plus, over three positive boxes    — add three
//   `−3`   minus, over three positive boxes   — take three away
//   `+−3`  plus, over three *negative* boxes  — add three owed
//
// The last two compute the same thing and are not the same machine, which is the
// point of drawing the operator and the operand in two different places. Note
// that only the first two can actually *run*: a negative operand is a drawing for
// now and nothing downstream — `precedence.js`, `applyOperator`, the request
// format — has been taught the sign. See the rough edges in CLAUDE.md.
const SPECIMENS = [
  { operator: '+', number: 3, x: 300, y: 600 },
  { operator: '−', number: 3, x: 520, y: 600 },
  { operator: '+', number: -3, x: 740, y: 600 },
];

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

function spawnRig({ operator, number, x, y, createInput }) {
  const container = new Container();
  container.x = x;
  container.y = y;
  app.stage.addChild(container);

  const machineTile = new MachineTile(app.stage);
  container.addChild(machineTile);
  machineTile.addMachineFunction(new MachineFunction({ operator, number }));

  const inputTile = createInput(app.stage);
  inputTile.x = -inputTile.unitSize;
  // Centre on the machine's port line, the way main.js places the input.
  inputTile.y = Math.round((machineTile.unitSize - inputTile.unitSize) / 2);
  container.addChild(inputTile);

  return { container, machineTile, inputTile };
}

function resetRig(config) {
  const previous = rigsByButtonId.get(config.buttonId);
  if (previous) previous.container.destroy({ children: true });

  const rig = spawnRig(config);
  rigsByButtonId.set(config.buttonId, rig);
  checkMachineAdjacency(rig.inputTile, new Set([rig.machineTile]));
}

// A machine and nothing else — no input, no adjacency check, so it never runs.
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

const rigsByButtonId = new Map();

for (const config of RIGS) {
  document.getElementById(config.buttonId).addEventListener('click', () => resetRig(config));
  resetRig(config);
}

// Built once and never reset — there is nothing for a reset to undo.
for (const specimen of SPECIMENS) spawnSpecimen(specimen);
