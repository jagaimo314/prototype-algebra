import { Container, Text } from 'pixi.js';

export class FactoryFunction extends Container {
  constructor({ operator, number }) {
    super();
    this.operator = operator;
    this.number = number;

    const text = new Text({
      text: `${operator}${number}`,
      style: {
        fontFamily: 'Arial',
        fontSize: 12,
        fontWeight: 'bold',
        fill: 0x000000,
      },
    });
    text.anchor.set(0.5);
    this.addChild(text);
  }
}
