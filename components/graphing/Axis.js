import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// One ruled axis: the line, an arrowhead at each end, a tick at every unit and a
// numeral beside every tick.
//
// **Its local origin is its own zero**, not a corner — the same convention a
// `Crate` uses for standing in a cell. A `CoordinatePlane` therefore builds two
// of these at the same point and lets the orientation do the rest.
//
// **The orientation is the only difference between them**, and it is two facts:
// which way the axis runs, and that screen y grows downward while the y axis
// counts upward. `_along` carries both, which is why nothing else in this file
// has a sign in it.
export class Axis extends Container {
  static ORIENTATION = { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' };

  // Heavier than `Sheet.RULE_WIDTH`, and deliberately: the paper's ruling
  // *divides* the sheet, an axis is part of the drawing *on* it. It has to read
  // as struck with a pen rather than as printed stock.
  static WIDTH = 1.5;

  // Ticks are hairlines whatever the axis weighs — a tick is a graduation, not a
  // line of the drawing, and at 1.5 every unit mark reads as a second axis
  // crossing the first.
  static TICK_WIDTH = 1;
  static TICK = 4;
  static MAJOR_TICK = 7;

  // The head sits out past the last unit, in the plane's overshoot. An end
  // carries one because the axis is a number line: it does not stop at ten, it is
  // only *drawn* as far as ten.
  //
  // **An end at zero carries none, and does not overshoot either.** On a
  // quadrant-one plane the origin is where both axes *begin* — each is the
  // other's start — so a head there would claim the axis carries on into a
  // quadrant the plane is not drawing, and the stub it sits on would cross the
  // other axis. See `_endsAt`.
  static ARROW = { length: 10, halfWidth: 4.5 };

  // Numerals are the one place the sheet carries type on purpose — see this
  // folder's CLAUDE.md. **Light rather than bold**, unlike every other label in
  // the codebase: twenty of them stand along an axis, and a drawing's dimension
  // figures are the lightest line work on it, never the heaviest.
  static LABEL = { size: 11, gap: 4, alpha: 0.8 };

  constructor({
    orientation = Axis.ORIENTATION.HORIZONTAL,
    min = -10,
    max = 10,
    unit = 32,
    overshoot = 16,
    majorEvery = 5,
    labelEvery = 1,
    labels = true,
  } = {}) {
    super();
    this.orientation = orientation;
    this.min = min;
    this.max = max;
    this.unit = unit;
    this.overshoot = overshoot;
    this.majorEvery = majorEvery;
    this.labelEvery = labelEvery;

    this._drawLine();
    this._drawTicks();
    if (labels) this._drawLabels();
  }

  get isVertical() {
    return this.orientation === Axis.ORIENTATION.VERTICAL;
  }

  // Where value `v` falls along the axis, in pixels from zero. The vertical axis
  // counts up while the screen counts down; this is the only place that is
  // written, and everything below goes through it.
  _along(v) {
    return this.isVertical ? -v * this.unit : v * this.unit;
  }

  // A point `cross` pixels off the axis, `along` pixels down it. For the
  // horizontal axis `cross` is downward, for the vertical it is rightward — so a
  // tick struck from `-half` to `+half` is symmetric about the line either way,
  // and only the labels have to care which side they hang off.
  _pointAlong(along, cross = 0) {
    return this.isVertical ? { x: cross, y: along } : { x: along, y: cross };
  }

  _point(v, cross = 0) {
    return this._pointAlong(this._along(v), cross);
  }

  _isMajor(v) {
    return this.majorEvery > 0 && v % this.majorEvery === 0;
  }

  // Which direction *below the minimum* lies in, in along-space. Falls out of the
  // y flip: on the horizontal axis the minimum is to the left (negative), on the
  // vertical it is at the bottom (positive, because down is positive).
  get _outward() {
    return this.isVertical ? 1 : -1;
  }

  // Whether the axis simply stops at `value` — which it does at zero, where the
  // other axis crosses it. An end that stops gets no overshoot and no head.
  _endsAt(value) {
    return value === 0;
  }

  _drawLine() {
    const out = this._outward;
    const from = this._along(this.min) + (this._endsAt(this.min) ? 0 : out * this.overshoot);
    const to = this._along(this.max) - (this._endsAt(this.max) ? 0 : out * this.overshoot);

    const line = new Graphics();
    const a = this._pointAlong(from);
    const b = this._pointAlong(to);
    line.moveTo(a.x, a.y).lineTo(b.x, b.y);
    line.stroke({ width: Axis.WIDTH, color: theme.line });

    // The heads go on after the stroke, so they are filled over its end rather
    // than the line running out from under them.
    if (!this._endsAt(this.min)) this._arrowhead(line, from, out);
    if (!this._endsAt(this.max)) this._arrowhead(line, to, -out);

    this.addChild(line);
  }

  _arrowhead(graphics, tip, direction) {
    const { length, halfWidth } = Axis.ARROW;
    const base = tip - direction * length;

    const point = this._pointAlong(tip);
    const left = this._pointAlong(base, -halfWidth);
    const right = this._pointAlong(base, halfWidth);

    graphics.poly([point.x, point.y, left.x, left.y, right.x, right.y]).fill(theme.line);
  }

  _drawTicks() {
    const ticks = new Graphics();

    for (let v = this.min; v <= this.max; v++) {
      if (v === 0) continue; // the axes cross there; a tick would be a blot

      const half = this._isMajor(v) ? Axis.MAJOR_TICK : Axis.TICK;
      const a = this._point(v, -half);
      const b = this._point(v, half);
      ticks.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }

    ticks.stroke({ width: Axis.TICK_WIDTH, color: theme.line });
    this.addChild(ticks);
  }

  // **Every unit is numbered by default**, and the numerals stand off the
  // *major* tick's length whether or not the tick under them is a major one — so
  // the whole row sits on one line rather than stepping in and out with the
  // graduations.
  //
  // **`labelEvery` is for a plane drawn small**, where a numeral at every unit is
  // a ruled band of type rather than a scale. It is a *separate* count from
  // `majorEvery` but wants to agree with it: numerals landing on the heavy lines
  // is what makes a sparse scale readable, and numerals landing between them
  // reads as two rulings that disagree. The graduations stay at every unit
  // either way — a tick is cheap and it is what a value is counted along.
  _drawLabels() {
    const { size, gap, alpha } = Axis.LABEL;
    const offset = Axis.MAJOR_TICK + gap;

    for (let v = this.min; v <= this.max; v++) {
      if (v === 0) continue; // the origin's single 0 is the plane's, not either axis's
      if (this.labelEvery > 1 && v % this.labelEvery !== 0) continue;

      const label = new Text({
        text: String(v),
        style: { fontFamily: 'Arial', fontSize: size, fill: theme.line },
        resolution: textResolution(),
      });
      label.alpha = alpha;

      if (this.isVertical) {
        label.anchor.set(1, 0.5); // hung off the left of the axis
        label.position.set(-offset, this._along(v));
      } else {
        label.anchor.set(0.5, 0); // hung under the axis
        label.position.set(this._along(v), offset);
      }

      this.addChild(label);
    }
  }
}
