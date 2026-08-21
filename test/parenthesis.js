import { Application, Container, Graphics, Rectangle } from 'pixi.js';
import { Consist } from '../components/schematics/Consist.js';
import { ConveyorBelt } from '../components/schematics/ConveyorBelt.js';
import { Crate } from '../components/units/Crate.js';
import { MachineFunction } from '../components/machine/MachineFunction.js';
import { MachineTile } from '../components/machine/MachineTile.js';
import { ParenthesisCard } from '../components/parenthesis/ParenthesisCard.js';
import { ParenthesisPylon } from '../components/parenthesis/ParenthesisPylon.js';
import { ParenthesisSpan } from '../components/parenthesis/ParenthesisSpan.js';
import { Sheet } from '../components/schematics/Sheet.js';
import { tween } from '../utils/animate.js';
import { setTextResolution, watchDevicePixelRatio } from '../utils/resolution.js';
import { theme } from '../theme.js';
import { BOARD, CARD, GRID_MAJOR_EVERY, GRID_UNIT_SIZE, SHEET } from '../layout.js';

// **The bench for writing a parenthesis onto the run.**
//
// The board says operations happen in precedence order — `1 + 3 × 2` is 7, not
// 10 — and it says it by *doing* it: the `×` reaches back over the `+` and folds
// its operand before the consist has moved at all. What the board has never had
// is the other half of that sentence: **a way to say do the `+` first anyway.**
// That is what a parenthesis is for, and it is the one piece of notation the run
// cannot currently express.
//
// The run standing here is exactly that case — `1 + 3 × 2`, one unit in the first
// cell, a `+3` and a `×2` in the stations — so the bracket the player places has a
// real argument to make. Nothing computes yet: this page is about the **gesture** and
// the **drawing**, not the arithmetic.
//
// ------------------------------------------------------------------ the gesture
//
// Two steps, because a bracket is never placed alone:
//
//   1  **Drop the card on a left edge.** The card carries **two small pylons** — the
//      same apparatus as the placed one, with the column cut and the neck taken out,
//      so what is in your hand is a picture of what you are about to put down.
//      Picking it up shows every left edge as a dashed candidate — the board stating
//      where a bracket may go, which is how a wordless board asks a question. The
//      nearest candidate to the card's centre takes the drop; anything else sends
//      the card home. **What lands is full size**: the card's pair is a picture of
//      the pair, not the pair itself, so nothing is handed over on the drop.
//   2  **Then choose a right edge.** The card is spent, and the run now carries an
//      unbalanced expression — so every right edge past the opening bracket comes up
//      as a candidate and one of them has to be answered. Clicking one closes the
//      span, which is what **builds the `ParenthesisLink`**: the tie between the two
//      footings appears (a placed parenthesis is one piece of bolted-together
//      apparatus) and the arc across the top deliberately does not. An arc says *this
//      bracket is doing its job right now*, and nothing here is being driven —
//      `__PROBE__.active = true` is what a run will eventually throw.
//
// ------------------------------------------------------------------ the edges
//
// **The run is a row of parts, and a bracket lands on a part's own outer edge.**
// A part is a conveyor segment or a machine standing in a cell, in run order —
// which is what the run already is, since a belt is broken wherever a machine
// stands. So:
//
//   - a **left** bracket goes on the left side of a belt, or — where a machine is
//     standing — on the left edge of the machine;
//   - a **right** bracket goes on the right side of a belt, or on the right edge
//     of a machine.
//
// **Those are the same places, and that is the point.** A machine covers the seam
// between the two belts it interrupts, so its left edge *is* the preceding belt's
// right edge and its right edge *is* the following belt's left edge — verified
// against the live geometry: belt `0..0` runs 62–158, the `+3` runs 158–254, belt
// `2..2` runs 254–350. What the two rules do is decide **which side each place is
// offered to**, and that is the whole of the mechanism: every join in the run is a
// place for an opening bracket *and* a place for a closing one, and the two ends
// of the run are one of each.
//
// **A boundary in the middle of a belt is not an edge.** Cells 5 and 6 are open
// deck inside one segment, so there is nothing there to be the left side of or the
// right side of. A span therefore always encloses **whole parts** — `(1 + 3) × 2`
// is expressible and `(1 +) 3 × 2` is not, and that falls out of where the run
// already breaks rather than from a rule anything has to enforce.
//
// ------------------------------------------------------------------ the meaning
//
// **A closing bracket is a barrier in a gap in the run.** Precedence is a `×`
// reaching back over a `+` on its left and folding that `+`'s operand before
// anything travels; a `)` standing between the two is the thing in the way, so
// the `×` can no longer reach past it and the `+` has to run first and hand its
// result on. `(1 + 3) × 2` is that bracket dropped into the gap between the `+3`
// and the `×2` — which, on this run, is the `+3` machine's right edge. Read that
// way the anchors are not arbitrary points on the deck: they are the gaps a
// barrier can be dropped into, and there are only so many.
//
// ------------------------------------------------------------------ the bench
//
// **Composed directly rather than through `SchematicScene`**, the same choice
// `test/inverse.js` makes and for the same reason: the scene owns the run, the tray,
// the drive and the grading, and folding a half-built mechanism into it would put
// this page's question behind all of that. The four pieces it exercises —
// `ParenthesisCard`, `ParenthesisPylon`, `ParenthesisLink` and `ParenthesisSpan` —
// are the whole of `components/parenthesis/`, so what reads here folds back as
// drawings that already exist. `test/pylon.html` is the bench for the tower's own
// drawing; this page is the bench for putting one down.
//
// **What is deliberately not built: the meaning, in code.** A closed span records
// which edges it stands on (`span.from` / `span.to`) and nothing asks. Making
// `precedence.js` read it — a bracketed stretch resolving before anything outside it,
// whatever the operators — is the next step and it is arithmetic, not drawing.

// ----------------------------------------------------------------- the drawing
//
// Sheet-local coordinates, exactly like `layout.js`'s belt.

const DECK_Y = 288;
const PITCH = MachineTile.SIZE;
const R = ConveyorBelt.OUTER_RADIUS;

// Seven cells is three stations — the board's own length with the right-hand
// column taken. Two of the three are filled, which is what gives the run five
// parts and so five of each kind of edge; a run with one break has only one
// interesting choice in it and this page is about the choosing.
const RUN = {
  x: 40,
  cells: 7,
  machines: [
    { cell: 1, operator: '+', number: 3 },
    { cell: 3, operator: '×', number: 2 },
  ],
};

// What is standing in the first cell: one unit, so the run reads `1 + 3 × 2`.
const CARGO = { crates: 0, units: 1 };

const MACHINE_TOP = Math.round(DECK_Y - Crate.HEIGHT / 2 - MachineTile.portOffset());

// How near the card's centre has to land for an edge to take the drop, measured
// per axis the way `Dropzone.accepts` measures rather than as a radius.
//
// **`x` is a little over half a pitch** — edges are one pitch apart now that both
// sides of a machine are on offer, so a zone of half a pitch either way covers the
// run with no gaps, and the overlap the extra 8 buys is resolved by taking the
// nearest. Any wider and a drop stops saying *which* join it meant.
//
// **`y` is generous because the vertical is not a choice.** There is one run and
// one deck; a card dropped anywhere down the band the run occupies meant the run.
const ACCEPT = { x: 56, y: 140 };

const CONSUME_MS = 260;

// ---------------------------------------------------------------------- the app

const app = new Application();

await app.init({
  background: theme.backdrop,
  resizeTo: window,
  resolution: window.devicePixelRatio || 1,
  autoDensity: true,
  antialias: true,
});
document.getElementById('app').appendChild(app.canvas);

app.stage.eventMode = 'static';

const board = new Container();
app.stage.addChild(board);

// A flat fill rather than a `CaseInterior`. Same call `test/inverse.js` makes:
// this bench is about a mark on the paper, and the component would only add a rim
// these benches have no use for. It used to say `DraftingTable` and mean the wood
// grain; the ground is the press's own interior now, so what is skipped is the
// edge rather than a texture.
board.addChild(new Graphics().rect(0, 0, BOARD.width, BOARD.height).fill(theme.pressInterior));

const paper = new Sheet({
  width: SHEET.width,
  height: SHEET.height,
  margin: SHEET.margin,
  topMargin: SHEET.topMargin,
  unitSize: GRID_UNIT_SIZE,
  majorEvery: GRID_MAJOR_EVERY,
});
paper.position.set(SHEET.x, SHEET.y);
board.addChild(paper);

// **Four layers, in the run's own order.** The belt goes down first so a mounted
// machine covers the ends of the segments it stands between; the cargo stands on the
// deck and under anything standing in it; the machines go over that.
//
// **The bracket layer is last, over all of it** — placed pylons and the dashed
// candidates alike. A pylon is meant to be in front: its column's inner rail is drawn
// with the belt cut out of it, so the shaft reads as passing *through* the run
// without needing to be behind anything (see `ParenthesisPylon`). The candidates get
// the same layer for a duller reason — a ghost's grab box must not sit behind a
// drawing.
const beltLayer = new Container();
const cargoLayer = new Container();
const runLayer = new Container();
const bracketLayer = new Container();
paper.addChild(beltLayer, cargoLayer, runLayer, bracketLayer);

// The tray lies on the **board**, not on the paper — a card is on the table.
const tableLayer = new Container();
board.addChild(tableLayer);

// -------------------------------------------------------------------- the parts

// A cell's centre, in sheet coordinates. The same arithmetic
// `SchematicScene._cellX` does, and it holds whether a conveyor or a machine is
// standing in the cell — a seam consumes exactly one pitch.
function cellCentreX(cell) {
  return RUN.x + R + (cell + 0.5) * PITCH;
}

function stationOrigin(cell) {
  return { x: Math.round(cellCentreX(cell) - MachineTile.SIZE / 2), y: MACHINE_TOP };
}

// One conveyor covering `count` cells starting at `from`. Its outer edges are
// **read off the belt** — `tailX` and `headX` are the barrel axes, which is where
// a segment genuinely stops — rather than recomputed from the pitch.
function addSegment(from, count) {
  const belt = new ConveyorBelt({ cells: count, cellPitch: PITCH });
  belt.position.set(RUN.x + from * PITCH, DECK_Y);
  beltLayer.addChild(belt);

  return {
    kind: 'belt',
    object: belt,
    cell: from,
    span: count,
    leftX: belt.x + belt.tailX,
    rightX: belt.x + belt.headX,
  };
}

// A machine standing in a cell. Its edges are its own tile box — and they land on
// exactly the barrel axes of the belts either side of it, because a mounted
// machine is what closes the seam it interrupts. Reading each part's edges off
// the part itself is what keeps that a fact about the drawing rather than an
// arithmetic coincidence two formulas have to keep agreeing about.
function addMachine({ cell, operator, number }) {
  const machine = new MachineTile(app.stage, { legs: false, operand: true, mounted: true });
  machine.addMachineFunction(new MachineFunction({ operator, number }));

  // Nothing on this page places a machine — the run is a fixed expression the
  // bracket is written onto — so they take no pointer at all, and the candidates
  // over them are never competing with a machine for the drop.
  machine.eventMode = 'none';

  const origin = stationOrigin(cell);
  machine.position.set(origin.x, origin.y);
  runLayer.addChild(machine);

  return {
    kind: 'machine',
    object: machine,
    cell,
    span: 1,
    leftX: machine.x,
    rightX: machine.x + machine.unitSize,
  };
}

// **The run as an ordered row of parts** — belt, machine, belt, machine, belt.
// One pass, closing the open stretch at every machine and at the end of the run,
// which is the same shape `SchematicScene._rebuildSegments` walks; it just keeps
// the machines in the list instead of only using them as breaks.
function buildParts() {
  const machines = new Map(RUN.machines.map((machine) => [machine.cell, machine]));
  const parts = [];

  let from = null;
  const closeBelt = (end) => {
    if (from === null) return;
    parts.push(addSegment(from, end - from));
    from = null;
  };

  for (let cell = 0; cell < RUN.cells; cell++) {
    if (machines.has(cell)) {
      closeBelt(cell);
      parts.push(addMachine(machines.get(cell)));
      continue;
    }
    if (from === null) from = cell;
  }
  closeBelt(RUN.cells);

  return parts;
}

// **Every part gets one edge of each kind**, and the pair of them is the whole
// anchor set. `boundary` is which cell boundary of the run the edge stands on — the
// meaning, kept beside the coordinate so a span can eventually be asked what it
// encloses rather than only where it is drawn.
//
// **One `y`, and it is the deck** — read off a belt rather than written down. Both
// drawings that ever stand on an edge are a `ParenthesisPylon`, ghost or placed, and a
// pylon takes the deck datum the same way a belt and a crate do. It briefly took two,
// while a candidate was a mark hanging *below* the run instead of an outline of the
// tower standing *in* it; the ghost closed that.
function markEdges(parts) {
  const deck = parts.find((part) => part.kind === 'belt');
  const deckY = deck.object.y;

  for (const part of parts) {
    part.left = { side: 'left', x: part.leftX, deckY, boundary: part.cell, part };
    part.right = {
      side: 'right',
      x: part.rightX,
      deckY,
      boundary: part.cell + part.span,
      part,
    };
  }

  return parts;
}

// ------------------------------------------------------------------- the board

let state = null;

function build() {
  for (const layer of [beltLayer, cargoLayer, runLayer, bracketLayer, tableLayer]) {
    layer.removeChildren().forEach((child) => child.destroy({ children: true }));
  }

  const parts = markEdges(buildParts());

  // The leading operand, standing where the run starts. A `Consist` takes a cell
  // centre unmodified — its origin is the deck at the row's centre.
  const consist = new Consist(app.stage, { label: 'x' });
  consist.position.set(cellCentreX(0), DECK_Y);
  consist.setContents(CARGO);
  cargoLayer.addChild(consist);

  // The span is added now and stays empty until something is placed in it. It shares
  // `bracketLayer`'s space with the candidates and sits at the same origin, so an
  // edge's coordinates mean the same thing to a ghost and to the tower that replaces
  // it.
  const span = new ParenthesisSpan();
  bracketLayer.addChild(span);

  const cards = buildCards();

  state = { parts, consist, span, cards, candidates: [] };
  return state;
}

// **The card, as two halves standing flush.** There is no whole-card object: a
// parenthesis is two marks placed one at a time, so the only thing that ever happens
// to a whole card is being torn — and two halves that begin together model that
// better than one card that exists to be destroyed. They share a zig-zag tear (see
// `ParenthesisCard.tearOffsets`), so stood a half-width apart they interlock exactly
// and read as one card.
//
// **Picking one up is the tear.** Nothing is created, destroyed or reparented while
// the drag is live — which is the constraint every handover on this board is shaped
// around, since `Tile._onDragStart` measures its grab offset against the parent it
// started in. The half simply comes away, and the ragged edge left behind is what
// says what happened.
//
// **The closing half is inert until the opening one is down**, because a bracket that
// closes before it opens is not one. Nothing on the card says so, which is the gap
// here — see the rough edges.
function buildCards() {
  const left = new ParenthesisCard(app.stage, { side: 'left' });
  const right = new ParenthesisCard(app.stage, { side: 'right' });

  // Centred on the sheet the way the tray's row is, and measured against the *whole*
  // card so the pair sits where one card would have.
  const x = SHEET.x + Math.round((SHEET.width - ParenthesisCard.WIDTH) / 2);

  left.home = { x, y: CARD.y };
  right.home = { x: x + ParenthesisCard.HALF_WIDTH, y: CARD.y };

  for (const half of [left, right]) {
    half.position.set(half.home.x, half.home.y);

    // Picking a half up is what asks the board where its bracket may go. `Tile` emits
    // nothing on drag start — it only announces the drop — so the question is hung on
    // the pointer event itself, which fires after `Tile`'s own listener and so cannot
    // disturb the grab offset. The ghosts live only between here and the drop: a stage
    // listener starts tracking hover the moment they're raised and stops the moment
    // `tiledragend` fires, so a candidate is never left standing — or highlighted — once
    // the card isn't being dragged any more.
    const onHover = () => updateHover(half);

    half.on('pointerdown', () => {
      showCandidates(half.side);
      app.stage.on('pointermove', onHover);
    });

    half.on('tiledragend', () => {
      app.stage.off('pointermove', onHover);
      onCardDrop(half);
    });
  }

  // **The right half goes down first**, so the left's stock covers the seam rather
  // than the right's being drawn over the tear the two share.
  tableLayer.addChild(right, left);

  right.eventMode = 'none';
  right.cursor = 'default';

  return { left, right };
}

// ---------------------------------------------------------------- the candidates
//
// **The affordance is a shape, not a caption** — and the shape is the tower itself.
// Every edge a bracket may go on stands the pylon that would land there, stroked and
// not filled, at `ParenthesisPylon.GHOST_ALPHA`. That is `Dropzone`'s own idiom (an
// unoccupied station is an outline of what fits) applied to the drawing that will
// occupy it, and it closes the last mismatch in this family: the card is a small
// picture of the tower, the ghost is an outline of the tower, and the tower is the
// tower.
//
// **They are indicators and nothing else** — no `hitArea`, no pointer. Both halves are
// *dragged* onto their edge, so a candidate is never clicked, and something that
// answered the pointer without being clickable would be a promise the board does not
// keep.
//
// **The ghost is on the wrong side of the layer stack and that is deliberate.** It
// sits in `bracketLayer` with the placed towers, over the belt and the machines,
// because that is where the real one will stand — an outline drawn *behind* the run
// would be showing the wrong thing.

function clearCandidates() {
  for (const ghost of state.candidates) {
    ghost.removeFromParent();
    ghost.destroy({ children: true });
  }
  state.candidates = [];
}

// `side` is which end of a part is on offer. A right edge is only a candidate if it
// stands to the right of the bracket already placed — a parenthesis that closes
// before it opens, or on the spot where it opened, is not one.
function showCandidates(side) {
  if (state.span.isClosed) return;
  if (side === 'left' && !state.span.isEmpty) return;
  if (side === 'right' && !state.span.isOpen) return;

  clearCandidates();

  const after = side === 'right' ? state.span.from.x : -Infinity;

  for (const part of state.parts) {
    const edge = part[side];
    if (edge.x <= after) continue;

    const ghost = new ParenthesisPylon({ side, ghost: true });
    ghost.position.set(edge.x, edge.deckY);
    ghost.edge = edge;

    bracketLayer.addChild(ghost);
    state.candidates.push(ghost);
  }
}

// ------------------------------------------------------------------- the drop

// A half's centre, in the bracket layer's space — which is also its pylon's own
// centreline, since the pylon is centred on the half. The card lies on the table and
// the edges are on the paper, so this is the `toGlobal`/`toLocal` round-trip every
// handover on this board makes; the same one `Dropzone.getOriginIn` exists to do.
function cardCentre(card) {
  const world = card.parent.toGlobal({
    x: card.x + card.cardWidth / 2,
    y: card.y + card.cardHeight / 2,
  });
  return bracketLayer.toLocal(world);
}

// In range on both axes, and then **nearest along x** — because x is the only axis
// carrying a choice. Two candidates can both be in range where their zones overlap,
// and the one the half's centre is nearer to is the join it meant.
function nearestCandidate(card) {
  const centre = cardCentre(card);

  let best = null;
  let bestDistance = Infinity;

  for (const ghost of state.candidates) {
    const dx = Math.abs(ghost.edge.x - centre.x);
    const dy = Math.abs(ghost.edge.deckY - centre.y);

    if (dx > ACCEPT.x || dy > ACCEPT.y) continue;
    if (dx >= bestDistance) continue;

    best = ghost;
    bestDistance = dx;
  }

  return best;
}

// **Hover is the same test as the drop, just asked on every move instead of once
// at the end.** The candidate a card would land on if released right now is the
// one that brightens; nothing else changes, because a ghost has nothing to say
// beyond which edge is on offer and which one is closest.
function updateHover(card) {
  const nearest = nearestCandidate(card);
  for (const ghost of state.candidates) {
    ghost.hovered = ghost === nearest;
  }
}

// **One handler for both halves**, because the gesture is the same twice: drop a half
// on a candidate of its own side. What differs is only which door of the span it goes
// through, and the guards in `showCandidates` mean a half can never be holding
// candidates of the wrong kind.
function onCardDrop(card) {
  if (!state) return;

  const opening = card === state.cards.left;
  if (opening ? !state.span.isEmpty : !state.span.isOpen) return;

  const chosen = nearestCandidate(card);

  if (!chosen) {
    clearCandidates();
    tween(card, { x: card.home.x, y: card.home.y }, ParenthesisCard.RETURN_MS);
    return;
  }

  // **The tower replaces the ghost rather than growing out of it.** The span builds
  // its own full-size `ParenthesisPylon` at the edge, so every candidate — the one
  // that was aimed at included — is cleared away. That is the change the pylon
  // brought: the old dashed marker could be *promoted*, because a placed marker was
  // the same drawing as a ghost one, and a filled tower is not an outline.
  const edge = chosen.edge;
  clearCandidates();

  consumeCard(card);

  if (opening) {
    state.span.open(edge);

    // **The prompt.** The run now carries an unbalanced expression, so the board wakes
    // the other half up rather than leaving it dead — but it stays a picture on the
    // table until it is actually picked up: its own `pointerdown` is what raises its
    // ghosts, the same as the half that just landed.
    state.cards.right.eventMode = 'static';
    state.cards.right.cursor = 'grab';
    return;
  }

  // **Closing the pair is what builds the link.** The tie between the two footings
  // appears the moment the second tower is down — a placed parenthesis is one piece
  // of bolted-together apparatus — and the arc across the top deliberately does
  // **not**: `ParenthesisSpan.close` builds the link idle. An arc says *this bracket
  // is doing its job right now*, and nothing on this page is being driven.
  // `__PROBE__.active = true` is what a run will throw when the bracket blocks
  // something.
  state.span.close(edge);
}

// A half is spent the moment its tower is down: what it carried is on the paper now,
// and a piece of card still lying on the table would read as another bracket to
// place.
function consumeCard(card) {
  card.eventMode = 'none';
  card.cursor = 'default';

  tween(card, { alpha: 0 }, CONSUME_MS).then(() => {
    card.removeFromParent();
    card.destroy({ children: true });
  });
}

document.getElementById('reset').addEventListener('click', build);
build();

// ------------------------------------------------------------ stage scaling

// The same fixed-board scaling every page uses: drawn once at 1280 x 800 and
// scaled to fit, so nothing here has to account for the window.
function fitStage() {
  const scale = Math.min(app.screen.width / BOARD.width, app.screen.height / BOARD.height);

  app.stage.scale.set(scale);
  app.stage.x = Math.round((app.screen.width - BOARD.width * scale) / 2);
  app.stage.y = Math.round((app.screen.height - BOARD.height * scale) / 2);

  // Expressed in the stage's own scaled space, or `Tile`'s stage-level
  // pointermove stops firing the moment a drag leaves the board.
  app.stage.hitArea = new Rectangle(
    -app.stage.x / scale,
    -app.stage.y / scale,
    app.screen.width / scale,
    app.screen.height / scale,
  );

  setTextResolution(app.renderer.resolution * scale, app.stage);
}

fitStage();
app.renderer.on('resize', fitStage);
watchDevicePixelRatio(app);

globalThis.__PROBE__ = {
  app,
  paper,
  get state() { return state; },
  get span() { return state?.span; },
  get parts() { return state?.parts; },
  get cards() { return state?.cards; },
  get edges() {
    return state?.parts.flatMap((part) => [part.left, part.right]);
  },
  get active() { return state?.span.active ?? false; },
  set active(next) { if (state) state.span.active = next; },
  build,
  showCandidates,
  onCardDrop,
};
