import { Container } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';
import { splitBoxes } from '../../utils/rational.js';

// What the conveyor actually carries: a row of crates and unit tiles standing
// together on the deck, moved as one.
//
// This is "a value is a collection of tiles" put on a belt. The crates carry the
// unknown and the unit tiles are worth one each, so `x + 3` is a crate and three
// units, and `2x + 6` is two crates and six units — the row *is* the quantity,
// read by adding its terms. Nothing here collapses it into a number.
//
// Like Ledger, this class knows nothing about arithmetic. It is told how many of
// each to hold; what those counts *mean* belongs to the caller.
//
// Local origin is the **deck at the row's centre**, so a consist takes
// `belt.cellCentre(i)` unmodified, exactly like a Crate or an OperatorStand. Its
// members have different origins — a Crate is drawn up from its base, a Tile
// down from its top-left — which is the whole reason laying out is done here
// rather than at each call site.
export class Consist extends Container {
  static SETTLE_MS = 260;
  static FADE_IN_MS = 200;

  // `displayMode` is **how the unknowns in this row state themselves**, and it is
  // the same choice a `VariableTile` makes — a symbol on the face, or no type at
  // all and a crossed panel. Like `label`, a crate takes it when it is made, so a
  // caller changing it has to empty the row first.
  constructor(stage, { label = null, displayMode = VariableTile.DEFAULT_DISPLAY_MODE } = {}) {
    super();

    this._stage = stage;
    this.label = label;
    this.displayMode = displayMode;

    // Crates first, then units, so the row reads the way the expression is
    // written: the unknowns, then the ones.
    //
    // **These hold the *whole* boxes only.** A count may be fractional now — a `÷`
    // divides `crates` and `units` independently, so `3x + 2 ÷ 2` is `{ 1.5, 1 }` — and
    // every rational is a whole number plus **at most one** proper fraction. So a kind is
    // some number of whole carriers and, optionally, one ragged box at the end of them:
    // `_cratePart` and `_unitPart`, each a `PartBox` or null.
    //
    // That "at most one" is arithmetic rather than a simplification, and it is the whole
    // reason a fractional row is tractable: nothing here needs arbitrary fractional
    // layout, only an integer count and one optional tail per kind.
    this._crates = [];
    this._units = [];
    this._cratePart = null;
    this._unitPart = null;

    // **Which kind of one this row is currently carrying.** `units` is signed, so a
    // row is either ones or minus-ones and never both — see `setContents`.
    this._unitClass = UnitTile;
  }

  // **Wholes then the part, within each kind.** A part is a remainder, so it trails the
  // boxes it is left over from — which also puts it against the boundary with the next
  // kind rather than at the far end of the row.
  get members() {
    return [
      ...this._crates,
      ...(this._cratePart ? [this._cratePart] : []),
      ...this._units,
      ...(this._unitPart ? [this._unitPart] : []),
    ];
  }

  // The members of each kind, in the order they stand. Used by the layout and by
  // `detachLeading`, so there is one answer to "what is in this row and in what order".
  get _sections() {
    return [
      { members: [...this._crates, ...(this._cratePart ? [this._cratePart] : [])], crate: true },
      { members: [...this._units, ...(this._unitPart ? [this._unitPart] : [])], crate: false },
    ];
  }

  // The **leading** member — the rightmost, the one at the head of a row
  // travelling right, and the next one `detachLeading` will hand over. Exposed
  // so a caller can see *what kind* of thing is at the head before it commits to
  // taking it: the discharge weighs a unit and opens a crate, and those are
  // different moves.
  get leading() {
    return this.members.at(-1) ?? null;
  }

  // Not `width`: that is Pixi's own bounds-derived accessor, and assigning to it
  // rescales the container.
  // **A part-box occupies a whole box's footprint** — rule 1 of `PartBox` — so this
  // counts it as one. That is the price of a uniform box and it is worth naming: the row's
  // width is no longer the quantity. `x + ½x` takes two crates of room for one and a half
  // crates of value, and everything that measures a row — this, the approach to a
  // machine's mouth, `Tally.mouthX` — is measuring **room**. The trade is deliberate: the
  // cell pitch, the machine mouth and the tally's bore are all cut to one box, and a row of
  // ragged widths fits none of them.
  get consistWidth() {
    const crates = this._crates.length + (this._cratePart ? 1 : 0);
    const units = this._units.length + (this._unitPart ? 1 : 0);

    return crates * Crate.WIDTH + units * UnitTile.SIZE;
  }

  // Reconciles the row to the counts asked for, then lays it out. Members that
  // survive slide to their new places; new ones fade in where they belong.
  //
  // **`units` is signed.** A negative count is that many carriers worth *minus*
  // one, drawn as `NegativeUnitTile`s — which is what lets a run hold `x − 2` on the
  // deck between two machines. It is one signed number rather than a second count
  // because the arithmetic is already just addition: `valueOf` needs no case for it,
  // `applyOperator` subtracts by adding a negative, and a row is never mixed. The
  // machines cancel on contact (see `AdditionWindow`), so `[x, 1, −1]` is a state
  // the run passes through inside a machine and never a state it stands in.
  //
  // `fade: false` turns that fade-in off. A row arriving on open deck should fade
  // up, but a row that is about to be pushed out of a machine's outlet is
  // revealed by *where it is* — it stands finished inside the pipe and comes out
  // as the pipe gives it back, so a fade running underneath would have it
  // materialising twice.
  // **Both counts may be fractional**, and each is reconciled as *wholes plus at most one
  // part* — see `splitBoxes`, and the note on the fields for why one is always enough.
  //
  // The whole boxes are reconciled in place as they always were, so a row that gains or
  // loses a crate keeps the crates it already had. **A part is rebuilt rather than
  // reconciled**: a `PartBox` is drawn to a fixed fraction and denominator at construction,
  // there is nothing on it to set afterwards, and a row's part changes far less often than
  // its wholes do.
  setContents({ crates = 0, units = 0 } = {}, { animate = false, fade = true } = {}) {
    const arrivals = [];

    const crate = splitBoxes(crates);
    const unit = splitBoxes(units);

    // A sign change is a different *kind* of box, not a different count of one, so the ones
    // already standing cannot be reconciled in place — they are the wrong class and would
    // be kept by the length checks below.
    const Carrier = unit.negative ? NegativeUnitTile : UnitTile;

    if (Carrier !== this._unitClass) {
      while (this._units.length) this._discard(this._units.pop());
      this._unitClass = Carrier;
    }

    // **A negative crate is still not a thing this can build**, and the split is where that
    // now shows. `splitBoxes` reports the sign for both kinds, but there is no negative
    // `Crate` on the deck to build — see the rough edges — so a negative crate count still
    // yields an empty crate section rather than boxes that are owed.
    const wantedCrates = crate.negative ? 0 : crate.whole;

    while (this._crates.length < wantedCrates) arrivals.push(this._push(this._crates, this._makeCrate()));
    while (this._crates.length > wantedCrates) this._discard(this._crates.pop());
    while (this._units.length < unit.whole) arrivals.push(this._push(this._units, this._makeUnit()));
    while (this._units.length > unit.whole) this._discard(this._units.pop());

    this._cratePart = this._reconcilePart(
      this._cratePart,
      crate.negative ? null : crate,
      { crate: true, arrivals },
    );
    this._unitPart = this._reconcilePart(this._unitPart, unit, { crate: false, arrivals });

    return this._layOut({ animate, arrivals, fade });
  }

  // The one ragged box at the end of a kind, rebuilt when what is wanted has changed.
  //
  // Returns the part that should be standing there, which may be the one already standing:
  // a row asked for the same contents twice must not throw away a box and make an identical
  // one, because `_layOut` treats a new box as an **arrival** and would fade it in again.
  _reconcilePart(existing, split, { crate, arrivals }) {
    const wanted = split && split.numerator > 0 ? split : null;

    // **Kept only if it is already the box being asked for**, and that is all three of its
    // properties. A `PartBox` carries `fraction` and `parts` rather than a numerator, so
    // the comparison is against those; and the **sign counts**, or a row going from `+½`
    // to `−½` would keep the box it already had and state the wrong one.
    //
    // Getting this wrong is not a redraw, it is a **fade**: `_layOut` treats a new box as an
    // arrival, so a row asked twice for the same contents would flash its part each time.
    if (
      existing &&
      wanted &&
      existing.parts === wanted.parts &&
      existing.fraction === wanted.fraction &&
      existing.negative === wanted.negative
    ) {
      return existing;
    }

    if (existing) this._discard(existing);
    if (!wanted) return null;

    const part = new PartBox({
      kind: crate ? PartBox.KIND.CRATE : PartBox.KIND.UNIT,
      fraction: wanted.fraction,
      parts: wanted.parts,
      // **The sign is the stroke's**, which is the whole of how a part states one — a
      // red-outlined box is owed. See `PartBox`.
      negative: wanted.negative,
      label: crate ? this.label : undefined,
    });

    part.eventMode = 'none';
    this.addChild(part);
    arrivals.push(part);

    return part;
  }


  // Hands the **leading** member — the rightmost, the one at the head of a row
  // travelling right — over to `into`, keeping it where it is on screen. Modelled
  // on `Operand.detach`, including the toGlobal/toLocal round-trip without which
  // the member jumps to wherever its old offset lands in the new space.
  //
  // The row is laid out crates first and then units, so the head of it is the
  // last unit, or the last crate once the units are gone.
  //
  // **It deliberately does not lay the row out again.** The survivors have to
  // stand exactly where they were: the caller is feeding the row through a pipe
  // one member at a time, and re-centring what is left after each one would drag
  // the whole row backwards through the mouth it is being fed into.
  detachLeading(into) {
    const member = this.leading;
    if (!member) return null;

    // Off the end of the row, whichever of the four holdings that is. A part trails the
    // wholes of its own kind, so it is taken before them.
    if (member === this._unitPart) this._unitPart = null;
    else if (this._units.length) this._units.pop();
    else if (member === this._cratePart) this._cratePart = null;
    else this._crates.pop();

    const world = member.getGlobalPosition();
    into.addChild(member);
    member.position.copyFrom(into.toLocal(world));

    return member;
  }

  _push(into, member) {
    into.push(member);
    this.addChild(member);
    return member;
  }

  // **Only the visual face is borrowed.** A `VariableTile`'s symbolic face drops
  // the diagonal so the symbol can stand in the middle of a clear panel; cargo
  // keeps the brace and the corner stencil it has always been drawn with, which
  // is what makes a crate read as a crate on the deck. So the mode changes this
  // row's unknowns only when it asks for the crossed one.
  _makeCrate() {
    return new Crate(VariableTile.cargoFace(this.displayMode, this.label));
  }

  _makeUnit() {
    const unit = new this._unitClass(this._stage);
    // Nothing on the belt is draggable — the only thing the player places is a
    // machine.
    unit.eventMode = 'none';
    return unit;
  }

  _discard(member) {
    if (!member || member.destroyed) return;
    member.removeFromParent();
    member.destroy({ children: true });
  }

  // A Crate stands on its own base and a Tile hangs from its top-left, so each
  // kind gets its own vertical treatment against the same deck line at y = 0.
  // **The origin a member hangs from is its kind's, not its class's.** A crate and a
  // part-crate both stand on their bottom-centre; a tile and a part-unit both hang from
  // their top-left. `PartBox` keeps each kind's own origin precisely so that a part drops
  // into a row exactly where the whole thing would, which is what lets this walk the two
  // sections rather than test every member.
  _layOut({ animate = false, arrivals = [], fade = true } = {}) {
    let x = -this.consistWidth / 2;
    const settling = [];

    for (const { members, crate } of this._sections) {
      for (const member of members) {
        settling.push(
          crate
            ? this._place(member, x + Crate.WIDTH / 2, 0, { animate, arrivals, fade })
            : this._place(member, x, -UnitTile.SIZE, { animate, arrivals, fade }),
        );
        x += crate ? Crate.WIDTH : UnitTile.SIZE;
      }
    }

    return Promise.all(settling);
  }

  _place(member, x, y, { animate, arrivals, fade = true }) {
    if (!animate || arrivals.includes(member)) {
      member.position.set(x, y);

      if (!arrivals.includes(member)) return Promise.resolve();

      if (!fade) {
        member.alpha = 1;
        return Promise.resolve();
      }

      member.alpha = 0;
      return tween(member, { alpha: 1 }, Consist.FADE_IN_MS);
    }

    return tween(member, { x, y }, Consist.SETTLE_MS);
  }
}
