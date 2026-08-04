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

  _relabel() {
    const label = `${this.operator}${this.number}`;

    this._text.text = label;
    this._text.style.fontSize =
      label.length >= MachineFunction.COMPACT_FROM_LENGTH
        ? MachineFunction.COMPACT_FONT_SIZE
        : MachineFunction.FONT_SIZE;
  }
}
