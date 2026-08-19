import { Application, Rectangle } from 'pixi.js';
import { SchematicScene } from '../scenes/SchematicScene.js';
import { VariableTile } from '../components/units/VariableTile.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD } from '../layout.js';

// **The board cut down to one expression.** An unknown standing in the first
// cell, two open stations, and a `+2` and a `×2` on the table to put in them.
//
// This is the smallest board that can ask the question the whole game is about:
// `x + 2 × 2` and `x × 2 + 2` are built from the same two machines and are not
// the same value, so the only thing the player chooses is the order — and the
// run says which one they chose by what comes off the end. game.html can play
// that too, but it offers four stations and four machines, and a board with
// slack in it is the wrong place to look at one idea.
//
// It is the same `SchematicScene` both live pages mount. Nothing here is a
// special case: the run is short because it was *asked* for a short run, and
// the tray is two cards because the request lists two.

// A run alternates belt and station, so k operations costs 2k+1 cells: five is
// the consist's cell, two stations, and an exit.
const CELLS = 5;

const REQUEST = {
  label: 'x',
  // The unknown stated as a mark rather than as type: a crossed crate, no `x` on
  // it. A player who cannot yet read `x` can still see that this one is not a
  // number — which is the whole reason the mode exists, and this run is the first
  // place it stands on the board rather than on a bench.
  displayMode: VariableTile.DISPLAY.VISUAL,
  in: { crates: 1, units: 0 },
  // No target. Nobody is asking for anything here — this is the belt on its own,
  // the same as game.html — so the top margin states nothing rather than
  // carrying an arrow pointing at a number the page never decided on.
  out: null,
  tray: [
    { operator: '+', number: 2 },
    { operator: '×', number: 2 },
  ],
};

const app = new Application();

// Same renderer settings as every other page: match the backing store to the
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

// **No tally.** The wall stands at a fixed place on the sheet, out past where a
// full-length run ends; against a five-cell run it would be a couple of hundred
// pixels adrift with an equals sign stretched across the gap to reach it. A
// short run and the far side of the equation do not currently belong on the same
// sheet — see the rough edges.
//
// **`machinations` is on here and nowhere else.** The live pages leave it off —
// a bubble over every machine on a four-station run is a lot of interruption for
// a board whose argument is that the run is legible — but showing the work is
// exactly what this page is for. Both of this page's operators now play their own
// machinery: a `+` plays `AdditionWindow`, and a `×` plays `MultiplicationWindow`,
// whose press clones the row one kind at a time. That matters here more than
// anywhere, since the whole question this page asks is which of the two ran first.
const schematic = new SchematicScene(app.stage, {
  request: REQUEST,
  cells: CELLS,
  machinations: true,
});
app.stage.addChild(schematic);

// A placed machine is committed — `eventMode` goes to `'none'` and it cannot be
// pulled back out — so trying the other order means starting the chain over.
// That is exactly what `load` is for, and it is why this harness has a button
// where game.html has none.
document.getElementById('reset').addEventListener('click', () => schematic.load(REQUEST));

// ------------------------------------------------------------ stage scaling

// The same fixed-board scaling every page uses: drawn once at 1280 x 800 and
// scaled to fit, so nothing in the scene has to account for the window.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // hitArea is interpreted in the stage's own (now scaled) space, so the whole
  // window has to be expressed there — otherwise Tile's stage-level pointermove
  // stops firing as soon as a drag leaves the board.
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

globalThis.__PROBE__ = {
  app,
  schematic,
  request: REQUEST,
  get segments() { return schematic.segments; },
  get stations() { return schematic.stations; },
  get consist() { return schematic.consist; },
  get lever() { return schematic.lever; },
  get contents() { return schematic.contents; },
  runDrive: () => schematic.runDrive(),
  reset: () => schematic.load(REQUEST),
};
