import { Container } from 'pixi.js';
import { ParenthesisLink } from './ParenthesisLink.js';
import { ParenthesisPylon } from './ParenthesisPylon.js';

// **A parenthesis on the run: the two towers and what joins them, held as one
// thing.**
//
// A bracket is never placed alone — an opening one is a promise to close, and until
// it is closed the run has an unbalanced expression written on it. So the pair is the
// object, and the placement gesture is this object's two halves rather than two
// independent drops: `open` is the drop, `close` is the answer to the prompt that
// follows it.
//
// **It builds the drawings; the caller supplies places.** An `edge` is
// `{ x, deckY, ... }` in this container's own space — the deck datum a
// `ParenthesisPylon` takes — plus whatever the caller wants to remember about which
// edge it was. Both pylons are **full size**: the small pair on the
// `ParenthesisCard` is a picture of what is about to be placed, not the thing itself,
// so nothing is handed over on the drop and a placed pylon is never compact.
//
// **It records the edges, not only the coordinates.** `from` and `to` are the edge
// descriptors the caller matched — which part of the run, and which end of it — so
// the cells a span encloses stay recoverable from the span itself. Nothing reads them
// yet. They are here because the coordinates alone would make the run's own
// arithmetic un-askable, and this is the object that will be asked.
//
// ------------------------------------------------------------------ the closing
//
// **Closing the pair builds the `ParenthesisLink`, and builds it idle.** The tie
// between the footings appears the moment the second pylon is down: the apparatus is
// bolted together, and a placed parenthesis is one piece of equipment. The **arc does
// not** — `active` starts false — because an arc says *this bracket is doing its job
// right now* and nothing is being driven. `span.active = true` is what a run will
// throw when the bracket actually blocks something.
//
// The link is added at index 0, **behind both pylons**, so the paper fills of the
// footing plates and the spheres cover its four ends and it reads as leaving them
// rather than being laid across them.
//
// ------------------------------------------------------------------ the edges
//
// **A bracket lands on a part's outer edge.** The run is a row of parts in run order
// — a conveyor segment, a machine standing in a cell, a conveyor segment — because a
// belt is broken wherever a machine stands. An opening bracket goes on the left side
// of a belt, or on the left edge of a machine; a closing one goes on the right side
// of a belt, or on the right edge of a machine. **Those are the same places**: a
// mounted machine closes the seam it interrupts, so its left edge *is* the preceding
// belt's right edge. What the two rules decide is which side each place is offered to
// — every join in the run can open a bracket and can close one, and the two ends of
// the run are one of each.
//
// Two things fall out of it. A boundary in the middle of a belt is **not** an edge —
// there is nothing there to be the left side of — so a span always encloses whole
// parts: `(1 + 3) × 2` is expressible and `(1 +) 3 × 2` is not, and that comes from
// where the run already breaks rather than from a rule anything enforces. And the
// closing bracket has a physical reading: it stands in the gap between two parts, so
// a `×` that would otherwise reach back over the `+` on its left and fold its operand
// is **blocked** by the tower standing between them.
export class ParenthesisSpan extends Container {
  constructor() {
    super();

    this.left = null;
    this.right = null;
    this.link = null;

    this.from = null;
    this.to = null;
  }

  // Nothing placed yet.
  get isEmpty() {
    return this.left === null;
  }

  // **Open and waiting for its other half** — which is the state the prompt exists to
  // get out of.
  get isOpen() {
    return this.left !== null && this.right === null;
  }

  get isClosed() {
    return this.left !== null && this.right !== null;
  }

  // Both towers, whichever are standing — so a caller fading the pair once the
  // expression inside them has resolved has one thing to iterate rather than two
  // nullable fields to check.
  get pylons() {
    return [this.left, this.right].filter(Boolean);
  }

  // **Whether this bracket is doing its job right now**, forwarded to the link's arc.
  // A no-op while the pair is still open: there is nothing to arc between.
  get active() {
    return this.link ? this.link.active : false;
  }

  set active(active) {
    if (this.link) this.link.active = active;
  }

  open(edge) {
    if (this.left) throw new Error('A parenthesis is already open on this span');

    this.left = this._pylon('left', edge);
    this.from = edge;

    return this.left;
  }

  close(edge) {
    if (this.left === null) throw new Error('A parenthesis cannot be closed before it is opened');
    if (this.right) throw new Error('A parenthesis is already closed on this span');

    this.to = edge;
    this.right = this._pylon('right', edge);

    // Behind both towers. `addChildAt(_, 0)` puts it under the opening pylon that is
    // already standing, and the closing one went on above it a moment ago.
    this.link = new ParenthesisLink({ span: edge.x - this.from.x, active: false });
    this.link.position.set(this.from.x, this.from.deckY);
    this.addChildAt(this.link, 0);

    return this.right;
  }

  _pylon(side, edge) {
    const pylon = new ParenthesisPylon({ side });
    pylon.position.set(edge.x, edge.deckY);
    this.addChild(pylon);

    return pylon;
  }
}
