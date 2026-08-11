import { Container } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';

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
    this._crates = [];
    this._units = [];

    // **Which kind of one this row is currently carrying.** `units` is signed, so a
    // row is either ones or minus-ones and never both — see `setContents`.
    this._unitClass = UnitTile;
  }

  get members() {
    return [...this._crates, ...this._units];
  }

  // The **leading** member — the rightmost, the one at the head of a row
  // travelling right, and the next one `detachLeading` will hand over. Exposed
  // so a caller can see *what kind* of thing is at the head before it commits to
  // taking it: the discharge weighs a unit and opens a crate, and those are
  // different moves.
  get leading() {
    return this._units.at(-1) ?? this._crates.at(-1) ?? null;
  }

  // Not `width`: that is Pixi's own bounds-derived accessor, and assigning to it
  // rescales the container.
  get consistWidth() {
    return this._crates.length * Crate.WIDTH + this._units.length * UnitTile.SIZE;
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
  setContents({ crates = 0, units = 0 } = {}, { animate = false, fade = true } = {}) {
    const arrivals = [];

    // A sign change is a different *kind* of box, not a different count of one, so
    // the ones already standing cannot be reconciled in place — they are the wrong
    // class and would be kept by the length checks below.
    const wanted = Math.abs(units);
    const Carrier = units < 0 ? NegativeUnitTile : UnitTile;

    if (Carrier !== this._unitClass) {
      while (this._units.length) this._discard(this._units.pop());
      this._unitClass = Carrier;
    }

    while (this._crates.length < crates) arrivals.push(this._push(this._crates, this._makeCrate()));
    while (this._crates.length > crates) this._discard(this._crates.pop());
    while (this._units.length < wanted) arrivals.push(this._push(this._units, this._makeUnit()));
    while (this._units.length > wanted) this._discard(this._units.pop());

    return this._layOut({ animate, arrivals, fade });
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

    (this._units.length ? this._units : this._crates).pop();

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
  _layOut({ animate = false, arrivals = [], fade = true } = {}) {
    let x = -this.consistWidth / 2;
    const settling = [];

    for (const crate of this._crates) {
      settling.push(this._place(crate, x + Crate.WIDTH / 2, 0, { animate, arrivals, fade }));
      x += Crate.WIDTH;
    }

    for (const unit of this._units) {
      settling.push(this._place(unit, x, -UnitTile.SIZE, { animate, arrivals, fade }));
      x += UnitTile.SIZE;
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
