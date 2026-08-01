// The level list. Plain data only — no Pixi, no behaviour — so levels can be
// authored, reordered or generated without touching the board. puzzle.js reads
// this shape; main.js plays it.
//
//   math       the expression the level asks for, written against `x`
//   x          the value the input carries
//   isUnknown  true to send the input in as the symbol `x` rather than as that
//              value — the value is still what `math` is scored against
//   options    per-level overrides; reserved, nothing reads it yet
//
// Every level here is a single operation with both operands under 5, and the
// board lays out one `+n` machine and one `×n` machine sharing that same n —
// so the question is purely "which operator does this expression mean?".
//
// That only reads as a question while `x + n` and `x × n` differ, which rules
// out x = n = 2 (both make 4). Nothing enforces it, so keep it in mind when
// adding levels.
export const PUZZLES = [
  { math: 'x+2', x: 1, isUnknown: false, options: {} },
  { math: 'x*2', x: 3, isUnknown: false, options: {} },
  { math: 'x+3', x: 2, isUnknown: false, options: {} },
  { math: 'x*3', x: 1, isUnknown: false, options: {} },
  { math: 'x+4', x: 3, isUnknown: false, options: {} },
  { math: 'x*2', x: 4, isUnknown: false, options: {} },
  { math: 'x+3', x: 3, isUnknown: false, options: {} },
  { math: 'x*3', x: 3, isUnknown: false, options: {} },
  { math: 'x+4', x: 4, isUnknown: false, options: {} },
  { math: 'x*4', x: 2, isUnknown: false, options: {} },
];

export default PUZZLES;
