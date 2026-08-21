import { Application, Graphics, Rectangle } from 'pixi.js';
import { CoordinatePlane } from '../components/graphing/CoordinatePlane.js';
import { Plot } from '../components/graphing/Plot.js';
import { PlotPoint } from '../components/graphing/PlotPoint.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, GRID_UNIT_SIZE } from '../layout.js';

// **The bench for the graphing folder.** One sheet of paper, one cartesian plane
// on it ruled from -10 to 10 both ways with every unit numbered, and `y = x + 3`
// drawn across it — left to right, on a button.
//
// It is the cheapest way to look at all four of [`components/graphing/`](../components/graphing/CLAUDE.md):
// the mapping (`CoordinatePlane`), the ruled and numbered line (`Axis`, twice),
// the pen (`Plot`), and the marked coordinate (`PlotPoint`). Nothing here is dragged, nothing is placed and nothing
// is graded — the board's own apparatus is not on this page at all.
//
// **`y = x + 3` is the case, and it is chosen rather than arbitrary.** It leaves
// the plane through the **top** rather than through the right-hand side — at
// x = 7 the line is already at y = 10 — so three of the twenty units across this
// paper are ones the line never reaches. That is what makes it worth drawing
// here: it exercises `Plot`'s clipping (the run has to end **on** the frame
// rather than at the last sample before it) and its parameterisation (the pen is
// walked over the **span** that gets drawn, not over the domain, so the stroke
// lands on the boundary exactly as the tween settles rather than finishing at
// 85% and travelling the rest of the way over paper it cannot mark).
//
// ---------------------------------------------------------------- the points
//
// **Three points, and the third is the control.** All three are drawn open, and
// the line inks in the ones it meets as the pen reaches them — so the page shows
// both states side by side at the end of a run rather than describing them:
//
//   - **(2, 5)** and **(5, 8)** are on the line. `2 + 3` and `5 + 3`, filled at
//     71% and 88% of the draw respectively, in that order — which is the thing
//     to watch, because a point that filled when the *stroke* finished rather
//     than when the *pen* arrived would fill both at once at the end.
//   - **(4, 4)** is not, and is never filled by anything on this page. `4 + 3`
//     is 7 and the point is at 4, three units clear, so it stays open through
//     the whole run and after it. It is here because "filled" only means
//     anything if something stays open.
//
// The line's own half-width is the tolerance — one pixel at this unit — so
// nothing near-misses into a fill.
//
// ---------------------------------------------------------------- the paper
//
// **The paper is sized to the drawing, not the other way round.** A 20 x 20
// plane at one carrier to the unit is 640px square, which is most of an 800-tall
// board — so this bench's sheet is nearly the whole table, and that is the
// honest cost of keeping a unit the same size here as it is on the run. Every
// number below is derived from `plane.extent`; nothing is typed in twice.
//
// Two departures from `layout.js`'s `SHEET`, both because this is a bench:
//
//   - **The margins are equal all round.** The board's sheet carries a deeper
//     top margin for the key that stands in it; there is no key here, and an
//     off-centre plane on a square sheet would read as a mistake.
//   - **The sheet's own grid is hidden.** A `Grid` rules from the drawing area's
//     top-left corner; a plane has to be ruled square *about its origin*, which
//     is not on that lattice. Two rulings a few pixels out of step is worse than
//     either alone, so the plane draws its own and the paper's comes off.

const X_RANGE = [-10, 10];
const Y_RANGE = [-10, 10];

const FUNCTION = (x) => x + 3;

// Two on the line and one off it — see the header. They are stated as
// coordinates rather than derived from `FUNCTION`, because a point derived from
// the function could not be wrong and the third one has to be.
const POINTS = [[2, 5], [5, 8], [4, 4]];

// The clear band between the plane's arrow tips and the drawing frame. It is a
// **minimum**: the frame `Sheet` draws is a whole number of grid cells wide, so
// the pad is rounded up to whatever makes the drawing area land on one — which
// is what keeps the frame concentric with the plane rather than a cell short on
// one side.
const MIN_PAD = 16;

const MARGIN = 24;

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

// A flat fill rather than a `CaseInterior`, the same call `test/pylon.js`,
// `test/inverse.js` and `test/parenthesis.js` make: this bench is about a
// drawing on the paper, and the component would only add a rim these benches have no use for. It used to say `DraftingTable` and mean the wood grain; the ground is the press's own interior now, so what is skipped is the edge rather than a texture.
app.stage.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.pressInterior));

// ------------------------------------------------------------------ the plane

const plane = new CoordinatePlane({ xRange: X_RANGE, yRange: Y_RANGE });
const extent = plane.extent;

const drawingArea = {
  width: Math.ceil((extent.width + MIN_PAD * 2) / GRID_UNIT_SIZE) * GRID_UNIT_SIZE,
  height: Math.ceil((extent.height + MIN_PAD * 2) / GRID_UNIT_SIZE) * GRID_UNIT_SIZE,
};

const PAPER = {
  width: drawingArea.width + MARGIN * 2,
  height: drawingArea.height + MARGIN * 2,
};

const paper = new Sheet({
  width: PAPER.width,
  height: PAPER.height,
  margin: MARGIN,
  topMargin: MARGIN,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: 0,
});
paper.position.set(
  Math.round((BOARD.width - PAPER.width) / 2),
  Math.round((BOARD.height - PAPER.height) / 2),
);
paper.grid.visible = false; // see the header
app.stage.addChild(paper);

// The plane's origin, in the paper's coordinates: the drawing area's top-left,
// plus however much of the extent stands above and to the left of the origin.
// With a symmetric range that lands dead centre of the sheet, but it is written
// as the general thing so an off-centre range still sits inside its own frame.
plane.position.set(
  MARGIN + (drawingArea.width - extent.width) / 2 - extent.left,
  MARGIN + (drawingArea.height - extent.height) / 2 - extent.top,
);
paper.addChild(plane);

// ------------------------------------------------------------------- the pen

// **Both the plot and the points are children of the plane**, so they are drawn
// in the plane's own coordinates and need to know nothing about where the paper
// is on the board or where the board is on the screen.
const points = POINTS.map(([x, y]) => new PlotPoint({ plane, x, y }));
const plot = new Plot({ plane, fn: FUNCTION, points });

// **The plot goes down first and the points stand on it.** A marker is a mark on
// the drawing rather than part of the line, and its paper fill is what says so —
// an open point holds a clear space in the stroke passing through it, and the
// ink lands in that space rather than over a line already there. Under the plot
// they would be painted out instead, which is the same drawing with nothing to
// see.
plane.addChild(plot);
for (const point of points) plane.addChild(point);

let drawing = false;

async function drawPlot() {
  if (drawing) return; // two tweens on one property fight, and the loser wins
  drawing = true;
  await plot.draw();
  drawing = false;
}

document.getElementById('draw').addEventListener('click', drawPlot);
document.getElementById('reset').addEventListener('click', () => {
  if (!drawing) plot.clear();
});

// ------------------------------------------------------------ stage scaling

// The same fixed-board scaling every page uses: drawn once at 1280 x 800 and
// scaled to fit, so nothing in the scene has to account for the window.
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

  // Every numeral on both axes bakes to a texture at the renderer's resolution
  // and never sees this scale, so they are the one thing that has to be told
  // about it by hand. There are forty of them here, which makes this page the
  // cheapest place to notice if it ever stops being called.
  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = {
  app,
  paper,
  plane,
  plot,
  points,
  fn: FUNCTION,
  get filled() { return points.filter((point) => point.filled).map((point) => point.coordinate); },
  get progress() { return plot.progress; },
  set progress(value) { plot.progress = value; },
  draw: () => drawPlot(),
  clear: () => plot.clear(),
  show: () => plot.show(),
  setFunction: (fn) => plot.setFunction(fn),
};
