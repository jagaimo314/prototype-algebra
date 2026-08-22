import { Application, Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { setTextResolution, textResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { loadArtwork, withArtwork } from './utils/artwork.js';
import { tween } from './utils/animate.js';
import { theme } from './theme.js';
import { BOARD } from './layout.js';
import { REQUEST_SETS } from './requests.js';

// The front door: a splash image, a START button, and — behind it — a choice of
// four ways in.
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
//
// **The artwork is out of date and is left that way on purpose.** It shows a cream
// drawing sheet in a wooden frame, which is a picture of a board that has been
// retired: there is no drafting table any more and the paper is no longer a cream.
// Everything else on this page is palette-driven and moved on its own — the START
// plate and the popup are `theme.stock` on `theme.line`, the backdrop is
// `theme.backdrop` — so the image is the only thing still holding the old colours.
// Correcting it in code was tried and pulled; see `createSplash`.
//
// **START normally opens a popup rather than navigating** — a small paper-stock
// panel over a darkened scrim, holding one button per `requests.js` request set.
// `main.js` reads the same `REQUEST_SETS` array `booth.js` resolves a `?set=`
// against, so a set added there is a button in the popup for free. Tapping one
// navigates to `booth.html?set=<key>`; tapping the scrim outside the panel backs
// out instead.
//
// **TEMPORARY: it is skipping the popup and going straight to one set.** See
// `DIRECT_SET` below — that constant is the whole of it, and setting it to `null`
// is the entire way back. The popup is deliberately still *built* and merely not
// mounted, so it cannot rot while it is out of the way: the code path that lays
// out the grid still runs on every load, and a change to `REQUEST_SETS` that
// broke it would break this page rather than lying in wait for the day the popup
// comes back.

// Not a plain absolute path: `Assets.load` reads this string at runtime, which
// Vite's `base` rewriting never touches (it only rewrites paths it can see
// statically — a <script src>, an import()). `import.meta.env.BASE_URL` is
// the one thing Vite does set to match `base` at build time, and it always
// ends in a slash, so this concatenates correctly under any base.
const SPLASH_TEXTURE = `${import.meta.env.BASE_URL}assets/SplashScreen.png`;

// **TEMPORARY.** The set START goes straight to, skipping the popup. Set this to
// `null` to put the choice back — that is the only edit the restore needs.
//
// It is **looked up in `REQUEST_SETS` rather than written as a bare string**, so a
// key that no longer exists cannot quietly become a bad URL: the lookup comes back
// undefined, and the page falls back to the popup, which is the one behaviour that
// is always correct.
const DIRECT_SET = REQUEST_SETS.find((set) => set.key === 'demo');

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

// The set buttons inside the popup panel.
const MENU = {
  buttonWidth: 260,
  buttonHeight: 56,
  radius: 12,
  outline: 2.4,
  fontSize: 17,
  letterSpacing: 1.5,
  gapX: 24,
  gapY: 18,
  columns: 2,
  hoverScale: 1.04,
  hoverMs: 140,
};

// The popup itself: a scrim over the whole board and a rounded panel of the
// same stock the sheet is drawn on, sized to the button grid it holds.
const POPUP = {
  padding: 36,
  radius: 16,
  outline: 2.4,
  scrimAlpha: 0.55,
  openScale: 0.92,
  fadeMs: 200,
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
//
// **The image is shown untouched, and one thing was tried and pulled.** A
// `ColorMatrixFilter` graded the warm cast out of it — desaturate almost to grey,
// then a per-channel multiply to put a cool lean back — and on paper it landed
// where it was aimed: the cream within a point of the new `sheet`, the wooden
// border a neutral dark, the black line art still exactly `theme.line`. It looked
// **muddy**. Taking the colour out of a painting is not the same as changing what
// colour it is; what it actually did was flatten every value in the poster towards
// the middle and leave nothing with any life in it.
//
// It is the same lesson the desk's gradient taught (see `components/booth/`): a
// correction laid over a drawing reads as a correction. **The art is left alone
// until it can be repainted** — see the rough edges in `../CLAUDE.md`.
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

  // One branch, and it is the whole of the temporary change: with a `DIRECT_SET`
  // this is a link and without one it is a menu.
  button.on('pointertap', () => (DIRECT_SET ? openSet(DIRECT_SET) : openPopup()));

  return button;
}

// The one place this page navigates. Both the START button and a popup button end
// here, so the URL is written once and `?set=` cannot come out differently
// depending on which control the player used.
function openSet(set) {
  window.location.href = `booth.html?set=${set.key}`;
}

// ------------------------------------------------------------------- popup

// One button per set. `set` is the `REQUEST_SETS` entry it opens — its `key`
// becomes `booth.html`'s `?set=` and its `label` is the word on the plate.
// Local origin is the button's own centre, so the grid below only has to place
// centres.
function createMenuButton(set) {
  const { buttonWidth: width, buttonHeight: height, radius, outline, fontSize, letterSpacing } = MENU;

  const button = new Container();

  const plate = new Graphics()
    .roundRect(-width / 2, -height / 2, width, height, radius)
    .fill(theme.stock)
    .stroke({ width: outline, color: theme.line, join: 'round' });
  button.addChild(plate);

  const label = new Text({
    text: set.label,
    resolution: textResolution(),
    style: {
      fontFamily: 'Arial',
      fontWeight: 'bold',
      fontSize,
      letterSpacing,
      fill: theme.line,
    },
  });
  label.anchor.set(0.5);
  label.position.set(-letterSpacing / 2, 0);
  button.addChild(label);

  button.eventMode = 'static';
  button.cursor = 'pointer';

  button.on('pointerover', () => tween(button.scale, { x: MENU.hoverScale, y: MENU.hoverScale }, MENU.hoverMs));
  button.on('pointerout', () => tween(button.scale, { x: 1, y: 1 }, MENU.hoverMs));
  button.on('pointertap', () => openSet(set));

  return button;
}

// The scrim that darkens the board behind the popup — the same device
// booth.js's own transition uses to say "everything below this is not what
// you're looking at right now". It is interactive on its own (rather than
// left to the stage) so a tap anywhere outside the panel backs out; the panel
// and its buttons are siblings, never children of the scrim, so a tap on them
// is never seen here at all.
function createScrim() {
  const scrim = new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(0x000000);
  scrim.alpha = 0;
  scrim.eventMode = 'static';
  scrim.cursor = 'default';
  scrim.on('pointertap', () => closePopup());
  return scrim;
}

// The panel: paper stock sized to the button grid plus a margin, with the
// grid laid out about its own centre. Row-major order, so REQUEST_SETS' own
// order (arithmetic, expressions, equations, demo) reads left-to-right,
// top-to-bottom.
function createPopupPanel() {
  const { buttonWidth, buttonHeight, gapX, gapY, columns } = MENU;
  const rows = Math.ceil(REQUEST_SETS.length / columns);

  const gridWidth = columns * buttonWidth + (columns - 1) * gapX;
  const gridHeight = rows * buttonHeight + (rows - 1) * gapY;
  const panelWidth = gridWidth + POPUP.padding * 2;
  const panelHeight = gridHeight + POPUP.padding * 2;

  const panel = new Container();

  const plate = new Graphics()
    .roundRect(-panelWidth / 2, -panelHeight / 2, panelWidth, panelHeight, POPUP.radius)
    .fill(theme.stock)
    .stroke({ width: POPUP.outline, color: theme.line, join: 'round' });
  panel.addChild(plate);

  const colStep = buttonWidth + gapX;
  const rowStep = buttonHeight + gapY;
  const originX = -((columns - 1) * colStep) / 2;
  const originY = -((rows - 1) * rowStep) / 2;

  REQUEST_SETS.forEach((set, i) => {
    const button = createMenuButton(set);
    button.position.set(originX + (i % columns) * colStep, originY + Math.floor(i / columns) * rowStep);
    panel.addChild(button);
  });

  return panel;
}

const popupLayer = new Container();
popupLayer.visible = false;

const scrim = createScrim();
const panel = createPopupPanel();
panel.position.set(BOARD.width / 2, BOARD.height / 2);
popupLayer.addChild(scrim, panel);

let popupOpen = false;

// Grown from `POPUP.openScale` rather than faded up from nothing, the same
// "closer, not different" idiom booth.js's own lift uses for the docket — a
// popup arriving at its own size reads as *appearing*, arriving from just
// under it reads as *settling*.
async function openPopup() {
  if (popupOpen) return;
  popupOpen = true;

  popupLayer.visible = true;
  scrim.alpha = 0;
  panel.alpha = 0;
  panel.scale.set(POPUP.openScale);

  await Promise.all([
    tween(scrim, { alpha: POPUP.scrimAlpha }, POPUP.fadeMs),
    tween(panel, { alpha: 1 }, POPUP.fadeMs),
    tween(panel.scale, { x: 1, y: 1 }, POPUP.fadeMs),
  ]);
}

async function closePopup() {
  if (!popupOpen) return;
  popupOpen = false;

  await Promise.all([
    tween(scrim, { alpha: 0 }, POPUP.fadeMs),
    tween(panel, { alpha: 0 }, POPUP.fadeMs),
    tween(panel.scale, { x: POPUP.openScale, y: POPUP.openScale }, POPUP.fadeMs),
  ]);

  // A second open has to start from hidden, not from a frame of a fade still
  // settling — popupOpen already guards against that, this just keeps the
  // container out of the render and hit-test trees while it's unused.
  popupLayer.visible = false;
}

app.stage.addChild(createSplash());

const start = createStartButton();
start.position.set(BOARD.width / 2, START.y);
app.stage.addChild(start);

// **TEMPORARY: not mounted while `DIRECT_SET` is set.** Built either way, on
// purpose — see the note at the top of this file. Nothing reaches `openPopup`
// while START is a link, so an unmounted layer is unreachable rather than merely
// invisible.
if (!DIRECT_SET) app.stage.addChild(popupLayer);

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

  // Every label bakes to a texture at the renderer's resolution and never sees
  // the stage's scale on its own — see utils/CLAUDE.md's resolution note.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);
