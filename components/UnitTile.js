import { Tile } from './Tile.js';
import { theme } from '../theme.js';

export class UnitTile extends Tile {
  static SIZE = 32;
  static DEFAULT_COLOR = theme.carrier;

  constructor(stage, { color = UnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { unitSize: UnitTile.SIZE, color });
  }
}
