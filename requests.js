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
    in: { crates: 1, units: 0 },
    out: { crates: 1, units: 3 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 3 },
    ],
  },
];
