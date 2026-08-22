import { Application, Container, Rectangle } from 'pixi.js';
import { CaseInterior } from '../components/schematics/CaseInterior.js';
import { DebugButton } from '../components/DebugButton.js';
import { MachineCard } from '../components/schematics/MachineCard.js';
import { RequestNote } from '../components/RequestNote.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, CARD, GRID_MAJOR_EVERY, GRID_UNIT_SIZE, REQUEST_NOTE, RETURN, SHEET } from '../layout.js';

// **The bench for what the drawing sheet is lying in: the inside of the press's
// case.**
//
// This page was a mockup comparison for one round — five candidates and a split
// view, back when the board's ground had just stopped being a wooden drafting
// table and nobody knew what should replace it. That question is answered, so the
// options are gone and what is left is a **specimen bench** like the rest of this
// folder: one thing on the page, the real component, and the furniture that stands
// on it.
//
// ------------------------------------------------------------------ the subject
//
// `CaseInterior`, built exactly as `SchematicScene` builds it. **Not a copy** — a
// second drawing of a shipped thing is one that can quietly drift from it, so the
// page mounts the component and what is on screen is what the board draws.
//
// What it settled on: a **20px bezel** made of four butted plates around the paper,
// a top rail and two full-height side plates and a perforated vent filling the
// rest, all told apart by seams. The argument for every part of that is in
// [`../components/schematics/CaseInterior.js`](../components/schematics/CaseInterior.js);
// this page is where it gets *looked at*.
//
// ------------------------------------------------------------------ the check
//
// **The interior is mostly hidden, and that is the whole reason this page has
// furniture on it.** The paper covers 92–1180 × 50–578, so what is actually visible
// is a 20px bezel, a 30px rail, two 72px side plates and a 200px vent — and a
// ground that reads beautifully full-bleed can vanish in a band that thin. So the
// real `Sheet`, real `MachineCard`s, a real `RequestNote` and a real `RETURN` are
// here, and the one control on the page takes them away again:
//
//   the cards    the test the **vent** has to pass. A card is paper lying on the
//                perforation with nothing drawn on it to hold its own, so if
//                anything is going to be lost against a busy ground it is these.
//                `CARD.y` is set to clear the vent's top edge — see `layout.js`.
//   RETURN       the one **collision** the frame causes. The button occupies 5–45
//                and the rail-to-bezel seam lands at 30, so it sits across a joint.
//                A control bridging two panels is a thing machines have, but it has
//                to be looked at rather than reasoned about.
//   the note     the only thing that crosses from the vent onto a side plate, which
//                is where a seam has to survive having paper laid over it.
//
// Scaled to fit, like `test/division-machine.js`: the subject is a full-bleed
// surface and cannot be judged through a window onto part of it.

const app = new Application();

await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

const board = new Container();
app.stage.addChild(board);

// ---------------------------------------------------------------- the interior

board.addChild(new CaseInterior({
  width: BOARD.width,
  height: BOARD.height,
  opening: { x: SHEET.x, y: SHEET.y, width: SHEET.width, height: SHEET.height },
}));

// -------------------------------------------------------- what stands on it
//
// **The interior is judged through these or not at all** — it is a ground, and a
// ground that only works with nothing on it is not a ground.

const furniture = new Container();
board.addChild(furniture);

const paper = new Sheet({
  width: SHEET.width,
  height: SHEET.height,
  margin: SHEET.margin,
  topMargin: SHEET.topMargin,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: GRID_MAJOR_EVERY,
});
paper.position.set(SHEET.x, SHEET.y);
furniture.addChild(paper);

// Two cards in the tray band, laid the way `SchematicScene._buildTray` lays them:
// centred on the sheet.
const trayWidth = CARD.width * 2 + CARD.gap;
const trayX = SHEET.x + (SHEET.width - trayWidth) / 2;

for (let i = 0; i < 2; i++) {
  const card = new MachineCard({ width: CARD.width, height: CARD.height });
  card.position.set(trayX + i * (CARD.width + CARD.gap), CARD.y);
  furniture.addChild(card);
}

const note = new RequestNote(app.stage, {
  request: { in: { crates: 1, units: 0 }, out: { crates: 0, units: 7 } },
});
note.position.set(REQUEST_NOTE.x, REQUEST_NOTE.y);
furniture.addChild(note);

const returnButton = new DebugButton({ glyph: DebugButton.GLYPH.CARET, width: RETURN.width, height: RETURN.height });
returnButton.position.set(RETURN.x, RETURN.y);
furniture.addChild(returnButton);

// ------------------------------------------------------------------ the control

const stripButton = document.getElementById('strip');
const caption = document.getElementById('caption');

function report() {
  stripButton.classList.toggle('on', !furniture.visible);
  stripButton.textContent = furniture.visible ? 'hide the paper' : 'show the paper';

  caption.innerHTML = furniture.visible
    ? 'The real <b>CaseInterior</b>, with the paper, the tray, the note and RETURN standing on it — which is the only way a ground can be judged. Watch the <b>cards on the vent</b>, and <b>RETURN across the rail seam</b> at y&nbsp;=&nbsp;30.'
    : 'The interior with nothing on it. <b>Flattering, and not the case that matters</b> — the paper covers 92–1180 × 50–578, so almost none of this is ever seen at once.';
}

stripButton.addEventListener('click', () => {
  furniture.visible = !furniture.visible;
  report();
});

report();

// ------------------------------------------------------------ stage scaling

function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );

  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = { app, board, furniture };
