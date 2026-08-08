// What the customers want. Plain data, no Pixi — so requests can be authored,
// reordered or generated without touching a drawing, the same way puzzles.js is
// the level list and nothing else.
//
// A request is written in the shape the belt already runs on:
//
//   in          what the customer hands over, as `{ crates, units }`
//   out         what they want back, in the same terms
//   tray        the machines on offer for this one
//   label       the symbol a crate carries, when there is an unknown in play
//   displayMode how the unknowns state themselves — see VariableTile.DISPLAY
//   worth       what one unknown is worth, in units — the number the sheet's
//               `VariableLegend` states, and the number a crate opens into at
//               the wall. Omit it when a request has no crates on either side.
//   stations    how many open cells this one offers. The run keeps its full
//               length either way; surplus cells are plain conveyor.
//   requiresFilledStations
//               the drive will not throw until every open cell holds a machine.
//               For a request whose answer is the identity, where an empty board
//               would otherwise be a winning board — see the first one below.
//
// **`out` is graded on what it comes to, not on the shape it is written in** —
// see utils/request.js. That is what lets a request ask for nine ones and accept
// three unknowns worth three each, which is the whole of the second lesson.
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
export const REQUESTS = [
  // **All four operators, and back where you started.** One goes in, one comes back, and
  // every cell has to be filled: `1 ×4 ÷2 +1 −2` runs 1 → 4 → 2 → 3 → 1.
  //
  // **The order it is written in is not the order it was asked for, and that is
  // precedence.** The request wanted `×3 +1 ÷2 −1`, which is 1 → 3 → 4 → 2 → 1 read as a
  // pipeline — but the belt is not a pipeline, it is a written expression (see CLAUDE.md).
  // `1 × 3 + 1 ÷ 2 − 1` means `3 + (1÷2) − 1`, which is 2.5 and puts a half-box on a deck
  // that cannot draw one. The chain here is chosen so that **belt order and precedence
  // order are the same**: ranks run `× ÷ + −`, high to low, so nothing ever folds and the
  // run is sequential after all. `÷2` and `+1` survive from what was asked for; the `×`
  // and the `−` moved to make the arithmetic land on a whole number at every step.
  //
  // That constraint is the lesson rather than a workaround. **Only one arrangement of
  // these four machines gives 1**, and finding it means reading the belt as an expression
  // — which is the thing this board exists to teach, now asked with all four operators at
  // once instead of two.
  //
  // Every intermediate is whole (4, 2, 3, 1) **on purpose**: `applyOperator` divides
  // straight into the same integer counts everything else uses, so a `÷` that does not
  // divide evenly leaves a fraction the `Consist` cannot draw. A wrong order can produce
  // one — it grades as wrong, correctly, but the row it draws on the way there is a lie.
  // See the rough edges.
  {
    stations: 4,
    requiresFilledStations: true,
    in: { crates: 0, units: 1 },
    out: { crates: 0, units: 1 },
    tray: [
      { operator: '×', number: 4 },
      { operator: '÷', number: 2 },
      { operator: '+', number: 1 },
      { operator: '−', number: 2 },
    ],
  },

  // **The unknown, handed back untouched.** An `x` goes in and an `x` comes out,
  // with a `+2` and a `−2` on the table and two cells to put them in.
  //
  // It is first because it is the one request whose answer you can *see coming*.
  // Every other lesson asks you to work out what a machine will build; this one
  // asks you to notice that two of them cancel — and the belt shows it happening,
  // twice over, because the two orders are both right and both correct for the same
  // reason. `x + 2 − 2` puts two ones on the deck and takes them off again;
  // `x − 2 + 2` runs the crate two *below* and comes back up. Same crate at the end.
  //
  // **That is the first sight of a negative on this board**, and it is why the
  // identity is worth spending a level on: a run has to be able to stand at `x − 2`
  // for the operator to mean anything, so the middle of this run is the whole
  // teaching and the ends are deliberately dull.
  //
  // `requiresFilledStations` is load-bearing here as well as on the four-machine chain
  // above, and for the same reason in both. Grading only
  // ever reads the output — see utils/request.js, and that is a rule worth keeping —
  // so an untouched board also produces `x` and would be a winning board. Both cells
  // have to be filled before the drive will throw, which makes "use both" a fact
  // about the machinery rather than a message on the sheet.
  //
  // The crate is crossed rather than lettered: this is now the first request anybody
  // sees, and it should not require reading `x` to play. `worth` is irrelevant to
  // the verdict — one crate in, one crate out, so both sides weigh the same whatever
  // it is — but the wall still opens the crate on the way out, so it has to say
  // something. Five, matching the request after it.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 5,
    stations: 2,
    requiresFilledStations: true,
    in: { crates: 1, units: 0 },
    out: { crates: 1, units: 0 },
    tray: [
      { operator: '+', number: 2 },
      { operator: '−', number: 2 },
    ],
  },

  // An unknown in, the unknown and three back. Both machines carry the same
  // number, so the question is only ever "which operator?" — `+3` gives `x + 3`
  // and `×3` gives `3x`, and neither is the card that happened to be lying
  // there. That is the whole first lesson: adding three and tripling are not the
  // same thing, and the belt shows you which one you picked.
  //
  // **It is asked in the unknown rather than in ones.** Stated as `1 → 4` the
  // two answers are just two numbers, and a player can get it right by counting.
  // Stated as `x → x + 3` the wrong answer is a visibly different *shape* — three
  // sealed crates instead of one and three ones — so the operators differ in
  // what they build, not only in what they total.
  //
  // The crates are crossed rather than lettered: this is the first request
  // anybody sees, and it should not require reading `x` to play.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 5,
    stations: 1,
    in: { crates: 1, units: 0 },
    out: { crates: 1, units: 3 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 3 },
    ],
  },

  // **The same question, now that the unknown has a value.** The tray is the
  // one before's — `+3` or `×3` — and the crate is the one before's, but the
  // sheet's legend now says it is worth three, and the customer asks in *ones*:
  // nine of them.
  //
  // So the operator cannot be chosen by the shape it builds any more, which is
  // the whole point of asking it second. `+3` gives `x + 3`, which weighs
  // 3 + 3 = 6. `×3` gives `3x`, which weighs 3 × 3 = 9. The player has to read
  // the legend, spend it against the crate, and see that tripling an unknown
  // worth three is what gets to nine — the first request on this board where
  // knowing *what x is* is the thing being tested rather than what the two
  // operators do.
  //
  // Nine is also what the wall is for: three crates go in and nine boxes come
  // out of the pipe, so the answer is counted on the scale rather than taken on
  // trust. It stands well inside the scale's rating of fifteen.
  {
    label: 'x',
    displayMode: 'visual',
    worth: 3,
    stations: 1,
    in: { crates: 1, units: 0 },
    out: { crates: 0, units: 9 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 3 },
    ],
  },

  // **Two stations, so the question is the order.** No unknown at all: one goes
  // in, four come back, and both machines have to be used — `×2` and `+2`, one
  // in each cell.
  //
  // This is the first request that is about **precedence** rather than about
  // what an operator does. The belt is a written expression and the run happens
  // in precedence order, so the two arrangements are not the same:
  //
  //   1 × 2 + 2   the `×` binds first — 1 × 2 = 2, then + 2 = **4**
  //   1 + 2 × 2   the `×` reaches back and folds the `+`'s operand — `+2`
  //               becomes `+4` — and then 1 + 4 = **5**
  //
  // Left to right would make both of them four, and that is exactly the reading
  // the board exists to break. The wrong order is not a wrong operator or a
  // mis-drop; it is the whole of `2 + 3 × 3 = 11`, asked in the smallest numbers
  // that still show it.
  {
    stations: 2,
    in: { crates: 0, units: 1 },
    out: { crates: 0, units: 4 },
    tray: [
      { operator: '×', number: 2 },
      { operator: '+', number: 2 },
    ],
  },
];
