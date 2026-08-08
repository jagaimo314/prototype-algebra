// Grading a delivery.
//
// Three rules, and all of them are about what this must *not* do:
//
// - **It compares collections, not strings.** `{ crates, units }` on both sides.
//   A rendered expression is a drawing of the answer, not the answer.
// - **It never looks at what was placed.** `1 → 4` is `×4`, or `+3`, or `×2`
//   then `×2`; all three are correct, and refusing the long way round would be a
//   rule the board never advertised. That is also what keeps a schematic the
//   player was *given* gradable — the output is the answer, and the chain is
//   only how it got there.
// - **It compares what a collection comes to, not the shape it is written in.**
//   With an unknown worth three, `3x` and nine ones are the same answer, and the
//   board says so itself: three crates go through the wall and nine boxes land
//   on the scale. Grading the shape would make the request list unable to ask
//   for a *value* — which is the second lesson — and would have the sheet and
//   the verdict disagreeing about what is standing on the plate.
//
// The cost of that last one is real and worth stating: a request written as
// `x + 3` is now also satisfied by eight ones, because with `x` worth five they
// weigh the same. Nothing in the current list can produce that — the tray for
// each request reaches only the collections its lesson is about — but a request
// that wants a particular *shape* rather than a particular *value* has no way to
// say so, and would need one.
export function isSatisfied(request, contents, worth) {
  if (!request?.out || !contents) return false;

  return valueOf(request.out, worth) === valueOf(contents, worth);
}

// What a collection comes to, with an unknown worth `worth` units. The same
// arithmetic the `Tally` does by opening every crate at the wall and weighing
// what comes out.
//
// `worth` is read off the board rather than defaulted here, because the board is
// where it is *stated* — the sheet's `VariableLegend` is the thing making the
// claim, and a default in this file would be a second opinion about it. A
// collection with no crates in it does not care either way.
export function valueOf({ crates = 0, units = 0 } = {}, worth = 0) {
  return crates * worth + units;
}
