import { Application } from 'pixi.js';
import { Grid } from './components/Grid.js';
import { UnitTile } from './components/UnitTile.js';
import { ValueTile } from './components/ValueTile.js';
import { VariableTile } from './components/VariableTile.js';
import { MachineTile } from './components/MachineTile.js';
import { MachineFunction } from './components/MachineFunction.js';
import { Legend } from './components/Legend.js';
import { getSnapPosition } from './utils/snap.js';
import { checkMachineAdjacency } from './utils/machineAdjacency.js';
import { setTextResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { theme } from './theme.js';

const GRID_UNIT_SIZE = 32;
const GRID_SPAN = 640;
const GRID_TOP_MARGIN = 100;
const GAP_BELOW_GRID = 30;
const TILE_GAP = 30;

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

// Stage-level hit area + pointermove listening lets Tile track the pointer
// even when the drag outruns the tile's own hit area between events.
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

// Nothing scales the stage on this harness, so a label only has to keep up with
// the display's own density — no board scale to multiply in.
setTextResolution(app.renderer.resolution, app.stage);
app.renderer.on('resize', () => setTextResolution(app.renderer.resolution, app.stage));
watchDevicePixelRatio(app);

const grid = new Grid({
  unitSize: GRID_UNIT_SIZE,
  width: GRID_SPAN,
  height: GRID_SPAN,
  lineColor: theme.line,
  lineAlpha: 0.2,
});
grid.x = Math.round((app.screen.width - grid.getPixelWidth()) / 2);
grid.y = GRID_TOP_MARGIN;
app.stage.addChild(grid);

const legend = new Legend();
legend.x = grid.x + grid.getPixelWidth() - legend.width;
legend.y = (GRID_TOP_MARGIN - legend.height) / 2;
app.stage.addChild(legend);

const machineTiles = new Set();
const tileRowY = grid.y + grid.getPixelHeight() + GAP_BELOW_GRID;

const machineTile = new MachineTile(app.stage);
machineTile.x = grid.x;
machineTile.y = tileRowY;
machineTile.on('tiledragend', handleTileDrop);
machineTiles.add(machineTile);
app.stage.addChild(machineTile);

machineTile.addMachineFunction(new MachineFunction({ operator: '+', number: 3 }));

const unitTile = new UnitTile(app.stage);
unitTile.x = machineTile.x + machineTile.unitSize + TILE_GAP;
unitTile.y = tileRowY;
unitTile.on('tiledragend', handleUnitTileDrop);
app.stage.addChild(unitTile);

const multiplyTile = new MachineTile(app.stage);
multiplyTile.x = unitTile.x + unitTile.unitSize + TILE_GAP;
multiplyTile.y = tileRowY;
multiplyTile.on('tiledragend', handleTileDrop);
machineTiles.add(multiplyTile);
app.stage.addChild(multiplyTile);

multiplyTile.addMachineFunction(new MachineFunction({ operator: '×', number: 3 }));

const valueTile = new ValueTile(app.stage, { value: 5 });
valueTile.x = multiplyTile.x + multiplyTile.unitSize + TILE_GAP;
valueTile.y = tileRowY;
valueTile.on('tiledragend', handleUnitTileDrop);
app.stage.addChild(valueTile);

const variableTile = new VariableTile(app.stage);
variableTile.x = valueTile.x + valueTile.unitSize + TILE_GAP;
variableTile.y = tileRowY;
variableTile.on('tiledragend', handleUnitTileDrop);
app.stage.addChild(variableTile);

function handleTileDrop(tile) {
  const snapPosition = getSnapPosition(tile, grid);
  tile.position.set(snapPosition.x, snapPosition.y);
}

function handleUnitTileDrop(tile) {
  handleTileDrop(tile);
  checkMachineAdjacency(tile, machineTiles);
}
