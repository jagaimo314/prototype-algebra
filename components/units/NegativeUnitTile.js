import { Rectangle } from 'pixi.js';
import { UnitTile } from './UnitTile.js';
import { theme } from '../../theme.js';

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

  // The thinnest line this sheet draws — `MachineDrawing.HAIRLINE_WIDTH`, not
  // imported because a carrier has no business reaching into the machine. It is
  // the floor `paintBox` scales down to: a true miniature of a 32px box would put
  // the hatching under half a pixel, and a line that faint is not hatching, it is
  // a smudge.
  static MIN_LINE_WIDTH = 0.9;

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

  // **The drawing, on its own** — a static painter, so a negative box can be put
  // somewhere that is not a draggable tile without a second copy of these marks
  // existing. `HopperLoad` needs one at a fifth the size to stand in a machine's
  // throat; that is the same box smaller, not a new one.
  //
  // Line weights and the hatch step scale with `size`, so a small box is a true
  // miniature rather than a box wearing a full-size outline — with a floor at
  // `MIN_LINE_WIDTH`, below which the hatching stops reading as hatching. A
  // caller that wants different marks passes them; nothing does yet, and the
  // overrides exist so tuning the small case is one line rather than a fork.
  static paintBox(graphics, size, color = NegativeUnitTile.DEFAULT_COLOR, marks = {}) {
    const { OUTLINE_WIDTH, HATCH_WIDTH, HATCH_STEP, MIN_LINE_WIDTH } = NegativeUnitTile;
    const ratio = size / UnitTile.SIZE;

    const {
      outlineWidth = Math.max(MIN_LINE_WIDTH, OUTLINE_WIDTH * ratio),
      hatchWidth = Math.max(MIN_LINE_WIDTH, HATCH_WIDTH * ratio),
      hatchStep = HATCH_STEP * ratio,
    } = marks;

    // The diagonals are computed to the square's own edges instead of being drawn
    // long and masked, which is what `MachineDrawing` has to do for a body whose
    // height changes under it. A square needs no mask: a 45° line `y = x + b`
    // enters at `(0, b)` and leaves at `(size - b, size)` when `b` is positive,
    // and enters at `(-b, 0)` and leaves at `(size, size + b)` when it is not.
    // Keeping it maskless is what keeps the caller a pure painter.
    for (let b = -size + hatchStep; b < size; b += hatchStep) {
      if (b >= 0) graphics.moveTo(0, b).lineTo(size - b, size);
      else graphics.moveTo(-b, 0).lineTo(size, size + b);
    }
    graphics.stroke({ width: hatchWidth, color });

    // Last, so the box's own edges sit over the ends of the hatching rather than
    // under them — the same order `MachineDrawing` draws a hatched body in.
    graphics.rect(0, 0, size, size).stroke({ width: outlineWidth, color });
  }

  // Replaces `Tile`'s filled square outright rather than drawing over it. Called
  // from `Tile`'s constructor (via `_createVisual`) and again by `setColor`, so it
  // has to be a pure painter — everything it draws goes into the one `Graphics`
  // it is handed, and nothing here is a child that a `clear()` would leave
  // behind.
  _paintVisual(graphics, color) {
    NegativeUnitTile.paintBox(graphics, this.unitSize, color);
  }
}
