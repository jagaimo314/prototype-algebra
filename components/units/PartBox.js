import { Container, Graphics } from 'pixi.js';
import { Crate } from './Crate.js';
import { CutMarks } from './CutMarks.js';
import { NegativeUnitTile } from './NegativeUnitTile.js';
import { UnitTile } from './UnitTile.js';
import { theme } from '../../theme.js';

// **Part of a box, drawn as a gauge.** Three rules, obeyed whether it is whole or part:
//
//   **1. The outline is always drawn, always full size.** A box that has given material up
//   is still a box-sized space on the deck. That is what keeps a consist a uniform, expected
//   size — the cell pitch, the machine mouth and the tally's bore are all cut to one box,
//   and a row of ragged widths would be a row none of them fits.
//
//   **2. The cut lines are always drawn**, at every `i/parts` of the footprint. A whole box
//   carrying a centre cut says *halves*; the part beside it is one of them. So the
//   denominator is stated by the boxes that survived intact, and it scales.
//
//   **3. The cut side carries no material.** For a crate that means no rails, no brace, no
//   stencil; for a unit it means **no fill at all**. The outline is the whole of the box, and
//   what is drawn inside is how much of it there is.
//
// Dashed and solid say different things, and that is the whole of the reading: **dashed is
// where the box could be cut, solid is where it was.** So the division a part-box actually
// stops at gets a solid level line and no dash, and the divisions it never reached stay
// dashed. `CutMarks` skips a mark that would land on the level for exactly this.
//
// **Not a box drawn at reduced scale.** That reads as a *smaller* box rather than part of
// one, and it breaks the invariant the `Tally` is built on — carriers on this board are told
// apart by their drawing and never by their size.
//
// Each kind keeps its own origin — a `Crate` stands on its bottom-centre, a `UnitTile` hangs
// from its top-left — so a part drops into a row exactly where the real thing would.
export class PartBox extends Container {
  static KIND = { UNIT: 'unit', CRATE: 'crate' };

  static OUTLINE_WIDTH = Crate.OUTLINE_WIDTH;

  // ------------------------------------------------------------------ the sign
  //
  // **A part-box is negative when its stroke is red**, and the stroke is the whole of the
  // rule. The outline, the cut marks and the level line take `theme.negative` together, so
  // what identifies a box as owed is the line around it rather than anything inside.
  //
  // That is a different answer from the one the whole carriers give, and it had to be. A
  // `NegativeUnitTile` is deliberately **hollow** — marks on a field, nothing painted
  // inside — while rule 3 above says a part-unit's material is a **solid fill** drawn to
  // the level. The two cannot both be the identifier: a part drawn hollow has nothing left
  // to say *how much* of it there is. So the fill goes on saying how much and the stroke
  // says which sign, and the material inside takes the same red so a part never reads as a
  // positive quantity sitting in a red box.
  //
  // The consequence worth knowing: **a negative part is more solid than a negative whole.**
  // That is the price of the split, and it is paid in the one direction that keeps both
  // readings — a hollow negative whole still reads as owed because a whole box has nothing
  // else to say, and a filled negative part still reads as a quantity because its fill is
  // the only thing that can state one.
  constructor({ kind = PartBox.KIND.UNIT, fraction = 1, parts = 1, label = 'x', negative = false } = {}) {
    super();

    this.kind = kind;
    this.fraction = fraction;
    this.parts = parts;
    this.negative = negative;

    // One ink for the whole drawing, read once and used everywhere below — the same shape
    // `Crate` uses for exactly the same reason: a sign that is stated by half a drawing is
    // a sign that can be half missed.
    this.ink = negative ? theme.negative : theme.line;

    if (kind === PartBox.KIND.CRATE) this._drawCrate(label);
    else this._drawUnit();
  }

  // **What this box is worth**, which is what a scale has to ask it rather than counting
  // it. A whole `UnitTile` is one and a `NegativeUnitTile` is minus one; a part is that
  // much of one. A part-**crate** is worth nothing here for the same reason a whole crate
  // is: what an unknown comes to is a claim the sheet makes, not something the box carries.
  get value() {
    if (this.kind === PartBox.KIND.CRATE) return 0;
    return this.negative ? -this.fraction : this.fraction;
  }

  // A part-box occupies a **whole** box's space — rule 1 — so anything laying out a row reads
  // the full footprint here, exactly as it would off a `UnitTile`. That is also what lets one
  // fall out of an extruder among whole units without a single one of `AdditionWindow`'s
  // measurements knowing the difference.
  get unitSize() {
    return this.kind === PartBox.KIND.CRATE ? Crate.WIDTH : UnitTile.SIZE;
  }

  // Its material is a solid fill rather than line work, so there is nothing to clip: the part
  // that is there is the fill drawn to the level, and the cut side is left with no fill at
  // all. That is what makes a part-unit read as part of a box rather than as a smaller box.
  _drawUnit() {
    const size = UnitTile.SIZE;
    const level = size * this.fraction;

    // The material, in this box's own ink — a negative part fills red, so what is *there*
    // is stated in the same colour as the line around it. `NegativeUnitTile.DEFAULT_COLOR`
    // rather than `theme.negative` directly: the carrier is the authority on what red a
    // box worth minus one is drawn in, and asking it is what keeps the two from drifting.
    if (this.fraction > 0) {
      const material = this.negative ? NegativeUnitTile.DEFAULT_COLOR : UnitTile.DEFAULT_COLOR;
      this.addChild(new Graphics().rect(0, 0, level, size).fill(material));
    }

    this.addChild(new CutMarks({
      parts: this.parts,
      width: size,
      height: size,
      level,
      overInk: true,
      color: this.ink,
    }));

    this.addChild(this._outline(0, 0, size, size));

    if (this.fraction < 1) this.addChild(this._levelLine(level, 0, size));
  }

  // Its material is line work — rails, posts, brace, stencil — so the cut side is the same
  // paper as the empty part of the footprint, and what states the level is the line work
  // running out plus the solid edge closing it.
  _drawCrate(label) {
    const { WIDTH: w, HEIGHT: h } = Crate;
    const left = -w / 2;
    const top = -h;
    const level = left + w * this.fraction;

    // The footprint, in the sheet's own stock: the empty part of a box is paper, not whatever
    // happens to be standing behind it.
    this.addChild(new Graphics().rect(left, top, w, h).fill(theme.sheet));

    if (this.fraction > 0) {
      // The crate inside takes the sign too, which is what turns its rails, posts and brace
      // red — and leans the brace the other way, which is `Crate`'s own statement of a
      // sign and not something to restate here.
      const crate = new Crate({ label, negative: this.negative });

      if (this.fraction < 1) {
        const window = new Graphics().rect(left, top, w * this.fraction, h).fill(0xffffff);
        crate.addChild(window);
        crate.mask = window;
      }

      this.addChild(crate);
    }

    this.addChild(new CutMarks({ parts: this.parts, left, top, width: w, height: h, level, color: this.ink }));

    // Last and always, so every box is the same size and the same weight whatever it carries.
    this.addChild(this._outline(left, top, w, h));

    if (this.fraction < 1) this.addChild(this._levelLine(level, top, top + h));
  }

  _outline(left, top, w, h) {
    return new Graphics()
      .rect(left, top, w, h)
      .stroke({ width: PartBox.OUTLINE_WIDTH, color: this.ink, join: 'round' });
  }

  // Where the material actually ends. Without it the drawing simply runs out, and a box that
  // stops mid-rail with nothing closing it reads as a mistake rather than as a quantity.
  _levelLine(x, top, bottom) {
    return new Graphics()
      .moveTo(x, top)
      .lineTo(x, bottom)
      .stroke({ width: PartBox.OUTLINE_WIDTH, color: this.ink });
  }
}
