// Grading a delivery.
//
// Two rules, and both of them are about what this must *not* do:
//
// - **It compares collections, not strings.** `{ crates, units }` on both sides.
//   A rendered expression is a drawing of the answer, not the answer.
// - **It never looks at what was placed.** `1 → 4` is `×4`, or `+3`, or `×2`
//   then `×2`; all three are correct, and refusing the long way round would be a
//   rule the board never advertised. That is also what keeps a schematic the
//   player was *given* gradable — the output is the answer, and the chain is
//   only how it got there.
export function isSatisfied(request, contents) {
  if (!request?.out || !contents) return false;

  return (
    (contents.crates ?? 0) === (request.out.crates ?? 0) &&
    (contents.units ?? 0) === (request.out.units ?? 0)
  );
}
