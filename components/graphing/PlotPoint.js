import { Container, Graphics } from 'pixi.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// A single coordinate marked on a `CoordinatePlane`, in two states: **open**,
// which is a ring on paper, and **filled**, which is the same ring inked in.
//
// The two states are the whole component, and what they mean is fixed: **open is
// a coordinate that has been named, filled is one that has been met.** A point
// is drawn open and **does not fill itself** — whoever knows that the value
// arrived has to say so, and a point cannot know. Two things do: `Plot`, when a
// line it drew passes through one (see that file for why the decision is the
// line's), and `SchematicScene`, when a run ends on one. Neither is a verdict —
// met is an arithmetic fact, and whether it was the *right* place to land is
// still `booth.js`'s to say.
//
// **Its position is the plane's business and its coordinate is its own.** A
// `Container` already owns `x` and `y` as the *screen* position, so the plotted
// coordinate is kept in `coordinate` — assigning it to `this.x` would move the
// marker rather than describe it, which is the same trap `Plot.strokeWidth`
// dodges with `width`.
export class PlotPoint extends Container {
  static RADIUS = 5;

  // The ring is drawn at the axis's weight rather than the plot's. A marker is a
  // graduation of the drawing — like a tick — and a ring as heavy as the line
  // through it competes with the thing it is marking.
  static WIDTH = 1.5;

  // Short. The ink lands as the pen arrives, and anything slower reads as a
  // separate event happening after the line rather than as the line causing it.
  static FILL_DURATION = 180;

  // How much larger the ink starts, so it settles into the ring rather than
  // fading up inside it — the pen pressing down.
  static FILL_OVERSHOOT = 1.6;

  // A step of `moveTo`. Sized against the board's own discharge — a box crossing
  // the bore and the mark rising by one are the same event, so they take the
  // same time.
  static MOVE_MS = 240;

  constructor({ plane, x, y, radius = PlotPoint.RADIUS }) {
    super();
    this.plane = plane;
    this.coordinate = { x, y };
    this.radius = radius;
    this._filled = false;

    const at = plane.pointAt(x, y);
    this.position.set(at.x, at.y);

    // **The paper fill is load-bearing.** An open point is a hole in whatever is
    // under it — the ruling, and the plot once it arrives — which is what makes
    // a ring read as sitting *on* the drawing rather than as a circle drawn in
    // it. It is also what makes the fill legible: the ink lands in a space that
    // was empty rather than over a line that was already there.
    this._ring = new Graphics()
      .circle(0, 0, radius)
      .fill(theme.sheet)
      .stroke({ width: PlotPoint.WIDTH, color: theme.line });
    this.addChild(this._ring);

    this._ink = new Graphics().circle(0, 0, radius).fill(theme.line);
    this._ink.alpha = 0;
    this.addChild(this._ink);
  }

  get filled() {
    return this._filled;
  }

  // **The gate on a fill in flight**, and the reason the animation is written as
  // one property rather than as two tweens on the graphics. `tween` has no
  // cancel, so a point emptied mid-fill would otherwise keep being inked by a
  // tween nobody can stop; here the setter simply stops accepting, and the
  // orphan writes into a closed door. The scale is derived from the alpha rather
  // than tweened alongside it, so there is only ever one thing in flight.
  get ink() {
    return this._filled ? this._ink.alpha : 0;
  }

  set ink(value) {
    if (!this._filled) return;

    this._ink.alpha = value;
    this._ink.scale.set(1 + (PlotPoint.FILL_OVERSHOOT - 1) * (1 - value));
  }

  async fill({ duration = PlotPoint.FILL_DURATION } = {}) {
    if (this._filled) return;

    this._filled = true;
    this._ink.alpha = 0;
    this._ink.scale.set(PlotPoint.FILL_OVERSHOOT);

    await tween(this, { ink: 1 }, duration);
  }

  // **A marked point moving, which is what a value being counted looks like.**
  //
  // The coordinate goes with it, so the point keeps describing where it is
  // rather than where it was built — which matters because `filled` and `Plot`'s
  // hit test both read it. A `Container`'s own `x`/`y` are the screen position
  // and are exactly what should be tweened here; `coordinate` is the claim, and
  // the two are set together or the point starts lying about itself.
  async moveTo(x, y, { duration = PlotPoint.MOVE_MS } = {}) {
    this.coordinate = { x, y };

    const at = this.plane.pointAt(x, y);
    await tween(this, { x: at.x, y: at.y }, duration);
  }

  // Instant, and deliberately so: this is what a reset calls, and a marker
  // fading back to open would say the line was being *un*drawn.
  empty() {
    if (!this._filled) return;

    this._filled = false;
    this._ink.alpha = 0;
    this._ink.scale.set(1);
  }
}
