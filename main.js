import { Application, Rectangle } from 'pixi.js';
import { Sheet } from './components/Sheet.js';
import { DraftingTable } from './components/DraftingTable.js';
import { Dropzone } from './components/Dropzone.js';
import { MachineCard } from './components/MachineCard.js';
import { ValueTile } from './components/ValueTile.js';
import { VariableTile } from './components/VariableTile.js';
import { MachineTile } from './components/MachineTile.js';
import { MachineFunction } from './components/MachineFunction.js';
import { Legend } from './components/Legend.js';
import { checkMachineAdjacency } from './utils/machineAdjacency.js';
import { tween } from './utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { theme } from './theme.js';
import { PUZZLES } from './puzzles.js';
import { parsePuzzle, isCorrect } from './utils/puzzle.js';
import {
  BOARD,
  GRID_UNIT_SIZE,
  GRID_MAJOR_EVERY,
  SHEET,
  DROPZONE_CELL,
  CARD,
} from './layout.js';

const RETURN_DURATION_MS = 260;

// How long the finished row stands in its verdict colour before the board
// moves on. The colour is the whole message, so it has to outlast a blink.
const VERDICT_HOLD_MS = 1400;

const app = new Application();

// Same renderer settings as the other pages: match the backing store to the
// display rather than letting the browser upscale it, and antialias the line
// art. See game.js.
await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

// ------------------------------------------------------- the standing board
//
// Table, sheet and station are the drawing itself and outlive every level.
// Everything a level brings with it — its input, its two machines — is built
// and torn down by startLevel/clearLevel below.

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

const dropzone = new Dropzone({ size: MachineTile.SIZE });
const gridOrigin = sheet.getGridOrigin();
dropzone.position.set(
  gridOrigin.x + DROPZONE_CELL.col * GRID_UNIT_SIZE,
  gridOrigin.y + DROPZONE_CELL.row * GRID_UNIT_SIZE,
);
sheet.addChild(dropzone);

const dropOrigin = dropzone.getOriginIn(app.stage);

// ------------------------------------------------------------------ levels

let levelIndex = 0;

// Everything the current level owns, so clearLevel can take it all back off
// the board without hunting through the stage.
let level = null;

startLevel();

function startLevel() {
  const spec = parsePuzzle(PUZZLES[levelIndex]);

  level = {
    spec,
    machineTiles: [],
    homePositions: new Map(),
    started: false,
    output: null,
  };

  addInput(spec);
  addMachineCards(spec);
}

// The value going in. An unknown enters as the symbol itself; anything else
// enters as a ValueTile carrying its number, so the row that comes out the far
// side reads as an arithmetic result rather than a count of anonymous units.
//
// It sits flush against the station's left edge, centred on the port line a
// machine's inlet will occupy — which is exactly the contact
// checkMachineAdjacency tests for, so the moment a machine lands the pair is
// already adjacent. It isn't draggable: the only thing the player places is a
// machine.
function addInput(spec) {
  const inputTile = spec.isUnknown
    ? new VariableTile(app.stage)
    : new ValueTile(app.stage, { value: spec.x });

  inputTile.eventMode = 'none';
  inputTile.x = dropOrigin.x - inputTile.unitSize;
  inputTile.y = dropOrigin.y + Math.round((MachineTile.SIZE - inputTile.unitSize) / 2);
  app.stage.addChild(inputTile);

  level.inputTile = inputTile;
}

// Both machines are offered on every level, loaded with the level's own
// number — so the choice is never "which number?" but only "which operator?",
// and a level can't be solved by taking the only card on the table.
function addMachineCards(spec) {
  const machines = [
    { operator: '+', number: spec.number },
    { operator: '×', number: spec.number },
  ];

  const rowWidth = machines.length * CARD.width + (machines.length - 1) * CARD.gap;
  let cardX = SHEET.x + Math.round((SHEET.width - rowWidth) / 2);

  for (const machine of machines) {
    const machineTile = new MachineTile(app.stage);

    // The card hangs off the tile rather than sitting under it on the stage, so
    // dragging a machine picks the whole card up with it.
    const card = new MachineCard({ width: CARD.width, height: CARD.height });
    machineTile.attachCard(card);

    const inset = card.inset(machineTile.unitSize);
    const home = { x: cardX + inset.x, y: CARD.y + inset.y };
    machineTile.position.set(home.x, home.y);
    machineTile.on('tiledragend', handleMachineDrop);
    app.stage.addChild(machineTile);
    machineTile.addMachineFunction(new MachineFunction(machine));

    level.machineTiles.push(machineTile);
    level.homePositions.set(machineTile, home);
    cardX += CARD.width + CARD.gap;
  }
}

function handleMachineDrop(machineTile) {
  if (level.started || !dropzone.accepts(machineTile)) {
    returnToCard(machineTile);
    return;
  }

  level.started = true;

  // Snap to the station exactly rather than wherever inside the forgiveness
  // margin it landed, so adjacency with the input is exact.
  const origin = dropzone.getOriginIn(app.stage);
  machineTile.position.set(origin.x, origin.y);

  // Committed — the answer is the machine the player chose, and dragging
  // either card mid-animation would strand the sequence.
  for (const tile of level.machineTiles) tile.eventMode = 'none';

  // On the sheet it's a machine, not a card, so the backing goes away.
  machineTile.shedCard();

  checkMachineAdjacency(level.inputTile, new Set([machineTile])).then((producedTiles) => {
    level.output = producedTiles;
    finishLevel(machineTile.machineFunction.operator, producedTiles);
  });
}

function returnToCard(machineTile) {
  const home = level.homePositions.get(machineTile);
  tween(machineTile, { x: home.x, y: home.y }, RETURN_DURATION_MS);
}

// The board says nothing, so the finished row says it: washed green it moves
// on, washed red the level is dealt again from the start.
function finishLevel(chosenOperator, producedTiles) {
  const correct = producedTiles ? isCorrect(level.spec, producedTiles, chosenOperator) : false;
  const verdict = correct ? theme.correct : theme.incorrect;

  for (const tile of producedTiles ?? []) tile.setColor(verdict);

  setTimeout(() => {
    if (correct) levelIndex = (levelIndex + 1) % PUZZLES.length;
    clearLevel();
    startLevel();
  }, VERDICT_HOLD_MS);
}

// Takes the level's own objects back off the board. The pieces overlap: an
// AdditionWindow returns the original input as part of its row, and a
// MultiplicationWindow destroys it along with itself as the stamping template
// — so everything goes through `discard`, which is happy to be told twice.
function clearLevel() {
  for (const tile of level.output ?? []) discard(tile);
  discard(level.inputTile);
  for (const machineTile of level.machineTiles) discard(machineTile);
  level = null;
}

function discard(displayObject) {
  if (!displayObject || displayObject.destroyed) return;
  displayObject.removeFromParent();
  displayObject.destroy({ children: true });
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

  // Labels bake to a texture at the renderer's resolution and never see this
  // scale, so they are the one thing that has to be told about it by hand.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = { app, get level() { return level; }, get levelIndex() { return levelIndex; } };
