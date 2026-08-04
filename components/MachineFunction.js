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

    const label = `${operator}${number}`;

    const text = new Text({
      text: label,
      style: {
        fontFamily: 'Arial',
        fontSize:
          label.length >= MachineFunction.COMPACT_FROM_LENGTH
            ? MachineFunction.COMPACT_FONT_SIZE
            : MachineFunction.FONT_SIZE,
        fontWeight: 'bold',
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    text.anchor.set(0.5);
    this.addChild(text);
  }
}
