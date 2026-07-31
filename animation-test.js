import { Application, Assets, Container } from 'pixi.js';
import { FactoryTile, FACTORY_TILE_BACK_TEXTURE, FACTORY_TILE_FRONT_TEXTURE } from './FactoryTile.js';
import { FactoryFunction } from './FactoryFunction.js';
import { ValueTile } from './ValueTile.js';
import { checkFactoryAdjacency } from './factoryAdjacency.js';

// A standalone harness for debugging a single factory's popup animation in
// isolation, without dragging tiles through the full game. Each rig gets its
// own Container so "Reset" can destroy everything the animation spawned
// (window, dropped/stamped tiles, output row) in one shot and replay it.
const RIGS = [
  { buttonId: 'reset-addition', operator: '+', number: 3, x: 400, y: 400 },
  { buttonId: 'reset-multiplication', operator: '×', number: 3, x: 900, y: 400 },
];

const app = new Application();
await app.init({ background: '#1a1a1a', resizeTo: window });
document.getElementById('app').appendChild(app.canvas);

await Assets.load([FACTORY_TILE_BACK_TEXTURE, FACTORY_TILE_FRONT_TEXTURE]);

app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

function spawnRig({ operator, number, x, y }) {
  const container = new Container();
  container.x = x;
  container.y = y;
  app.stage.addChild(container);

  const factoryTile = new FactoryTile(app.stage);
  container.addChild(factoryTile);
  factoryTile.addFactoryFunction(new FactoryFunction({ operator, number }));

  const inputTile = new ValueTile(app.stage, { value: 5 });
  inputTile.x = -inputTile.unitSize;
  container.addChild(inputTile);

  return { container, factoryTile, inputTile };
}

function resetRig(config) {
  const previous = rigsByButtonId.get(config.buttonId);
  if (previous) previous.container.destroy({ children: true });

  const rig = spawnRig(config);
  rigsByButtonId.set(config.buttonId, rig);
  checkFactoryAdjacency(rig.inputTile, new Set([rig.factoryTile]));
}

const rigsByButtonId = new Map();

for (const config of RIGS) {
  document.getElementById(config.buttonId).addEventListener('click', () => resetRig(config));
  resetRig(config);
}
