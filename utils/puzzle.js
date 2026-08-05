// **DEPRECATED — nothing imports this.** It read the levels in `puzzles.js` for
// the single-station board on `index.html`, which has been retired; the live
// board states its goal as a request (`requests.js`, `utils/request.js`) and
// grades the collection that comes off the run, not a row of tiles.
//
// Kept because the *grading* question it answers is not settled — `isCorrect`
// here checks what the row is worth rather than which card was played, which is
// the rule a chapter list will still need — and because `parsePuzzle` is the one
// place that turns written algebra ("x*3") into an operator and a number. Delete
// it once whatever replaces the level list has its own answer to both.
//
// Reads the plain-data levels in puzzles.js into the shape the board needs,
// and grades a finished run against them.

// One operation applied to x: "x*3", "x + 2". `*` is accepted as an alias for
// the `×` glyph the machines are labelled and dispatched with (applyMachine.js
// switches on it), so a level can be typed with an ASCII star.
const SINGLE_OPERATION = /^x\s*([+*×])\s*(\d+)$/;

// Turns a level into `{ operator, number, x, isUnknown, expected, options }`.
// `expected` is what the produced row has to be worth, or null when the input
// goes in as an unknown — `[x, 1, 1, 1]` is an expression, not a total.
export function parsePuzzle(puzzle) {
  const match = SINGLE_OPERATION.exec(String(puzzle.math).trim());
  if (!match) {
    throw new Error(`Puzzle math must be a single operation on x, got "${puzzle.math}"`);
  }

  const operator = match[1] === '*' ? '×' : match[1];
  const number = Number(match[2]);
  const { x, isUnknown = false, options = {} } = puzzle;

  return {
    operator,
    number,
    x,
    isUnknown,
    expected: isUnknown ? null : evaluate(operator, x, number),
    options,
  };
}

function evaluate(operator, x, number) {
  return operator === '+' ? x + number : x * number;
}

// A row of tiles *is* the value — read it by adding the terms together (see
// "How value is represented" in CLAUDE.md). A UnitTile carries no `value` of
// its own; it is worth one.
export function rowValue(tiles) {
  return tiles.reduce((total, tile) => total + (typeof tile.value === 'number' ? tile.value : 1), 0);
}

// Grades a run on the row the machine actually produced, so the whole pipeline
// has to be right and not just the choice of card. An unknown input has no
// numeric total to compare against, so those fall back to the operator the
// level asked for — which is the same question, just asked earlier.
export function isCorrect(spec, tiles, chosenOperator) {
  if (spec.expected === null) return chosenOperator === spec.operator;
  return rowValue(tiles) === spec.expected;
}
