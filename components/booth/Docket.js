import { Graphics } from 'pixi.js';
import { CutMarks } from '../units/CutMarks.js';
import { Tile } from '../Tile.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **DEPRECATED: nothing builds a Docket any more.** `Printer` replaced it — the
// drawing lives inside a machine's case now, and the miniature board this class
// painted is painted on that machine's platen instead (`Printer._paintPlaten`,
// which is this file's `_paintRun` at twice the authored size).
//
// It is kept for the same reason `Monitor` is: it is a finished drawing with a
// worked-out argument attached to it, and the argument is the part that would be
// expensive to have twice. Two things in it are still live claims about the game
// and neither moved when the docket did — **the small thing and the big thing
// have to be the same thing** (`ASPECT`, now `Printer.ASPECT`), and **a tap is not
// a zero-distance drag** (`TAP_SLOP` and `_onDragEnd`, which is the only place on
// this board that has ever had to tell the two apart). If a tappable sheet of
// paper ever comes back, it comes back from here.
//
// Everything below is as it was.
//
// The one thing on the desk: the work order, drawn as the drawing it opens.
//
// It is a **miniature of the schematic sheet** — paper stock, ruled border, and the run
// as it will be standing when the sheet opens — and not a generic folded page, because
// tapping it scales this composition up into the board itself. The lift only reads as
// picking a drawing up if the small thing and the big thing are the same thing.
//
// **What is drawn on it is the work order.** The docket takes the request's `in` and
// stands *that* on the belt: a crate for an unknown, a unit for a one, in a `Consist`'s
// own order (crates then units) and capped at three so it stays a drawing rather than a
// readout. So two requests do not get the same docket, and the thing lying on the desk is
// already a picture of the board the player is about to be handed.
//
// The rest of it is the opening board and nothing else: an **empty station** beside the
// cargo, because that is what an unbuilt run looks like, and the sheet's **key mark** only
// when there is an unknown for a `VariableLegend` to be about. Deliberately no machine —
// the player has not placed one yet, and a docket showing one would be a picture of an
// answer.
//
// It is also the only line-art object in a room drawn in flat blocked colour,
// which is what makes it obvious that it is the thing to touch. No arrow, no
// glow, no caption: it simply does not belong to the room.
//
// A Tile, for the stage-level drag-follow that already handles the scaled board
// correctly.
//
// Emits `dockettapped` when it is clicked and `tiledragend` when it is dragged
// and dropped. Never both: see `_onDragEnd`.
export class Docket extends Tile {
  // **The docket is the board's own shape, and that is not a taste.** `booth.js` lifts
  // the drawing by scaling the *whole board* down to `Docket.WIDTH / BOARD.width` — so at
  // the moment the lift starts, the thing flying out of the docket is 1280 x 800 at that
  // scale. While this was square that came to 128 x 80 emerging from a 128 x 128 sheet:
  // the small thing and the big thing were not the same thing, which is the one claim the
  // whole transition rests on. At `ASPECT` they are the same rectangle exactly.
  //
  // **`ASPECT` has to stay `BOARD.width / BOARD.height`.** It is written here rather than
  // imported because no component reads `layout.js` — the board's coordinates belong to the
  // entry scripts and the scenes — so `booth.js` asserts the two agree at the one place
  // that knows both.
  static ASPECT = 1.6;

  // A ruled border and a run drawn inside it need room before they read as a drawing rather
  // than as a pale rectangle. 128 square was where that landed, then 160 × 100 once the
  // sheet took the board's shape, and 240 × 150 now — half as big again, which is what puts
  // the cargo and the empty station beside it at a size a reader can take in across a room
  // rather than lean into.
  //
  // **Everything inside is authored in NOMINAL units and scales with this**, so the only
  // thing a resize costs is a look at the line weights: at this width the ratio is 3.75, so
  // the sheet's own border is drawn at 6px against the ~2.2 the real `Sheet` and
  // `MachineDrawing` use. A miniature heavier than the thing it is a miniature *of* is the
  // failure mode to watch for if it grows again.
  static WIDTH = 240;
  static HEIGHT = Docket.WIDTH / Docket.ASPECT;

  // How far the pointer may travel between press and release and still count as
  // a click. Measured in **screen** pixels — event.global is renderer space, so
  // this stays the same physical distance whatever the board is scaled to.
  static TAP_SLOP = 6;

  // Authored against a 64 x 40 box — the board's own proportions — and scaled to whatever
  // `WIDTH` is, the way MachineDrawing authors against its NOMINAL. Line weights scale with
  // it, so resizing the docket gives a bigger drawing rather than the same hairlines on a
  // bigger sheet. One ratio serves both axes because the box and the docket are the same
  // shape; that is the point of authoring in the board's proportions rather than a square.
  static NOMINAL = { width: 64, height: 40 };

  static BORDER_INSET = 5;
  static OUTLINE_WIDTH = 1.6;

  // **The run, authored in NOMINAL units.** The band is drawn the way `ConveyorBelt` draws
  // it — a closed stadium wrapped around a barrel at each end, with the **deck as its top
  // edge** — because that is the silhouette the sheet opens onto. `barrel` is the face
  // inside the band, at the same fraction of `radius` that `BARREL_RADIUS` is of
  // `OUTER_RADIUS` on the board.
  //
  // No idlers and no rotation arrow: at this size they are a smudge, and the two barrel
  // faces are already the smallest detail that says *conveyor* rather than *line*.
  static RUN = { left: 8, right: 56, deck: 26, radius: 4, barrel: 2.8 };

  // What stands on it. `max` is a cap on the *drawing*, not on the request — three boxes
  // says "a row of this kind" and a fourth says nothing a third did not.
  static CARGO = { box: 7, max: 3 };

  // The empty station beside the cargo: a dashed outline, which is what `Dropzone` draws
  // on the sheet and what the board's own "a place something goes" looks like.
  static STATION = { width: 13, height: 11, gap: 2 };

  // **The attention ring, for the first request only.** A rounded outline the
  // docket's own shape, standing off it far enough not to read as a second
  // border, that swells outward and fades — the same statement `VariableLegend`
  // and `SignalMast` both make, which is what a pulse means everywhere else on
  // this board.
  //
  // It is on the `Docket` rather than in a component of its own for the reason
  // the legend's ring is on the legend: it is a ring around *this* thing, it
  // travels with it, and it is destroyed with it — and the docket is remade for
  // every attempt, so anything holding a separate ring would have to track that.
  //
  // **The room says "touch this" by register and not by decoration**, and that is
  // still the design (the docket is the only line-art object in a blocked-colour
  // room). This does not replace it — it is a tutorial affordance the request has
  // to ask for, and no request but the first one does.
  static PULSE = { spread: 10, scale: 1.16, ms: 620, gapMs: 340, alpha: 0.85 };
  static PULSE_WIDTH = 2.4;
  static PULSE_CORNER = 4;

  // `cargo` is the request's `in` — `{ crates, units }` — and it is what the drawing on
  // the docket is *of*. Omit it and the belt is drawn empty, which is what a docket with no
  // request to state would honestly show.
  constructor(stage, { cargo = null } = {}) {
    super(stage, { unitSize: Docket.WIDTH, color: theme.sheet, cargo });

    // `unitSize` is the width and `tileHeight` the height, the same split `MachineTile`
    // makes for the one other tile on this board that is not square. Anything measuring the
    // docket's box reads both.
    this.tileHeight = Docket.HEIGHT;

    this._pressedAt = null;
    this._pulsing = false;

    // A sibling of the visual, not part of it: `Tile.setColor` clears and
    // repaints `_visual` to wash the docket with a verdict, and the ring must
    // survive that untouched.
    this._ring = this._buildRing();
  }

  // **Captured before the paint, and that is the whole reason this override exists.**
  // `Tile`'s constructor paints the visual before any field of this class could be
  // assigned, so `this._cargo = cargo` in the constructor body would run too late and the
  // first paint would draw an empty belt. Same trap `MachineTile` takes `legs` through,
  // and the reason `Tile` hands its whole option bag down rather than just the colour.
  _createVisual(options) {
    this._cargo = options.cargo ?? null;
    return super._createVisual(options);
  }

  // Authored about the docket's own centre so `scale` grows it outward from the
  // middle — the same reason `convertVariable` swaps a carrier's pivot before
  // pulsing it, solved here by drawing about the centre in the first place
  // rather than by moving anything.
  _buildRing() {
    const { spread } = Docket.PULSE;
    // A ring around a rectangle, standing `spread` off it on every side — so it is the
    // docket's own shape rather than a square, and it stays that shape while it swells
    // because `scale` grows both axes together.
    const halfWidth = this.unitSize / 2;
    const halfHeight = this.tileHeight / 2;
    const reachX = halfWidth + spread;
    const reachY = halfHeight + spread;

    const ring = new Graphics()
      .roundRect(-reachX, -reachY, reachX * 2, reachY * 2, Docket.PULSE_CORNER)
      .stroke({ width: Docket.PULSE_WIDTH, color: theme.sheet });

    ring.position.set(halfWidth, halfHeight);
    ring.alpha = 0;
    ring.eventMode = 'none';
    this.addChild(ring);

    return ring;
  }

  get pulsing() {
    return this._pulsing;
  }

  // Rings until something stops it. **Deliberately open-ended** — the pulse is
  // asking for an action, so it runs until the action happens rather than for a
  // count of beats nobody chose; `CounterScene` stops it the moment the docket is
  // tapped.
  //
  // Idempotent, so a caller may ask without first asking whether it is already
  // going, and it checks `destroyed` on every beat because the docket is thrown
  // away and remade for every attempt and a loop outliving its drawing would
  // tween a dead object.
  async pulse() {
    if (this._pulsing) return;
    this._pulsing = true;

    const { scale, ms, gapMs, alpha } = Docket.PULSE;

    while (this._pulsing && !this.destroyed) {
      this._ring.scale.set(1);
      this._ring.alpha = alpha;

      await Promise.all([
        tween(this._ring.scale, { x: scale, y: scale }, ms),
        tween(this._ring, { alpha: 0 }, ms),
      ]);

      if (!this._pulsing || this.destroyed) break;
      await wait(gapMs);
    }

    if (!this.destroyed) this._ring.alpha = 0;
  }

  stopPulse() {
    this._pulsing = false;
    if (!this.destroyed) this._ring.alpha = 0;
  }

  // Paper in `color` and ink on top of it, so Tile's own setColor washes the
  // sheet with a verdict colour without touching the drawing on it — the same
  // channel the board uses to say correct or incorrect.
  _paintVisual(graphics, color) {
    // **One ratio for both axes**, which only works because the authoring box and the
    // docket are the same shape. `tileHeight` is not read here for that reason — deriving
    // the height from the same ratio is what keeps the two from ever disagreeing.
    const width = this.unitSize;
    const ratio = width / Docket.NOMINAL.width;
    const height = Docket.NOMINAL.height * ratio;
    const inset = Docket.BORDER_INSET * ratio;

    graphics.rect(0, 0, width, height).fill(color);
    graphics
      .rect(0, 0, width, height)
      .stroke({ width: Docket.OUTLINE_WIDTH * ratio, color: theme.line });

    // The sheet's own ruled border, at this size just a second rectangle.
    graphics
      .rect(inset, inset, width - inset * 2, height - inset * 2)
      .stroke({ width: 0.8 * ratio, color: theme.line, alpha: theme.frameAlpha });

    this._paintRun(graphics, ratio);
  }

  // **The opening board, in miniature.** The belt, what the work order puts on it, the
  // empty station beside it, and the sheet's key if there is an unknown to key.
  _paintRun(graphics, ratio) {
    const { RUN, CARGO, STATION } = Docket;
    const at = (n) => n * ratio;

    const deck = at(RUN.deck);
    const radius = at(RUN.radius);
    const left = at(RUN.left);
    const right = at(RUN.right);

    // The band, as `ConveyorBelt` draws it: a closed loop wrapped around a barrel at each
    // end, the deck its top edge. Paper-filled for the same reason the real one is — the
    // loop's interior is frame, not background.
    graphics.roundRect(left, deck, right - left, radius * 2, radius).fill(theme.sheet);
    graphics
      .roundRect(left, deck, right - left, radius * 2, radius)
      .stroke({ width: 0.9 * ratio, color: theme.line, alpha: 0.85 });

    for (const x of [left + radius, right - radius]) {
      graphics
        .circle(x, deck + radius, at(RUN.barrel))
        .stroke({ width: 0.7 * ratio, color: theme.line, alpha: 0.7 });
    }

    // The cargo stands in the first cell, which on the board starts a barrel's radius in
    // from the belt's own end — so it does here.
    const box = at(CARGO.box);
    let x = left + radius;

    for (const crate of this._cargoKinds()) {
      this._paintCarrier(graphics, x, deck - box, box, crate, ratio);
      x += box;
    }

    // The station, if there is still room for one inside the run. A docket whose row fills
    // the belt simply does not draw it — a dashed outline hanging off the end would say
    // there is a station there, and there would not be.
    const stationX = x + at(STATION.gap);
    const stationWidth = at(STATION.width);

    if (stationX + stationWidth <= right - radius) {
      this._paintStation(graphics, stationX, deck - at(STATION.height), stationWidth, at(STATION.height), ratio);
    }

  }

  // **What the work order puts on the belt**, as `true` for a crate and `false` for a
  // unit — crates first and units after, which is a `Consist`'s own order, so the little
  // row reads the way the big one will.
  //
  // Counts are floored and their signs dropped: a docket is a picture of *what kind of
  // thing is being asked about* rather than a statement of a value, and the note lying
  // across its corner is where the value is actually said.
  _cargoKinds() {
    const { crates = 0, units = 0 } = this._cargo ?? {};

    return [
      ...Array(Math.floor(Math.abs(crates))).fill(true),
      ...Array(Math.floor(Math.abs(units))).fill(false),
    ].slice(0, Docket.CARGO.max);
  }

  // One box standing on the deck. **The same two marks the press's readout tells these
  // apart by**, and deliberately so: a crate gets the single diagonal brace that makes a
  // box read as a crate, and a unit gets its hatched face. Both are simplifications —
  // `Crate`'s rails and `UnitTile`'s band would be three concentric squares inside
  // fourteen pixels — so what is kept is the mark that survives, which is the same
  // judgement `MultiplicationWindow.paintMark` makes at the same sort of size.
  _paintCarrier(graphics, x, y, size, crate, ratio) {
    const detail = 0.8 * ratio;

    if (crate) {
      graphics
        .moveTo(x, y + size)
        .lineTo(x + size, y)
        .stroke({ width: detail, color: theme.line, cap: 'round' });
    } else {
      UnitTile.hatchSquare(graphics, x, y, size, {
        lean: UnitTile.LEAN.RISING,
        step: size / 3,
        width: detail,
        color: theme.line,
        alpha: 0.6,
      });
    }

    graphics.rect(x, y, size, size).stroke({ width: 1 * ratio, color: theme.line });
  }

  // An empty station: the dashed outline `Dropzone` draws on the sheet, said in the dashes
  // `CutMarks` already owns rather than in a second dash routine.
  _paintStation(graphics, x, y, width, height, ratio) {
    CutMarks.dashedLine(graphics, x, y, x + width, y);
    CutMarks.dashedLine(graphics, x + width, y, x + width, y + height);
    CutMarks.dashedLine(graphics, x + width, y + height, x, y + height);
    CutMarks.dashedLine(graphics, x, y + height, x, y);

    graphics.stroke({ width: 0.8 * ratio, color: theme.line, alpha: 0.75 });
  }

  _onDragStart(event) {
    this._pressedAt = { x: event.global.x, y: event.global.y };
    super._onDragStart(event);
  }

  // Tile emits `tiledragend` on every pointerup, so on its own a click is
  // indistinguishable from a zero-distance drag. This is the only object on the
  // board that needs the two told apart, so the distinction lives here and Tile
  // is left alone.
  //
  // Tile's cleanup is repeated rather than delegated: calling super would emit
  // `tiledragend` before this could decide it was a tap, and a tap that also
  // reads as a drop would be graded as handing the customer an empty docket.
  _onDragEnd(event) {
    this._stage.off('pointermove', this._onDragMove);
    this.alpha = 1;
    this.cursor = 'grab';

    const travelled = this._pressedAt
      ? Math.hypot(event.global.x - this._pressedAt.x, event.global.y - this._pressedAt.y)
      : 0;
    this._pressedAt = null;

    if (travelled <= Docket.TAP_SLOP) {
      this.emit('dockettapped', this);
      return;
    }

    this.emit('tiledragend', this);
  }

  // The centre of the sheet, in the parent's coordinates. What the focus
  // transition grows out of, so the drawing leaves from where it was lying.
  centre() {
    return { x: this.x + this.unitSize / 2, y: this.y + this.tileHeight / 2 };
  }
}

// A bare wait. `utils/animate.js` has no equivalent, and one line here is cheaper
// than a second export nothing else asks for — the same call `SignalMast` makes.
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
