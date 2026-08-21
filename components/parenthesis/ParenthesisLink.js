import { Container, Graphics } from 'pixi.js';
import { MachineDrawing } from '../machine/MachineDrawing.js';
import { ParenthesisPylon } from './ParenthesisPylon.js';
import { theme } from '../../theme.js';

// **What joins a pair of pylons: a tie at the ground and an arc across the top.**
//
// A parenthesis is two marks that mean one thing, and two towers standing apart
// are two things until something says otherwise. The tie says they are one piece of
// apparatus; the arc says they are one piece of apparatus *doing something*. Between
// them they turn a `(` and a `)` a metre apart into a single bracket enclosing what
// stands under it.
//
//   - **The tie** runs at the footings' own mid-height, so it leaves through the
//     side of each plate rather than hanging below it. It is a plain line and it is
//     drawn **behind** both pylons — the plates are paper-filled, so they cover its
//     two ends and it reads as coming *out of* the rectangle. It is **always there**:
//     the apparatus is bolted together whether or not anything is happening.
//   - **The arc** is a zig-zag between the two spheres, struck from crown to crown,
//     and it appears **only while the parenthesis is active** (`active`, default
//     off). That split is the whole reason the two are separate drawings rather than
//     one: the tie says *these are one piece of apparatus*, which is a permanent
//     fact, and the arc says *and it is doing its job right now*, which is not. A
//     bracket standing on a board nobody is driving has nothing to discharge.
//     Its ends tuck behind the balls for the same reason the tie's do.
//
// **Local origin is the deck at the opening pylon's centreline** — the same datum
// the pylons take, so a caller does `link.position.set(leftEdge.x, BELT.deckY)` and
// hands over `span`, the distance to the closing one. Everything vertical is read
// off `ParenthesisPylon`; this class knows only how far apart they are.
//
// **The zig-zag's pitch is fixed, not its count.** A bracket can enclose one machine
// or five, so a fixed number of kinks would stretch into a flat wave over a long
// span and a scribble over a short one. `PITCH` is what stays constant and the count
// follows — the same rule the pylon's own winding uses.
export class ParenthesisLink extends Container {
  // How long one limb of the zig-zag is, and how far it swings off the centreline.
  // The count is `span / PITCH`, rounded to an even number so the arc ends on the
  // line it started on.
  static ZIGZAG = { pitch: 15, amplitude: 5 };

  // Fewer than this and it is a kink rather than an arc, which is what a short span
  // (one machine, 96px) would otherwise get.
  static MIN_KINKS = 4;

  constructor({ span, active = false }) {
    super();

    if (!(span > 0)) throw new Error(`A parenthesis link needs a positive span, got ${span}`);

    this.span = span;

    this._drawTie();
    this._arc = this._drawArc();

    this.active = active;
  }

  // **Whether the bracket is doing its job right now.** The arc is built either way
  // and shown or hidden — it is a fixed drawing at a fixed place, so there is nothing
  // to recompute, and a caller flipping this every time a machine takes its turn
  // should not be paying for a redraw.
  get active() {
    return this._arc.visible;
  }

  set active(active) {
    this._arc.visible = Boolean(active);
  }

  // The ground tie. Drawn at the plates' mid-height and running the whole span, so
  // both ends finish inside a footing rather than against one.
  _drawTie() {
    const y = ParenthesisPylon.tieY();

    const tie = new Graphics()
      .moveTo(0, y)
      .lineTo(this.span, y)
      .stroke({ width: MachineDrawing.OUTLINE_WIDTH, color: theme.line, cap: 'butt' });

    this.addChild(tie);
  }

  // The discharge, crown to crown. It starts and ends **inside** each sphere — a
  // hair short of the far side of it — so the paper fill covers the join and the arc
  // reads as leaving the ball rather than touching it.
  _drawArc() {
    const { ZIGZAG, MIN_KINKS } = ParenthesisLink;

    const y = ParenthesisPylon.crownY();
    const inset = ParenthesisPylon.crownRadius() * 0.5;

    const from = inset;
    const to = this.span - inset;
    const length = to - from;

    // Even, so the last limb lands back on the centreline.
    const kinks = Math.max(MIN_KINKS, Math.round(length / ZIGZAG.pitch / 2) * 2);
    const step = length / kinks;

    const bolt = new Graphics().moveTo(from, y);
    for (let i = 1; i <= kinks; i++) {
      const swing = i === kinks ? 0 : (i % 2 ? -1 : 1) * ZIGZAG.amplitude;
      bolt.lineTo(from + step * i, y + swing);
    }
    bolt.stroke({
      width: MachineDrawing.HAIRLINE_WIDTH,
      color: theme.line,
      cap: 'round',
      join: 'round',
    });

    this.addChild(bolt);
    return bolt;
  }
}
