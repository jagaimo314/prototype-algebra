import { Container, Graphics, Text } from 'pixi.js';
import { Axis } from './Axis.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// The cartesian plane as a drawing on the sheet: paper ruled square, two `Axis`
// crossing at the middle of it, and a single `0` in the corner where they meet.
//
// **Its local origin is the plane's origin** — `plane.position.set(x, y)` puts
// (0, 0) there and everything else follows from the mapping, the same way a
// `Crate` stands on a cell centre. That is what lets a `Plot` be a child of the
// plane and think in nothing but x and y.
//
// **It draws its own ruling rather than using the `Sheet`'s.** A `Grid` hangs
// from the drawing area's top-left corner and rules from there; this one has to
// be square *about the origin*, which is somewhere else on almost any sheet. A
// page that puts a plane down therefore hides `sheet.grid` — see
// `test/graphing.js`, which says so where it does it.
export class CoordinatePlane extends Container {
  // One unit is one carrier. `UnitTile.SIZE`, `Crate.HEIGHT` and
  // `GRID_UNIT_SIZE` are all 32, so a square of this plane is exactly the box
  // the rest of the board counts in — which is the whole reason to write the
  // number down here rather than pick a size that happens to fit the paper.
  static UNIT = 32;

  // How far past the last unit the axes run, so an arrowhead has somewhere to
  // sit. The ruling stops at the last unit; only the axes reach into this.
  static OVERSHOOT = 16;

  static MAJOR_EVERY = 5;
  static RULE_WIDTH = 1;

  static ORIGIN_LABEL = { size: 11, gap: 4, alpha: 0.8 };

  // How much clear paper the ground carries past everything drawn on it. Enough
  // that a numeral is not touching the edge it sits inside.
  static GROUND_PAD = 8;

  // The panel's own edge, at the weight the sheet rules itself with. It is not
  // read from `Sheet.RULE_WIDTH` because nothing in this folder imports a sibling
  // component; if that number moves, this one is a deliberate copy of it.
  static GROUND_EDGE_WIDTH = 1;

  constructor({
    xRange = [-10, 10],
    yRange = [-10, 10],
    unit = CoordinatePlane.UNIT,
    majorEvery = CoordinatePlane.MAJOR_EVERY,
    labelEvery = 1,
    overshoot = CoordinatePlane.OVERSHOOT,
    labels = true,
    ground = false,
  } = {}) {
    super();
    [this.xMin, this.xMax] = xRange;
    [this.yMin, this.yMax] = yRange;
    this.unit = unit;
    this.majorEvery = majorEvery;
    this.labelEvery = labelEvery;
    this.overshoot = overshoot;

    this._drawRuling();
    this._drawAxes(labels);
    if (labels) this._drawOriginLabel();
    if (ground) this._drawGround();
  }

  // **A plane laid on ruled paper needs a ground of its own.**
  //
  // The sheet's dot grid runs under everything on it, and a graph read against
  // two rulings at once is a graph nobody can read: the dots fall between the
  // plane's own lines and the eye joins them up. So a panel of the paper's own
  // stock goes down first and the plane is drawn on that instead — the same
  // load-bearing paper fill a machine hides its cargo with, and a `PlotPoint`
  // holds its ring open with.
  //
  // **Sized off `getLocalBounds()` rather than `extent`**, because the numerals
  // hang *outside* the ruling on any plane whose window starts at zero, and they
  // are the half that most needs clean paper behind them. That is also why it is
  // drawn last and inserted first: it has to be measured after everything it
  // covers exists.
  //
  // **Off by default.** A plane that *is* the drawing — the bench, alone on its
  // own sheet — has nothing to hide and would only gain a second frame a few
  // pixels inside the sheet's own.
  _drawGround() {
    const pad = CoordinatePlane.GROUND_PAD;
    const bounds = this.getLocalBounds();

    const box = [bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.height + pad * 2];

    this.ground = new Graphics().rect(...box).fill(theme.sheet);
    this.ground
      .rect(...box)
      .stroke({ width: CoordinatePlane.GROUND_EDGE_WIDTH, color: theme.line, alpha: theme.frameAlpha });

    this.addChildAt(this.ground, 0);
  }

  get xRange() {
    return [this.xMin, this.xMax];
  }

  get yRange() {
    return [this.yMin, this.yMax];
  }

  // ------------------------------------------------------------ the mapping
  //
  // The whole of it, and the only place the y flip is written on this side of
  // the folder. Everything that draws on a plane goes through these.

  xAt(x) {
    return x * this.unit;
  }

  yAt(y) {
    return -y * this.unit;
  }

  pointAt(x, y) {
    return { x: this.xAt(x), y: this.yAt(y) };
  }

  contains(x, y) {
    return x >= this.xMin && x <= this.xMax && y >= this.yMin && y <= this.yMax;
  }

  // What the drawing occupies in its own coordinates, arrowheads included but
  // not the numerals, which hang inside the ruling. A page sizing paper to a
  // plane asks for this rather than multiplying the range out by hand.
  get extent() {
    // An end at zero is where the axes cross rather than where one runs off the
    // page, so it carries no arrowhead and takes no room. Same rule as
    // `Axis._endsAt`, and the two have to agree or a quadrant-one plane reserves
    // paper on a side it never draws on.
    const back = (value) => (value === 0 ? 0 : this.overshoot);

    const left = this.xAt(this.xMin) - back(this.xMin);
    const right = this.xAt(this.xMax) + back(this.xMax);
    const top = this.yAt(this.yMax) - back(this.yMax);
    const bottom = this.yAt(this.yMin) + back(this.yMin);

    return { left, right, top, bottom, width: right - left, height: bottom - top };
  }

  _isMajor(v) {
    return this.majorEvery > 0 && v % this.majorEvery === 0;
  }

  // **The two ruling alphas are swapped against the `Sheet`'s use of them**, and
  // it is not a slip. `gridDotAlpha` is the heavier of the pair because a `Grid`
  // spends it on *dots* — a mark a couple of pixels across, which needs the
  // weight to be seen at all — while `gridMajorAlpha` is spent on full-length
  // lines. Here both are lines, so the fainter value goes to the one drawn
  // twenty times and the heavier to the one drawn four.
  _drawRuling() {
    const minor = new Graphics();
    const major = new Graphics();

    const left = this.xAt(this.xMin);
    const right = this.xAt(this.xMax);
    const top = this.yAt(this.yMax);
    const bottom = this.yAt(this.yMin);

    for (let x = this.xMin; x <= this.xMax; x++) {
      const px = this.xAt(x);
      (this._isMajor(x) ? major : minor).moveTo(px, top).lineTo(px, bottom);
    }
    for (let y = this.yMin; y <= this.yMax; y++) {
      const py = this.yAt(y);
      (this._isMajor(y) ? major : minor).moveTo(left, py).lineTo(right, py);
    }

    minor.stroke({ width: CoordinatePlane.RULE_WIDTH, color: theme.line, alpha: theme.gridMajorAlpha });
    major.stroke({ width: CoordinatePlane.RULE_WIDTH, color: theme.line, alpha: theme.gridDotAlpha });

    this.addChild(minor, major);
  }

  _drawAxes(labels) {
    const shared = {
      unit: this.unit,
      overshoot: this.overshoot,
      majorEvery: this.majorEvery,
      labelEvery: this.labelEvery,
      labels,
    };

    this.xAxis = new Axis({
      orientation: Axis.ORIENTATION.HORIZONTAL,
      min: this.xMin,
      max: this.xMax,
      ...shared,
    });

    this.yAxis = new Axis({
      orientation: Axis.ORIENTATION.VERTICAL,
      min: this.yMin,
      max: this.yMax,
      ...shared,
    });

    // Both stand at the plane's origin. Neither is offset, because an axis hangs
    // from its own zero and this is where both zeros are.
    this.addChild(this.xAxis, this.yAxis);
  }

  // The origin is numbered once, in the quadrant behind both axes — down and to
  // the left, which is the only corner of the crossing that neither axis's own
  // numerals stand in. Both axes skip zero so that this is the only 0 on the
  // drawing.
  _drawOriginLabel() {
    const { size, gap, alpha } = CoordinatePlane.ORIGIN_LABEL;

    const label = new Text({
      text: '0',
      style: { fontFamily: 'Arial', fontSize: size, fill: theme.line },
      resolution: textResolution(),
    });
    label.alpha = alpha;
    label.anchor.set(1, 0);
    label.position.set(-gap, Axis.MAJOR_TICK + gap);

    this.addChild(label);
  }
}
