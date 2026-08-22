// **Every way a request can be played, and what each one comes to.**
//
// A level is `{ in, out, tray, stations }` and the player's only move is choosing
// and ordering a subset of the tray. That space is small and fully enumerable, so
// "is this level solvable, and solvable exactly one way?" has an exact answer
// rather than a judgement — which is the whole reason level data should be
// verified rather than reviewed by eye.
//
// **It runs the board's own arithmetic**, `utils/chain.js`, rather than a copy of
// it. A verifier with its own idea of precedence would certify levels the board
// plays differently, which is worse than no verifier at all. That is also why the
// hazard checks ride `evaluateChain`'s `onStep` hook instead of walking the chain
// again here.
//
//   node tools/verify-requests.mjs                 every checked-in set
//   node tools/verify-requests.mjs Demo.json       one of them
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluateChain } from '../utils/chain.js';
import { isSatisfied, valueOf } from '../utils/request.js';

// The run alternates belt and station, so stations are the odd cells — see
// `SchematicScene`'s constructor, which derives the same list. Only the *order*
// matters here: `bracketDepth` asks whether a cell falls short of the span's
// closing boundary, so any ascending run of station cells gives the same depths.
const CRATE_CELL = 0;
const stationCell = (index) => CRATE_CELL + 1 + index * 2;

// ------------------------------------------------------------------ the space
//
// **Every ordered subset of the tray, up to the number of open cells.** Ordered,
// because the belt is an expression and `×2 +3` is not `+3 ×2`. A subset, because
// a player may leave a cell empty and each tray card is exactly one machine —
// `SchematicScene._buildTray` makes one `MachineTile` per entry and never
// restocks, so no card can be played twice.
//
// **The empty chain is one of them**, and leaving it out is how a level an
// untouched board already satisfies gets shipped. `requiresFilledStations` is the
// flag that takes it — and every short chain — back out.
function* arrangements(machines, stations, mustFill) {
  const longest = Math.min(stations, machines.length);
  const shortest = mustFill ? longest : 0;
  for (let length = shortest; length <= longest; length++) {
    yield* orderedSubsets(machines, length);
  }
}

function* orderedSubsets(pool, length, chosen = []) {
  if (chosen.length === length) {
    yield chosen.slice();
    return;
  }
  for (let i = 0; i < pool.length; i++) {
    if (chosen.some((link) => link.card === i)) continue;
    chosen.push({ ...pool[i], card: i });
    yield* orderedSubsets(pool, length, chosen);
    chosen.pop();
  }
}

// **Where a bracket can close, given that it must open at the consist.** A span
// opening part-way along the run is not read at all — `bracketDepth` returns 0 for
// every machine in it — so it plays identically to no bracket and is covered by
// the `null` case already. `encloses` is how many placed machines it holds.
function bracketSpans(chain, hasBracket) {
  const spans = [null];
  if (!hasBracket) return spans;
  for (let k = 1; k <= chain.length; k++) {
    spans.push({ from: CRATE_CELL, to: stationCell(k - 1) + 1, encloses: k });
  }
  return spans;
}

// --------------------------------------------------------------- the hazards
//
// **Three ways a level grades right and plays wrong.** None is visible in the
// answer, so none can be caught by checking it — they are properties of a step,
// and this is the `onStep` watcher that sees them go past.
//
// A hazard is reported for *any* arrangement the tray allows, not only the
// intended one: a player who can build it can hit it.
function watchFor(risks) {
  return ({ kind, operator, number, contents }) => {
    // `DivisionWindow` handed a row with a crate in it returns a promise that
    // never settles, and the bubble stays up forever. Deliberate in the class,
    // fatal in a level.
    if (kind === 'consist' && operator === '÷' && (contents.crates ?? 0) !== 0) {
      risks.add(`÷ meets a row holding ${contents.crates} crate(s) — DivisionWindow never settles`);
    }
    // `Operand` draws hollow outline boxes and cannot state a part of one, so a
    // fold that leaves a fraction has nothing to draw.
    if (kind === 'fold' && !Number.isInteger(number)) {
      risks.add(`a fold leaves an operand of ${number}, which Operand cannot draw`);
    }
  };
}

// ------------------------------------------------------------------ the check
export function verify(request) {
  const tray = request.tray ?? [];
  const machines = tray.filter((card) => !card.parenthesis);
  const hasBracket = tray.some((card) => card.parenthesis);
  const stations = request.stations ?? 0;
  const worth = request.worth ?? 0;
  // The same rule `SchematicScene.load` applies: plotting turns resolving on, and
  // resolving is on unless a request says otherwise.
  const resolve = Boolean(request.plot) || (request.resolve ?? true);

  const risks = new Set();
  const onStep = watchFor(risks);

  if ((request.in?.crates ?? 0) < 0) {
    risks.add('`in` states a negative crate count, which loads an empty belt');
  }

  const solutions = [];
  const played = [];
  // **Two tray cards reading `×2` are one play, not two.** The enumerator walks
  // cards, because that is what a player picks up; but nothing — not the board,
  // not the player — can tell two identical cards apart, so counting both orders
  // of them would report a level as ambiguous purely for offering a duplicate.
  // `ArithmeticRequests.json`'s `×2 ×2 ÷2` is exactly that case.
  const seen = new Set();

  for (const chain of arrangements(machines, stations, request.requiresFilledStations)) {
    for (const bracket of bracketSpans(chain, hasBracket)) {
      const key = describe(chain, bracket);
      if (seen.has(key)) continue;
      seen.add(key);

      const result = evaluateChain({
        opening: request.in,
        chain: chain.map((link, i) => ({ ...link, cell: stationCell(i) })),
        bracket,
        leadingCell: CRATE_CELL,
        resolve,
        worth,
        onStep,
      });

      const entry = { written: key, result, value: valueOf(result, worth) };
      played.push(entry);
      if (isSatisfied(request, result, worth)) solutions.push(entry);
    }
  }

  return { solutions, played, risks: [...risks], target: valueOf(request.out, worth) };
}

function describe(chain, bracket) {
  if (chain.length === 0) return '(nothing placed)';
  const parts = chain.map((link) => `${link.operator}${link.number}`);
  if (!bracket) return parts.join(' ');
  const k = bracket.encloses;
  return `( ${parts.slice(0, k).join(' ')} ) ${parts.slice(k).join(' ')}`.trimEnd();
}

// A collection, written the way the request note states it.
export function state({ crates = 0, units = 0 } = {}) {
  const parts = [];
  if (crates) parts.push(`${crates}x`);
  if (units || !crates) parts.push(`${units}`);
  return parts.join(' + ').replace('+ -', '- ');
}

// ------------------------------------------------------------------- the run
//
// **Guarded, so `verify` can be imported.** The generator checks its candidates
// with this same function, and a module that runs a report the moment it is
// imported would print one every time it did.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  report();
}

export function report() {
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync('.').filter((name) => /^(Demo|Arithmetic|Algebraic).*\.json$/.test(name));

let problems = 0;

for (const file of files) {
  const requests = JSON.parse(readFileSync(file, 'utf8'));
  console.log(`\n${'='.repeat(74)}`);
  console.log(`${file} — ${requests.length} request(s)`);
  console.log('='.repeat(74));

  requests.forEach((request, i) => {
    const { solutions, played, risks, target } = verify(request);
    const worth = request.worth != null ? `, worth ${request.worth}` : '';
    console.log(
      `\n[${i + 1}] ${state(request.in)} → ${state(request.out)}${worth}` +
      ` — ${request.stations} station(s), ${played.length} arrangement(s), target ${target}`
    );

    if (solutions.length === 0) {
      problems++;
      console.log('    UNSOLVABLE — no arrangement of this tray reaches it');
    } else if (solutions.length > 1) {
      problems++;
      console.log(`    AMBIGUOUS — ${solutions.length} arrangements all grade as correct:`);
      for (const s of solutions) console.log(`      ${pad(s.written)} → ${state(s.result)}`);
    } else {
      console.log(`    one solution: ${solutions[0].written} → ${state(solutions[0].result)}`);
    }

    for (const risk of risks) {
      problems++;
      console.log(`    HAZARD — ${risk}`);
    }
  });
}

console.log(`\n${problems === 0 ? 'clean' : `${problems} problem(s) found`}\n`);
process.exitCode = problems === 0 ? 0 : 1;
}

function pad(text) {
  return text.padEnd(22);
}
