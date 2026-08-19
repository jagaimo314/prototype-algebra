import { Graphics } from 'pixi.js';
import { Tile } from '../Tile.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// The one thing on the desk: the work order, drawn as the drawing it opens.
//
// It is a **miniature of the schematic sheet** — paper stock, ruled border, a
// run and a machine on it — and not a generic folded page, because tapping it
// scales this composition up into the board itself. The lift only reads as
// picking a drawing up if the small thing and the big thing are the same thing.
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
  // A ruled border and a run drawn inside it need room before they read as a
  // drawing rather than as a pale rectangle, and 128 is where that lands. It
  // used to be justified as "the same size a MachineTile is"; machines are 96
  // now and this is unchanged, because the two were never the same requirement.
  static SIZE = 128;

  // How far the pointer may travel between press and release and still count as
  // a click. Measured in **screen** pixels — event.global is renderer space, so
  // this stays the same physical distance whatever the board is scaled to.
  static TAP_SLOP = 6;

  // Authored against a 64-unit box and scaled to whatever SIZE is, the way
  // MachineDrawing authors against its NOMINAL. Line weights scale with it, so
  // resizing the docket gives a bigger drawing rather than the same hairlines on
  // a bigger sheet.
  static NOMINAL = 64;

  static BORDER_INSET = 5;
  static OUTLINE_WIDTH = 1.6;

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

  constructor(stage) {
    super(stage, { unitSize: Docket.SIZE, color: theme.sheet });

    this._pressedAt = null;
    this._pulsing = false;

    // A sibling of the visual, not part of it: `Tile.setColor` clears and
    // repaints `_visual` to wash the docket with a verdict, and the ring must
    // survive that untouched.
    this._ring = this._buildRing();
  }

  // Authored about the docket's own centre so `scale` grows it outward from the
  // middle — the same reason `convertVariable` swaps a carrier's pivot before
  // pulsing it, solved here by drawing about the centre in the first place
  // rather than by moving anything.
  _buildRing() {
    const { spread } = Docket.PULSE;
    const half = this.unitSize / 2;
    const reach = half + spread;

    const ring = new Graphics()
      .roundRect(-reach, -reach, reach * 2, reach * 2, Docket.PULSE_CORNER)
      .stroke({ width: Docket.PULSE_WIDTH, color: theme.sheet });

    ring.position.set(half, half);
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
    const size = this.unitSize;
    const ratio = size / Docket.NOMINAL;
    const inset = Docket.BORDER_INSET * ratio;

    graphics.rect(0, 0, size, size).fill(color);
    graphics
      .rect(0, 0, size, size)
      .stroke({ width: Docket.OUTLINE_WIDTH * ratio, color: theme.line });

    // The sheet's own ruled border, at this size just a second rectangle.
    graphics
      .rect(inset, inset, size - inset * 2, size - inset * 2)
      .stroke({ width: 0.8 * ratio, color: theme.line, alpha: theme.frameAlpha });

    // A run with a machine standing in it: the board in miniature.
    const deck = size * 0.66;
    graphics
      .moveTo(size * 0.16, deck)
      .lineTo(size * 0.84, deck)
      .moveTo(size * 0.16, deck + 3 * ratio)
      .lineTo(size * 0.84, deck + 3 * ratio)
      .stroke({ width: 0.9 * ratio, color: theme.line, alpha: 0.75 });

    graphics
      .rect(size * 0.4, size * 0.34, size * 0.2, size * 0.32)
      .stroke({ width: 1 * ratio, color: theme.line, alpha: 0.85 });

    // The legend's mark, up in the top margin where the sheet keeps its key.
    graphics
      .rect(size * 0.16, size * 0.16, 4 * ratio, 4 * ratio)
      .fill({ color: theme.line, alpha: 0.7 });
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
    return { x: this.x + this.unitSize / 2, y: this.y + this.unitSize / 2 };
  }
}

// A bare wait. `utils/animate.js` has no equivalent, and one line here is cheaper
// than a second export nothing else asks for — the same call `SignalMast` makes.
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
