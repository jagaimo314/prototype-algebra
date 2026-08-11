import { Container, Graphics, Text } from 'pixi.js';
import { UnitTile } from '../units/UnitTile.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// **DEPRECATED — nothing puts one on the board.** `main.js` was its only caller
// and that board has been retired, so no page currently draws it.
//
// It is deprecated, not wrong: the sheet says nothing about what a carrier is
// worth now, and that is a **gap** rather than a decision. The conveyor board
// has never had a key, and the request bubble states a request in carriers on
// the assumption that the reader already knows what one is. Whatever answers
// that — this, put back on the sheet, or something that also has to explain a
// crossed crate (see `VariableLegend`) — this is the shape it starts from.
//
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
