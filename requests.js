// What the customers want. The data itself has moved out to plain JSON — one
// file per lesson topic — so a request list can be authored, reordered or
// swapped for a different curriculum without touching a script, the same way
// puzzles.js used to be the level list and nothing else. This file is now the
// **schema and the loader**, not the data.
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
//   plot        whether the answer is **plotted** rather than weighed, marking a
//               point on a plane behind the wall instead of a pile on a scale.
//               Turns `resolve` **on** rather than off — see `SchematicScene`
//               and `components/graphing/CLAUDE.md`. Defaults to **false**.
//   showTutorial
//               whether the room teaches the two gestures the board cannot teach
//               by shape alone: a ring pulsing around the docket until it is
//               opened, and — the first time the player comes back from the
//               drawing — a faded arrow toward the customer. Meant for the
//               **first request of a session**, since that is the only moment
//               either gesture has not already been learned. Defaults to false.
//   script     the name of a script in `scripts.js` — what the customer *says*
//              while this one is being filled. A script is a map from cue to
//              line, the cues are moments in the room's own loop, and a request
//              that names nothing (which is most of them) is a customer who says
//              nothing. It is **words on a board whose direction is almost none
//              of them**, and the argument for that exception — the learning
//              stays wordless, the job around it does not — is in `scripts.js`
//              and `components/booth/DialogBubble.js`. Largely non-consequential:
//              the only thing a script holds up is the handover, which waits
//              behind the greeting.
//   machinations
//               whether a machine shows its working — the thinking bubble that
//               plays once the cargo is inside it and before anything comes out.
//               Costs the board nothing structurally, unlike `resolve`. Defaults
//               to whatever the page asked for when the scene was built.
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
// **Both counts are signed, and only one of the two signs is safe on `in`.** A
// negative `units` is that many carriers worth minus one — the belt carries them
// (`Consist` swaps in `NegativeUnitTile`s), the scale cancels them, and
// `RequestBubble` draws them, so `in` and `out` may both use it freely. A negative
// `crates` is that many unknowns **owed**, and it is drawn but not carried: the row
// on the monitor's — now the note's — paper states it as `Crate`s in
// `theme.negative` with their brace leaning the other way, and `valueOf` grades it
// (`crates * worth`), but `Consist.setContents` builds an empty row for a negative
// crate count and `Tally` has no idea what one weighs. **So write a negative
// `crates` in `out` if a lesson wants it, and never in `in`** — a request handing
// one over loads a belt with nothing on it. See the root `CLAUDE.md`'s rough edges.
//
// `displayMode` is written as a plain string rather than as
// `VariableTile.DISPLAY.VISUAL`, because a JSON file can't import it and the
// whole point is that this data carries no Pixi. The values are the two on
// `VariableTile.DISPLAY`; keep them in step.

// ---------------------------------------------------------------- the sets
//
// Four JSON files, each a plain array of requests in the shape above — the same
// data `puzzles.js` used to hold as JS, moved to JSON so a set can be swapped
// without touching a script. `key` is what a caller (or a URL's `?set=`) asks
// for; `label` is what `main.js` puts on the button that leads to it.
//
// - **`arithmetic`** — plain units, no unknown. Which operator, then which
//   order, mirroring the shape of the original two-lesson opening.
// - **`expressions`** — a crate from the first request on, and it never
//   resolves: the lesson is building the right *shape* of expression, not
//   weighing it. See `AlgebraicExpressions.json`.
// - **`equations`** — a crate whose worth is stated, resolved to a number:
//   solve for what the chain comes to once `x` is given.
// - **`demo`** — the original six-request curriculum this file used to hold
//   directly: which operator, which order, the same two questions asked of an
//   unknown, solving for one, and the capstone that needs a bracket. It is the
//   default set, so a page that asks for nothing (or an unrecognised `set`)
//   still gets exactly what `booth.html` has always opened on.
export const REQUEST_SETS = [
  { key: 'arithmetic', label: 'ARITHMETIC', load: () => import('./ArithmeticRequests.json') },
  { key: 'expressions', label: 'ALGEBRAIC EXPRESSIONS', load: () => import('./AlgebraicExpressions.json') },
  { key: 'equations', label: 'ALGEBRAIC EQUATIONS', load: () => import('./AlgebraicEquations.json') },
  { key: 'demo', label: 'DEMO', load: () => import('./Demo.json') },
];

const DEFAULT_SET = REQUEST_SETS.at(-1);

// Fetches one set's requests, as plain data — `booth.js` awaits this at module
// scope the same way it awaits the room's artwork. An unrecognised (or missing)
// key falls back to `demo` rather than throwing, so a stray or stale `?set=`
// still opens on something rather than a blank board.
export async function loadRequests(key) {
  const set = REQUEST_SETS.find((candidate) => candidate.key === key) ?? DEFAULT_SET;
  const module = await set.load();
  return module.default;
}
