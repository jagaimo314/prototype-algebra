import { Application, Container, Graphics, Text } from 'pixi.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Printer } from '../components/booth/Printer.js';
import { setTextResolution, textResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// The bench for **the press's readout**: where a machine that has been handed a
// value says what the value is.
//
// **The run is settled and is no longer the question.** Every row carries the
// real `ConveyorBelt` at both mouths — line art on paper, in the room, running in
// under the shell with its far end buried. That was chosen off this page's last
// pass and it is drawn on all three rows so nothing here is being judged against
// a machine the game does not have.
//
// **What is open is `x`.** Some jobs need the player to know what the unknown is
// worth before the plans are run, and the room has nowhere to put a number. The
// board has plenty — a `MachineTile` wears its operand, a `Tally` counts, the
// note states the request — but those are all *on the sheet*, in ink, and the
// room outside the case has never said anything in figures. The press is the only
// object in the room with instrumentation on it at all, so this is its problem.
//
// **A panel that shifts up to reveal it** is the brief, and it is a good one: it
// makes the readout an *event* rather than a permanent label. A machine with a
// number always showing is a machine with a caption; a machine that opens a
// shutter has told you something. All three options below take the same shape —
// a recess with the value lit in it, and a shell plate that slides up and tucks
// out of sight — and differ only in **which surface it happens on**, because that
// is the whole of the decision.
//
//   A BROW  the deck, in the strip in front of the lid. Read from above, and the
//           only band of the top surface the case never covers. Always visible,
//           open or shut.
//   B SLOT  the front face, under the feed mouth, in the notch's own recess
//           language — the same dark inside and lit floor lip. Always visible,
//           and standing where the goods went in.
//   C LID   on the case itself, above the grab lip. Ties the value to the plans
//           it applies to, and is **gone the moment the case opens** — which is
//           either the point or the flaw.
//
// **The plates are clipped by draw order and a `Math.max`, not by a mask.** Each
// one slides up until it is past the edge of whatever it tucks under — the lid's
// front edge, the mouth's floor, the lid's own hinge line — and the routine
// simply stops drawing it there. Same trick the belts use, and for the same
// reason: everything in front is an opaque solid.
//
// **The value is `x = 12` and the two digits are on purpose.** A window sized to
// one is a window that breaks the first time the puzzle uses ten.
//
// **Nothing scales the stage.** The press is 400 wide on the real board and it is
// 400 wide here, so anything that reads at this size reads in the game.

const app = new Application();

await app.init({
  background: theme.room,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;

setTextResolution(app.renderer.resolution, app.stage);
app.renderer.on('resize', () => setTextResolution(app.renderer.resolution, app.stage));
watchDevicePixelRatio(app);

// ----------------------------------------------------------------- the layout

const PRESS_X = 360;
const ROW_Y = 76;
const PITCH = 250;

// ------------------------------------------------------------------- the run
//
// Settled, and carried unchanged from the pass that settled it. Everything here
// is derived from `ConveyorBelt`, not chosen: a belt out here with its own pitch
// would be a picture of a conveyor rather than a length of the thing the
// schematic is built from.

const RUN = { cells: 2 };

const BELT_WIDTH = RUN.cells * ConveyorBelt.CELL_PITCH + ConveyorBelt.OUTER_RADIUS * 2;

// The deck lands on the mouth's own floor: a `Parcel` is 80 tall and rests with
// its base at 106, and `NOTCH.top + NOTCH.height` is 106.
const DECK_Y = Printer.NOTCH.top + Printer.NOTCH.height;

// How far the far end runs on past the chassis edge — a whole end of the loop is
// `OUTER_RADIUS * 2`, and this is 16 past that.
const BURY = 60;

const FEED_EDGE = BURY - BELT_WIDTH;
const OUT_EDGE = Printer.WIDTH - BURY;

const ENTRY_SHADOW = { width: 7, alpha: 0.3 };

function markEntry(g, origin, dir) {
  const far = origin + dir * ENTRY_SHADOW.width;

  g.rect(
    Math.min(origin, far),
    DECK_Y,
    ENTRY_SHADOW.width,
    ConveyorBelt.OUTER_RADIUS * 2,
  ).fill({ color: 0x000000, alpha: ENTRY_SHADOW.alpha });
}

function buildRun(x0) {
  const belt = new ConveyorBelt({ cells: RUN.cells, direction: 1 });
  belt.position.set(x0 + ConveyorBelt.OUTER_RADIUS, DECK_Y);
  return belt;
}

// --------------------------------------------------------------- the readout
//
// **One shape, three surfaces.** Each option is a `window` — a recess with the
// value lit in it — a `plate` that covers the window at rest, a `travel` it rises
// by, and a `hide` line it disappears past. Everything else is the same routine,
// which is the only way three placements can be compared rather than three
// drawings.

const VALUE = 'x = 12';

const OPTIONS = [
  {
    key: 'brow',
    label: 'A  BROW — the deck strip in front of the lid',

    // **The one band of the top surface the case never covers.** The lid is the
    // chassis's full width and lies at 0–32 when shut, so the deck's front 28 is
    // the only part of it that is always bare. The window sits in the middle of
    // that, over the control panel, so the two instruments share a centreline.
    window: { x: 130, y: 34, width: 140, height: 22 },
    plate: { x: 128, y: 32, width: 144, height: 26 },
    travel: 26,

    // `pressLight`, because the deck is turned up towards the window and a plate
    // lying flush in it is the same surface. Shut, it shows only its seam — which
    // is what a flush panel is.
    face: theme.pressLight,

    // It tucks under the closed lid's front edge, which is where a plate sliding
    // back along a deck would actually go.
    hide: 32,
    size: 15,
  },
  {
    key: 'slot',
    label: 'B  SLOT — the front face, under the feed mouth',

    // **In the notch's own language, because it is the same kind of thing**: a
    // place the shell is cut away. Same `pressDeep` inside and the same lit lip
    // along its floor, so the face reads as having two recesses of one family
    // rather than a hole and a screen. It stands under the mouth the goods went
    // into, which is the strongest claim any of these three makes about *whose*
    // value this is.
    window: { x: 12, y: 108, width: 118, height: 36 },
    plate: { x: 10, y: 106, width: 122, height: 40 },
    travel: 40,

    // **`press`, not `pressLight`, and this is the room's rule rather than a
    // preference**: value follows which way a surface faces, and this one is on
    // the front. Drawn in the deck's value it was a pale slab stuck to the face —
    // brighter than the shell around it, so a *shut* readout was the loudest thing
    // on the machine.
    face: theme.press,

    // Up into the mouth's underside — the notch's floor is at 106 and there is a
    // shell's worth of dark above it for a plate to vanish into.
    hide: DECK_Y,
    size: 20,
    lip: true,
  },
  {
    key: 'lid',
    label: 'C  LID — on the case, above the grab lip',

    // **The value rides on the plans it applies to**, which is the one thing
    // neither of the others can say. It is also the only option that is *gone*
    // when the case is open: the lid carries it up and away, so the number exists
    // exactly while the plunger does. Whether that is the point or the flaw is
    // what this row is for.
    //
    // Above the grab lip, which runs at the lid's front edge from 144 to 256 —
    // so the two marks on the closed case do not sit on top of each other.
    window: { x: 110, y: 10, width: 180, height: 20 },
    plate: { x: 108, y: 8, width: 184, height: 24 },
    travel: 30,

    // The closed lid is the deck's own value, so the plate is too.
    face: theme.pressLight,

    // Up over the lid and out at its own hinge line, the way a roller shutter
    // goes.
    hide: 0,
    size: 14,
  },
];

// The recess and the value in it. Drawn once — only the plate moves.
function buildWindow(option) {
  const view = new Container();
  const { window: win } = option;

  const recess = new Graphics()
    .rect(win.x, win.y, win.width, win.height)
    .fill(theme.pressDeep);
  recess
    .rect(win.x, win.y, win.width, win.height)
    .stroke({ width: 1.5, color: theme.pressShadow });

  // The shadow the shell throws in from above — the mark `_drawNotch` makes, so
  // the recess reads as cut rather than as painted on.
  recess.rect(win.x, win.y, win.width, 3).fill({ color: 0x000000, alpha: 0.35 });

  // And, where the recess is the notch's sibling, the notch's lit floor lip too.
  if (option.lip) {
    recess
      .moveTo(win.x, win.y + win.height)
      .lineTo(win.x + win.width, win.y + win.height)
      .stroke({ width: 2, color: theme.pressLight, alpha: 0.8 });
  }

  view.addChild(recess);

  // **`pressLamp`, and that is the whole of why this reads as a readout.** It is
  // the value the two lamps take when they are lit, so a number in it is the same
  // machine speaking rather than a caption laid over one. Monospaced because a
  // display is, and because a figure that changes width as it counts is a figure
  // that wobbles.
  view.addChild(
    new Text({
      text: VALUE,
      style: {
        fontFamily: 'Consolas, Menlo, monospace',
        fontSize: option.size,
        fontWeight: 'bold',
        letterSpacing: 1.5,
        fill: theme.pressLamp,
      },
      resolution: textResolution(),
      anchor: 0.5,
      x: win.x + win.width / 2,
      y: win.y + win.height / 2 + 1,
    }),
  );

  return view;
}

// **The plate, and the clip is one `Math.max`.** It slides up by `travel * reveal`
// and is simply not drawn above `hide` — which is where the lid's front edge, or
// the mouth's floor, or the lid's own top edge is. There is nothing to mask
// against, because everything it goes behind is an opaque solid the shell already
// draws.
function drawPlate(g, option, reveal) {
  const { plate, travel, hide, face } = option;

  // **Both edges travel; only the top one is clipped.** The first draft pinned
  // the top at `hide` and left the bottom where it started, so the plate got
  // shorter from an edge that was already hidden and its visible edge never moved
  // — a shutter that opened by nothing at all, at every position of the slider.
  // What a shutter does is *rise*, and what tucking under means is that the top of
  // it stops being drawn.
  const shift = travel * reveal;
  const top = Math.max(hide, plate.y - shift);
  const bottom = plate.y + plate.height - shift;
  const height = bottom - top;

  g.clear();
  if (height <= 0) return;

  g.rect(plate.x, top, plate.width, height).fill(face);
  g.rect(plate.x, top, plate.width, height).stroke({ width: 1.5, color: theme.pressEdge });

  // A pull along the plate's own bottom edge. It is the one affordance on a
  // shutter and it is a shape rather than a caption, which is the rule — the same
  // argument the lid's grab lip is drawn under.
  const inset = plate.width * 0.32;
  g.moveTo(plate.x + inset, bottom - 5)
    .lineTo(plate.x + plate.width - inset, bottom - 5)
    .stroke({ width: 2.5, color: theme.pressEdge });
}

// ------------------------------------------------------------------- the rigs

// One row: a desk, a run at each mouth, the press, and one readout option over
// the top of it. Everything is positioned in the **press's own coordinates** and
// the container is what moves, so nothing in here has to know which row it is.
//
// **The readout goes over the press and the runs go under it.** A window is cut
// *into* the shell and a plate slides *along* it, so both are in front; a belt
// runs *into* the machine, so it is behind. Draw order is the whole of the
// modelling on this page.
function buildRig(option, y) {
  const rig = new Container();
  rig.position.set(PRESS_X, y);

  const desk = new Graphics();
  desk.rect(-330, -40, 1010, 226).fill(theme.roomLight);
  desk.rect(-330, -40, 1010, 3).fill(theme.roomDeep);
  desk.rect(-330, 183, 1010, 3).fill(theme.roomDeep);
  rig.addChild(desk);

  const belts = [buildRun(FEED_EDGE), buildRun(OUT_EDGE)];
  for (const belt of belts) rig.addChild(belt);

  const entry = new Graphics();
  markEntry(entry, 0, -1);
  markEntry(entry, Printer.WIDTH, 1);
  rig.addChild(entry);

  const printer = new Printer();
  rig.addChild(printer);

  rig.addChild(buildWindow(option));

  // **Named `shutter`, not `plate`.** The row object below is `{ ...option,
  // ...rig }`, and an option already owns a `plate` — the rectangle. Two `plate`
  // keys in one merge is a `Graphics` landing where a rect was expected, which
  // does not throw: it makes every dimension `NaN`, `NaN <= 0` is false, and the
  // guard waves it through to a rect that silently draws nothing. The shutters
  // were simply absent, in every state, and the page looked deliberate.
  const shutter = new Graphics();
  rig.addChild(shutter);

  rig.addChild(
    new Text({
      text: option.label,
      style: {
        fontFamily: 'Arial',
        fontSize: 13,
        fontWeight: 'bold',
        letterSpacing: 1,
        fill: theme.pressLamp,
      },
      resolution: textResolution(),
      x: -330,
      y: -60,
    }),
  );

  return { rig, printer, belts, shutter };
}

const built = OPTIONS.map((option, row) => {
  const rig = buildRig(option, ROW_Y + row * PITCH);
  app.stage.addChild(rig.rig);
  return { ...option, ...rig };
});

// **The scrub is the reason this page has a control on it at all**, and it is the
// same argument the swing slider was built under: a plate that only ever moves at
// one speed hides every frame in between, and what is being judged here is a
// *travel* rather than two end states. Shut is where the player sees the machine
// most of the time and open is the event; both have to be worth looking at, and
// so does the halfway point where a plate is a lintel over a half-lit number.
const scrub = document.getElementById('reveal');

function setReveal(reveal) {
  for (const row of built) drawPlate(row.shutter, row, reveal);
}

scrub.addEventListener('input', () => setReveal(Number(scrub.value) / 1000));
setReveal(Number(scrub.value) / 1000);

// Reachable from the console. `__PROBE__.setReveal(0.5)` drives all three rows
// without the slider, and `built[2].belts.forEach((b) => b.setTurning(true))` runs
// row C's drums.
globalThis.__PROBE__ = { app, built, setReveal, OPTIONS, ConveyorBelt, Printer };
