import { Graphics, Rectangle } from 'pixi.js';
import { MachineCard } from '../schematics/MachineCard.js';
import { ParenthesisPylon } from './ParenthesisPylon.js';
import { Tile } from '../Tile.js';
import { theme } from '../../theme.js';

// **Half a parenthesis card: one compact pylon on a torn half-sheet of stock.**
//
// **There is no whole-card object, and that is the design rather than an omission.**
// A parenthesis is two marks placed one at a time, so the only thing that ever
// happens to a whole card is being torn in half — and a card that exists only to be
// destroyed is a worse model than two halves that begin standing flush. Put a `left`
// and a `right` side by side and they read as one card; pick either up and the other
// stays on the table with a ragged edge showing. **The tear is the gesture, not an
// animation of one**: nothing is created, destroyed or reparented mid-drag, which is
// the constraint every handover on this board is shaped around (`Tile._onDragStart`
// measures its grab offset against the parent it started in).
//
// **The two halves share one tear.** `tearOffsets` is a path in *seam* coordinates —
// a deviation from the join at each step down the card — and both halves are cut with
// it: the left half's right edge is `HALF_WIDTH + dx`, the right half's left edge is
// `dx`. Stood one half-width apart those are the same line, so the pieces interlock
// exactly rather than approximately.
//
// **Each half carries one `ParenthesisPylon` in `compact` mode**, centred, wearing the
// curved parenthesis that mode draws. That is what makes the card a picture of what it
// becomes — the same argument `Docket` makes for the schematic sheet, **the thing you
// pick up has to look like what it becomes** — and the bracket is what keeps a stubby
// tower reading as *notation* rather than as a machine. **A placed pylon is always
// full size and never bracketed**: the card's pylon is a picture, not the thing, so
// nothing is handed over on the drop and `ParenthesisSpan` builds its own towers.
//
// **It is a `Tile`, and that is where it parts company with `MachineCard`.** A machine
// card is *background* the `MachineTile` is laid over and sheds on placement, because
// the machine is the thing being placed. A parenthesis has nothing underneath it — the
// half **is** what the player holds. So one class where the machine needs two,
// extending the drag base directly the way `Docket` does.
//
// **The stock is `MachineCard`'s, read off it rather than copied** — width, height,
// shadow. The two cards lie in the same tray row on the same table and have to be the
// same paper; a second set of literals is the drift the belt's `cellPitch` import
// exists to prevent. Only the corner radius is dropped: a torn card is a polygon, and
// `MachineCard`'s radius is 2, which is below the threshold of anybody noticing.
export class ParenthesisCard extends Tile {
  // The *whole* card, which is what two halves come to.
  static WIDTH = MachineCard.WIDTH;
  static HEIGHT = MachineCard.HEIGHT;

  static HALF_WIDTH = MachineCard.WIDTH / 2;
  static SHADOW_OFFSET = MachineCard.SHADOW_OFFSET;
  static SHADOW_ALPHA = MachineCard.SHADOW_ALPHA;

  // Three zig-zags down the join. `amplitude` is how far the tear wanders either side
  // of it — big enough to read as torn paper at a glance, small enough that the two
  // halves still read as one card while they are standing together.
  static TEAR = { zigs: 3, amplitude: 7 };

  static RETURN_MS = 220;

  // The tear, in seam coordinates: `dx` is the deviation from the join at each step
  // down the card. **Both ends are pinned to zero** so the tear meets the card's top
  // and bottom edges square instead of leaving a notch there.
  //
  // `zigs * 2` steps gives `zigs` peaks on one side and one fewer on the other, which
  // is what makes an odd number of zig-zags look deliberate rather than truncated.
  static tearOffsets(height, { zigs, amplitude } = ParenthesisCard.TEAR) {
    const steps = zigs * 2;
    const points = [];

    for (let i = 0; i <= steps; i++) {
      const edge = i === 0 || i === steps;
      points.push({
        y: (height * i) / steps,
        dx: edge ? 0 : (i % 2 ? amplitude : -amplitude),
      });
    }

    return points;
  }

  constructor(stage, {
    side = 'left',
    width = ParenthesisCard.HALF_WIDTH,
    height = ParenthesisCard.HEIGHT,
  } = {}) {
    // `unitSize` is the half's width because that is the tile's own footprint here —
    // there is no smaller drawing sitting inside this one.
    super(stage, { unitSize: width, width, height, side });

    // **A plain rectangle over the half, not the torn outline.** Two halves standing
    // flush then tile perfectly with no overlap and no gap, so the seam decides which
    // one the pointer got and the ragged edge never has to be hit-tested. Explicit for
    // the reason `MachineTile.attachCard` spells out: Pixi's default `eventMode` for
    // the visual is `'passive'`, and a card grabbable only where ink happens to be is
    // not a card.
    this.hitArea = new Rectangle(0, 0, this.cardWidth, this.cardHeight);

    this.pylon = this._buildPylon();
  }

  // Runs from `Tile`'s constructor, before any field of this class has been assigned —
  // so `side` and the size have to arrive through the option bag, the same way
  // `MachineTile`'s `legs` and `mounted` do. **The stock only**; the pylon is a child
  // added after, because it is a Container and this is one `Graphics`.
  _createVisual({
    side = 'left',
    width = ParenthesisCard.HALF_WIDTH,
    height = ParenthesisCard.HEIGHT,
  } = {}) {
    this.side = side;
    this.cardWidth = width;
    this.cardHeight = height;

    // Anything measuring this tile's box reads `tileHeight` rather than assuming
    // `unitSize` on both axes — the same contract a mounted `MachineTile` keeps.
    this.tileHeight = height;

    const visual = new Graphics();
    this._paintVisual(visual);
    return visual;
  }

  _paintVisual(graphics) {
    const { SHADOW_OFFSET, SHADOW_ALPHA } = ParenthesisCard;

    graphics
      .poly(this._outline(SHADOW_OFFSET))
      .fill({ color: 0x000000, alpha: SHADOW_ALPHA });

    graphics
      .poly(this._outline(0))
      .fill(theme.stock)
      .stroke({ width: 1, color: theme.stockEdge });
  }

  // The half's outline, walked so the torn edge is the inner one.
  //
  // **`shadow` offsets the square corners and leaves the tear where it is.** A shadow
  // shifted down and right along the tear as well would leak past the join and lay a
  // dark band across the other half while the two are still standing together — which
  // is the one place a card that is *about* to tear must not look torn already.
  _outline(shadow) {
    const tear = ParenthesisCard.tearOffsets(this.cardHeight);
    const seam = this.side === 'right' ? 0 : this.cardWidth;
    const far = this.side === 'right' ? this.cardWidth + shadow : shadow;

    const points = [];
    for (const { y, dx } of tear) points.push(seam + dx, y + shadow);

    points.push(far, this.cardHeight + shadow, far, shadow);

    return points;
  }

  // One pylon, centred on the half and standing on a line that centres its whole box.
  // A compact pylon's origin is **its own base**, so `topOffset` and `pylonHeight` are
  // what the card reads — it never has to know how the tower is put together.
  //
  // It takes no pointer at all: the card's `hitArea` is the whole half and the half is
  // what gets dragged, so a pylon that could become the event's target would be a hole
  // in the middle of it.
  _buildPylon() {
    const pylon = new ParenthesisPylon({ side: this.side, compact: true });
    pylon.eventMode = 'none';

    // `topOffset` is negative — the drawing runs up from its base — so standing the
    // base at `(height + pylonHeight) / 2` centres the whole box on the half.
    pylon.position.set(
      Math.round(this.cardWidth / 2),
      Math.round((this.cardHeight + pylon.pylonHeight) / 2),
    );

    this.addChild(pylon);
    return pylon;
  }
}
