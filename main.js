import { Application, Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { setTextResolution, textResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { loadArtwork, withArtwork } from './utils/artwork.js';
import { tween } from './utils/animate.js';
import { theme } from './theme.js';
import { BOARD } from './layout.js';

// The front door: a splash image and one way in.
//
// This page used to be the game — a single machine station playing the levels in
// `puzzles.js`, with a `Panel` of slots beside it and a verdict washed over the
// output row. All of that is gone. `booth.html` supersedes it on every axis, so
// keeping a second, older board around meant two answers to every question about
// how the game works, and the older one was the one behind `index.html`.
//
// What replaces it is a **start screen**: `SplashScreen.png` (the title, the
// tagline and a look at the belt, all painted rather than drawn — the same split
// `components/booth/` makes, and for the same reason: this page is a poster, not
// a drawing) with a `START` button standing in the space the art leaves open
// between its tagline and its illustration. The board's line-art "almost no
// words" rule is the sheet's rule, not this page's — a splash screen is
// conventionally read at a glance and the art already carries a title, so the
// button says what it does.

const SPLASH_TEXTURE = '/assets/SplashScreen.png';

const START = {
  width: 200,
  height: 72,
  radius: 12,
  outline: 2.4,
  fontSize: 24,
  letterSpacing: 3,
  // Sits in the gap the artwork leaves between its tagline and the machine
  // illustration below it — see SplashScreen.png. Centred on the board's own
  // centre horizontally; the vertical offset is the only number here that is
  // about the *image* rather than the board.
  y: 480,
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

// Awaited before the stage is built, the same reason booth.js awaits the room's
// artwork: without it the button would appear on a blank page first and the
// splash a frame or two late.
await loadArtwork(SPLASH_TEXTURE);

// ------------------------------------------------------------------- splash

// Fills the board the way `Background` fills the booth's window: cover, not
// contain, anchored so nothing the layout depends on can end up off-centre.
// The source is close enough to the board's own 8:5 ratio (1586x992 against
// 1280x800) that cover crops almost nothing either way.
function createSplash() {
  const layer = new Container();

  withArtwork(layer, SPLASH_TEXTURE, function (texture) {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.position.set(BOARD.width / 2, BOARD.height / 2);
    sprite.scale.set(Math.max(BOARD.width / texture.width, BOARD.height / texture.height));
    this.addChild(sprite);
  });

  return layer;
}

// Authored about its own centre, so the hover grows it from the middle and the
// board only has to say where the middle is.
function createStartButton() {
  const button = new Container();

  const plate = new Graphics()
    .roundRect(-START.width / 2, -START.height / 2, START.width, START.height, START.radius)
    .fill(theme.stock)
    .stroke({ width: START.outline, color: theme.line, join: 'round' });
  button.addChild(plate);

  const label = new Text({
    text: 'START',
    resolution: textResolution(),
    style: {
      fontFamily: 'Arial',
      fontWeight: 'bold',
      fontSize: START.fontSize,
      letterSpacing: START.letterSpacing,
      fill: theme.line,
    },
  });
  label.anchor.set(0.5);
  // The letter-spacing pushes the glyphs right of centre; nudge back so the
  // *word* reads centred rather than its bounding box.
  label.position.set(-START.letterSpacing / 2, 0);
  button.addChild(label);

  button.eventMode = 'static';
  button.cursor = 'pointer';

  button.on('pointerover', () => tween(button.scale, { x: START.hoverScale, y: START.hoverScale }, START.hoverMs));
  button.on('pointerout', () => tween(button.scale, { x: 1, y: 1 }, START.hoverMs));
  button.on('pointertap', () => {
    window.location.href = 'booth.html';
  });

  return button;
}

app.stage.addChild(createSplash());

const start = createStartButton();
start.position.set(BOARD.width / 2, START.y);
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

  // The START label bakes to a texture at the renderer's resolution and never
  // sees the stage's scale on its own — see utils/CLAUDE.md's resolution note.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);
