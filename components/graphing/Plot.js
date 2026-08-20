import { Container, Graphics } from 'pixi.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// A function drawn on a `CoordinatePlane`, and drawn the way it would be drawn
// by hand: **the pen starts at the left of the plane and travels right**, and
// what has been drawn is what the pen has passed.
//
// It is a child of the plane, so it thinks in x and y and never in pixels — the
// mapping is the plane's and is asked for one point at a time.
//
// **`progress` is the whole animation.** It is a property, not a state machine:
// 0 is a blank plane, 1 is the finished line, and anything between is the line
// cut off at that fraction of the way across. `draw()` is `tween` walking it
// from one to the other, and the same property is what a page would bind to a
// slider or a scrub. Nothing about the drawing knows it is being animated.
//
// **It also inks in the `PlotPoint`s it passes through**, as the pen reaches
// each one. That is the plot's job rather than the point's because whether a
// line meets a coordinate is a fact about the *line* — see `addPoint` and
// `hitTolerance`, which is the stroke's own half-width and not a number anyone
// picked.
export class Plot extends Container {
  static WIDTH = 2;

  // Straight lines need two points and everything else needs more; eight a unit
  // is fine for anything with a legible slope and costs 160 evaluations across a
  // twenty-unit plane, which is nothing to resample on a frame.
  static SAMPLES_PER_UNIT = 8;

  static DURATION = 1200;

  constructor({
    plane,
    fn,
    points = [],
    color = theme.line,
    width = Plot.WIDTH,
    samplesPerUnit = Plot.SAMPLES_PER_UNIT,
    hitTolerance,
  }) {
    super();
    this.plane = plane;
    this.color = color;
    this.samplesPerUnit = samplesPerUnit;

    // **Not `this.width`.** A `Container`'s `width` is a Pixi accessor that
    // *scales the object* to match, so assigning a stroke weight to it would
    // silently squash the plot to two pixels across.
    this.strokeWidth = width;

    this._stroke = new Graphics();
    this.addChild(this._stroke);

    // **The points are watched, not owned.** They are marks on the *plane* and
    // are parented by whoever put them there, which is also what decides whether
    // they sit over the line or under it. All this holds is the list and the
    // verdict — see `_computeHits`.
    this._points = [...points];
    this._tolerance = hitTolerance;

    this._progress = 0;
    this.setFunction(fn);
  }

  // **Why the plot fills a point and the point does not fill itself.** Whether a
  // line meets a coordinate is a fact about the *line*, and this is the only
  // object that knows where the line actually goes: which stretches got clipped
  // at the frame, where the pen has reached, and how wide the stroke is. A point
  // asked to decide for itself would have to be handed all three and would then
  // be a second copy of this file.
  addPoint(point) {
    this._points.push(point);
    this._hits = this._computeHits();
    this._redraw();
    return point;
  }

  get points() {
    return this._points;
  }

  // **How near counts as met, in plane units — and it is derived rather than
  // chosen.** A point is filled when the drawn line would *cover* it, so the
  // tolerance is the stroke's own half-width converted back into units: at 2px
  // on a 32px unit that is one pixel either way, which passes an exact hit and
  // fails everything else. Choosing a number here instead would be inventing a
  // rule about arithmetic; this one is a fact about the drawing.
  get hitTolerance() {
    return this._tolerance ?? this.strokeWidth / 2 / this.plane.unit;
  }

  // The x at which the line meets each point it meets at all, keyed by point.
  // Three ways to miss: off the paper, off the line, or on a stretch of line
  // that never gets drawn because it was clipped at the frame.
  _computeHits() {
    const hits = new Map();

    for (const point of this._points) {
      const { x, y } = point.coordinate;

      if (!this.plane.contains(x, y)) continue;
      if (!this._span || x < this._span.from || x > this._span.to) continue;

      const at = this.fn(x);
      if (!Number.isFinite(at) || Math.abs(at - y) > this.hitTolerance) continue;

      hits.set(point, x);
    }

    return hits;
  }

  // Swapping the function resamples and redraws at whatever progress is showing,
  // so a plane can be asked a different question without being rebuilt.
  setFunction(fn) {
    this.fn = fn;
    this._runs = this._sample();
    this._hits = this._computeHits(); // after `_sample`, which is what sets `_span`
    this._redraw();
    return this;
  }

  get progress() {
    return this._progress;
  }

  set progress(value) {
    this._progress = Math.min(1, Math.max(0, value));
    this._redraw();
  }

  // The pen. `tween` reads and writes `progress` through the accessors above, so
  // this is the whole of the animation — the ease is the board's usual ease-out,
  // which reads as a stroke laid down quickly and settled at its end.
  async draw({ duration = Plot.DURATION } = {}) {
    this.progress = 0;
    await tween(this, { progress: 1 }, duration);
  }

  clear() {
    this.progress = 0;
  }

  show() {
    this.progress = 1;
  }

  // Where the drawing starts and stops, in x. **Not the plane's domain**: see
  // `_redraw`, which is the only thing that reads it.
  get span() {
    return this._span;
  }

  // ------------------------------------------------------------- the sampling
  //
  // The curve as **runs** — one array of points per stretch that is inside the
  // plane. A function that leaves the top of the paper and comes back is two
  // runs with a gap, not one line drawn across the outside; and where it leaves,
  // the run ends **on the boundary** rather than at the last sample before it,
  // so the drawing stops at the edge of the plane instead of short of it.
  _sample() {
    const steps = Math.max(1, Math.round((this.plane.xMax - this.plane.xMin) * this.samplesPerUnit));
    const step = (this.plane.xMax - this.plane.xMin) / steps;

    const runs = [];
    let run = null;
    let previous = null;

    for (let i = 0; i <= steps; i++) {
      const x = i === steps ? this.plane.xMax : this.plane.xMin + i * step;
      const y = this.fn(x);
      const point = { x, y };
      const inside = Number.isFinite(y) && y >= this.plane.yMin && y <= this.plane.yMax;

      if (inside) {
        if (!run) {
          run = [];
          runs.push(run);
          if (previous && Number.isFinite(previous.y)) run.push(this._crossing(previous, point));
        }
        run.push(point);
      } else if (run) {
        if (Number.isFinite(y)) run.push(this._crossing(previous, point));
        run = null;
      }

      previous = point;
    }

    const last = runs[runs.length - 1];
    this._span = runs.length ? { from: runs[0][0].x, to: last[last.length - 1].x } : null;

    return runs;
  }

  // Where the segment `a → b` meets the bound it crosses. Linear between the two
  // samples, which is what the polyline itself is between them — a smarter solve
  // would put the join somewhere the drawn line does not go.
  _crossing(a, b) {
    const outside = a.y > this.plane.yMax || a.y < this.plane.yMin ? a : b;
    const bound = outside.y > this.plane.yMax ? this.plane.yMax : this.plane.yMin;
    const span = b.y - a.y;

    if (span === 0) return { x: b.x, y: bound };

    const t = Math.min(1, Math.max(0, (bound - a.y) / span));
    return { x: a.x + (b.x - a.x) * t, y: bound };
  }

  // ------------------------------------------------------------- the drawing

  // **The pen is parameterised over what is drawn, not over the domain**, and
  // that is the difference between an animation that finishes and one that
  // trails off. `y = x + 3` leaves this plane through the *top* at x = 7, so
  // three of its twenty units are paper the line never reaches — against the
  // domain, the stroke would be complete at 85% and the last beat of the tween
  // would be a pen travelling over paper it can no longer mark. Against the
  // span, the line lands on the frame exactly as the tween settles.
  //
  // Gaps *inside* the span are still crossed in real time, which is right: a
  // function that leaves the top and comes back has a pause in the middle of its
  // drawing, and the pause is how long it was away.
  _redraw() {
    this._stroke.clear();

    if (this._progress <= 0 || !this._span) {
      for (const point of this._points) point.empty();
      return;
    }

    const cut = this._span.from + (this._span.to - this._span.from) * this._progress;
    let drawn = false;

    // **A point fills as the pen reaches it, not when the stroke finishes.** The
    // cut is the pen, so this is the same comparison the drawing itself is made
    // of — and it runs in both directions, so scrubbing `progress` backwards
    // empties them again. A point the line never meets has no entry and is
    // emptied on every pass, which is what keeps it open through a whole run.
    for (const point of this._points) {
      const hit = this._hits.get(point);
      if (hit !== undefined && hit <= cut) point.fill();
      else point.empty();
    }

    for (const run of this._runs) {
      const points = this._upTo(run, cut);
      if (points.length < 2) continue;

      const start = this.plane.pointAt(points[0].x, points[0].y);
      this._stroke.moveTo(start.x, start.y);

      for (let i = 1; i < points.length; i++) {
        const at = this.plane.pointAt(points[i].x, points[i].y);
        this._stroke.lineTo(at.x, at.y);
      }

      drawn = true;
    }

    // One stroke for every run. A `Graphics` with no path in it throws nothing,
    // but it also has nothing to weigh, so the flag keeps the call honest.
    if (drawn) {
      this._stroke.stroke({
        width: this.strokeWidth,
        color: this.color,
        cap: 'round',
        join: 'round',
      });
    }
  }

  // The part of one run the pen has reached, ending **exactly at the cut**
  // rather than at the last sample before it. Without the interpolated last
  // point the line would advance in sample-sized jerks, which at eight a unit is
  // visible.
  _upTo(run, cut) {
    const points = [];

    for (let i = 0; i < run.length; i++) {
      const point = run[i];

      if (point.x <= cut) {
        points.push(point);
        continue;
      }

      const previous = run[i - 1];
      if (previous) {
        const t = (cut - previous.x) / (point.x - previous.x);
        points.push({ x: cut, y: previous.y + (point.y - previous.y) * t });
      }
      break;
    }

    return points;
  }
}
