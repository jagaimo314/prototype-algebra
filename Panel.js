import { Container, Graphics } from 'pixi.js';
import { UnitTile } from './UnitTile.js';

// The right-side goal panel for a puzzle level: a column of empty UnitTile
// slots the player needs to fill exactly. Tiles that land correctly turn
// green; any slots left empty, or any excess tiles beyond what's needed,
// turn red.
//
// PLACEHOLDER. How a goal is represented hasn't been settled, and this stands
// in until it is — don't build on its shape. `evaluate` compares tile count
// against goalCount, which treats a VariableTile as one unit; that's wrong,
// but not worth patching before the goal model is decided.
export class Panel extends Container {
  static PADDING = 16;
  static SLOT_GAP = 10;
  static BACKGROUND_COLOR = 0x22262b;
  static BORDER_COLOR = 0x3a3f44;
  static EMPTY_COLOR = 0x3a3f44;
  static CORRECT_COLOR = 0x2ecc71;
  static INCORRECT_COLOR = 0xe74c3c;

  constructor(goalCount, stage) {
    super();
    this.goalCount = goalCount;

    const { PADDING, SLOT_GAP, BACKGROUND_COLOR, BORDER_COLOR, EMPTY_COLOR } = Panel;
    const slotSize = UnitTile.SIZE;

    this.panelWidth = slotSize + PADDING * 2;
    this.panelHeight = goalCount * slotSize + (goalCount - 1) * SLOT_GAP + PADDING * 2;

    const background = new Graphics()
      .rect(0, 0, this.panelWidth, this.panelHeight)
      .fill(BACKGROUND_COLOR)
      .stroke({ width: 2, color: BORDER_COLOR });
    this.addChild(background);

    this.slots = [];
    for (let i = 0; i < goalCount; i++) {
      const slot = new UnitTile(stage, { color: EMPTY_COLOR });
      slot.eventMode = 'none';
      slot.x = PADDING;
      slot.y = PADDING + i * (slotSize + SLOT_GAP);
      this.addChild(slot);
      this.slots.push(slot);
    }
  }

  // Global (stage-space) position for the slot at `index`, for a caller to
  // tween an arriving tile toward.
  getSlotPosition(index) {
    const slot = this.slots[index];
    return { x: this.x + slot.x, y: this.y + slot.y };
  }

  // Global position for the `overflowIndex`-th tile beyond the goal count —
  // extends the same column downward past the last real slot.
  getOverflowPosition(overflowIndex) {
    const slotSize = UnitTile.SIZE;
    return {
      x: this.x + Panel.PADDING,
      y: this.y + Panel.PADDING + (this.goalCount + overflowIndex) * (slotSize + Panel.SLOT_GAP),
    };
  }

  // Colors `tiles` (already positioned at their slot/overflow spots) and any
  // unfilled slots to reflect whether the count was exact, too many, or too few.
  evaluate(tiles) {
    const matched = Math.min(tiles.length, this.goalCount);

    for (let i = 0; i < matched; i++) {
      tiles[i].setColor(Panel.CORRECT_COLOR);
      this.slots[i].visible = false;
    }
    for (let i = matched; i < tiles.length; i++) {
      tiles[i].setColor(Panel.INCORRECT_COLOR);
    }
    for (let i = matched; i < this.goalCount; i++) {
      this.slots[i].setColor(Panel.INCORRECT_COLOR);
    }
  }
}
