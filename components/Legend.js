import { Container, Graphics, Text } from 'pixi.js';
import { UnitTile } from './UnitTile.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A static reference shown once, in the sheet's top margin: what a plain
// carrier (unlabelled) is worth.
export class Legend extends Container {
  // The key has to be the thing it is a key *to*, so this is read off the tile
  // rather than written down — the two were separate literals that happened to
  // agree until the unit grew to a crate's size.
  static SWATCH_SIZE = UnitTile.SIZE;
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
