import { Application, Rectangle } from 'pixi.js';
import { SchematicScene } from './scenes/SchematicScene.js';
import { setTextResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { theme } from './theme.js';
import { BOARD } from './layout.js';

// The conveyor board on its own, with nobody asking for anything.
//
// Everything this page draws now lives in SchematicScene, because booth.html
// mounts the same board as the drawing a customer's docket opens. This file is
// what is left over: an app, the scene, and the fixed-board scaling. It stays
// as its own page because iterating on the belt is much cheaper without a room
// around it — the same reason sandbox.html and animation-test.html exist.

const app = new Application();

// The board is thin vector line art and nothing else, which is the worst case
// for a renderer left at Pixi's defaults (resolution 1, no antialiasing).
// `resolution` + `autoDensity` match the backing store to the display instead of
// letting the browser upscale it; `antialias` is MSAA, which is what the 45°
// hatching and the barrel curves need.
await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

// No pin: there is nowhere to go back to from here. The scale is on, which costs
// the run two cells — three stations instead of four — and is the price of the
// sheet's right-hand column, the same price the ledger charges.
const schematic = new SchematicScene(app.stage, { closable: false, tally: true });
app.stage.addChild(schematic);

// ------------------------------------------------------------ stage scaling

// Same fixed-board scaling as main.js: drawn once at 1280 x 800 and scaled to
// fit, so nothing in the scene has to account for the window.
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
  get sheet() { return schematic.sheet; },
  get segments() { return schematic.segments; },
  get stations() { return schematic.stations; },
  get consist() { return schematic.consist; },
  get lever() { return schematic.lever; },
  get ledger() { return schematic.ledger; },
  get tally() { return schematic.tally; },
  runDrive: () => schematic.runDrive(),
  get contents() { return schematic.contents; },
};
