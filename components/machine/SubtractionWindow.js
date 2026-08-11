import { AdditionWindow } from './AdditionWindow.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { UnitTile } from '../units/UnitTile.js';

// A MachinationsWindow that visualizes a "−" MachineFunction. It is two statics,
// and **that is the claim rather than a shortcut**: on a board where a value is a
// collection of carriers, `− 3` is `+ (−3)`. The extruder makes boxes and closes
// them up beside what arrived exactly as it does for a `+`; the boxes are simply
// owed rather than held, and what they meet on the belt and annihilate is the
// opposite sign either way.
//
//   input      machine  output row        reads as
//   -1         −3       [-1, -1, -1, -1]  −4     nothing to cancel
//   [1, 1]     −3       [-1]              2 − 3  two annihilate, one survives
//   [1]*5      −3       [1, 1]            5 − 3  three annihilate, two survive
//   [x, 1, 1]  −3       [x, -1]           x − 1  crates are not cancellable
//
// So the subclass relation is the honest one to draw here. A sibling pair under a
// shared "extruder window" base would say the two sequences merely resemble each
// other, when in fact there is one sequence and two questions — what falls, and
// what that cancels — and the arithmetic is the same addition either way.
//
// The whole of the operator lives in `AdditionWindow`, parameterised on these two.
// See it for the sequence, for why annihilation is symmetric and therefore belongs
// there rather than here, and for the known problem both inherit about a value
// standing still on a running deck.
export class SubtractionWindow extends AdditionWindow {
  static EXTRUDES = NegativeUnitTile;
  static CANCELS = UnitTile;
}
