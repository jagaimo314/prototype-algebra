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
// **A `+` or a `−` can only ever be the second kind.** They are the lowest
// precedence, so neither is chosen while anything sits unspent to its left — by
// the time its turn comes, everything upstream has already folded into the
// consist. Only a `×` or a `÷` can reach back, and only over an unspent `+` or `−`.
//
// One consequence worth relying on: whenever this returns `consist`, the chosen
// machine is the leftmost unspent one. So **the consist never travels backwards**
// — all the out-of-order motion is operands moving between machines, and the
// cargo itself still walks the run left to right exactly once.
//
// ---------------------------------------------------------------- the bracket
//
// **A bracket raises precedence, it does not replace it.** A machine inside one
// ranks above every machine outside, and inside the bracket the ordinary rule
// runs again — so `(1 + 3) × 2` picks the `+` first (deeper), and the `×` cannot
// fold it because a fold may only reach across machines at the **same depth**.
// That is the whole of the change: one extra key in front of the precedence
// number, and one extra condition on the fold.
//
// **Only a bracket that encloses the leading operand is honoured, and that is the
// invariant rather than laziness.** The rule above — a `consist` result is always
// the leftmost unspent machine — is what keeps the cargo walking the run once,
// left to right, and depth-first ordering can break it. A bracket that opens
// part-way along the run puts a *deeper* machine to the right of a shallower
// unspent one, so the deeper one would be chosen and the consist would have to
// travel to it and then back. A bracket that opens at the run's own start cannot:
// everything inside it is a prefix of the chain, so the group is exhausted left to
// right before anything outside it is reached.
//
// The cost is real and worth stating. `x × (3 + 2)` — a bracket around two
// machines with the consist outside it — is currently **ignored**, and the board
// computes `3x + 2` where the notation says `5x`. A bracket that does not contain
// the consist should be resolved *between the operands*, the way a fold already
// is, rather than on the running collection; nothing does that yet. See the rough
// edges in `components/parenthesis/CLAUDE.md`.
//
// **`−` ranks with `+`, and that is not a nicety.** An operator missing from this
// table ranks 0, below everything — so a `−` would be chosen *last*, after the
// `+` to its right had already run. That breaks the invariant above rather than
// merely reordering things: `x − 2 + 2` would pick the `+` first, which is not the
// leftmost unspent machine, and the consist would have to travel to the second
// station and then back to the first. Equal rank plus leftmost-on-a-tie is what
// makes `+` and `−` left-associative, which is what they are.
// **`÷` ranks with `×`, and that is arithmetic rather than a choice.** `1 + 4 ÷ 2` is 3, so
// the `÷` has to bind before the `+` — putting it at the low rank would make it 2.5. It is
// also the only rank that keeps the invariant above: at 0, or at 1, a `÷` would be chosen
// while something to its left was still unspent and the consist would have to travel
// backwards to reach it.
const PRECEDENCE = { '×': 2, '÷': 2, '+': 1, '−': 1 };

// Which operators may reach back, and which they may reach back over. Both sets are
// closed under the same argument: leaving a member out would not merely skip a fold, it
// would return `consist` for a machine that is not the leftmost unspent one and break the
// invariant above.
//
// A `×` folding into a `−` multiplies what it is holding exactly as it does for a `+`, so
// `1 − 3 × 2` turns `−3` into `−6` and then subtracts, which is −5.
const BINDS = new Set(['×', '÷']);
const FOLDABLE = new Set(['+', '−']);

function rank(operator) {
  return PRECEDENCE[operator] ?? 0;
}

// **How many brackets enclose a machine standing in cell `cell`.** Zero or one:
// the board offers one bracket and there is nowhere to nest a second yet.
//
// `bracket` is `{ from, to }` in **cell boundaries** — the numbers a
// `ParenthesisSpan` records — so a machine in cell `c` is inside when
// `from <= c < to`. Boundaries rather than pixels on purpose: a boundary is a
// cell index and survives the run being re-segmented under it, which happens every
// time a machine is placed or lifted.
//
// **`from` must be the consist's own cell.** See the note above the precedence
// table: a bracket that opens part-way along the run would let a deeper machine be
// chosen while a shallower one to its left was unspent, and the consist would have
// to travel backwards to reach it. A bracket that does not open at the start is
// therefore not wrong here — it is simply not read.
export function bracketDepth(cell, bracket, leadingCell = 0) {
  if (!bracket || bracket.from !== leadingCell) return 0;
  return cell < bracket.to ? 1 : 0;
}

// `chain` is the placed machines in belt order, each
// `{ operator, number, spent, depth }`. `depth` is optional and defaults to zero,
// so every caller that predates brackets is unchanged; `bracketDepth` is what
// produces it. Callers hang whatever else they need off the same objects — the
// scene keeps its station on there — and this only ever reads those four fields.
//
// Returns null when everything has run.
export function nextOperation(chain) {
  const live = chain.filter((link) => !link.spent);
  if (live.length === 0) return null;

  // **Depth first, then precedence** — a bracket raises what is inside it above
  // everything outside, and inside it the ordinary rule runs again. Strictly
  // greater on both keys, so a tie keeps the earlier one and the sweep is
  // leftmost-of-the-highest in a single pass.
  let chosen = 0;
  for (let i = 1; i < live.length; i++) {
    if (outranks(live[i], live[chosen])) chosen = i;
  }

  const machine = live[chosen];
  const upstream = chosen > 0 ? live[chosen - 1] : null;

  // **A fold may not cross a bracket.** Reaching back over a closing bracket into
  // the group it closed is precisely what the notation forbids: in `(1 + 3) × 2`
  // the `×` must not fold the `+`, or the board is back to computing 8. Equal
  // depth is the whole test, and it costs nothing on a board with no bracket on it
  // because everything is then at depth zero.
  const foldable =
    BINDS.has(machine.operator) &&
    upstream &&
    FOLDABLE.has(upstream.operator) &&
    depthOf(machine) === depthOf(upstream);

  if (foldable) return { kind: 'fold', source: machine, target: upstream };

  return { kind: 'consist', machine };
}

function depthOf(link) {
  return link.depth ?? 0;
}

function outranks(link, incumbent) {
  const depth = depthOf(link);
  const held = depthOf(incumbent);

  if (depth !== held) return depth > held;
  return rank(link.operator) > rank(incumbent.operator);
}

// What a fold leaves the target holding. Separate from nextOperation so the
// ordering rule and the arithmetic can be read apart.
//
// **The source's own operator decides.** A `×` multiplies what the target is holding and a
// `÷` divides it: `1 + 4 ÷ 2` turns `+4` into `+2` and comes to 3, which is what that
// expression means. Multiplying in both cases — which is what this did while `×` was the
// only binder — would have made it 9.
//
// A `÷` can leave the target holding a **fraction**: `1 + 1 ÷ 2` turns `+1` into `+½`. The
// plate can say that (`MachineFunction.GLYPHS`) and `Operand` cannot draw it, which is the
// same gap a fractional divisor already has — see the rough edges.
export function foldedNumber(target, source) {
  return source.operator === '÷'
    ? target.number / source.number
    : target.number * source.number;
}
