import { Application, Graphics } from 'pixi.js';
import { Parcel } from '../components/booth/Parcel.js';
import { Printer } from '../components/booth/Printer.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';

// The bench for **the press**: the machine the docket became, on its own, with no
// customer, no request list and no schematic behind it.
//
// It exists for the reason every harness here exists. The press is the only
// object in the game with a *state machine* in it — empty, loaded, open, armed,
// printed — and in `booth.html` the only way to see the fourth state is to feed
// it, open it, build a chain, drive it and come back, which is four minutes of
// play to look at one lamp. Here every state is a button.
//
// **Two things it is the only place to check**, and both are drawings rather than
// behaviour:
//
//   the swing   the lid is *recomputed* per frame from one angle rather than
//               transformed (Pixi has no third axis), so the only way to know the
//               foreshortening is right is to scrub it. The slider does exactly
//               that, and the failure it is looking for is the platen crawling out
//               of its bezel as the case comes up.
//   the platen  it has to be the board's own rectangle, because `booth.js` grows
//               the whole schematic out of it. The dashed overlay draws
//               `PLATEN_WIDTH × PLATEN_HEIGHT` where the lift will start, so a
//               platen that has drifted off `ASPECT` is visible instead of merely
//               asserted.
//
// The parcel is here too, and draggable, because the feed is the one interaction
// the press has that is not a button: `Printer.accepts` has a forgiveness margin
// on it and the only way to know it is generous enough is to aim badly on purpose.
// The accept box is measured off the **left notch** rather than off the chassis,
// which is a thing to aim at rather than merely a thing to hit.
//
// Nothing scales the stage. The press is 400 wide on the real board and it is 400
// wide here, so anything that reads at this size reads in the game.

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
// Pixi resizes this rectangle in place, so the stage-level pointermove a drag
// rides on keeps covering the whole window without being re-armed.
app.stage.hitArea = app.screen;

setTextResolution(app.renderer.resolution, app.stage);
app.renderer.on('resize', () => setTextResolution(app.renderer.resolution, app.stage));
watchDevicePixelRatio(app);

// ------------------------------------------------------------------ the desk
//
// Enough of the room for the machine to have somewhere to stand. The press is
// blocked colour and so is the desk, and a machine floating on the page would
// hide exactly the failure that matters — a chassis that does not read as sitting
// on a surface.

const DESK_Y = 420;

const desk = new Graphics()
  .rect(0, DESK_Y, 4000, 4000)
  .fill(theme.roomLight);
desk.rect(0, DESK_Y, 4000, 3).fill(theme.roomDeep);
app.stage.addChild(desk);

// ---------------------------------------------------------------- the press
//
// **Left in, right out**, the way the room lays it out: the goods rest on the feed
// side and the print lands on the delivery side. Both rests are here because the
// notches are mirrored and the only way to know the mirror is right is to watch a
// tray go in one end and come out the other.

const PRESS = { x: 420, y: 500 };
const PARCEL_REST = { x: 176, y: 528 };
const PRINT_REST = { x: 900, y: 528 };

const printer = new Printer();
printer.position.set(PRESS.x, PRESS.y);
app.stage.addChild(printer);

printer.on('caseopened', () => open());
printer.on('printpressed', () => print());

// Where the lift will start from, drawn rather than trusted. Above the press so
// it lies over the open platen, and `eventMode: 'none'` so it never eats a click
// meant for the case.
const platenMark = new Graphics();
platenMark.eventMode = 'none';
app.stage.addChild(platenMark);

function markPlaten() {
  const { PLATEN_WIDTH: w, PLATEN_HEIGHT: h } = Printer;
  const centre = printer.platenCentre();

  platenMark.clear();
  if (!printer.showingPlaten) return;

  platenMark
    .rect(centre.x - w / 2, centre.y - h / 2, w, h)
    .stroke({ width: 1.5, color: theme.negative, alpha: 0.9 });
}

// ---------------------------------------------------------------- the parcel

let parcel = null;

function newParcel(contents, rest = PARCEL_REST) {
  parcel?.destroy({ children: true });

  parcel = new Parcel(app.stage, { contents });
  parcel.position.set(rest.x, rest.y);
  app.stage.addChild(parcel);

  parcel.on('tiledragend', async () => {
    if (!printer.accepts(parcel)) {
      parcel.position.set(rest.x, rest.y);
      return;
    }

    const fed = parcel.contents;
    await parcel.sink(printer.hopperMouth());
    parcel.destroy({ children: true });
    parcel = null;

    printer.load(fed);
    report();
  });

  return parcel;
}

// ------------------------------------------------------------------- the rig

// Three jobs, chosen for what they make the platen and the tray draw: one unit,
// one crate, and a ten that has to shrink into a course of three.
const JOBS = {
  unit: { in: { units: 1 }, out: { units: 3 } },
  crate: { in: { crates: 1 }, out: { crates: 1, units: 2 } },
  big: { in: { crates: 1 }, out: { units: 10 } },
};

let job = JOBS.unit;

function reset(next) {
  job = next;
  printer.reset();
  newParcel(job.in);
  markPlaten();
  report();
}

async function open() {
  await printer.openCase();
  markPlaten();
  report();
}

async function close({ armed }) {
  if (armed) printer.arm();
  await printer.closeCase();
  markPlaten();
  report();
}

// The printed tray holds the job's own `out` — what the run would have made if it
// had been built right. There is no run on this page, so the harness stands in for
// one; what is being looked at is the eject, not the arithmetic.
async function print() {
  await printer.print();

  await newParcel(job.out, PRINT_REST).eject(printer.slotMouth(), PRINT_REST);
  report();
}

const readout = document.getElementById('state');

function report() {
  readout.textContent =
    `state: ${printer.state}   armed: ${printer.armed}   ` +
    `platen: ${Printer.PLATEN_WIDTH} × ${Printer.PLATEN_HEIGHT} (${Printer.ASPECT})`;
}

document.getElementById('reset-unit').addEventListener('click', () => reset(JOBS.unit));
document.getElementById('reset-crate').addEventListener('click', () => reset(JOBS.crate));
document.getElementById('reset-big').addEventListener('click', () => reset(JOBS.big));
document.getElementById('open').addEventListener('click', () => open());
document.getElementById('close').addEventListener('click', () => close({ armed: true }));
document.getElementById('print').addEventListener('click', () => print());
document.getElementById('pulse').addEventListener('click', () => {
  printer.pulsing ? printer.stopPulse() : printer.pulse();
});

// **The scrub is the whole reason this page exists.** It reaches past the state
// machine and drives the drawing directly, which nothing in the game does or
// should — a lid that only ever moves at `SWING_MS` hides every frame in between.
document.getElementById('swing').addEventListener('input', (event) => {
  const t = Number(event.target.value) / 1000;
  printer._drawLid(t * Printer.OPEN_ANGLE);
  markPlaten();
});

reset(JOBS.unit);

globalThis.__PROBE__ = { app, printer, get parcel() { return parcel; } };
