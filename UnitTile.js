import { Tile } from './Tile.js';

export class UnitTile extends Tile {
  static SIZE = 32;
  static DEFAULT_COLOR = 0x3498db;

  constructor(stage, { color = UnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { unitSize: UnitTile.SIZE, color });
  }
}
