import { Container, Graphics } from 'pixi.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { splitBoxes } from '../../utils/rational.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **What a `+` or a `−` machine is holding, loaded into its hopper** — a column of
// carriers standing in the throat, one box per unit, resting on the mouth.
//
// This is the third drawing of a held value and the argument for it is the same
// one `Operand` makes against a numeral: a machine holding *three* holds three of
// something, and the something has to be the same box the belt carries or the
// claim is decoration. Where it parts company with `Operand` is **which** box:
//
//   `Operand`     outline boxes in rows of five, above the hopper. Hollow because
//                 a unit held is a unit *pending* — not yet delivered.
//   `HopperLoad`  the carriers themselves — the board's own chamfered box, in
//                 ink or in red — stacked in the mouth. Loaded material, not a
//                 pending promise: a hopper is where you put what the machine is
//                 about to use.
//
// They are alternatives, not layers, exactly as `Operand` and `Magazine` are — a
// machine draws one of the three and `MachineTile` picks. Both of these fill
// upward from a **bottom-centre** origin and both answer `blockWidth`,
// `blockHeight`, `setCount`, `detach` and `like`, so a fold can move either one
// without asking which it got.
//
// ------------------------------------------------------------------- the sign
//
// **The count is signed, and the sign is what kind of box is stacked** — never a
// mark laid over the stack. `+3` is three units hatched the positive way; `+−3`
// is three negative ones, red and leaning the other way, under a plate that still
// reads `+`. That is
// the same rule `Consist` follows for a signed `units` count on the deck, and for
// the same reason: on this board a minus is a different *kind* of carrier, not a
// different count of one.
//
// So a machine's two halves are drawn in two places and each says one thing. The
// **plate carries the operator** — what the machine does. The **hopper carries
// the operand** — how many, and of what. `−3` is a minus plate over three
// positive boxes; `+−3` is a plus plate over three negative ones. Read together
// they are two different machines that happen to compute the same thing, which is
// exactly what the arithmetic says they are.
//
// ------------------------------------------------------------- the handoff
//
// **The hopper only carries the operand while it can actually state it**, and
// `statesInBoxes` is that question. Past `MAX_DRAWN`, or on a fraction, the boxes
// are not drawn short — they are not drawn at all, and **the plate takes the
// number back**: a `+12` reads `+12` on its plate over an empty hopper, exactly as
// every machine did before this class existed.
//
// Either the boxes state the count or the plate does. Never both, which is the
// redundancy that got `Operand`'s boxes hidden in the first place; and never
// neither, which is what a column running quietly short under a bare `+` would be.
// `MachineTile` asks the same question in `addMachineFunction` and again in
// `setNumber`, so a fold cannot leave the two disagreeing.
export class HopperLoad extends Container {
  // **Five — the board's countable-at-a-glance number**, the same one a `Tally`
  // course, an `Operand` row and a `VariableLegend`'s units are cut to.
  //
  // **Past it the boxes are not drawn short, they are not drawn at all**, and the
  // plate takes the number back instead (`MachineTile.setNumber`,
  // `MachineFunction.showNumber`). That is the whole difference between this cap
  // and `Operand.MAX_DRAWN`, which lets a block run quietly short while the plate
  // carries the truth. Here the plate had *given the number up* — a short column
  // under a bare `+` would be the machine's only statement about what it holds and
  // it would be wrong. So the two drawings hand off cleanly: **either the boxes
  // state the count or the plate does, never both and never neither.**
  //
  // A six-box column would also be 192px of stack over a 96px machine, which is
  // past reading as a count anyway. Note that even five is tall: at 32px a box it
  // stands 160px, and a machine at `MACHINE_TOP` (224) has 144px of sheet above it
  // before the drawing area ends — so a full column crosses the drawing frame into
  // the sheet's top margin by 16px. On the paper, but over the line.
  static MAX_DRAWN = 5;

  // How long one box takes to go down the throat. The drain runs at a **constant
  // rate** rather than a constant duration — four boxes take twice as long as two
  // — so what the eye reads is material feeding through an opening, not a stack
  // of any size dispatched in the same beat. Same rule `convertVariable`'s extract
  // follows for the same reason.
  static DRAIN_MS_PER_BOX = 220;

  // Boxes stand **flush**, the way a `Consist` packs a row — five touching boxes
  // are five, and each one draws its own edge. That last part used to be a
  // separation stroke in the sheet's own stock, drawn because a stack of solid
  // ink squares had no join in it; the carriers are chamfered boxes now, with a
  // paper margin and a silhouette of their own, so the join draws itself and the
  // stroke is gone.

  // A fallback for a caller that has not measured the machine — the carrier's own
  // size, which is what a machine drawn at `RUN_SIZE` works out to anyway. Every
  // real caller passes `box` from `MachineTile.hopperLoadBox`, which reads the
  // throat's width off `MachineDrawing`.
  static DEFAULT_BOX = UnitTile.SIZE;

  // **The same boxes, laid two ways, and the layout is what the block is *for*.**
  //
  //   COLUMN  a machine stating what it is holding, standing in its own throat.
  //           One box wide, because the throat is one box wide.
  //   ROW     the same material **in transit**, laid flat to go down a pipe. One
  //           box tall, because `MachineDrawing.PORT_HEIGHT` is one box tall — a
  //           column cannot come out of a mouth it is three times the height of.
  //
  // The swap happens *inside* a machine, hidden, which is the one place this board
  // reformats anything: the fold sends a column down the hopper and brings a row
  // out of the outlet, exactly as the run feeds a consist in and rebuilds it.
  static COLUMN = 'column';
  static ROW = 'row';

  constructor(count = 0, { box = HopperLoad.DEFAULT_BOX, layout = HopperLoad.COLUMN } = {}) {
    super();

    this.box = box;
    this.layout = layout;
    this.boxes = [];
    this.count = 0;

    // The boxes live one level down so a clip can be their **sibling** rather than
    // their parent — a mask that is a child of what it masks masks itself. Same
    // arrangement `MachineDrawing._buildHatching` uses, and the only reason this
    // class has a layer at all.
    this._stack = new Container();
    this.addChild(this._stack);

    this.setCount(count);
  }

  // **Whether a count can be stated in boxes at all** — the one question the plate
  // and the hopper have to agree on, so it is asked in one place and both read it.
  // Three ways to fail it, and all three end the same way, with the plate saying
  // the number in type:
  //
  //   past five    see MAX_DRAWN. A column that long is not a count you read, it
  //                is a column you would have to measure.
  //   zero         a spent or drained machine holds nothing, and nothing is not a
  //                number worth writing on a plate either.
  //
  // **A fraction used to be the third way, and it is not any more.** `1 + 1 ÷ 2` folds a
  // `+1` into `+½`, and half a box is now a drawing this has: a `PartBox` standing in the
  // throat, cut to the denominator the value carries. So a hopper states `+½` in material
  // like any other held value, and the plate keeps the number only when there is genuinely
  // too much of it to stand in a column. `Operand` still has that gap — see the rough
  // edges; its boxes are hollow and a part-box's material is a solid fill, which is a
  // conflict this class does not have because its boxes *are* the carriers.
  static statesInBoxes(count) {
    return count !== 0 && HopperLoad.boxesFor(count) <= HopperLoad.MAX_DRAWN;
  }

  // **How many boxes a count stands as**: the whole ones, plus one for a part if there is
  // a part. Every rational is a whole number plus at most one proper fraction, so a column
  // is never more than one box taller than its whole part — see `splitBoxes`.
  static boxesFor(count) {
    const { whole, numerator } = splitBoxes(count);
    return whole + (numerator > 0 ? 1 : 0);
  }

  // What a **column** draws for a count. **All of it or none of it** — never a
  // short column, because a short column under a plate that has given the number
  // up would be the machine's only statement about what it holds, and wrong.
  static drawn(count) {
    return HopperLoad.statesInBoxes(count) ? HopperLoad.boxesFor(count) : 0;
  }

  // How many boxes this particular block draws, which is **not the same question
  // for the two layouts**.
  //
  // A column is a machine *stating* what it holds, and a machine is allowed to
  // decline — past `MAX_DRAWN`, or on a fraction, it hands the number to its plate
  // and stands nothing in its throat.
  //
  // **A row is material in transit, and material in transit is always drawn.** A
  // machine may keep its operand to itself while it is sitting there; it may not
  // move that operand to another machine invisibly. That is the whole of what a
  // fold is — you cannot extract three of a numeral, and you cannot extract twelve
  // of one either — so the row ignores the cap and draws every box it has.
  get drawnCount() {
    // A row draws every box it has, part included — which is what closed the gap where a
    // `+½` folding under a `×4` sent a row of **nothing** across the pipe and brought a row
    // of two back. The outbound leg is material now, the same as the return.
    if (this.layout === HopperLoad.ROW) return HopperLoad.boxesFor(this.count);
    return HopperLoad.drawn(this.count);
  }

  // How big the block stands, from its own bottom-centre origin. **Instance
  // getters rather than statics**, because a hopper load's box is sized to the
  // machine holding it and laid out by its own layout, and no class constant knows
  // either — which is also what lets a fold measure whichever drawing it was
  // handed by asking the object instead of a class.
  get blockWidth() {
    const drawn = this.drawnCount;
    if (drawn === 0) return 0;

    return this.layout === HopperLoad.ROW ? drawn * this.box : this.box;
  }

  get blockHeight() {
    const drawn = this.drawnCount;
    if (drawn === 0) return 0;

    return this.layout === HopperLoad.ROW ? this.box : drawn * this.box;
  }

  // Another block of the same boxes at the same size. A fold destroys what went in
  // and builds what comes back out — more of them, which is the whole point — and
  // it must not switch to a *different drawing* in the middle of doing so.
  //
  // `layout` is the one thing it may change, because that is not a different
  // drawing: it is the same boxes turned to go through a pipe instead of standing
  // in a throat, and the fold turns them inside a machine where nothing is
  // visible. Omit it and the new block is laid out like this one.
  like(count, { layout = this.layout } = {}) {
    return new HopperLoad(count, { box: this.box, layout });
  }

  // Rebuilt whole rather than reconciled, for the reason `Consist.setContents`
  // rebuilds: a sign change is a different kind of box, so there is nothing to
  // reconcile in place even when the magnitude is unchanged.
  setCount(count) {
    this.count = count;

    for (const box of this.boxes) box.destroy();
    this.boxes = [];
    this._stack.removeChildren();

    const drawn = this.drawnCount;
    if (drawn === 0) {
      this._layOut();
      return;
    }

    // The whole boxes, then the part on top of them if there is one. A part is a remainder,
    // so it stands where a remainder stands: at the end of what it is left over from, which
    // in a column is the top of the stack.
    const { whole, numerator, parts, fraction, negative } = splitBoxes(count);

    for (let i = 0; i < whole; i++) this.boxes.push(this._addBox(negative));
    if (numerator > 0) this.boxes.push(this._addPart({ fraction, parts, negative }));

    this._layOut();
  }

  // **Part of a carrier standing in the throat**, cut to the denominator the value carries.
  // Sized to the throat exactly as a whole box is — `this.box` is `UnitTile.SIZE` by
  // derivation (`MachineDrawing.HOPPER_MOUTH_WIDTH`), which is the size a `PartBox` draws
  // itself at, so the two stand flush with nothing to reconcile.
  _addPart({ fraction, parts, negative }) {
    const part = new PartBox({ kind: PartBox.KIND.UNIT, fraction, parts, negative });
    this._stack.addChild(part);
    return part;
  }

  _addBox(negative) {
    const box = new Graphics();

    // The belt's own carriers, at whatever size the throat is — one drawing for
    // each sign, asked for by name. A positive puts the sheet's stock behind its
    // hatching the way `UnitTile._paintVisual` does; a negative deliberately does
    // not, so what is behind it shows through.
    if (negative) NegativeUnitTile.paintBox(box, this.box);
    else {
      box.rect(0, 0, this.box, this.box).fill(theme.sheet);
      UnitTile.paintBox(box, this.box);
    }

    this._stack.addChild(box);
    return box;
  }

  // **The hopper empties into the machine.** Called once the cargo is inside and
  // the deck is clear, which is the one moment the machine holds both operands and
  // nothing else is moving — the same moment a machination bubble would play.
  //
  // The whole column goes down together and is **consumed at the lip**, which is
  // what makes it a drain rather than a stack being deleted: the boxes are clipped
  // to everything above y = 0, and since the block's origin *is* the hopper's
  // mouth, that line needs no measuring. Each box crosses in turn on its own,
  // because they are stacked — no per-box sequencing, and none of the bookkeeping
  // that toggling `visible` would need.
  //
  // Travelling exactly `blockHeight` is what guarantees the top box ends level
  // with the lip and so fully below it. Resolves when the hopper is empty.
  //
  // **A column's motion.** A row is a parcel in transit and is destroyed by
  // whatever was carrying it; nothing drains one, and the arithmetic below would
  // move it by a single box if anything tried.
  drain() {
    const falling = this.boxes;
    if (falling.length === 0) return Promise.resolve();

    const fall = this.blockHeight;
    const clip = this._clipAboveLip();
    this._stack.mask = clip;

    return Promise.all(
      falling.map((box) =>
        tween(box, { y: box.y + fall }, falling.length * HopperLoad.DRAIN_MS_PER_BOX),
      ),
    ).then(() => {
      this._stack.mask = null;
      clip.destroy();
      this.setCount(0);
    });
  }

  // Everything above the hopper's mouth, which is this block's own origin. Wide
  // enough that a negative box's outline is not shaved at the edges.
  _clipAboveLip() {
    const reach = this.blockHeight + this.box;

    const clip = new Graphics().rect(-this.box, -reach, this.box * 2, reach).fill(0xffffff);
    this.addChild(clip);

    return clip;
  }

  // **Bottom-centre origin in both layouts**, which is what lets a caller place
  // either one with the same arithmetic: a column stands on the hopper's lip at
  // `y = lip`, and a row centres on the process line at `y = portY + blockHeight/2`
  // — the same expression the fold already used for a column, because a one-box
  // block's own half-height *is* half a box.
  //
  // A column fills upward so the origin stays still as the count changes. A row
  // fills left to right about its centre, flush, because a row of boxes on this
  // board is a collection and touching boxes are what a collection looks like.
  _layOut() {
    if (this.layout === HopperLoad.ROW) {
      const left = -this.blockWidth / 2;
      this.boxes.forEach((box, i) => box.position.set(left + i * this.box, -this.box));
      return;
    }

    const half = this.box / 2;
    this.boxes.forEach((box, i) => box.position.set(-half, -(i + 1) * this.box));
  }

  // Hands the boxes over to `into`, keeping them where they are on screen, and
  // leaves this empty. Identical in contract to `Operand.detach`, which is what
  // lets a fold hold either. The toGlobal/toLocal round-trip is the one every
  // reparenting on this board does; without it each box jumps to wherever its old
  // offset lands in the new space.
  detach(into) {
    const taken = this.boxes;
    this.boxes = [];
    this.count = 0;

    for (const box of taken) {
      const world = box.getGlobalPosition();
      into.addChild(box);
      box.position.copyFrom(into.toLocal(world));
    }

    return taken;
  }
}
