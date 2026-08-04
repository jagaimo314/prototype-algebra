import { Container, Graphics, Text } from 'pixi.js';
import { UnitTile } from './UnitTile.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A static reference shown once, in the sheet's top margin: what a plain
// carrier (unlabelled) is worth.
export class Legend extends Container {
  static SWATCH_SIZE = 24;
  static GAP = 8;
  static FONT_SIZE = 20;

  constructor() {
    super();

    const swatch = new Graphics()
      .rect(0, 0, Legend.SWATCH_SIZE, Legend.SWATCH_SIZE)
      .fill(UnitTile.DEFAULT_COLOR);
    this.addChild(swatch);

    const label = new Text({
      text: '= 1',
      style: { fontFamily: 'Arial', fontSize: Legend.FONT_SIZE, fontWeight: 'bold', fill: theme.line },
      resolution: textResolution(),
    });
    label.anchor.set(0, 0.5);
    label.position.set(Legend.SWATCH_SIZE + Legend.GAP, Legend.SWATCH_SIZE / 2);
    this.addChild(label);
  }
}
