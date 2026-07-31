import { Application, Rectangle } from 'pixi.js';
import { Sheet } from './Sheet.js';
import { DraftingTable } from './DraftingTable.js';
import { Dropzone } from './Dropzone.js';
import { MachineCard } from './MachineCard.js';
import { UnitTile } from './UnitTile.js';
import { FactoryTile } from './FactoryTile.js';
import { FactoryFunction } from './FactoryFunction.js';
import { Legend } from './Legend.js';
import { Panel } from './Panel.js';
import { checkFactoryAdjacency } from './factoryAdjacency.js';
import { tween } from './animate.js';
import { theme } from './theme.js';
import {
  BOARD,
  GRID_UNIT_SIZE,
  GRID_MAJOR_EVERY,
  SHEET,
  DROPZONE_CELL,
  CARD,
  PANEL_GAP,
} from './layout.js';

// A single input unit (value 1) through "+3" makes 4 total; through "×3" it
// only makes 3 — so this goal is solvable with the addition machine, not
// the multiplication one.
const GOAL_COUNT = 4;

const RETURN_DURATION_MS = 260;
const PANEL_MOVE_DURATION_MS = 400;
const PANEL_MOVE_STAGGER_MS = 150;

const MACHINES = [
  { operator: '+', number: 3 },
  { operator: '×', number: 3 },
];

const app = new Application();
await app.init({ background: theme.backdrop, resizeTo: window });
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

// ---------------------------------------------------------------- the board

const table = new DraftingTable({ width: BOARD.width, height: BOARD.height });
app.stage.addChild(table);

const sheet = new Sheet({
  width: SHEET.width,
  height: SHEET.height,
  margin: SHEET.margin,
  topMargin: SHEET.topMargin,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: GRID_MAJOR_EVERY,
});
sheet.position.set(SHEET.x, SHEET.y);
app.stage.addChild(sheet);

// The legend belongs to the sheet, sitting in its top margin the way a
// drafting key does, so it's a child of the sheet rather than the stage.
const legend = new Legend();
legend.x = SHEET.margin;
legend.y = Math.round((SHEET.topMargin - legend.height) / 2);
sheet.addChild(legend);

const panel = new Panel(GOAL_COUNT, app.stage);
panel.x = SHEET.x + SHEET.width + PANEL_GAP;
panel.y = SHEET.y + Math.round((SHEET.height - panel.panelHeight) / 2);
app.stage.addChild(panel);

// ------------------------------------------------------- station and input

const dropzone = new Dropzone({ size: FactoryTile.SIZE });
const gridOrigin = sheet.getGridOrigin();
dropzone.position.set(
  gridOrigin.x + DROPZONE_CELL.col * GRID_UNIT_SIZE,
  gridOrigin.y + DROPZONE_CELL.row * GRID_UNIT_SIZE,
);
sheet.addChild(dropzone);

const dropOrigin = dropzone.getOriginIn(app.stage);

// The input sits flush against the station's left edge, centred on the port
// line a machine's inlet will occupy — which is exactly the contact
// checkFactoryAdjacency tests for, so the moment a machine lands the pair is
// already adjacent. It isn't draggable: the only thing the player places is a
// machine.
const inputTile = new UnitTile(app.stage);
inputTile.eventMode = 'none';
inputTile.x = dropOrigin.x - inputTile.unitSize;
inputTile.y = dropOrigin.y + Math.round((FactoryTile.SIZE - inputTile.unitSize) / 2);
app.stage.addChild(inputTile);

// ------------------------------------------------------------ machine cards

const rowWidth = MACHINES.length * CARD.width + (MACHINES.length - 1) * CARD.gap;
const homePositions = new Map();

let cardX = SHEET.x + Math.round((SHEET.width - rowWidth) / 2);

for (const machine of MACHINES) {
  const factoryTile = new FactoryTile(app.stage);

  // The card hangs off the tile rather than sitting under it on the stage, so
  // dragging a machine picks the whole card up with it.
  const card = new MachineCard({ width: CARD.width, height: CARD.height });
  factoryTile.attachCard(card);

  const inset = card.inset(factoryTile.unitSize);
  const home = { x: cardX + inset.x, y: CARD.y + inset.y };
  factoryTile.position.set(home.x, home.y);
  factoryTile.on('tiledragend', handleFactoryDrop);
  app.stage.addChild(factoryTile);
  factoryTile.addFactoryFunction(new FactoryFunction(machine));

  homePositions.set(factoryTile, home);
  cardX += CARD.width + CARD.gap;
}

// Only one machine drives the puzzle — once one has been accepted, any other
// dropped tile just goes back to its card.
let puzzleStarted = false;

function handleFactoryDrop(factoryTile) {
  if (puzzleStarted || !dropzone.accepts(factoryTile)) {
    returnToCard(factoryTile);
    return;
  }

  puzzleStarted = true;

  // Snap to the station exactly rather than wherever inside the forgiveness
  // margin it landed, so adjacency with the input is exact.
  const origin = dropzone.getOriginIn(app.stage);
  factoryTile.position.set(origin.x, origin.y);

  // Committed — dragging it back out mid-animation would strand the sequence.
  factoryTile.eventMode = 'none';

  // On the sheet it's a machine, not a card, so the backing goes away.
  factoryTile.shedCard();

  checkFactoryAdjacency(inputTile, new Set([factoryTile])).then((producedTiles) => {
    if (producedTiles) sendToPanel(producedTiles);
  });
}

function returnToCard(factoryTile) {
  const home = homePositions.get(factoryTile);
  tween(factoryTile, { x: home.x, y: home.y }, RETURN_DURATION_MS);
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

// ------------------------------------------------------------ stage scaling

// The board is drawn once at a fixed logical size and scaled to fit, so no
// position in this file ever has to account for the window.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // hitArea is interpreted in the stage's own (now scaled) space, so the whole
  // window has to be expressed there — otherwise Tile's stage-level
  // pointermove stops firing as soon as a drag leaves the board.
  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );
}

fitStage();
app.renderer.on('resize', fitStage);
