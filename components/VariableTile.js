import { ValueTile } from './ValueTile.js';
import { theme } from '../theme.js';

// A tile holding an unknown rather than a number. It travels the machine
// exactly like a ValueTile and needs no special handling in the machines: a
// value is a collection of tiles, so `+3` leaves it as [x, 1, 1, 1] and `×3`
// stamps it into [x, x, x]. Both are already correct.
//
// There is deliberately no coefficient here — two of these side by side is
// 2x. See "How value is represented" in CLAUDE.md.
//
// Drawn hollow: paper fill with a coloured outline, against the ValueTile's
// solid ink. That's the wordless way to say "this one has no size yet".
export class VariableTile extends ValueTile {
  static DEFAULT_SYMBOL = 'x';
  static LABEL_COLOR = theme.line;
  static OUTLINE_WIDTH = 2;

  // The symbol travels in `value` rather than a field of its own, because
  // MultiplicationWindow stamps copies with
  // `new tile.constructor(stage, { color, value })` — anything not carried by
  // that option bag is silently lost the first time a variable is multiplied.
  constructor(stage, { color = VariableTile.DEFAULT_COLOR, value = VariableTile.DEFAULT_SYMBOL } = {}) {
    super(stage, { color, value });
  }

  get symbol() {
    return this.value;
  }

  // Fill with paper and put the tile's colour in the outline, inverting
  // ValueTile. Colour still lands somewhere visible, so Panel.evaluate's
  // green/red feedback keeps working on a variable that reaches the panel.
  _paintVisual(graphics, color) {
    graphics
      .rect(0, 0, this.unitSize, this.unitSize)
      .fill(theme.sheet)
      .stroke({ width: VariableTile.OUTLINE_WIDTH, color });
  }
}
