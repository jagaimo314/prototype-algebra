import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// A machine's charge magazine: a tube of stacked slugs, one slug per firing.
// Remaining charges are solid ink resting on the tube's floor the way a
// gravity-fed stack does; spent ones leave the empty socket behind, so a
// part-used machine reads without a number on it.
//
// Sized by `pitch` rather than by a total height, so capacity is silhouette —
// at the same pitch a ten-charge tube is visibly taller than a three-charge
// one, and both draw the same slug.
export class Magazine extends Container {
  // Ten slots is as many as the tube holds and still stays countable at the
  // sizes it gets drawn at. Past that the count needs a different notation
  // altogether, not a longer tube.
  static MAX_CHARGES = 10;

  static WALL_INSET = 2;
  static SLUG_GAP_RATIO = 0.28;
  static SOCKET_ALPHA = 0.3;
  static SOCKET_WIDTH_RATIO = 0.6;

  constructor({ capacity, charges = capacity, pitch, width, strokeWidth = 1.4 }) {
    super();

    this.capacity = capacity;
    this.pitch = pitch;
    this.tubeWidth = width;
    this.strokeWidth = strokeWidth;
    this.tubeHeight = capacity * pitch + Magazine.WALL_INSET * 2;

    const tube = new Graphics().rect(0, 0, width, this.tubeHeight).fill(theme.sheet);
    tube.rect(0, 0, width, this.tubeHeight).stroke({ width: strokeWidth, color: theme.line });
    this.addChild(tube);

    // Redrawn whole on every change — ten rectangles is cheaper than tracking
    // which slot just emptied.
    this._slugs = new Graphics();
    this.addChild(this._slugs);

    this.setCharges(charges);
  }

  // Slot 0 sits on the floor, so the remaining slugs are always the bottom
  // ones and the stack shortens from the top as it's spent.
  _slotRect(index) {
    const { WALL_INSET, SLUG_GAP_RATIO } = Magazine;
    const gap = this.pitch * SLUG_GAP_RATIO;

    return {
      x: WALL_INSET,
      y: this.tubeHeight - WALL_INSET - (index + 1) * this.pitch + gap / 2,
      width: this.tubeWidth - WALL_INSET * 2,
      height: this.pitch - gap,
    };
  }

  setCharges(charges) {
    this.charges = Math.max(0, Math.min(charges, this.capacity));
    this._slugs.clear();

    const { SOCKET_ALPHA, SOCKET_WIDTH_RATIO } = Magazine;

    for (let i = 0; i < this.capacity; i++) {
      const slot = this._slotRect(i);

      if (i < this.charges) {
        this._slugs.rect(slot.x, slot.y, slot.width, slot.height).fill(theme.line);
      } else {
        // The socket a spent charge left, drawn faintly — it's the absence of
        // a slug, not a slug of its own.
        this._slugs.rect(slot.x, slot.y, slot.width, slot.height).stroke({
          width: this.strokeWidth * SOCKET_WIDTH_RATIO,
          color: theme.line,
          alpha: SOCKET_ALPHA,
        });
      }
    }
  }

  // Consumes one charge, returning what's left.
  spend() {
    this.setCharges(this.charges - 1);
    return this.charges;
  }
}
