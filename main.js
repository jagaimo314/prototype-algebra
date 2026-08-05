import { Application, Container, Graphics, Rectangle } from 'pixi.js';
import { setTextResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { tween } from './utils/animate.js';
import { theme } from './theme.js';
import { BOARD } from './layout.js';

// The front door, and for now nothing else: an empty table with one way in.
//
// This page used to be the game — a single machine station playing the levels in
// `puzzles.js`, with a `Panel` of slots beside it and a verdict washed over the
// output row. All of that is gone. `booth.html` supersedes it on every axis, so
// keeping a second, older board around meant two answers to every question about
// how the game works, and the older one was the one behind `index.html`.
//
// What replaces it is a **start screen**, and this is the placeholder for it: the
// board's own stock and ink, one control, no words. The button is built here at
// module scope rather than in `components/` because a start screen is not a
// component yet — it is one shape and a destination, and the moment it becomes a
// screen (a title, a chapter list, whatever gets stood up next) it earns a class
// of its own.

const START = {
  width: 200,
  height: 88,
  radius: 14,
  outline: 2.4,
  glyph: 30, // height of the play triangle; its width follows from it
  hoverScale: 1.04,
  hoverMs: 140,
};

const app = new Application();

// Same renderer settings as every other page: match the backing store to the
// display rather than letting the browser upscale it, and antialias the line art.
await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

// Authored about its own centre, so the hover grows it from the middle and the
// board only has to say where the middle is.
function createStartButton() {
  const button = new Container();

  const plate = new Graphics()
    .roundRect(-START.width / 2, -START.height / 2, START.width, START.height, START.radius)
    .fill(theme.stock)
    .stroke({ width: START.outline, color: theme.line, join: 'round' });
  button.addChild(plate);

  // A triangle rather than a caption: the board carries no words, and the screen
  // that opens it should not be the one place that does. Nudged left of its own
  // centre by a third of its reach, so the *body* of it reads as centred rather
  // than its bounding box.
  const half = START.glyph / 2;
  const reach = START.glyph * 0.86;
  const glyph = new Graphics()
    .moveTo(-reach / 3, -half)
    .lineTo(reach * (2 / 3), 0)
    .lineTo(-reach / 3, half)
    .closePath()
    .fill(theme.line);
  button.addChild(glyph);

  button.eventMode = 'static';
  button.cursor = 'pointer';

  button.on('pointerover', () => tween(button.scale, { x: START.hoverScale, y: START.hoverScale }, START.hoverMs));
  button.on('pointerout', () => tween(button.scale, { x: 1, y: 1 }, START.hoverMs));
  button.on('pointertap', () => {
    window.location.href = 'booth.html';
  });

  return button;
}

const start = createStartButton();
start.position.set(BOARD.width / 2, BOARD.height / 2);
app.stage.addChild(start);

// ------------------------------------------------------------ stage scaling

// The same fixed-board scaling every other page uses: drawn once at 1280 x 800
// and scaled to fit, letterboxed against the backdrop, never reflowed.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // hitArea is interpreted in the stage's own (now scaled) space, so the whole
  // window has to be expressed there.
  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );

  // Nothing on this page is text yet, but this walk is what every other page
  // does at this point and a title will land here soon enough.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);
