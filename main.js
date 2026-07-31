import { Application, Assets } from 'pixi.js';
import { Grid } from './Grid.js';
import { UnitTile } from './UnitTile.js';
import { FactoryTile, FACTORY_TILE_BACK_TEXTURE, FACTORY_TILE_FRONT_TEXTURE } from './FactoryTile.js';
import { FactoryFunction } from './FactoryFunction.js';
import { Legend } from './Legend.js';
import { Panel } from './Panel.js';
import { getSnapPosition } from './snap.js';
import { checkFactoryAdjacency } from './factoryAdjacency.js';
import { tween } from './animate.js';

const GRID_UNIT_SIZE = 32;
const GRID_WIDTH = 480; // narrower than the sandbox's 640, to leave room for the goal panel
const GRID_HEIGHT = 640;
const GRID_TOP_MARGIN = 100;
const GAP_BELOW_GRID = 30;
const TILE_GAP = 30;
const PANEL_GAP = 40;

// A single input unit (value 1) through "+3" makes 4 total; through "×3" it
// only makes 3 — so this goal is solvable with the addition factory, not
// the multiplication one.
const GOAL_COUNT = 4;

const PANEL_MOVE_DURATION_MS = 400;
const PANEL_MOVE_STAGGER_MS = 150;

const app = new Application();
await app.init({ background: '#1a1a1a', resizeTo: window });
document.getElementById('app').appendChild(app.canvas);

await Assets.load([FACTORY_TILE_BACK_TEXTURE, FACTORY_TILE_FRONT_TEXTURE]);

// Stage-level hit area + pointermove listening lets Tile track the pointer
// even when the drag outruns the tile's own hit area between events.
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

const panel = new Panel(GOAL_COUNT, app.stage);

const grid = new Grid({ unitSize: GRID_UNIT_SIZE, width: GRID_WIDTH, height: GRID_HEIGHT });
grid.x = Math.round((app.screen.width - (grid.getPixelWidth() + PANEL_GAP + panel.panelWidth)) / 2);
grid.y = GRID_TOP_MARGIN;
app.stage.addChild(grid);

panel.x = grid.x + grid.getPixelWidth() + PANEL_GAP;
panel.y = grid.y;
app.stage.addChild(panel);

const legend = new Legend();
legend.x = panel.x + panel.panelWidth - legend.width;
legend.y = (GRID_TOP_MARGIN - legend.height) / 2;
app.stage.addChild(legend);

const tileRowY = grid.y + grid.getPixelHeight() + GAP_BELOW_GRID;

const additionOption = new FactoryTile(app.stage);
additionOption.x = grid.x;
additionOption.y = tileRowY;
additionOption.on('tiledragend', handleFactoryDrop);
app.stage.addChild(additionOption);
additionOption.addFactoryFunction(new FactoryFunction({ operator: '+', number: 3 }));

const multiplicationOption = new FactoryTile(app.stage);
multiplicationOption.x = additionOption.x + additionOption.unitSize + TILE_GAP;
multiplicationOption.y = tileRowY;
multiplicationOption.on('tiledragend', handleFactoryDrop);
app.stage.addChild(multiplicationOption);
multiplicationOption.addFactoryFunction(new FactoryFunction({ operator: '×', number: 3 }));

// Only one factory choice drives the puzzle — once either has been placed,
// further drops are just repositioning, not a fresh attempt.
let puzzleStarted = false;

function handleTileDrop(tile) {
  const snapPosition = getSnapPosition(tile, grid);
  tile.position.set(snapPosition.x, snapPosition.y);
}

function handleFactoryDrop(factoryTile) {
  handleTileDrop(factoryTile);

  if (puzzleStarted) return;
  puzzleStarted = true;

  spawnInput(factoryTile);
}

// Places a fresh unit (value 1) against the chosen factory's left edge and
// runs it through the same adjacency/machination pipeline a dragged tile
// would, then routes whatever comes out to the goal panel.
function spawnInput(factoryTile) {
  const inputTile = new UnitTile(app.stage);
  inputTile.x = factoryTile.x - inputTile.unitSize;
  inputTile.y = factoryTile.y;
  app.stage.addChild(inputTile);

  checkFactoryAdjacency(inputTile, new Set([factoryTile])).then((producedTiles) => {
    if (producedTiles) sendToPanel(producedTiles);
  });
}

function sendToPanel(tiles) {
  const matched = Math.min(tiles.length, panel.goalCount);

  const moves = tiles.map((tile, i) => {
    const target = i < matched ? panel.getSlotPosition(i) : panel.getOverflowPosition(i - matched);

    return new Promise((resolve) => {
      setTimeout(() => {
        tween(tile, { x: target.x, y: target.y }, PANEL_MOVE_DURATION_MS).then(resolve);
      }, i * PANEL_MOVE_STAGGER_MS);
    });
  });

  Promise.all(moves).then(() => panel.evaluate(tiles));
}
