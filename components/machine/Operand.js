import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// What a machine is **holding**: its right-hand operand, drawn as a row of
// outline boxes standing above the hopper.
//
// This is the change that makes the belt an expression rather than a pipeline. A
// machine used to be a unary function — `+3` meant "add three to whatever
// arrives" and the 3 was a number painted on a plate. Now `+3` is the operator
// `+` holding the operand `3`, and the operand is a **collection**, drawn in the
// same terms as everything else the board carries: three ones. That is what lets
// a `×` machine reach back and act on it — you cannot extract three boxes from a
// number written on a plate.
//
// They are outlines rather than solid carriers on purpose: a unit standing on the
// deck has been delivered, one held in a machine has not. Same shape, so the row
// reads as the same kind of thing; hollow, so it reads as pending.
//
// Local origin is the **bottom-centre of the block**, so a caller stands it above
// a machine the way a Crate stands in a cell — position, no arithmetic. Rows fill
// from the bottom and stack upward, which keeps that origin still as the count
// changes.
export class Operand extends Container {
  static BOX = 12;
  static GAP = 3;
  static PER_ROW = 5;

  // Past this the block is wider than the machine holding it and stops reading
  // as a countable few. The operator plate still carries the true number, so the
  // boxes go quietly short rather than lying — see the rough edges.
  static MAX_DRAWN = 10;

  static STROKE_WIDTH = 1.4;

  constructor(count = 0) {
    super();

    this.boxes = [];
    this.count = 0;

    this.setCount(count);
  }

  // How big a block of `count` boxes stands, measured from its own bottom-centre
  // origin. A fold needs both: the height to know when the block has gone fully
  // down a hopper, and the width to know when it has gone fully into a pipe.
  // Static because the caller has to size a parcel it has not built yet.
  static blockHeight(count) {
    const rows = Math.ceil(Operand.drawn(count) / Operand.PER_ROW);
    return rows === 0 ? 0 : rows * Operand.BOX + (rows - 1) * Operand.GAP;
  }

  static blockWidth(count) {
    const inRow = Math.min(Operand.drawn(count), Operand.PER_ROW);
    return inRow === 0 ? 0 : inRow * Operand.BOX + (inRow - 1) * Operand.GAP;
  }

  // What actually gets drawn for a count, which is not the count itself past
  // MAX_DRAWN — see the note on that constant.
  static drawn(count) {
    return Math.min(Math.max(0, count), Operand.MAX_DRAWN);
  }

  // The same two measurements read off the live block. **A fold asks the object,
  // not the class** — `HopperLoad` is the other drawing of a held value and its
  // size is a property of the machine holding it, so no class constant could
  // answer for both. The statics stay for a caller sizing a block it has not
  // built.
  get blockWidth() {
    return Operand.blockWidth(this.count);
  }

  get blockHeight() {
    return Operand.blockHeight(this.count);
  }

  // Another block of the same drawing. A fold destroys what went in and builds
  // what comes back out, and it must not switch drawings in the middle of doing
  // so — see `HopperLoad.like`.
  //
  // A `layout` option is accepted and **ignored**: this block has one layout, and
  // the caller that passes one is `_fold` turning a `HopperLoad` flat to go down a
  // pipe. A fold's target is always a `+` or a `−`, so it never reaches this — but
  // an `Operand` silently coming back the wrong shape would be a bad way to find
  // that out if `MachineTile.HOPPER_LOADED` ever changes.
  like(count) {
    return new Operand(count);
  }

  // Rebuilt whole rather than reconciled: an operand changes at most once per
  // run, and a handful of rectangles is cheaper than tracking which box moved.
  setCount(count) {
    this.count = count;

    for (const box of this.boxes) box.destroy();
    this.boxes = [];
    this.removeChildren();

    const drawn = Operand.drawn(count);
    for (let i = 0; i < drawn; i++) this.boxes.push(this._addBox());

    this._layOut();
  }

  _addBox() {
    const { BOX, STROKE_WIDTH } = Operand;

    // Paper fill, not transparent — a box travelling over the belt has to hide
    // the chain behind it the way every other opaque part of the drawing does.
    const box = new Graphics().rect(0, 0, BOX, BOX).fill(theme.sheet);
    box.rect(0, 0, BOX, BOX).stroke({ width: STROKE_WIDTH, color: theme.line });

    this.addChild(box);
    return box;
  }

  _layOut() {
    const { BOX, GAP, PER_ROW } = Operand;
    const total = this.boxes.length;

    let placed = 0;
    for (let row = 0; placed < total; row++) {
      const inRow = Math.min(PER_ROW, total - placed);
      const rowWidth = inRow * BOX + (inRow - 1) * GAP;
      const y = -(row + 1) * BOX - row * GAP;

      let x = -rowWidth / 2;
      for (let i = 0; i < inRow; i++) {
        this.boxes[placed].position.set(x, y);
        x += BOX + GAP;
        placed++;
      }
    }
  }

  // Hands the boxes over to `into`, keeping them where they are on screen, and
  // leaves this empty. The caller owns them from here — they are what travels to
  // the machine that is about to operate on them.
  //
  // The toGlobal/toLocal round-trip is the same one every reparenting on this
  // board does; without it each box jumps to wherever its old offset lands in
  // the new space.
  detach(into) {
    const taken = this.boxes;
    this.boxes = [];
    this.count = 0;

    for (const box of taken) {
      const world = box.getGlobalPosition();
      into.addChild(box);
      box.position.copyFrom(into.toLocal(world));
    }

    return taken;
  }
}
