// **What a chain of machines comes to, as arithmetic.** No Pixi, no drawing, no
// board — the same separation `precedence.js` already makes for the *ordering*
// rule, extended to the arithmetic the ordering rule drives.
//
// This is `SchematicScene.evaluate()`'s whole body, moved out. The scene still
// owns the *board* — which stations hold machines, where the bracket is, whether
// this request resolves — and hands those four facts here as plain numbers. What
// it gets back is the collection the press prints.
//
// **It moved because a second caller cannot be a Pixi container.** The level
// tooling has to work out what a chain comes to without a canvas, a stage or a
// window, and the alternative to importing this is re-implementing precedence,
// folding and the four operators somewhere else. That is exactly the drift this
// codebase keeps refusing: `evaluate` itself exists rather than duplicating
// `runDrive`'s arithmetic, and the same argument applies one level out. Whatever
// grades a generated level has to be the thing the board actually runs, or the
// generator will certify levels the board plays differently.
//
// Pure throughout: `evaluateChain` builds its own links and writes to nothing the
// caller handed it.
import { snap } from './rational.js';
import { bracketDepth, nextOperation, foldedNumber } from './precedence.js';

// **What the chain comes to, with nothing moving.** The same ordering rule and
// the same arithmetic `runDrive` uses, with every step that draws something taken
// out of the loop.
//
//   opening      the collection the belt was loaded with, `{ crates, units }`.
//                Not the *current* contents: a board that has already been driven
//                is holding the answer, and starting from there would apply the
//                whole chain a second time.
//   chain        the placed machines in belt order, `{ operator, number, cell }`.
//   bracket      `{ from, to }` in cell boundaries, or null. Only honoured when
//                it opens at `leadingCell` — see `bracketDepth`.
//   leadingCell  the cell the consist stands in.
//   resolve      whether the row is carried through the wall at the end. True
//                opens every crate into what the legend claims and hands back
//                units alone; false stops at the exit cell and hands back the
//                row as written, which is what a request asking for the *shape*
//                of an expression needs.
//   worth        what one unknown is worth, in units. Only read when resolving.
//   onStep       called once per step with `{ kind, operator, number, contents }`,
//                where `contents` is what the collection was *before* the step.
//                Purely an observer — the answer is unaffected by whether anyone
//                is listening.
//
// **The hook is what stops a second reader re-implementing this loop.** Some
// things worth knowing about a chain are not visible in its answer: a `÷` meeting
// a row with a crate in it hangs `DivisionWindow` forever, and a fold can leave an
// operand `Operand` has no way to draw. Both are properties of a *step*, so a
// caller checking for them either walks the chain itself — which is a second copy
// of the ordering rule, drifting from this one — or watches this walk it. The
// level tooling watches.
export function evaluateChain({
  opening = { crates: 0, units: 0 },
  chain = [],
  bracket = null,
  leadingCell = 0,
  resolve = false,
  worth = 0,
  onStep = null,
} = {}) {
  const links = chain.map((link) => ({
    operator: link.operator,
    number: link.number,
    spent: false,
    depth: bracketDepth(link.cell, bracket, leadingCell),
  }));

  let contents = { ...opening };

  // A fold spends its source and rewrites its target's number; a `consist` step
  // spends the machine and moves the collection. Both are exactly what `runDrive`
  // does either side of its own drawing, and `nextOperation` returns null once
  // everything is spent — so the loop ends on its own, one step per machine.
  let step;
  while ((step = nextOperation(links))) {
    if (step.kind === 'fold') {
      const number = foldedNumber(step.target, step.source);
      // **Reported before it is applied**, and holding what the *target* will be
      // left with — which is the number `Operand` would have to draw. See the
      // hook's note below.
      onStep?.({ kind: 'fold', operator: step.source.operator, number, contents });
      step.target.number = number;
      step.source.spent = true;
    } else {
      onStep?.({
        kind: 'consist',
        operator: step.machine.operator,
        number: step.machine.number,
        contents,
      });
      contents = applyOperator(contents, step.machine.operator, step.machine.number);
      step.machine.spent = true;
    }
  }

  return resolve ? discharged(contents, worth) : contents;
}

// **What the wall does to a row, as arithmetic.** Every crate opens at the bore
// into what the legend claims it is worth, so what carries on to the plate is a
// number of units and no unknowns at all. The animated path draws that one box at
// a time (`SchematicScene._discharge`, `Tally.admit`); this is the same step with
// nothing moving, and it is the last thing `evaluateChain` does on a resolving
// board.
//
// It is deliberately `valueOf`'s arithmetic — `crates * worth + units` — because
// grading uses `valueOf` and the press must not print a collection the verdict
// would score differently. A fractional crate falls out for free: half a crate
// against a legend of three is a unit and a half, which is what a part-crate
// crossing the bore lays out.
//
// `snap` for the same reason `applyOperator` uses it: `×` and `÷` leave floats a
// hair off whole, and a discharge is where they would surface as a tray holding
// 6.999999999 units.
export function discharged({ crates = 0, units = 0 } = {}, worth = 0) {
  return { crates: 0, units: snap(units + crates * worth) };
}

export function applyOperator(contents, operator, number) {
  const { crates, units } = snapContents(contents, operator, number);
  return { crates: snap(crates), units: snap(units) };
}

function snapContents({ crates, units }, operator, number) {
  switch (operator) {
    case '+':
      return { crates, units: units + number };
    case '−':
      return { crates, units: units - number };
    case '×':
      return { crates: crates * number, units: units * number };
    // **A quotient is a rational, and the counts carry it.** `Consist` splits each into
    // whole boxes plus at most one `PartBox`, so `{ crates: 3, units: 2 } ÷ 2` is
    // `{ 1.5, 1 }` and stands on the deck as a crate, half a crate and a unit. It used to
    // round up when it laid the row out, which graded right and drew wrong.
    case '÷':
      return { crates: crates / number, units: units / number };
    default:
      return { crates, units };
  }
}
