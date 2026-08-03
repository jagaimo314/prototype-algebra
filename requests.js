// What the customers want. Plain data, no Pixi — so requests can be authored,
// reordered or generated without touching a drawing, the same way puzzles.js is
// the level list and nothing else.
//
// A request is written in the shape the belt already runs on:
//
//   in    what the customer hands over, as `{ crates, units }`
//   out   what they want back, in the same terms
//   tray  the machines on offer for this one
//   label the symbol a crate carries, when there is an unknown in play
//
// `{ crates, units }` is exactly what Consist.setContents takes and what the run
// keeps its arithmetic in, so a request needs no translation to become the
// belt's opening load. A crate is one `x`; a unit is worth one. There is no
// coefficient here for the same reason there is none anywhere else — two crates
// side by side already *are* `2x`.
export const REQUESTS = [
  // One in, four out. Both machines carry the same number, so the question is
  // only ever "which operator?" — +3 gives four, ×3 gives three, and neither is
  // the card that happened to be lying there. That is the whole first lesson:
  // adding three and tripling are not the same thing, and the belt shows you
  // which one you picked.
  {
    label: 'x',
    in: { crates: 0, units: 1 },
    out: { crates: 0, units: 4 },
    tray: [
      { operator: '+', number: 3 },
      { operator: '×', number: 3 },
    ],
  },
];
