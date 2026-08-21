import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// **The divisions of a box, dashed** — the marks that say where it would come apart.
//
// Parameterised by `parts` rather than by a divisor, because the two readings of `÷`
// disagree about the divisor and agree about this: `÷2` sharing a box into halves and
// `÷½` measuring a box in half-boxes both score it once, down the middle. What this draws
// is the scoring; what it *means* belongs to the caller.
//
// **Dashed and solid say different things on this board**: dashed is where a box *could*
// come apart, solid is where it *did*. So a level line is the caller's job and never
// appears here, and a mark that would land on one is skipped rather than drawn under it.
//
// `overInk` is the solid-carrier case, and it is not a preference. `theme.carrier` and
// `theme.line` are the **same value**, so an ink mark on a `UnitTile` is invisible: a mark
// standing over material is drawn in the sheet's own stock and reads as a perforation cut
// through the box, and one standing over the empty part of a footprint has paper behind it
// and has to go back to ink.
export class CutMarks extends Container {
  static DASH = { on: 4, off: 3 };

  // The sheet's detail weight, declared rather than imported: `Crate`, `MachineDrawing` and
  // `DriveLever` each state the same 1.3 for the same reason, and one number is not worth a
  // dependency between drawings.
  static LINE_WIDTH = 1.3;

  // A mark sits back against the crate's own solid brace, so the two read as different
  // marks rather than as one drawing at two weights. Over a solid carrier it does not: it
  // is already fighting an ink field and needs everything it has.
  static ALPHA = 0.7;

  // `color` is the ink the marks are cut in, and it exists so a **negative** part-box can
  // cut its own in red. A part-box states its sign with its stroke, and the cut marks are
  // part of that stroke — leaving them at `theme.line` would give a red box black dashes,
  // which is the sign stated by some of the drawing and not the rest.
  //
  // It does not apply over material: a mark crossing the solid part of a box is drawn in
  // the **paper's** stock whatever colour the box is, because there it is a cut showing
  // through ink rather than a line on paper.
  constructor({
    parts = 1,
    width,
    height,
    left = 0,
    top = 0,
    level = Infinity,
    overInk = false,
    color = theme.line,
  } = {}) {
    super();

    for (let i = 1; i < parts; i++) {
      const x = left + (width * i) / parts;
      if (Math.abs(x - level) < 0.01) continue;

      const overMaterial = overInk && x < level;

      const mark = new Graphics();
      CutMarks.dashedLine(mark, x, top, x, top + height);
      mark.stroke({
        width: CutMarks.LINE_WIDTH,
        color: overMaterial ? theme.sheet : color,
        alpha: overMaterial ? 1 : CutMarks.ALPHA,
      });

      this.addChild(mark);
    }
  }

  // Pixi has no dashed stroke, so a dash is a run of short segments emitted along the line
  // and stroked in one pass — the same way `MachineDrawing` builds its hatching out of
  // individual lines. Exposed because the division bench draws dashed footprints with it too.
  static dashedLine(g, x1, y1, x2, y2) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;

    for (let at = 0; at < length; at += CutMarks.DASH.on + CutMarks.DASH.off) {
      const end = Math.min(at + CutMarks.DASH.on, length);
      g.moveTo(x1 + ux * at, y1 + uy * at).lineTo(x1 + ux * end, y1 + uy * end);
    }
  }
}
