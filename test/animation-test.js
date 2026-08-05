import { Application, Container } from 'pixi.js';
import { MachineTile } from '../components/MachineTile.js';
import { MachineFunction } from '../components/MachineFunction.js';
import { ValueTile } from '../components/ValueTile.js';
import { VariableTile } from '../components/VariableTile.js';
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

const rigsByButtonId = new Map();

for (const config of RIGS) {
  document.getElementById(config.buttonId).addEventListener('click', () => resetRig(config));
  resetRig(config);
}
