// What the customers want. Plain data, no Pixi — so requests can be authored,
// reordered or generated without touching a drawing, the same way puzzles.js is
// the level list and nothing else.
//
// A request is written in the shape the belt already runs on:
//
//   in          what the customer hands over, as `{ crates, units }`
//   out         what they want back, in the same terms
//   tray        what is on offer for this one. Mostly machines, written as
//               `{ operator, number }` — and `{ parenthesis: true }` for a bracket,
//               which takes one card's slot and puts the two torn halves of a
//               `ParenthesisCard` in it. See `components/parenthesis/CLAUDE.md`.
//   label       the symbol a crate carries, when there is an unknown in play
//   displayMode how the unknowns state themselves — see VariableTile.DISPLAY
//   worth       what one unknown is worth, in units — the number the sheet's
//               `VariableLegend` states, and the number a crate opens into at
//               the wall. Omit it when a request has no crates on either side.
//   stations    how many open cells this one offers. The run keeps its full
//               length either way; surplus cells are plain conveyor.
//   resolve     whether the answer is **weighed** as well as built. False takes
//               the far side of the equation off the paper — the rule, the bore
//               and the scale behind them are one `Tally` and it is hidden
//               whole — and the run ends at the exit cell. True puts them back:
//               the row is carried through the bore, every crate opens into
//               what the legend says it is worth, and the scale counts what
//               arrives against what was asked for. Defaults to **true**, so a
//               board built with a scale keeps it unless a request says
//               otherwise.
//   plot        whether the answer is **plotted** rather than weighed. The wall
//               and the bore stay exactly as they are: the row still runs out to
//               the entrance, each box still crosses, and a crate still opens at
//               the mouth and sends what it is worth over one at a time. What
//               comes off is the **scale behind the wall** — so a box that has
//               crossed has nothing to land on, and it goes. What it leaves
//               behind is a **mark climbing a plane** in the bottom-right corner
//               of the sheet, one unit per box.
//               A run is a function evaluated once, and a scale can only say how
//               much came out. The mark stands at `(in, count)`, so it says how
//               much came out **of what went in** — and the clear paper either
//               side of it is the other inputs the same chain could have been
//               given, which is what a plane can say and a scale cannot.
//               **The mark is never filled.** Open means named, filled means
//               *met*, and nothing meets it yet: there is no line drawn through
//               it. When the chain can be plotted as a function rather than
//               evaluated at the one value the consist carries, the line will
//               pass through the mark and ink it in.
//               **It turns `resolve` on rather than off** — the boxes crossing
//               are what raise the mark, so a plotted request has to discharge.
//               Defaults to **false**.
//   showTutorial
//               whether the room teaches the two gestures the board cannot teach
//               by shape alone: a ring pulsing around the docket until it is
//               opened, and — the first time the player comes back from the
//               drawing — a faded arrow toward the customer. **The first request
//               only.** Everything else on this board is meant to be learned by
//               experimenting, and these two are the exceptions because neither
//               the docket's second purpose nor the delivery leaves any mark on
//               the drawing to experiment with. Defaults to false.
//   machinations
//               whether a machine shows its working — the thinking bubble that
//               plays once the cargo is inside it and before anything comes out.
//               On for the three requests that introduce an operator and off for
//               the two that only use it again, because the first sight of a
//               mechanism wants it spelled out and the fourth is a delay. Costs
//               the board nothing structurally, unlike `resolve`. Defaults to
//               whatever the page asked for when the scene was built.
//   requiresFilledStations
//               the drive will not throw until every open cell holds a machine.
//               For a request whose answer is the identity, where an empty board
//               would otherwise be a winning board.
//
// **`out` is graded on what it comes to, not on the shape it is written in** —
// see utils/request.js. That is what lets a request ask for nine ones and accept
// three unknowns worth three each.
//
// `{ crates, units }` is exactly what Consist.setContents takes and what the run
// keeps its arithmetic in, so a request needs no translation to become the
// belt's opening load. A crate is one `x`; a unit is worth one. There is no
// coefficient here for the same reason there is none anywhere else — two crates
// side by side already *are* `2x`.
//
// `displayMode` is written as a plain string rather than as
// `VariableTile.DISPLAY.VISUAL`, because importing it would pull Pixi into this
// file and the whole point of it is that there is none. The values are the two
// on `VariableTile.DISPLAY`; keep them in step.
//
// ------------------------------------------------------------- the scale is on
//
// **This set runs on a board that has a `Tally`**, which `booth.js` turns on —
// but only the last two requests *use* it, because resolving is what those two
// are about and the first three would only be answering a question nobody asked.
// That split is `resolve`. Four consequences the author has to hold:
//
// - **Three stations, not four.** The wall stands in the sheet's right-hand
//   column and costs the run two cells **whether or not it is drawn** — the run
//   is built once. Nothing here asks for more than two.
// - **`worth` is drawn, not just graded**, on a resolving request. A crate opens
//   at the bore into exactly `worth` boxes, so the number has to be one the
//   scale can hold once every crate in the answer has opened.
// - **The scale is asked for what the customer asked for.** The readout's
//   denominator is `valueOf(out, worth)` — the same arithmetic that grades the
//   delivery — so the pile fills towards the request rather than towards the
//   scale's own rating. A wrong answer that overshoots reads past it (`9/7`)
//   rather than throwing, because the *rating* is what `admit` still enforces.
// - **A run that ends holding negatives has them cancel against what the crate
//   opens into**, because `Tally.admit` checks the pile's own most recent box
//   and pairs off with its opposite rather than weighing every box as one. See
//   request 4, which is the only one here that ends holding a negative — and
//   the only reason it is visible is that request 4 resolves.
//
// **Nothing in this set needs `requiresFilledStations`.** It exists for a request
// an untouched board would satisfy; here every `out` is out of reach of the
// opening load, so the empty board loses on its own and the flag would only be
// saying something the arithmetic already says.
export const REQUESTS = [
  // **Which operator?** One unit in, three back, one cell to fill, and two cards
  // carrying the *same number* — so the question is purely which operation that
  // number is attached to. `+2` gives 3 and `×2` gives 2, and the belt shows you
  // which one you picked.
  //
  // **The goal is three rather than four**, and that is the one thing here that
  // was not free. Four is out of reach of this tray: from one unit `+2` is 3 and
  // `×2` is 2, and no arrangement of a single machine lands on it. The two ways
  // to buy four are to break the shared number (`+3` and `×2`, where a player can
  // pick by reading the digit instead of the operator) or to start from two
  // (where `+2` and `×2` both give four and there is no question left). Keeping
  // the pair matched is worth more on the first request than the particular
  // total, so the total moved.
  {
    stations: 1,
    resolve: false,
    machinations: true,
    showTutorial: true,
    in: { crates: 0, units: 1 },
    out: { crates: 0, units: 3 },
    tray: [
      { operator: '+', number: 2 },
      { operator: '×', number: 2 },
    ],
  },

  // **Two cells, four cards, and only one pair in one order reaches five.** This
  // is the precedence lesson, asked with enough distractors that it cannot be
  // stumbled into: `1 ×2 +3` is 5, and every other arrangement of any two of
  // these four is something else.
  //
  // The near miss is the whole point. `1 +3 ×2` is **7**, not 5 — the `×`
  // reaches back over the `+` and folds its operand, so the machine that runs
  // first is the one on the *right*. Read left to right both orders would give
  // five, and that is exactly the reading this board exists to break.
  //
  // **`×1` is a deliberate no-op**, and it is the card that catches a player
  // who is choosing by shape rather than by value: it looks like an operation
  // and costs a cell to find out it is not one. `−2` is the other trap, and the
  // only one that can send the run below zero.
  //
  // Every arrangement, so the uniqueness is checkable rather than asserted:
  // `×2 +3`→5, `+3 ×2`→7, `×1 +3`→4, `+3 ×1`→4, `+3 −2`→2, `−2 +3`→2,
  // `×1 ×2`→2, `×2 ×1`→2, `×1 −2`→−1, `−2 ×1`→−1, `×2 −2`→0, `−2 ×2`→−3.
  {
    stations: 2,
    resolve: false,
    machinations: true,
    in: { crates: 0, units: 1 },
    out: { crates: 0, units: 5 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 1 },
      { operator: '×', number: 2 },
      { operator: '−', number: 2 },
    ],
  },

  // **The same question as the first, now asked of an unknown.** A crate in, the
  // crate and two back, one cell, and the same matched pair — `+2` builds
  // `x + 2` and `×2` builds `2x`.
  //
  // **Asking it in the unknown is what makes the two answers different
  // *shapes*** rather than two numbers: one crate beside two ones against two
  // sealed crates. A player who got the first request right by counting has to
  // do something else here.
  //
  // **`worth` may not be two.** Grading reads what a collection comes to, and
  // `x + 2` weighs `worth + 2` against `2x`'s `2 × worth` — equal exactly when
  // the unknown is worth two, which would make both cards correct and the lesson
  // disappear. Five keeps them at 7 and 10, and puts seven boxes on a scale
  // rated for fifteen once the crate opens.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 5,
    stations: 1,
    resolve: false,
    machinations: true,
    in: { crates: 1, units: 0 },
    out: { crates: 1, units: 2 },
    tray: [
      { operator: '+', number: 2 },
      { operator: '×', number: 2 },
    ],
  },

  // **The first request that has to be resolved to be answered.** The crate is
  // worth four, the customer asks for one, and the only way to see that `−3` is
  // the card is to read the legend — the shapes `+3` and `−3` build are equally
  // plausible until the unknown has a value. `4 − 3 = 1`; `4 + 3 = 7`.
  //
  // It is the first time the legend is load-bearing rather than decorative, and
  // the first time the run ends **below** where a machine left it.
  //
  // **The discharge cancels, and it is this request that shows it.** The
  // winning run ends holding `{ crates: 1, units: −3 }` — a crate and three
  // *negative* ones. The three negatives cross first and stand on the scale;
  // then the crate opens into four, and each of the first three positives that
  // cross meets a negative already standing there and cancels it rather than
  // joining the pile — `Tally.admit` checks the pile's own most recent arrival
  // for exactly this. What is left standing is the fourth positive, so the
  // scale reads **one**, matching the answer. The verdict was always
  // unaffected either way: grading reads `SchematicScene.contents` and never
  // the scale.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 4,
    stations: 1,
    resolve: true,
    machinations: false,
    in: { crates: 1, units: 0 },
    out: { crates: 0, units: 1 },
    tray: [
      { operator: '−', number: 3 },
      { operator: '+', number: 3 },
    ],
  },

  // **Both lessons at once, and the answer weighed out in full.** The crate is
  // worth two, three cards are on the table, two cells are open, and the
  // customer asks for seven ones.
  //
  // `x ×2 +3` is the only arrangement that gets there, and it needs both halves
  // of what came before: the order has to be right (`+3 ×2` folds to `+6` and
  // gives 8, not 7) *and* the legend has to be read (nothing about the shapes
  // says which pair totals seven — only what the crate is worth does).
  //
  // Every arrangement: `×2 +3`→7, `+3 ×2`→8, `×2 −2`→2, `−2 ×2`→−2,
  // `−2 +3`→3, `+3 −2`→3.
  //
  // **The discharge is the answer being counted rather than taken on trust**,
  // and this is the request built for it: the run ends on `{ crates: 2, units: 3 }`,
  // so three ones cross the bore, then two crates open into two apiece, and
  // seven boxes stand on a scale rated for fifteen. Every one of them is
  // positive, which is what request 4 cannot say.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 2,
    stations: 2,
    resolve: true,
    machinations: false,
    in: { crates: 1, units: 0 },
    out: { crates: 0, units: 7 },
    tray: [
      { operator: '×', number: 2 },
      { operator: '−', number: 2 },
      { operator: '+', number: 3 },
    ],
  },

  // **The bracket, and the capstone.** `(x + 3) × 2` with the unknown worth two, so
  // the customer gets ten. It asks for two machines, an order, a bracket and a
  // resolve all at once — four lessons the rest of this list introduces one at a
  // time — which is exactly why it belongs last rather than first. It was briefly
  // the opening request instead, for testing: the bracket was the newest mechanism
  // on the board and that was the fastest way to reach it. `showTutorial` moved
  // with it back then and stays with request 1 now that this is no longer it.
  //
  // **This is the request the parenthesis exists for.** Without a bracket the run
  // does what it has always done: the `×2` reaches back over the `+3`, folds its
  // operand into `+6`, and the answer is `x + 6` — **eight**, not ten. The board is
  // not wrong to do that; `x + 3 × 2` *is* eight. What the player has never been able
  // to write is the other expression, and the bracket is the whole of it.
  //
  // Every way the tray can be used, so the answer is unique rather than asserted
  // (the unknown is worth two throughout):
  //
  //   `+3 ×2` no bracket        `x + 6`   → 8
  //   `×2 +3` no bracket        `2x + 3`  → 7
  //   `+3 ×2` bracketing both   `x + 6`   → 8   (the fold happens inside the bracket)
  //   `×2 +3` bracketing the `×` `2x + 3`  → 7
  //   **`+3 ×2` bracketing the `+`  `2x + 6`  → 10**
  //
  // **The bracket has to open at the run's own left end**, which is the only place
  // it may open on a board whose consist stands in the first cell — see
  // `utils/precedence.js`, where a bracket that does not enclose the leading operand
  // is deliberately not read. So the choice the player actually makes is *where to
  // close it*, and closing it after the `+3` rather than after the `×2` is the whole
  // question.
  //
  // **It plots**, and it is the request `plot` was built on. The answer is `2x + 6`,
  // which is two crates and six ones and reads as nothing in particular until the
  // unknown is spent — so this run has to *state a number* one way or another. The
  // wall states it by weighing: every crate opens into the two the legend claims and
  // ten boxes stand on the plate. The plane states it as a **place**: the unknown is
  // worth two, so two went in, ten came out, and the mark lands at `(2, 10)` — one
  // point of the relationship these two machines are.
  //
  // **The discharge is unchanged and is the whole mechanism.** Six ones cross the
  // bore, then each crate opens at the mouth into the two the legend claims and sends
  // them over as well — ten boxes in all, each one raising the mark by one before it
  // goes. So the answer is not announced at the end; it is **counted out**, and the
  // mark ends at `(2, 10)` having climbed there a box at a time.
  //
  // **Every wrong arrangement ends somewhere else on the same line** — 8 for `+3 ×2`
  // unbracketed, 7 for `×2 +3` — which is the argument for plotting this one rather
  // than weighing it: on a scale a wrong answer is a smaller pile, and on a plane it
  // is a different place.
  //
  // **`resolve` stays true, and `plot` needs it to be.** The boxes crossing the bore
  // are what raise the mark, so this request discharges exactly as it always did —
  // and it is also what keeps the `VariableLegend` on the sheet, which with the
  // readout gone is the only thing left saying that the unknown is worth two. That
  // claim is the x the mark stands at.
  //
  // **Two stations, three things to place.** The third cell stays plain conveyor,
  // which is also where the closing bracket has room to stand if the player puts it
  // at the wrong join and wants to see what that does.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 2,
    stations: 2,
    resolve: true,
    plot: true,
    machinations: false,
    in: { crates: 1, units: 0 },
    out: { crates: 0, units: 10 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 2 },
      { parenthesis: true },
    ],
  },
];
