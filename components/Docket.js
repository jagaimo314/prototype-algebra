import { Graphics } from 'pixi.js';
import { Tile } from './Tile.js';
import { theme } from '../theme.js';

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
// A Tile. Tile requires a power-of-two `unitSize` and throws otherwise — which
// is why Crate is not a Tile — and `SIZE` satisfies it, so subclassing buys the
// stage-level drag-follow that already handles the scaled board correctly.
//
// Emits `dockettapped` when it is clicked and `tiledragend` when it is dragged
// and dropped. Never both: see `_onDragEnd`.
export class Docket extends Tile {
  // 128, and a power of two, so Tile's constructor check is satisfied. The same
  // size a MachineTile is, and for the same reason: a ruled border and a run
  // drawn inside it need room before they read as a drawing rather than as a
  // pale rectangle.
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

  constructor(stage) {
    super(stage, { unitSize: Docket.SIZE, color: theme.sheet });

    this._pressedAt = null;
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
