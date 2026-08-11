import { Tile } from '../Tile.js';
import { theme } from '../../theme.js';

export class UnitTile extends Tile {
  // **Exactly a Crate**, and that is the point rather than a coincidence.
  //
  // A unit used to be three quarters of a crate, so that a carrier worth one
  // read as smaller than a crate carrying an unknown. The Tally ended that: it
  // weighs what comes off the run in courses of five and drops its plate by one
  // box each time, and a plate whose step depends on which kind of thing
  // happened to land on it is not a scale. One box, one step, one course —
  // whatever the box is carrying.
  //
  // So the two are now told apart by their *drawing* and not their size: a unit
  // is a solid ink square, a crate is paper-filled with a frame and a stencil.
  // Match Crate.HEIGHT if either ever moves again.
  static SIZE = 32;
  static DEFAULT_COLOR = theme.carrier;

  constructor(stage, { color = UnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { unitSize: UnitTile.SIZE, color });
  }
}
