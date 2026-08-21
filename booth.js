import { Application, Container, Graphics, Rectangle } from 'pixi.js';
import { CounterScene } from './scenes/CounterScene.js';
import { SchematicScene } from './scenes/SchematicScene.js';
import { Background } from './components/booth/Background.js';
import { Customer } from './components/booth/Customer.js';
import { Docket } from './components/booth/Docket.js';
import { isSatisfied } from './utils/request.js';
import { loadRequests } from './requests.js';
import { tween } from './utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from './utils/resolution.js';
import { BOARD } from './layout.js';

// The game. A customer at a service window asks for something; the drawing on
// the desk is where you work out how to give it to them.
//
// Two scenes on one fixed board, and one object joining them: tap the docket and
// the drawing comes up to the eye, pull the pin and it goes back down, drag it
// to the customer and you have answered.
//
// This file owns three things and no more: the stage, the transition between the
// two scenes, and the grading. Neither scene knows the other exists — the room
// does not know arithmetic, and the drawing does not know who asked.

const app = new Application();

// Same renderer settings as the other pages: match the backing store to the
// display rather than letting the browser upscale it, and antialias the line
// art. See game.js.
await app.init({
  background: '#14171b',
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

// ------------------------------------------------------------------ scenes

// The room is the one part of this board drawn from artwork rather than from
// theme.js. Each class loads its own texture if nobody has, but the figure would
// then walk in a frame or two late and the window would show its backstop first;
// awaited here, the room is whole on the first paint.
//
// **Two, not three.** The monitor used to be preloaded here and needed it more
// than the others — it read the screen's place inside its own casing off the
// texture's dimensions, so until that landed it had nowhere to put the request.
// The request is a note the customer hands over now, drawn from `theme.js` like
// everything else on paper, and the desk loads nothing.
await Promise.all([Background.preload(), Customer.preload()]);

const counter = new CounterScene(app.stage);
app.stage.addChild(counter);

// Dropped over the room while the drawing is up, so the transition darkens
// rather than cross-fades. Dimming the scene's own alpha instead would make
// every overlapping shape in it translucent against its neighbours.
const scrim = new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(0x000000);
scrim.alpha = 0;
scrim.eventMode = 'none';
app.stage.addChild(scrim);

// The transform that lifts the drawing lives here rather than on the scene, so
// nothing inside the schematic ever sees a scaled coordinate and layout.js stays
// absolute. The scene is authored at 1280 x 800 either way; only this container
// knows it is currently the size of a docket.
const focusLayer = new Container();
focusLayer.pivot.set(BOARD.width / 2, BOARD.height / 2);
focusLayer.visible = false;
app.stage.addChild(focusLayer);

// Which lesson to open on. `main.js` sends a player here with `?set=` naming
// one of `REQUEST_SETS`; opening the page directly (no query at all) is what
// `loadRequests` treats as `demo`, which is what this page has always opened
// on.
const REQUESTS = await loadRequests(new URLSearchParams(window.location.search).get('set'));

let request = REQUESTS[0];
let index = 0;

// **How many cells are open is the request's to say, not the board's.** A lesson about
// which machine wants one station; one about order wants two. Surplus cells stay as plain
// conveyor rather than coming off the end.
//
// **The tally is on, and it costs the fourth station.** The wall stands in the sheet's
// right-hand column, which takes the run from nine cells to seven — four stations to
// three — so the scale and a four-machine chain cannot both fit on this board. `cells` is
// fixed when the scene is built and `TALLY.x` is a fixed place on the sheet, so this is a
// decision for the whole page rather than per request: making it a request's to say means
// `load` would have to rebuild the run, the segments, the stations and the dropzones.
//
// **It is on because two of the requests are about resolving an unknown**, and resolving
// is a thing the board *does* rather than a thing it grades — the crate opens at the bore
// into exactly the number of boxes its legend claims, and the answer is counted onto the
// scale instead of taken on trust. Nothing in `requests.js` asks for more than two
// stations, so the third is spare and the trade is free. Grading is unaffected either way:
// it reads `SchematicScene.contents` and never the scale.
const schematic = new SchematicScene(app.stage, { request, closable: true, tally: true });
focusLayer.addChild(schematic);

// ------------------------------------------------------------- the transition
//
// Picking a drawing up, not switching a view. The docket is a miniature of the
// sheet, so growing it from where it lies into the whole board is the same
// object getting closer — which is the entire reason the room is drawn in a
// different register from the drawing.

const FOCUS_MS = 380;
const SCRIM_ALPHA = 0.62;

// Where the drawing starts from, as a fraction of the board: the docket is that
// much of the board's width, so it grows from its own size rather than from an
// arbitrary one.
//
// **And from its own *shape*, which is what the assertion below is for.** This scale is
// applied to both axes, so the board arrives at `Docket.WIDTH` by `BOARD.height` times the
// same fraction — and unless the docket is that tall, the drawing flying out of it is a
// different rectangle from the one it left. While the docket was square it was: 128 x 80
// coming out of 128 x 128. The docket carries `ASPECT` rather than importing `BOARD`
// (no component reads `layout.js`), so this is the one place that knows both and can say
// so.
const DOCKET_SCALE = Docket.WIDTH / BOARD.width;

if (Math.abs(Docket.ASPECT - BOARD.width / BOARD.height) > 1e-9) {
  throw new Error(
    `Docket.ASPECT (${Docket.ASPECT}) must be BOARD.width / BOARD.height ` +
      `(${BOARD.width / BOARD.height}), or the lift grows the drawing into a different shape`,
  );
}

let focused = false;
let transitioning = false;
let busy = false;

// Only one scene takes input at a time, and neither does mid-transition. Both
// flags are set: `eventMode` prunes the branch and `interactiveChildren` stops
// anything inside it being hit-tested on its own.
//
// This matters more than it looks. Tile follows a drag with a listener on the
// **stage**, not on itself, so a tile that were grabbed while its scene was
// being scaled would keep tracking the cursor across a moving parent.
function gate() {
  const roomLive = !transitioning && !focused;
  const drawingLive = !transitioning && focused;

  counter.eventMode = roomLive ? 'static' : 'none';
  counter.interactiveChildren = roomLive;

  focusLayer.eventMode = drawingLive ? 'static' : 'none';
  focusLayer.interactiveChildren = drawingLive;
}

async function lift() {
  if (transitioning || focused || !counter.docket) return;

  transitioning = true;
  gate();

  const from = counter.docket.centre();

  focusLayer.visible = true;
  focusLayer.alpha = 0;
  focusLayer.position.set(from.x, from.y);
  focusLayer.scale.set(DOCKET_SCALE);

  await Promise.all([
    tween(focusLayer.position, { x: BOARD.width / 2, y: BOARD.height / 2 }, FOCUS_MS),
    tween(focusLayer.scale, { x: 1, y: 1 }, FOCUS_MS),
    tween(focusLayer, { alpha: 1 }, FOCUS_MS),
    tween(scrim, { alpha: SCRIM_ALPHA }, FOCUS_MS),
  ]);

  // The board covers the whole view once it arrives, so the room stops being
  // drawn at all until it is needed again.
  counter.visible = false;

  focused = true;
  transitioning = false;
  gate();
}

async function lower() {
  if (transitioning || !focused) return;

  transitioning = true;
  focused = false;
  gate();

  counter.visible = true;

  // Back to wherever the docket is lying now, not to where it was picked up —
  // it may have been dragged and returned in between.
  const to = counter.docket ? counter.docket.centre() : { x: BOARD.width / 2, y: BOARD.height / 2 };

  await Promise.all([
    tween(focusLayer.position, { x: to.x, y: to.y }, FOCUS_MS),
    tween(focusLayer.scale, { x: DOCKET_SCALE, y: DOCKET_SCALE }, FOCUS_MS),
    tween(focusLayer, { alpha: 0 }, FOCUS_MS),
    tween(scrim, { alpha: 0 }, FOCUS_MS),
  ]);

  focusLayer.visible = false;

  transitioning = false;
  gate();
}

// ------------------------------------------------------------------ the loop

counter.on('docketopened', lift);
counter.on('docketdelivered', deliver);

// **Coming back from the drawing is the moment the delivery has to be taught**,
// and it is the one moment neither scene can spot on its own: `CounterScene` does
// not know the schematic exists and `SchematicScene` does not know who asked. This
// file knows both, which is exactly the seam the hint belongs in.
//
// **Once, ever.** It latches rather than reading the request each time, so a retry
// on the same request does not ask again — by the second return the player has
// made the delivery once or chosen not to, and either way they have been told.
let deliveryHinted = false;

schematic.on('schematicclosed', async () => {
  await lower();

  if (deliveryHinted || !request.showTutorial) return;

  deliveryHinted = true;
  counter.hintDelivery();
});

// Handing it over is the only commit in the game. Everything before it is
// reversible; this is not, which is why it is a deliberate drag across the desk
// rather than a button.
async function deliver() {
  if (busy) return;
  busy = true;

  // Graded on what the collection comes to, so the board has to say what an
  // unknown is worth — it is the sheet's legend making that claim, and the same
  // number the wall opens a crate into.
  if (isSatisfied(request, schematic.contents, schematic.unknownWorth)) {
    await counter.accept();

    index = (index + 1) % REQUESTS.length;
    request = REQUESTS[index];

    schematic.load(request);
    await counter.present(request);
  } else {
    // The customer stays; they still want what they asked for. A retry needs a
    // cleared board because a placed machine cannot be taken back out — see the
    // rough edges. Until it can, starting over is the only way to change a chain.
    await counter.refuse();
    schematic.load(request);
  }

  busy = false;
}

counter.present(request);
gate();

// ------------------------------------------------------------ stage scaling

// Same fixed-board scaling as the other pages: everything is drawn once at
// 1280 x 800 and the whole stage is scaled to fit, so no scene reflows.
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
  // scale. Walking from the stage covers both scenes, including the schematic
  // inside focusLayer — its own transform is transient, so compensating for the
  // stage's scale alone is right: at rest the layer is at 1, and text baked a
  // little too sharp while the drawing shrinks to docket size costs nothing.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = {
  app,
  counter,
  schematic,
  focusLayer,
  lift,
  lower,
  deliver,
  get request() { return request; },
  get focused() { return focused; },
  get contents() { return schematic.contents; },
};
