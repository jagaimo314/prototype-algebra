import { Tile } from './Tile.js';
import { theme } from '../theme.js';

export class UnitTile extends Tile {
  // Three quarters of a Crate, the same ratio it has always had to one — a
  // carrier worth one has to read as smaller than a crate carrying an unknown.
  // Both came down together when the machine went to 96; at the old 32 a unit
  // would now be exactly a crate's size and the row would stop reading.
  static SIZE = 24;
  static DEFAULT_COLOR = theme.carrier;

  constructor(stage, { color = UnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { unitSize: UnitTile.SIZE, color });
  }
}
