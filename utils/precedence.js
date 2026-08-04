// Which operation on the belt runs next.
//
// The belt is a written infix expression, not a pipeline: the consist standing in
// the first cell is the leading operand, and each machine is an operator holding
// its own right-hand operand. So the order operations happen in is **precedence
// order**, not belt order — `1 + 3 × 2` has to multiply before it adds, or the
// board would claim 8 where arithmetic says 7.
//
// No Pixi and no drawing here on purpose. This is the whole of the ordering rule,
// so it can be reasoned about — and eventually tested — without a board.
//
// ---------------------------------------------------------------- the rule
//
// Take the highest-precedence operation still unspent; on a tie take the
// leftmost, which is what makes `1 × 2 × 3` left-associative. Then ask what it
// binds to. Everything upstream of a machine is either the previous machine's
// operand or the consist itself, so there are exactly two answers:
//
//   fold     the chosen `×` binds the operand of an unspent `+` on its left,
//            multiplying it in place — `1 + 3 × 2` turns `+3` into `+6`
//   consist  it binds the running collection, the way every machine used to
//
// **A `+` can only ever be the second kind.** It is the lowest precedence, so it
// is never chosen while anything sits unspent to its left — by the time its turn
// comes, everything upstream has already folded into the consist. Only a `×` can
// reach back, and only over an unspent `+`.
//
// One consequence worth relying on: whenever this returns `consist`, the chosen
// machine is the leftmost unspent one. So **the consist never travels backwards**
// — all the out-of-order motion is operands moving between machines, and the
// cargo itself still walks the run left to right exactly once.
const PRECEDENCE = { '×': 2, '+': 1 };

function rank(operator) {
  return PRECEDENCE[operator] ?? 0;
}

// `chain` is the placed machines in belt order, each `{ operator, number, spent }`.
// Callers hang whatever else they need off the same objects — the scene keeps its
// station on there — and this only ever reads those three fields.
//
// Returns null when everything has run.
export function nextOperation(chain) {
  const live = chain.filter((link) => !link.spent);
  if (live.length === 0) return null;

  // Strictly greater, so a tie keeps the earlier one and the sweep is
  // leftmost-of-the-highest in a single pass.
  let chosen = 0;
  for (let i = 1; i < live.length; i++) {
    if (rank(live[i].operator) > rank(live[chosen].operator)) chosen = i;
  }

  const machine = live[chosen];
  const upstream = chosen > 0 ? live[chosen - 1] : null;

  if (machine.operator === '×' && upstream && upstream.operator === '+') {
    return { kind: 'fold', source: machine, target: upstream };
  }

  return { kind: 'consist', machine };
}

// What a fold leaves the target holding. Separate from nextOperation so the
// ordering rule and the arithmetic can be read apart.
export function foldedNumber(target, source) {
  return target.number * source.number;
}
