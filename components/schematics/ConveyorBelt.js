import { Container, Graphics, Ticker } from 'pixi.js';
import { theme } from '../../theme.js';

// A chain conveyor, drawn as line art in the same hand as MachineDrawing: a
// closed band wrapped around a barrel at each end, carrying idlers under the
// deck, and a rotation arrow on each barrel.
//
// It is drawn as a floating elevation, with no supports under it. Machines now
// stand *in* the run rather than beside it, and legs below the frame competed
// with the thing the player is actually looking at — an elevation is allowed to
// stop at the part it is about.
//
// **The run is divided into cells of a fixed pitch**, so a crate is *in* a cell rather
// than somewhere along a surface — which is what lets position be counted instead of
// measured. Everything the caller needs to place cargo comes off `cellCentre`.
//
// **That division is arithmetic, and it used to be drawn as well.** Flights — uprights
// standing proud of the deck at every cell boundary — marked it, and were once the stated
// reason this class existed rather than a plain belt. They are **gone**, along with the
// return rollers that hung under the bottom run. What states a cell now is what stands in
// one: a `Dropzone`'s dashed outline at a station, a machine filling the cell it was
// dropped into, and cargo taking `cellCentre` unmodified. An empty stretch of deck reads
// as continuous surface, which is what it is.
//
// Length is variable and expressed in cells, not pixels: `new ConveyorBelt({
// cells: 5 })` is five cells long between its two barrel axes. The drawn width
// runs a barrel radius past each axis, so the belt's own extent is
// `totalWidth`, not `span`.
//
// Local origin is the **left barrel's axis at deck level** — x grows along the
// run, y grows downward into the frame, and y = 0 is the surface cargo stands
// on. That is why a Crate placed at `cellCentre(i)` needs no vertical offset.
export class ConveyorBelt extends Container {
  // One cell is one crate is one operation. 64 rather than the grid's 32
  // because a crate has to be legible standing in one.
  static CELL_PITCH = 64;

  // The barrel's own face. Small barrels are a deliberate choice: they keep the
  // loop shallow and, where two belts meet nose to nose, keep the gap between
  // their decks short enough to cross.
  static BARREL_RADIUS = 16;

  // Depth of the chain band wrapped around the barrels.
  static BAND = 6;

  // Outer edge of the band — the belt's true extremity at each end.
  static OUTER_RADIUS = this.BARREL_RADIUS + this.BAND;

  // How far apart two belts must stand, end to end, for **a seam to consume exactly one
  // pitch** — so a run broken at a station is the same width as an unbroken one and every
  // cell keeps its place whether the run is one belt or five. See `SchematicScene`, which
  // is what relies on it: a belt of n cells standing at `BELT.x + from * pitch` puts its
  // own `cellCentre(i)` at exactly `_cellX(from + i)`.
  //
  // The argument used to be made about flights — one stood over each end barrel, so butting
  // two belts put those two only `2 * OUTER_RADIUS` apart, a visibly short cell at the
  // seam. The flights are gone and the number is unchanged, because what it was really
  // keeping true was the **cell centres**, which nothing drawn was ever needed for.
  //
  // Nothing reads this constant: the segments are placed from `layout.js` and the
  // arithmetic works out to the same thing. It is kept as the statement of a constraint
  // those positions have to go on satisfying.
  static SEAM_GAP = this.CELL_PITCH - this.OUTER_RADIUS * 2;

  static HUB_RADIUS = 5;
  static SPOKE_RADIUS = 11;
  static ROTATION_ARROW_RADIUS = 10;
  static ARROWHEAD = 5;

  // How fast the deck travels when the drums are turning, in the belt's own units
  // per second. A drawing rate rather than a physical one — it has no relationship
  // to how fast `SchematicScene` actually slides a consist, and it should not: this
  // says *the run is live*, not *your cargo is moving at this speed*.
  //
  // Chosen against the spokes rather than by eye. An X has a 90° visual period, so
  // at this speed a full cycle takes about a second and a half — slow enough to read
  // as one drum turning rather than as a flicker.
  static SURFACE_SPEED = 30;

  // The frame member inside the loop, hung below the barrel axis.
  static STRINGER = { drop: 4, height: 10 };

  static IDLER_RADIUS = 6;

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.3;
  static HAIRLINE_WIDTH = 0.9;
  static HAIRLINE_ALPHA = 0.8;
  static CENTRELINE_ALPHA = 0.55;
  static CENTRELINE_DASH = { on: 14, gap: 4, dot: 2 };

  // `direction` is which way the deck runs: 1 left to right, -1 back. It turns the
  // rotation arrow around, and — if the drums are turning (`setTurning`) — it is
  // the sign they turn by. Nothing else about the drawing changes, because nothing
  // else about a conveyor does.
  constructor({ cells, cellPitch = ConveyorBelt.CELL_PITCH, direction = 1 } = {}) {
    super();

    if (!Number.isInteger(cells) || cells < 1) {
      throw new Error(`ConveyorBelt needs a whole number of cells, got ${cells}`);
    }

    this.cells = cells;
    this.cellPitch = cellPitch;
    this.direction = Math.sign(direction) || 1;

    // The spoked faces, collected as they are drawn so `_spin` has something to
    // turn without walking the tree. Must exist before `_draw`, which fills it.
    this._drums = [];
    this._isTurning = false;

    this._draw();
  }

  // Axis to axis. The drawn belt is a barrel wider than this at each end.
  get span() {
    return this.cells * this.cellPitch;
  }

  get totalWidth() {
    return this.span + ConveyorBelt.OUTER_RADIUS * 2;
  }

  // The height of the barrel axis below the deck — also the outer radius, since
  // the deck is the band's own top surface.
  get axisY() {
    return ConveyorBelt.OUTER_RADIUS;
  }

  // Underside of the frame member, in local units. Anything standing on the
  // conveyor takes its post down to this rather than guessing at the depth.
  get stringerUnderside() {
    return this.axisY + ConveyorBelt.STRINGER.drop + ConveyorBelt.STRINGER.height;
  }

  // The lowest thing the belt draws, measured down from the deck. Anything that has to fit
  // a belt *into* something reads this rather than adding the statics up itself — see
  // `MachinationsWindow`, which stands one clear of the bottom of its bubble.
  //
  // **It is the band's underside.** It used to be the underside of a **return roller**,
  // which hung below the band, the barrels and the stringer alike; those are gone, and the
  // stringer is the only other candidate — it stops higher (`STRINGER.drop + height` is 14
  // against the band's 22), so the band is the lowest thing left.
  //
  // **Three datums that had drifted now agree**, and it is worth saying which. This is
  // `axisY + OUTER_RADIUS`, and `axisY` *is* `OUTER_RADIUS` — so it is exactly
  // `MachineDrawing.BELT_DEPTH` (`OUTER_RADIUS * 2`), the line a mounted machine takes its
  // body down to, and exactly the datum `ParenthesisPylon` measures its foot from. All
  // three were the same line already; the return rollers were the only reason this getter
  // reported a different one.
  get depth() {
    return this.axisY + ConveyorBelt.OUTER_RADIUS;
  }

  // x of the left and right barrel axes, in local units.
  get tailX() {
    return ConveyorBelt.OUTER_RADIUS;
  }

  get headX() {
    return ConveyorBelt.OUTER_RADIUS + this.span;
  }

  // The standing place for cargo in cell `i`, for i in 0..cells-1. y is the
  // deck, so a Crate — which is drawn up from its own base — takes this
  // position unmodified.
  cellCentre(i) {
    return { x: ConveyorBelt.OUTER_RADIUS + (i + 0.5) * this.cellPitch, y: 0 };
  }

  _draw() {
    // Back to front. The frame goes down first so the band, which carries an
    // opaque paper fill, reads as passing in front of it — which is what an
    // elevation of a conveyor actually looks like.
    this._drawStringer();
    this._drawAxis();
    this._drawRollers();
    this._drawBand();
    this._drawBarrels();
  }

  _drawStringer() {
    const { STRINGER, DETAIL_WIDTH } = ConveyorBelt;
    const y = this.axisY + STRINGER.drop;

    const stringer = new Graphics()
      .rect(this.tailX, y, this.span, STRINGER.height)
      .fill(theme.sheet);
    stringer
      .rect(this.tailX, y, this.span, STRINGER.height)
      .stroke({ width: DETAIL_WIDTH, color: theme.line });

    this.addChild(stringer);
  }

  // The barrel axis, in the dash-dot a drawing uses for a line of rotation.
  //
  // It runs the belt's own extent exactly rather than overrunning it, so belts
  // placed in line read as sharing one continuous axis. An overrun would make
  // two neighbours overlap their dashes at different phases, which looks like a
  // mistake rather than a convention.
  _drawAxis() {
    const { CENTRELINE_DASH: dash, HAIRLINE_WIDTH, CENTRELINE_ALPHA } = ConveyorBelt;

    const from = 0;
    const to = this.totalWidth;
    const period = dash.on + dash.gap + dash.dot + dash.gap;

    const axis = new Graphics();
    for (let x = from; x < to; x += period) {
      axis.moveTo(x, this.axisY).lineTo(Math.min(x + dash.on, to), this.axisY);
      const dotStart = x + dash.on + dash.gap;
      if (dotStart < to) axis.moveTo(dotStart, this.axisY).lineTo(Math.min(dotStart + dash.dot, to), this.axisY);
    }
    axis.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: CENTRELINE_ALPHA });

    this.addChild(axis);
  }

  // Carrying idlers under the deck, one per cell.
  //
  // **These are the only circles under the run now.** Return rollers hung below the bottom
  // run on hairline hangers, further down and a few per belt rather than one per cell; they
  // are gone, and `depth` came up to the band's underside with them. What tells the two
  // apart is where they sat: an idler is *just under the deck*, carrying it.
  _drawRollers() {
    const { BAND, IDLER_RADIUS, DETAIL_WIDTH } = ConveyorBelt;

    const idlerY = BAND + IDLER_RADIUS;
    const idlers = new Graphics();
    for (let i = 0; i < this.cells; i++) {
      idlers.circle(this.cellCentre(i).x, idlerY, IDLER_RADIUS);
    }
    idlers.fill(theme.sheet);
    idlers.stroke({ width: DETAIL_WIDTH, color: theme.line });
    this.addChild(idlers);
  }

  // The chain: one closed band around both barrels. It has to be a true ring —
  // the loop's interior shows the stringer and the rollers through it, so
  // filling the middle would erase the frame.
  //
  // Pixi has no hole fill, so the ring is built from four filled pieces: the two
  // straight runs and a half-ring at each end, each sampled as a polygon.
  _drawBand() {
    const { BAND, BARREL_RADIUS, OUTER_RADIUS, OUTLINE_WIDTH } = ConveyorBelt;
    const axis = this.axisY;

    const fill = new Graphics();
    fill.rect(this.tailX, 0, this.span, BAND);
    fill.rect(this.tailX, axis + BARREL_RADIUS, this.span, BAND);
    fill.poly(this._halfRingPoints(this.headX, axis, -Math.PI / 2, Math.PI / 2));
    fill.poly(this._halfRingPoints(this.tailX, axis, Math.PI / 2, (Math.PI * 3) / 2));
    fill.fill(theme.sheet);
    this.addChild(fill);

    const outline = new Graphics();
    this._stadium(outline, OUTER_RADIUS);
    this._stadium(outline, BARREL_RADIUS);
    outline.stroke({ width: OUTLINE_WIDTH, color: theme.line, join: 'round' });
    this.addChild(outline);
  }

  // One closed contour of the band at the given radius from the barrel axes.
  _stadium(graphics, radius) {
    const axis = this.axisY;

    graphics.moveTo(this.tailX, axis - radius);
    graphics.lineTo(this.headX, axis - radius);
    graphics.arc(this.headX, axis, radius, -Math.PI / 2, Math.PI / 2);
    graphics.lineTo(this.tailX, axis + radius);
    graphics.arc(this.tailX, axis, radius, Math.PI / 2, (Math.PI * 3) / 2);
    graphics.closePath();
  }

  // A half-ring as an explicit polygon: out along the outer arc, back along the
  // inner one.
  _halfRingPoints(cx, cy, from, to, steps = 24) {
    const { BARREL_RADIUS, OUTER_RADIUS } = ConveyorBelt;
    const points = [];

    for (let i = 0; i <= steps; i++) {
      const angle = from + ((to - from) * i) / steps;
      points.push(cx + OUTER_RADIUS * Math.cos(angle), cy + OUTER_RADIUS * Math.sin(angle));
    }
    for (let i = steps; i >= 0; i--) {
      const angle = from + ((to - from) * i) / steps;
      points.push(cx + BARREL_RADIUS * Math.cos(angle), cy + BARREL_RADIUS * Math.sin(angle));
    }

    return points;
  }

  _drawBarrels() {
    for (const x of [this.tailX, this.headX]) this.addChild(this._barrel(x));

    // Held so the run can turn it around without redrawing the belt.
    this._arrow = this._rotationArrow(this.tailX);
    this.addChild(this._arrow);
  }

  // Turn the run around. Only the rotation arrow is *redrawn*, which is the whole
  // reason the inverse is cheap — but it has to change, because a segment handing
  // an operand back upstream is genuinely running the other way and a still drawing
  // has no other way to say so. Turning drums need no redraw at all: `_spin` reads
  // `this.direction` every tick, so they reverse on their own.
  setDirection(direction) {
    const next = Math.sign(direction) || 1;
    if (next === this.direction) return;

    this.direction = next;

    this.removeChild(this._arrow);
    this._arrow.destroy({ children: true });
    this._arrow = this._rotationArrow(this.tailX);
    this.addChild(this._arrow);
  }

  // **The drum stands at its own axis**, so the part of it that turns can be drawn
  // about (0, 0) and simply rotated. Everything here used to be drawn at (cx, cy)
  // inside a container at the origin, which was fine while nothing moved and would
  // have swung the spokes around the belt's left edge the moment anything did.
  _barrel(cx) {
    const { BARREL_RADIUS, HUB_RADIUS, SPOKE_RADIUS, OUTLINE_WIDTH, DETAIL_WIDTH } = ConveyorBelt;
    const { HAIRLINE_WIDTH, HAIRLINE_ALPHA } = ConveyorBelt;

    const barrel = new Container();
    barrel.position.set(cx, this.axisY);

    const face = new Graphics().circle(0, 0, BARREL_RADIUS).fill(theme.sheet);
    face.circle(0, 0, BARREL_RADIUS).stroke({ width: OUTLINE_WIDTH, color: theme.line });
    barrel.addChild(face);

    // **The spokes are the whole of the motion, and they are the only part that
    // may be.** The face is a circle and looks identical at every angle, so
    // spinning it would cost a transform and show nothing. The hub's cross is a
    // **centre mark** — a drafting convention for where the axis is, not a feature
    // of the drum — and centre marks do not rotate.
    //
    // That leaves an X: four rays at 90° spacing, so a quarter turn is a full
    // visual cycle. Taking the hub's cross round with it would have made eight rays
    // at 45° and halved the period, which is where a spinning wheel starts to
    // strobe rather than turn.
    const spokes = new Graphics()
      .moveTo(-SPOKE_RADIUS, -SPOKE_RADIUS)
      .lineTo(SPOKE_RADIUS, SPOKE_RADIUS)
      .moveTo(SPOKE_RADIUS, -SPOKE_RADIUS)
      .lineTo(-SPOKE_RADIUS, SPOKE_RADIUS)
      .stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });
    barrel.addChild(spokes);
    this._drums.push(spokes);

    const hub = new Graphics().circle(0, 0, HUB_RADIUS).fill(theme.sheet);
    hub.circle(0, 0, HUB_RADIUS).stroke({ width: DETAIL_WIDTH, color: theme.line });
    hub
      .moveTo(-HUB_RADIUS + 1, 0)
      .lineTo(HUB_RADIUS - 1, 0)
      .moveTo(0, -HUB_RADIUS + 1)
      .lineTo(0, HUB_RADIUS - 1)
      .stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });
    barrel.addChild(hub);

    return barrel;
  }

  // **Whether the drums are turning** — the deck running, said as motion instead of
  // as an arrow.
  //
  // **Off by default**, and that is deliberate rather than lazy. A belt is drawn on
  // six pages and inside every machination bubble, and a run that turns whether or
  // not anything is being driven says the wrong thing about all of them. Wiring it
  // to `DriveLever` is the obvious next step and it is a real decision, not a line:
  // segments reverse during a fold and a spent stretch is not doing anything, so
  // *which* segments turn *when* is the question. See the rough edges.
  //
  // The rotation arrow stays. It is what a **still** drawing has, and every page
  // that never calls this still needs it.
  setTurning(turning) {
    const next = Boolean(turning);
    if (next === this._isTurning) return;

    this._isTurning = next;

    if (next) Ticker.shared.add(this._spin, this);
    else Ticker.shared.remove(this._spin, this);
  }

  get isTurning() {
    return this._isTurning;
  }

  // Surface speed over the drum's radius — so the drums turn at the rate the deck
  // they carry is travelling, rather than at a rate somebody liked. `direction` is
  // the same sign the rotation arrow reads, so a segment running backwards during a
  // fold turns backwards too, with nothing extra to keep in step.
  _spin(ticker) {
    const step =
      (ConveyorBelt.SURFACE_SPEED / ConveyorBelt.BARREL_RADIUS) *
      (ticker.deltaMS / 1000) *
      this.direction;

    for (const drum of this._drums) drum.rotation += step;
  }

  // `_rebuildSegments` destroys and redraws the whole run on every placement, so a
  // ticker listener left behind here would accumulate one per belt per drop.
  destroy(options) {
    this.setTurning(false);
    super.destroy(options);
  }

  // Which way the deck runs, said the only way a still drawing can say it: an
  // arc over the top of a barrel with a head on the leading end.
  _rotationArrow(cx) {
    const { ROTATION_ARROW_RADIUS: r, ARROWHEAD, HAIRLINE_WIDTH, HAIRLINE_ALPHA } = ConveyorBelt;
    const cy = this.axisY;

    // Both sweeps pass over the top of the barrel; they differ only in which
    // side they finish on.
    const forward = this.direction > 0;
    const start = forward ? Math.PI : 0;
    const end = forward ? (Math.PI * 11) / 6 : -(Math.PI * 5) / 6;

    const arrow = new Graphics();
    arrow.arc(cx, cy, r, start, end, !forward);
    arrow.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });

    // Tangent at the finishing end, pointing the way the surface travels.
    const tx = forward ? -Math.sin(end) : Math.sin(end);
    const ty = forward ? Math.cos(end) : -Math.cos(end);
    const tip = { x: cx + r * Math.cos(end), y: cy + r * Math.sin(end) };

    arrow
      .poly([
        tip.x + tx * ARROWHEAD,
        tip.y + ty * ARROWHEAD,
        tip.x - ty * ARROWHEAD * 0.5,
        tip.y + tx * ARROWHEAD * 0.5,
        tip.x + ty * ARROWHEAD * 0.5,
        tip.y - tx * ARROWHEAD * 0.5,
      ])
      .fill({ color: theme.line, alpha: HAIRLINE_ALPHA });

    return arrow;
  }
}
