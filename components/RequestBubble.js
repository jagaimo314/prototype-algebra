import { Container, Graphics } from 'pixi.js';
import { Crate } from './units/Crate.js';
import { NegativeUnitTile } from './units/NegativeUnitTile.js';
import { UnitTile } from './units/UnitTile.js';
import { VariableTile } from './units/VariableTile.js';
import { theme } from '../theme.js';

// What the customer wants, said without words: what they hand you, an arrow, and
// what they want back.
//
// It is built out of the belt's own vocabulary — a UnitTile is a one, a Crate is
// the unknown — rather than out of glyphs invented for the purpose. That matters
// twice over. The Legend's `= 1` already establishes what a carrier is worth, so
// the request needs no key of its own; and a request stated in the same parts
// the run is made of is the collection model asserted before the player builds
// anything: `▪ → ▪▪▪▪` is four ones, not the numeral four.
//
// **Both counts are signed**, the way the belt's are: a negative `units` is that
// many `NegativeUnitTile`s and a negative `crates` is that many `Crate`s drawn
// `negative`. So a request may now ask for — or hand over — something owed, which
// it could not before: the loops ran from zero and a negative count simply drew
// nothing. There is still no minus glyph in the row, and there should not be. A
// request is stated in the carriers the run is made of, so `x − 2` is a crate and
// two boxes that are owed, not an expression with an operator in it.
//
// Local origin is the **centre of the content**, so it takes a point and centres
// on it.
//
// `bubble: false` draws the row on its own, with no rounded body and no tail —
// what `Monitor` shows on its screen, and what `RequestNote` draws on its own
// square of paper in the schematic's corner.
//
// `input: false` drops the left-hand half — what was handed over, and the arrow —
// and states only what is wanted. **The class still knows how to say the whole
// sentence and that is deliberate**: `in → out` *is* a request, and a row that
// could only ever say half of one would be misnamed. What changed is that the one
// live caller no longer wants the whole of it — see `RequestNote`, which is a
// **work order** rather than a statement of the request, and where the argument
// for cropping it lives.
//
// **This lives at the top of `components/` rather than under `booth/`**, where it
// was built first. It draws a request out of `../units/` carriers and reads
// nothing about the room — no `Desk`, no `Customer`, nothing booth-specific — so
// once the schematic wanted to say the same thing in its own corner, the honest
// fix was moving the one drawing rather than keeping two. `CounterScene` and
// `RequestNote` both import it from here.
export class RequestBubble extends Container {
  static PADDING = 24;
  static GAP = 18;

  // **How many carriers stand in a row before the next one starts under it.** It
  // was one row however long, which is fine for three boxes and unreadable at ten:
  // request 6 asks for ten units, and on a 200-wide note a row of ten shrank to
  // half size to fit. Five rows of the same quantity fit at **full** size, and
  // five is a number you read rather than count.
  //
  // It is deliberately the same five `Parcel.PER_COURSE` uses, and deliberately
  // **not imported from it**: this file is at the top of `components/` and must not
  // reach into `booth/`. What binds them is that they are two drawings of one
  // quantity — the work order and the tray — and a player who counted five across
  // on the paper should find five across in the goods.
  static PER_ROW = 5;

  static ARROW_LENGTH = 34;
  static ARROW_HEAD = 8;

  static CORNER = 14;
  static OUTLINE_WIDTH = 2;

  static TAIL = { offset: 52, width: 34, drop: 30 };

  constructor(stage, { request, bubble = true, input = true } = {}) {
    super();

    this._stage = stage;
    this._withBubble = bubble;
    this._withInput = input;

    this._body = new Graphics();
    this.addChild(this._body);

    this._content = new Container();
    this.addChild(this._content);

    if (request) this.setRequest(request);
  }

  setRequest(request) {
    this._content.removeChildren().forEach((child) => child.destroy({ children: true }));
    this._body.clear();

    // **Stated in the same face the deck will carry.** A request showing a
    // lettered crate while the run carries a crossed one is showing a different
    // thing, which is the reason the machination bubble takes the consist's mode
    // too rather than defaulting.
    const face = VariableTile.cargoFace(
      request.displayMode ?? VariableTile.DEFAULT_DISPLAY_MODE,
      request.label ?? 'x',
    );

    // **The lead-in is measured only when it is drawn.** With `input: false`
    // there is no left-hand group and no arrow, so the row is the wanted
    // collection alone and its height is that collection's — not the taller of
    // two, which would leave a crate's worth of air over a row of units.
    const from = this._withInput ? plan(request.in) : { width: 0, height: 0 };
    const to = plan(request.out);

    const { PADDING, GAP, ARROW_LENGTH } = RequestBubble;
    const leadIn = this._withInput ? from.width + GAP + ARROW_LENGTH + GAP : 0;
    const contentWidth = leadIn + to.width;
    const contentHeight = Math.max(from.height, to.height);

    // The content is centred on the local origin, so a block starts half its own
    // height above it — and the two blocks are centred against **each other**
    // rather than hung from a common top, which is what keeps a one-row `in` level
    // with a two-row `out`.
    const top = -contentHeight / 2;
    let x = -contentWidth / 2;

    if (this._withInput) {
      this._layGroup(request.in, face, x, top + (contentHeight - from.height) / 2);

      x += from.width + GAP;
      this._content.addChild(arrow(x, 0));
      x += ARROW_LENGTH + GAP;
    }

    this._layGroup(request.out, face, x, top + (contentHeight - to.height) / 2);

    if (this._withBubble) {
      this._drawBubble(contentWidth + PADDING * 2, contentHeight + PADDING * 2);
    }
  }

  // Crates first, then units, so the row reads the way the expression is
  // written: the unknowns, then the ones. Same order Consist lays out in.
  //
  // **Both counts are signed**, and each is read the way `Consist.setContents`
  // reads its own: the magnitude is how many boxes, the sign is which *kind* of
  // box. A minus-one is a `NegativeUnitTile` and a minus-`x` is a `Crate` drawn
  // `negative` — red, with its brace leaning the other way. There is no minus
  // glyph anywhere in the row and there should not be: a request is stated in the
  // carriers the run is made of, so `−2` is two boxes that are owed and not a two
  // with a mark in front of it.
  //
  // A group is never *mixed* in sign, for the same reason a consist is not: the
  // arithmetic is one signed count, and a row holding both would already have
  // cancelled. `{ crates: -1, units: 3 }` is fine — the two counts are
  // independent — but there is no way to write two crates and one owed crate,
  // and nothing needs one.
  // **It wraps at `PER_ROW` now, and the grid is uniform because the carriers
  // are.** `Crate.WIDTH === UnitTile.SIZE === Crate.HEIGHT`, so one pitch serves
  // both kinds and a row that mixes them still stands square — the same thing
  // `Parcel._stand` leans on, and it is why neither has to measure per box.
  //
  // **A short last row is left-aligned, not centred**, so that the tray and the
  // paper draw one quantity the same way: seven reads as a full five with a two
  // under its left end in both places.
  _layGroup({ crates = 0, units = 0 } = {}, face, left, top) {
    const { PER_ROW } = RequestBubble;
    const size = UnitTile.SIZE;

    const boxes = [];

    const negativeCrates = crates < 0;
    for (let i = 0; i < Math.abs(crates); i++) {
      boxes.push(new Crate({ ...face, negative: negativeCrates }));
    }

    const Carrier = units < 0 ? NegativeUnitTile : UnitTile;
    for (let i = 0; i < Math.abs(units); i++) {
      const unit = new Carrier(this._stage);
      // Nothing in a bubble is draggable. The request is a statement, not a
      // supply of parts.
      unit.eventMode = 'none';
      boxes.push(unit);
    }

    boxes.forEach((box, i) => {
      const x = left + (i % PER_ROW) * size;

      // A Crate is drawn up from its base at its centre and a Tile down from its
      // top-left, so the two only line up if something stands them on a common
      // floor. That is this, once per row.
      const floor = top + (Math.floor(i / PER_ROW) + 1) * size;

      if (box instanceof Crate) box.position.set(x + size / 2, floor);
      else box.position.set(x, floor - size);

      this._content.addChild(box);
    });
  }

  // Paper stock and an ink outline — the one place the room borrows from the
  // drawing. Against blocked colour that reads as something being *shown* to the
  // player rather than as part of the room, which is exactly what a request is.
  _drawBubble(width, height) {
    const { CORNER, OUTLINE_WIDTH, TAIL } = RequestBubble;
    const left = -width / 2;
    const top = -height / 2;
    const bottom = height / 2;

    this._body.roundRect(left, top, width, height, CORNER).fill(theme.sheet);
    this._body
      .roundRect(left, top, width, height, CORNER)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line });

    // The tail is filled over the body's bottom stroke and then stroked down its
    // two sides only, so the bubble and its tail read as one outline rather than
    // as a triangle stuck to a box.
    const baseRight = width / 2 - TAIL.offset;
    const baseLeft = baseRight - TAIL.width;
    const tipX = baseRight + TAIL.drop * 0.4;
    const tipY = bottom + TAIL.drop;

    this._body
      .poly([baseLeft, bottom - OUTLINE_WIDTH, baseRight, bottom - OUTLINE_WIDTH, tipX, tipY])
      .fill(theme.sheet);

    this._body
      .moveTo(baseLeft, bottom)
      .lineTo(tipX, tipY)
      .lineTo(baseRight, bottom)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line });
  }
}

// The block a collection comes to, in rows of `PER_ROW`. Measured rather than
// laid out, because `setRequest` has to know how wide and how tall each side is
// before it can place either — and the arithmetic has to be the *same* as
// `_layGroup`'s or the two halves centre on numbers that disagree.
//
// **Magnitudes, not counts**: a minus-one occupies exactly the room a one does, so
// a signed count that measured negative would pull the block's width backwards and
// centre it off the point it was given.
//
// Width is the *widest* row, which is the full `PER_ROW` for anything past five —
// a short last row does not narrow the block, because it is left-aligned in it.
function plan({ crates = 0, units = 0 } = {}) {
  const count = Math.abs(crates) + Math.abs(units);
  if (!count) return { width: 0, height: 0 };

  const across = Math.min(count, RequestBubble.PER_ROW);
  const rows = Math.ceil(count / RequestBubble.PER_ROW);

  return { width: across * UnitTile.SIZE, height: rows * UnitTile.SIZE };
}

// The only mark in the bubble that is not a part off the belt. It has to be, and
// it is the reason the request needs no verb: an arrow is what "becomes" looks
// like.
function arrow(x, y) {
  const { ARROW_LENGTH: length, ARROW_HEAD: head } = RequestBubble;

  const mark = new Graphics()
    .moveTo(x, y)
    .lineTo(x + length - head, y)
    .stroke({ width: 2, color: theme.line });

  mark.poly([x + length, y, x + length - head, y - head * 0.6, x + length - head, y + head * 0.6]).fill(theme.line);

  return mark;
}
