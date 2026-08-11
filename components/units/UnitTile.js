import { Tile } from '../Tile.js';
import { theme } from '../../theme.js';

export class UnitTile extends Tile {
  // **Exactly a Crate**, and that is the point rather than a coincidence.
  //
  // A unit used to be three quarters of a crate, so that a carrier worth one
  // read as smaller than a crate carrying an unknown. The Tally ended that: it
  // weighs what comes off the run in courses of five and drops its plate by one
  // box each time, and a plate whose step depends on which kind of thing
  // happened to land on it is not a scale. One box, one step, one course —
  // whatever the box is carrying.
  //
  // So the two are told apart by their *drawing* and not their size: a unit is a
  // hatched box with a ground edge, a crate is a paper panel with a frame, a
  // brace and a stencil. Match Crate.HEIGHT if either ever moves again.
  static SIZE = 32;
  static DEFAULT_COLOR = theme.carrier;

  // ------------------------------------------------------------- the chamfer
  //
  // **What a box looks like: a band ground off round a square field, mitred into
  // the corners, with 45° hatching inside it.**
  //
  // A unit used to be a solid block of ink — `Tile`'s default paint — and it was
  // the only carrier on the board that was not line art. Everything it stands
  // beside is: the machine is a hatched body with an outlined plate, a crate is a
  // paper panel with rails and posts. Three things the ink square cost, and the
  // chamfer is chosen against them:
  //
  //   **A flush row was one bar.** `HopperLoad` stacks boxes edge to edge and
  //   `Consist` lays them side by side, and solid ink against solid ink has no
  //   join. A box with a margin of its own draws the join itself.
  //   **The sign was carried by colour alone**, and by solid-against-hollow —
  //   which said the wrong thing, because *hollow* means **pending** on this
  //   board (`Operand`'s held boxes) and a minus-one on the deck has been
  //   delivered. Now both signs wear this drawing and **the sign is the direction
  //   the hatching leans**: a positive rises, a negative falls, which is the
  //   drafting convention for two parts in section that are not the same part.
  //   **It could not be drawn in part.** Hatching runs out where the material
  //   does; a fill has to be measured to a level.
  //
  // **The band is `Crate.FRAME_INSET`**, written down here rather than imported —
  // exactly the way `SIZE` is `Crate.HEIGHT` written down. A crate's rails stand
  // that far in, so a unit beside a crate has its structure on the same line.
  // Move both together.
  //
  // **The marks are static and fill nothing.** `paintBox` draws a box wherever
  // one is needed and is not a draggable tile — a machine's hopper, a bench —
  // and it leaves the stock to its caller, which is what lets a negative stay
  // hollow for its `hitArea` while this tile puts paper behind its hatching.
  //
  // **One alternative was drawn and is kept on file: `stock`.** The same material
  // *cut to length* rather than framed — a length of bar seen side on, hatched
  // through the middle at a denser step (3), a clear band about 7px at either end
  // with a `DETAIL_WIDTH` rule where the two meet, and no margin top or bottom,
  // so the material runs off the box's upper and lower edges. It says something
  // this drawing does not: that a unit is cut from a supply rather than being a
  // finished part. Worth reaching for if a box ever has to read as *part of* a
  // quantity rather than as one of them.
  static BAND = 5;

  static OUTLINE_WIDTH = 2.2; // the silhouette — Crate.OUTLINE_WIDTH
  static DETAIL_WIDTH = 1.3; // the core's own edge — Crate.DETAIL_WIDTH
  static HAIRLINE_WIDTH = 0.9; // hatching and mitres — MachineDrawing's
  // The thinnest line this sheet draws, and the floor every width above scales
  // down to: a true miniature of a 32px box would put the hatching under half a
  // pixel, and a line that faint is not a line, it is a smudge.
  static MIN_LINE_WIDTH = 0.9;

  // Nine or ten diagonals across a 22px face — hatching rather than a texture or
  // three stray marks. **Both signs hatch at this step**: the lean is the whole
  // of the difference between them, and a box that was also denser or sparser
  // would be saying it twice.
  static HATCH_STEP = 4;
  static HATCH_ALPHA = 0.55; // the machine's own hatch alpha, near enough

  // Which way the hatching leans. `RISING` is the positive's, `FALLING` the
  // negative's, and the opposition is the whole reason they are named.
  static LEAN = { RISING: 'rising', FALLING: 'falling' };

  constructor(stage, { color = UnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { unitSize: UnitTile.SIZE, color });
  }

  // Paper first, then the marks. The stock is what makes a positive box occlude
  // whatever it is standing over — a belt's flights, another box mid-fold — and
  // it is the caller's job rather than `paintBox`'s for exactly that reason.
  //
  // Called from `Tile`'s constructor (via `_createVisual`) and again by
  // `setColor`, so it has to be a pure painter: everything goes into the one
  // `Graphics` it is handed, and nothing here is a child that a `clear()` would
  // leave behind.
  _paintVisual(graphics, color) {
    graphics.rect(0, 0, this.unitSize, this.unitSize).fill(theme.sheet);
    UnitTile.paintBox(graphics, this.unitSize, color);
  }

  // Line weights and the hatch step scale with `size` and are floored, so a small
  // box is a true miniature rather than a box wearing a full-size outline. Every
  // one of them is overridable through `marks`, which is how the negative asks
  // for the other lean without forking the drawing.
  //
  // `mitreOverhang` is how far outside the field's own corners the mitres start.
  // It is 0 for a box drawn on its own; a caller nesting this inside something
  // else passes the distance to that frame, so the diagonals reach the outer
  // corner rather than stopping in mid-air.
  static paintBox(graphics, size, color = UnitTile.DEFAULT_COLOR, marks = {}) {
    const { BAND, OUTLINE_WIDTH, DETAIL_WIDTH, HAIRLINE_WIDTH, MIN_LINE_WIDTH, HATCH_STEP, HATCH_ALPHA, LEAN } = UnitTile;
    const ratio = size / UnitTile.SIZE;

    const {
      band = BAND * ratio,
      outlineWidth = Math.max(MIN_LINE_WIDTH, OUTLINE_WIDTH * ratio),
      detailWidth = Math.max(MIN_LINE_WIDTH, DETAIL_WIDTH * ratio),
      hairlineWidth = Math.max(MIN_LINE_WIDTH, HAIRLINE_WIDTH * ratio),
      hatchStep = HATCH_STEP * ratio,
      hatchAlpha = HATCH_ALPHA,
      lean = LEAN.RISING,
      mitreOverhang = 0,
    } = marks;

    const inner = size - 2 * band;

    UnitTile.hatchSquare(graphics, band, band, inner, {
      lean,
      step: hatchStep,
      width: hairlineWidth,
      color,
      alpha: hatchAlpha,
    });

    // The mitres are what make the band read as a ground edge rather than as a
    // second square drawn inside the first.
    const out = mitreOverhang;
    graphics
      .moveTo(-out, -out).lineTo(band, band)
      .moveTo(size + out, -out).lineTo(size - band, band)
      .moveTo(size + out, size + out).lineTo(size - band, size - band)
      .moveTo(-out, size + out).lineTo(band, size - band)
      .stroke({ width: hairlineWidth, color });

    // The core's edge closes the hatching off, and the silhouette closes the
    // box — both after, so each sits over the ends of what runs under it. The
    // order `MachineDrawing` draws a hatched body in.
    graphics.rect(band, band, inner, inner).stroke({ width: detailWidth, color });
    graphics.rect(0, 0, size, size).stroke({ width: outlineWidth, color, join: 'round' });
  }

  // 45° hatching computed to the square's own edges rather than drawn long and
  // masked. A fixed square needs no clip, and staying maskless is what keeps
  // `paintBox` a pure painter that `setColor` can re-run — `MachineDrawing` only
  // masks because its body's height changes underneath it.
  //
  //   RISING   `x + y = c`, entering at `x = max(0, c - size)` and leaving at
  //            `x = min(size, c)`.
  //   FALLING  `y = x + b`, entering at `(0, b)` and leaving at `(size - b, size)`
  //            when `b` is positive, and at `(-b, 0)` to `(size, size + b)` when
  //            it is not.
  static hatchSquare(graphics, x, y, size, { lean, step, width, color, alpha }) {
    if (lean === UnitTile.LEAN.FALLING) {
      for (let b = -size + step; b < size; b += step) {
        if (b >= 0) graphics.moveTo(x, y + b).lineTo(x + size - b, y + size);
        else graphics.moveTo(x - b, y).lineTo(x + size, y + size + b);
      }
    } else {
      for (let c = step; c < 2 * size; c += step) {
        const x1 = Math.max(0, c - size);
        const x2 = Math.min(size, c);
        graphics.moveTo(x + x1, y + c - x1).lineTo(x + x2, y + c - x2);
      }
    }

    graphics.stroke({ width, color, alpha });
  }
}
