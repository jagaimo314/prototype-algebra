import { Container, Graphics, Text } from 'pixi.js';
import { UnitTile } from './UnitTile.js';

// A static reference shown once, above the grid: what a plain unit tile
// (unlabeled) is worth.
export class Legend extends Container {
  static SWATCH_SIZE = 24;
  static GAP = 8;

  constructor() {
    super();

    const swatch = new Graphics()
      .rect(0, 0, Legend.SWATCH_SIZE, Legend.SWATCH_SIZE)
      .fill(UnitTile.DEFAULT_COLOR)
      .stroke({ width: 2, color: 0x2c3e50 });
    this.addChild(swatch);

    const label = new Text({
      text: '= 1',
      style: { fontFamily: 'Arial', fontSize: 20, fontWeight: 'bold', fill: 0xffffff },
    });
    label.anchor.set(0, 0.5);
    label.position.set(Legend.SWATCH_SIZE + Legend.GAP, Legend.SWATCH_SIZE / 2);
    this.addChild(label);
  }
}
