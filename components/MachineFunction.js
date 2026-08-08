import { Container, Text } from 'pixi.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

export class MachineFunction extends Container {
  static FONT_SIZE = 19;
  // A two-digit number is three glyphs wide, which overhangs the operator
  // plate at the full size. Machines can be loaded to ten, so this is a size
  // the board actually reaches.
  static COMPACT_FONT_SIZE = 16;
  static COMPACT_FROM_LENGTH = 3;

  // **A held value is not always a whole number.** `÷½` is a real machine — see
  // `DivisionWindow` — and a plate reading `÷0.5` says *decimal*, which is a different
  // register from the fractions this board draws in parts of a box. Only the values
  // Unicode has a single glyph for: a plate is a 19px field and cannot set a built-up
  // fraction, so anything else falls back to the number as written.
  static GLYPHS = { 0.5: '½', 0.25: '¼', 0.75: '¾' };

  // **What undoes what.** Turning a machine over is how the board solves for an unknown:
  // `3x = 15` is answered by taking the `×3` off the run, flipping it to `÷3`, and applying
  // it to the *result* instead of to the input.
  //
  // **The number does not change.** The inverse of `×3` is `÷3`, not `÷⅓` — what is being
  // undone is the operation, not the amount it was done by. That is also what makes the flip
  // a single visible act rather than an arithmetic step the player has to trust.
  static INVERSE = { '+': '−', '−': '+', '×': '÷', '÷': '×' };

  static canFlip(operator) {
    return Boolean(MachineFunction.INVERSE[operator]);
  }

  constructor({ operator, number }) {
    super();
    this.operator = operator;
    this.number = number;

    this._text = new Text({
      text: '',
      style: {
        fontFamily: 'Arial',
        fontSize: MachineFunction.FONT_SIZE,
        fontWeight: 'bold',
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    this._text.anchor.set(0.5);
    this.addChild(this._text);

    this._relabel();
  }

  // The operand can change under a machine that has already been placed: a `×`
  // downstream of a `+` multiplies what the `+` is holding, so `+3` becomes `+6`
  // without the plate being rebuilt. The number is the machine's own state, not
  // a constructor argument, which is why this exists at all.
  setNumber(number) {
    this.number = number;
    this._relabel();
  }

  // Turns the machine over into its inverse, keeping the number. Returns whether it could:
  // an operator with no entry in `INVERSE` is left exactly as it was rather than silently
  // becoming something else.
  flip() {
    const inverse = MachineFunction.INVERSE[this.operator];
    if (!inverse) return false;

    this.operator = inverse;
    this._relabel();
    return true;
  }

  _relabel() {
    const label = `${this.operator}${MachineFunction.GLYPHS[this.number] ?? this.number}`;

    this._text.text = label;
    this._text.style.fontSize =
      label.length >= MachineFunction.COMPACT_FROM_LENGTH
        ? MachineFunction.COMPACT_FONT_SIZE
        : MachineFunction.FONT_SIZE;
  }
}
