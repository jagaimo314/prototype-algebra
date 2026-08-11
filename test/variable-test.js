import { Application } from 'pixi.js';
import { VariableLegend } from '../components/schematics/VariableLegend.js';
import { VariableTile } from '../components/units/VariableTile.js';
import { convertVariable, CONVERT_MODE } from '../utils/convertVariable.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A bench for the unknown itself: bare paper, two variables standing on it, and
// one legend in the corner saying what a variable is worth.
//
// The board never shows the unknown on its own — it is always in a consist, in
// a request, or halfway through a machine — so there has been nowhere to look at
// the carrier as a drawing, or to work out what an unknown *opening* means. That
// is what this page is for; it started with one tile and nothing else, the way
// animation-test started with one rig.
//
// **Everything it does now lives in `VariableLegend` and `convertVariable`**, so
// what is left here is an app, two tiles, a legend and a Play button. Two
// carriers rather than one is the case that matters: the legend is spent on the
// first and the second converts off the claim already made, which is the shape
// the game needs and the shape a single tile could never show.
//
// The two carriers now also open **different ways** — the left bursts, the right
// extracts — so the page is the bench for choosing between them as well. Same
// legend, same claim, same crate: one line apart, the only difference is the
// motion, which is the only way to tell which one says the right thing.
//
// Nothing scales the stage here. A carrier is 32px on the real board and it is
// 32px here, so anything that reads at this size reads in the game.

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

// --------------------------------------------------------------- the unknowns

// Either side of the middle, one span apart, on a common line. They are not a
// row of samples: the left one is converted against the legend and the right one
// against nothing but the fact that it already happened.
const SPAN = 400;
const LEGEND_MARGIN = 40;
const BETWEEN_MS = 900;

// One of each, in the order they are converted. The burst goes *up* and the
// extract goes *right*, so the two rows never land on each other and the span
// only has to clear the extracted row's reach to the right of the second crate.
const MODES = [CONVERT_MODE.BURST, CONVERT_MODE.EXTRACT];

const variables = [new VariableTile(app.stage), new VariableTile(app.stage)];
for (const variable of variables) app.stage.addChild(variable);

// Measured against the window because there is no fixed board on this page to
// hang anything on.
function placeVariables() {
  const midX = Math.round(app.screen.width / 2);
  const y = Math.round((app.screen.height - VariableTile.SIZE) / 2);

  variables[0].position.set(midX - SPAN / 2 - VariableTile.SIZE / 2, y);
  variables[1].position.set(midX + SPAN / 2 - VariableTile.SIZE / 2, y);
}

placeVariables();
app.renderer.on('resize', placeVariables);

// ------------------------------------------------------------------ the legend

let legend = new VariableLegend(app.stage);
app.stage.addChild(legend);

// Bottom-left, one margin in from each edge.
function placeLegend() {
  legend.position.set(LEGEND_MARGIN, app.screen.height - LEGEND_MARGIN - legend.legendHeight);
}

placeLegend();
app.renderer.on('resize', placeLegend);

// ---------------------------------------------------------------- the sequence

let producedUnits = [];
let running = false;

// Replay from a clean board: the legend is cheap to rebuild, so it is thrown
// away and made again rather than unwound step by step — the same reason
// animation-test destroys a whole rig to reset it.
function reset() {
  for (const unit of producedUnits) unit.destroy();
  producedUnits = [];

  legend.destroy({ children: true });
  legend = new VariableLegend(app.stage);
  app.stage.addChild(legend);
  placeLegend();

  for (const variable of variables) {
    variable.scale.set(1);
    variable.alpha = 1;
  }
  placeVariables();
}

async function play() {
  if (running) return;
  running = true;

  reset();

  // The first conversion spends the legend. The second is handed the same
  // legend and skips its half on its own, because `hasCompacted` is already
  // true — the caller does not have to know which conversion it is running.
  // The mode is the only thing that differs between the two.
  for (const [i, variable] of variables.entries()) {
    producedUnits.push(...(await convertVariable(variable, legend, { mode: MODES[i] })));
    await wait(BETWEEN_MS);
  }

  running = false;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ----------------------------------------------------------------- controls
//
// HTML rather than something drawn: the board carries no words, but a harness is
// not the board — same reason animation-test puts its Reset buttons outside
// the canvas.

const modeButton = document.getElementById('toggle-display');

function showMode() {
  modeButton.textContent = `Display mode: ${variables[0].displayMode}`;
}

modeButton.addEventListener('click', () => {
  const next = variables[0].displayMode === VariableTile.DISPLAY.VISUAL
    ? VariableTile.DISPLAY.SYMBOLIC
    : VariableTile.DISPLAY.VISUAL;

  // Both, always. Two carriers stating themselves differently would be two
  // different claims, and the page is about one.
  for (const variable of variables) variable.displayMode = next;
  showMode();
});

showMode();

document.getElementById('play').addEventListener('click', play);

globalThis.__PROBE__ = {
  app,
  variables,
  get legend() { return legend; },
  get producedUnits() { return producedUnits; },
  MODES,
  play,
  reset,
};
