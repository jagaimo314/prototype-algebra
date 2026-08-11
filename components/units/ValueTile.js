import { Text } from 'pixi.js';
import { Tile } from '../Tile.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// A tile that carries an explicit numeric value, shown symbolically as text
// for now. A non-text ("visual") representation is a possible future mode
// (TODO) — not implemented yet.
export class ValueTile extends Tile {
  static SIZE = 32;
  static DEFAULT_COLOR = theme.carrier;
  static LABEL_FONT_SIZE = 16;
  // Read through `this.constructor` so a subclass drawn on a different ground
  // can supply its own without reimplementing the label.
  static LABEL_COLOR = theme.carrierLabel;

  constructor(stage, { color = ValueTile.DEFAULT_COLOR, value } = {}) {
    super(stage, { unitSize: ValueTile.SIZE, color });
    this.value = value;

    this._label = new Text({
      text: `${value}`,
      style: {
        fontFamily: 'Arial',
        fontSize: this.constructor.LABEL_FONT_SIZE,
        fontWeight: 'bold',
        fill: this.constructor.LABEL_COLOR,
      },
      resolution: textResolution(),
    });
    this._label.anchor.set(0.5);
    this._label.position.set(this.unitSize / 2, this.unitSize / 2);
    this.addChild(this._label);
  }
}
