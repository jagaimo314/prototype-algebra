import { Container, Text } from 'pixi.js';
import { theme } from './theme.js';

export class FactoryFunction extends Container {
  static FONT_SIZE = 19;

  constructor({ operator, number }) {
    super();
    this.operator = operator;
    this.number = number;

    const text = new Text({
      text: `${operator}${number}`,
      style: {
        fontFamily: 'Arial',
        fontSize: FactoryFunction.FONT_SIZE,
        fontWeight: 'bold',
        fill: theme.line,
      },
    });
    text.anchor.set(0.5);
    this.addChild(text);
  }
}
