import { Rectangle } from 'pixi.js';
import { UnitTile } from './UnitTile.js';
import { theme } from '../theme.js';

// A carrier worth **minus one**. Exactly a `UnitTile` in every way but its
// drawing — same size, same drag behaviour, same place in a row — because the
// sign is not a different *kind* of thing on the belt, it is the same box owed
// rather than held.
//
// That is the same argument `UnitTile` makes against `Crate`: the two are told
// apart by what is drawn on them and never by how big they are, so the Tally can
// weigh a course of five whatever the five are. A negative unit is one box on
// that scale too — see the rough edge at the bottom of this file for what the
// scale does not yet know.
//
// **A positive unit is solid ink; a negative one is a red outline hatched
// through, with nothing filling it.** Solid and hollow is the same distinction
// `Operand`'s outline boxes already make on this board — a thing delivered
// against a thing owed — and the hatching is the sheet's own shorthand for a cut
// face, which is what `MachineDrawing` uses it for. Red is the only part of this
// that is new, and it is `theme.negative` rather than a hex.
export class NegativeUnitTile extends UnitTile {
  static DEFAULT_COLOR = theme.negative;

  // The outline carries the box; the hatching only has to be *read*, so it is a
  // hairline at the same weight `MachineDrawing` hatches a body with. The step is
  // relative to a 32px box: at 6 that is nine or ten diagonals, which reads as
  // hatching rather than as a texture or as three stray marks.
  static OUTLINE_WIDTH = 2;
  static HATCH_WIDTH = 0.9;
  static HATCH_STEP = 6;

  constructor(stage, { color = NegativeUnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { color });

    // **No fill means no interior to hit.** Pixi hit-tests a `Graphics` against
    // its own geometry, so a stroke-only square is only grabbable *on its lines*
    // — the tile would look draggable and mostly refuse. An explicit hitArea is
    // how `MachineTile.attachCard` states its own reach, and it is the honest fix
    // here: the box is the whole box whether or not anything is painted inside
    // it. Set after `super`, because `_createVisual` runs from `Tile`'s
    // constructor before this line could exist.
    this.hitArea = new Rectangle(0, 0, this.unitSize, this.unitSize);
  }

  // Replaces `Tile`'s filled square outright rather than drawing over it. Called
  // from `Tile`'s constructor (via `_createVisual`) and again by `setColor`, so it
  // has to be a pure painter — everything below is drawn into the one `Graphics`
  // it is handed, and nothing here is a child that a `clear()` would leave
  // behind.
  _paintVisual(graphics, color) {
    const size = this.unitSize;
    const { OUTLINE_WIDTH, HATCH_WIDTH, HATCH_STEP } = NegativeUnitTile;

    // The diagonals are computed to the square's own edges instead of being drawn
    // long and masked, which is what `MachineDrawing` has to do for a body whose
    // height changes under it. A square needs no mask: a 45° line `y = x + b`
    // enters at `(0, b)` and leaves at `(size - b, size)` when `b` is positive,
    // and enters at `(-b, 0)` and leaves at `(size, size + b)` when it is not.
    // Keeping it maskless is what keeps this method a pure painter.
    for (let b = -size + HATCH_STEP; b < size; b += HATCH_STEP) {
      if (b >= 0) graphics.moveTo(0, b).lineTo(size - b, size);
      else graphics.moveTo(-b, 0).lineTo(size, size + b);
    }
    graphics.stroke({ width: HATCH_WIDTH, color });

    // Last, so the box's own edges sit over the ends of the hatching rather than
    // under them — the same order `MachineDrawing` draws a hatched body in.
    graphics.rect(0, 0, size, size).stroke({ width: OUTLINE_WIDTH, color });
  }
}
