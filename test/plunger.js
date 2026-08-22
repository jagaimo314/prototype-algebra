import { Application, Container, Graphics, Text } from 'pixi.js';
import { Printer } from '../components/booth/Printer.js';
import { setTextResolution, textResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// The bench for **the press's print button**, and nothing else on the machine.
//
// `test/printer.html` already has the whole press on it, which is exactly why
// this is a second page: on that bench the plunger is nineteen pixels of a
// four-hundred-pixel object, and the question here is whether those nineteen
// pixels read as *a thing you push*. They do not, and the reason is diagnosable —
// the current plunger is **a flat disc inside a flat collar**. Nothing about it
// stands proud of the panel. A button that is drawn as two concentric circles at
// one value is a target, not a control.
//
// **So the thesis all three candidates share is relief: a cap, and a wall under
// it.** The room states depth with edges and never with shading (see
// `components/booth/CLAUDE.md`), so the wall is a *hard-edged second part* in a
// darker value rather than a gradient down the side of one part — which is also
// what makes the travel legible, because pressing the button shortens the wall
// instead of merely nudging a disc.
//
// Three shapes of that idea, laid out side by side:
//
//   A  BAR      a wide stadium press bar, the copier's own answer. Biggest
//               target on the panel by a distance, and the one that most
//               obviously is not a lamp. **This is the one that was adopted**,
//               and it is drawn from `Printer.PLUNGER` rather than from numbers
//               of its own — so the bench compares the machine's *actual*
//               control against the alternatives, and cannot quietly drift into
//               showing a button the game does not have.
//   B  KEYCAP   a chamfered square key: a skirt, and a top face inset inside it.
//               Reads as a key on a machine rather than as a button on a screen.
//   C  DOME     the round plunger, actually modelled — bigger, sunk in a deeper
//               well, and standing on a visible cylinder.
//   D  DISC     **the one that was replaced**, kept because the argument is only
//               legible next to it. Its numbers are written out here rather than
//               read off `Printer`, since `Printer` no longer has them.
//
// **Each is drawn in its real panel**, at `Printer.PANEL`'s own size with
// `Printer.LAMPS` above it, on a patch of `theme.press` — because readability is
// relative and a button judged on a bare background is a button judged against
// nothing. Every number below that is not a candidate's own is read off `Printer`.
//
// **Two rows: 1:1 and 3×.** The complaint is about legibility, which is a question
// about the *drawing* and a question about the *size*, and those want different
// views. The top row is the truth — 116 pixels of panel, the same 116 the game
// draws — and the bottom row is where the shapes can actually be compared.
//
// Nothing here is in `Printer.js` yet, deliberately: these are candidates, and
// adopting one is a small edit to `_buildControls` once it has been picked.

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

// --------------------------------------------------------------- the palette
//
// Three values, and the whole argument is that the current button only uses two
// of them. The cap is the face turned up to the window, the wall is the same part
// seen edge-on and so a stop darker, and the well is a hole in the shell — the
// same three-step reading the notches already get.

const CAP = theme.pressLight;
const WALL = theme.pressEdge;
const WELL = theme.pressShadow;
const EDGE = theme.pressShadow;

// How far the cap stands above its wall at rest, and therefore how far it
// travels. **The one number worth scrubbing**: it is the whole of the relief, and
// too much makes the button look unseated while too little is the flat disc this
// bench exists about. The slider drives it.
const REST_LIFT = Printer.PLUNGER.lift;

let lift = REST_LIFT;
let state = 'armed';

// ------------------------------------------------------------- the candidates
//
// Each returns `{ node, draw({ armed, pressed }) }`. They share a signature and
// nothing else — the point of three is that they are three, and a common base
// class would only be a place for them to converge before anybody has chosen.
//
// **The lift is applied to the cap and never to the wall.** That is what makes a
// press read as a press: the wall is bolted to the panel and the cap slides down
// it, so what changes is how much wall is showing.

// A — the bar, **and the control the press actually wears**. Nearly the panel's
// full width, which is the point: it is the only candidate that could not be
// mistaken for a third lamp. Stadium-ended, because a rectangle that wide with
// square corners reads as a slot.
//
// Every number is `Printer.PLUNGER`'s, so this column is the machine rather than a
// picture of it — the bench's whole value from here on is that a change to the
// press shows up in it without being copied across.
function bar() {
  const node = new Graphics();
  const { well, body, capHeight, crownInset } = Printer.PLUNGER;

  return {
    node,
    draw({ armed, pressed }) {
      const rise = pressed ? 0 : lift;
      const capY = body.y - rise;

      node.clear();
      node.roundRect(well.x, well.y, well.width, well.height, well.corner).fill(WELL);
      node.roundRect(body.x, body.y, body.width, body.height, body.corner).fill(WALL);

      node
        .roundRect(body.x, capY, body.width, capHeight, body.corner)
        .fill(CAP)
        .stroke({ width: 1.5, color: EDGE });

      // The incised line the disc already had, following the cap's own shape
      // instead of being a circle on a circle. It is what a thing meant to be
      // pushed has on it, and it is the only marking either way — no glyph.
      node
        .roundRect(
          body.x + crownInset,
          capY + crownInset,
          body.width - crownInset * 2,
          capHeight - crownInset * 2,
          body.corner - 3,
        )
        .stroke({ width: 1.2, color: WALL, alpha: 0.9 });

      node.alpha = armed ? 1 : 0.55;
    },
  };
}

// B — the keycap. A skirt with a **smaller** top face sitting inside it, which is
// a chamfer rather than an extrusion: the key tapers up. The bottom bevel is
// deliberately deeper than the top one, because the face is turned slightly
// towards us — the same three-quarter the whole chassis is drawn in.
function keycap() {
  const node = new Graphics();

  const well = { x: 172, y: 89, width: 56, height: 50, r: 9 };
  const skirt = { x: 176, y: 93, width: 48, height: 42, r: 7 };
  const face = { inset: 6, top: 4, height: 26 };

  return {
    node,
    draw({ armed, pressed }) {
      const rise = pressed ? 0 : lift;

      node.clear();
      node.roundRect(well.x, well.y, well.width, well.height, well.r).fill(WELL);
      node.roundRect(skirt.x, skirt.y, skirt.width, skirt.height, skirt.r).fill(WALL);

      node
        .roundRect(
          skirt.x + face.inset,
          skirt.y + face.top - rise,
          skirt.width - face.inset * 2,
          face.height,
          skirt.r - 3,
        )
        .fill(CAP)
        .stroke({ width: 1.5, color: EDGE });

      node.alpha = armed ? 1 : 0.55;
    },
  };
}

// C — the dome. The shape that is already there, given the two things it is
// missing: **size** (radius 22 against the current 19, in a well that is a genuine
// recess rather than a ring) and **a cylinder to stand on**. The cap is drawn at
// the same radius as the body and offset upward, so what shows below it is a
// crescent of wall — which is exactly what a round button standing proud looks
// like from slightly above.
function dome() {
  const node = new Graphics();

  const centre = { x: Printer.LAMP_CENTRE, y: 116 };
  const wellRadius = 27;
  const radius = 22;

  return {
    node,
    draw({ armed, pressed }) {
      const rise = pressed ? 0 : lift;

      node.clear();
      node.circle(centre.x, centre.y, wellRadius).fill(WELL);
      node.circle(centre.x, centre.y + 2, radius).fill(WALL);

      node
        .circle(centre.x, centre.y + 2 - rise, radius)
        .fill(CAP)
        .stroke({ width: 1.5, color: EDGE });

      node
        .circle(centre.x, centre.y + 2 - rise, radius * 0.58)
        .stroke({ width: 1.3, color: WALL, alpha: 0.9 });

      node.alpha = armed ? 1 : 0.55;
    },
  };
}

// D — the disc the bar replaced. It is on the bench for the reason a *before* is
// always on a bench: three candidates that all look better than each other prove
// nothing, and the case for relief is only legible next to the thing that has
// none.
//
// **Its numbers are written out here**, unlike A's, because `Printer` no longer
// carries them — a disc of radius 19 in a collar of 24, at the old centre, with
// the flat 3px travel of a part that had nowhere to travel *to*.
const DISC = { x: 200, y: 114, radius: 19, collar: 5, travel: 3 };

function disc() {
  const node = new Graphics();

  return {
    node,
    draw({ armed, pressed }) {
      const drop = pressed ? DISC.travel : 0;

      node.clear();
      node.circle(DISC.x, DISC.y, DISC.radius + DISC.collar).fill(theme.pressShadow);

      node
        .circle(DISC.x, DISC.y + drop, DISC.radius)
        .fill(theme.pressLight)
        .stroke({ width: 2, color: theme.pressShadow });

      node
        .circle(DISC.x, DISC.y + drop, DISC.radius * 0.55)
        .stroke({ width: 1.4, color: theme.pressEdge, alpha: 0.9 });

      node.alpha = armed ? 1 : 0.55;
    },
  };
}

// ------------------------------------------------------------------ the panel
//
// The candidate's own frame: a patch of the machine's front face, the control
// panel inset drawn exactly as `Printer._buildControls` draws it, and the pair of
// lamps above. Everything inside is authored in the **press's own coordinates**,
// so a candidate can use `Printer.PANEL` and `Printer.LAMP_CENTRE` unmodified and
// nothing has to be translated by hand.

const PAD = 22;
const FACE = { width: Printer.PANEL.width + PAD * 2, height: Printer.PANEL.height + PAD * 2 };

function panelFor(candidate) {
  const { PANEL, LAMPS, LAMP_CENTRE } = Printer;

  const node = new Container();

  node.addChild(new Graphics().rect(0, 0, FACE.width, FACE.height).fill(theme.press));

  // Into the press's own frame: the panel's top-left lands on the padding inset.
  const inner = new Container();
  inner.position.set(PAD - PANEL.x, PAD - PANEL.y);
  node.addChild(inner);

  inner.addChild(
    new Graphics()
      .roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, PANEL.corner)
      .fill(theme.pressDeep)
      .roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, PANEL.corner)
      .stroke({ width: 1.5, color: theme.pressShadow }),
  );

  // Both lamps lit: the button is only ever pressed in the state where they are,
  // and judging it against a dark panel would be judging it in the one moment it
  // is not the thing to look at.
  const lamps = new Graphics();
  const half = LAMPS.gap / 2;

  for (const x of [LAMP_CENTRE - half, LAMP_CENTRE + half]) {
    lamps.circle(x, LAMPS.y, LAMPS.radius + 3).fill(theme.pressShadow);
    lamps.circle(x, LAMPS.y, LAMPS.radius).fill(theme.pressLamp);
  }

  inner.addChild(lamps);
  inner.addChild(candidate.node);

  return node;
}

// ------------------------------------------------------------------ the bench

const OPTIONS = [
  { key: 'A', name: 'BAR — ADOPTED', build: bar },
  { key: 'B', name: 'KEYCAP', build: keycap },
  { key: 'C', name: 'DOME', build: dome },
  { key: 'D', name: 'DISC — REPLACED', build: disc },
];

const COLUMN_GAP = 40;
const ORIGIN = { x: 60, y: 110 };
const ZOOM = 3;

const built = [];

// Row one, 1:1. **This row is the answer** — it is the size the game draws, and a
// candidate that needs the row below it to read has already failed.
OPTIONS.forEach((option, i) => {
  const candidate = option.build();
  const panel = panelFor(candidate);

  panel.position.set(ORIGIN.x + i * (FACE.width + COLUMN_GAP), ORIGIN.y);
  app.stage.addChild(panel);

  app.stage.addChild(label(`${option.key} — ${option.name}`, panel.x, ORIGIN.y - 26));

  built.push(candidate);
});

// Row two, 3×. Where the shapes are actually comparable — a chamfer and an
// extrusion are four pixels apart at true size and obvious at this one.
const zoomY = ORIGIN.y + FACE.height + 70;

OPTIONS.forEach((option, i) => {
  const candidate = option.build();
  const panel = panelFor(candidate);

  panel.scale.set(ZOOM);
  panel.position.set(ORIGIN.x + i * (FACE.width * ZOOM + COLUMN_GAP), zoomY);
  app.stage.addChild(panel);

  built.push(candidate);
});

function label(text, x, y) {
  const node = new Text({
    text,
    style: { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', letterSpacing: 1, fill: theme.pressLamp },
    resolution: textResolution(),
  });

  node.position.set(x, y);
  return node;
}

function redraw() {
  const flags = { armed: state !== 'disarmed', pressed: state === 'pressed' };
  built.forEach((candidate) => candidate.draw(flags));

  document.getElementById('state').textContent = `state: ${state}   lift: ${lift}`;
}

// ---------------------------------------------------------------- the controls

document.getElementById('disarmed').onclick = () => { state = 'disarmed'; redraw(); };
document.getElementById('armed').onclick = () => { state = 'armed'; redraw(); };
document.getElementById('pressed').onclick = () => { state = 'pressed'; redraw(); };

// The press as it actually happens: down, held for the three beats the machine
// works for, then up. `Printer.PRINT` is read rather than typed, so the button is
// being judged at the cadence the room presses it at.
document.getElementById('cycle').onclick = async () => {
  state = 'pressed';
  redraw();

  await new Promise((resolve) => setTimeout(resolve, Printer.PRINT.beats * Printer.PRINT.beatMs));

  state = 'armed';
  redraw();
};

const slider = document.getElementById('lift');
slider.value = String(REST_LIFT);
slider.oninput = () => { lift = Number(slider.value); redraw(); };

redraw();

globalThis.__PROBE__ = { app, built, get lift() { return lift; }, get state() { return state; } };
