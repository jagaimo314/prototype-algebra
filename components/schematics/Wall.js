import { Container, Graphics } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { theme } from '../../theme.js';

// **One side of an equation, drawn.** A vertical rule dividing the sheet, with a pipe through
// it at deck level — and the pipe is two horizontal strokes and nothing else, so it reads as
// an `=` lying in the rule. Left of it is an expression; right of it is what that came to.
//
// Local origin is **the bore's mouth on the rule, at deck level**, so a wall takes the deck's
// own datum unmodified the way a `Crate` takes a cell centre.
//
// It was `Tally`'s to draw, and the `Tally` still draws one — by composing this. The second
// wall is what forced the split: solving `3x = 15` puts the answer *between* two of them, the
// `=` it came out of and the `=` it is about to go back through, and two drawings of the same
// glyph would be two things to keep in step. See `test/inverse.html`.
export class Wall extends Container {
  // **The pipe is a glyph before it is an aperture, so it is drawn as one.** At the rule's own
  // weight the two strokes read as the edges of an opening — a mouth cut in a line — and the
  // whole point of them is that they read as an `=`. Bars carry that; hairlines do not.
  //
  // It is thick enough to **overlap what passes through**, and that is accepted: a box
  // crossing is `BORE` tall against strokes centred `BORE` apart, so it runs under half a
  // stroke at each edge. The alternative is opening the aperture to clear the ink, which would
  // put the two bars further apart than an `=` sets them and lose the reading this exists for.
  static PIPE_WIDTH = 6;

  // **Lighter than the pipe, on purpose.** The two once matched, so that the rule and its
  // aperture read as one object; the pipe is now the heavier precisely so it does *not* — an
  // `=` set at the same weight as the line it interrupts reads as part of that line rather
  // than as a glyph lying in it.
  static RULE_WIDTH = 2.2;

  // The aperture is cut to the cargo, from the same constant a machine's mouth is — so a box
  // reads as fitting the opening it travels through wherever it meets one.
  static BORE = Crate.HEIGHT;

  // `rise` and `depth` are how far the rule runs above and below the deck; `reach` is how far
  // the pipe's strokes run either side of it.
  constructor({ rise, depth, reach }) {
    super();

    this.rise = rise;
    this.depth = depth;
    this.reach = reach;

    this._drawRule();
    this._drawPipe();
  }

  // Where a box crosses, in the parent's space. The origin *is* the bore, so this is the
  // container's own x.
  get boreX() {
    return this.x;
  }

  // Where a box **stops before crossing** — the mouth, which is wherever the strokes start.
  // Read off `reach` rather than picked, so the stop line follows the drawing if the pipe ever
  // changes.
  get mouthX() {
    return this.x - this.reach;
  }

  // **Broken at the bore.** A continuous line with two ticks across it is not an equals sign,
  // and the break is what makes the reading.
  _drawRule() {
    const rule = new Graphics()
      .moveTo(0, -this.rise)
      .lineTo(0, -Wall.BORE)
      .moveTo(0, 0)
      .lineTo(0, this.depth)
      .stroke({ width: Wall.RULE_WIDTH, color: theme.line });

    this.addChild(rule);
  }

  // Two strokes, and **nothing else in the aperture** — no flange, no stub, no barrel. A
  // machine's mouth has all three, and all three are exactly what would stop this reading as a
  // glyph.
  //
  // Neither stroke is placed by eye. The lower one is the run's own deck datum carried through
  // the wall; the upper one is one box above it, which is the same aperture
  // `MachineDrawing.PORT_HEIGHT` cuts, from the same constant.
  _drawPipe() {
    const pipe = new Graphics()
      .moveTo(-this.reach, -Wall.BORE)
      .lineTo(this.reach, -Wall.BORE)
      .moveTo(-this.reach, 0)
      .lineTo(this.reach, 0)
      .stroke({ width: Wall.PIPE_WIDTH, color: theme.line });

    this.addChild(pipe);
  }
}
