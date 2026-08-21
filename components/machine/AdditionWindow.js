import { Container, Graphics } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween } from '../../utils/animate.js';

// A MachinationsWindow that visualizes a `+` MachineFunction — and, through two
// statics, a `−` as well. Boxes queue up on the conveyorBelt, fed one at a time by
// the extruder, then all exit together onto the machine's output row.
//
// The row that leaves *is* the value (see "How value is represented" in
// CLAUDE.md), so extruding plain carriers is correct for every input type —
// "+3" means three more boxes on the belt whatever arrived. A variable input
// leaves as [x, 1, 1, 1], which is exactly x + 3.
//
// **Two statics are the whole of the difference between `+` and `−`**: `EXTRUDES`
// is what the machine makes, `CANCELS` is what that annihilates on contact. See
// `SubtractionWindow`, which is those two lines and nothing else. Everything below
// reads them through `this.constructor` and never names a class.
//
// **Annihilation is symmetric, which is why it lives here and not in the
// subclass.** A `+` landing ones on a belt that holds minus-ones has exactly as
// much to cancel as a `−` landing minus-ones on a belt of ones; `x − 2 + 2` and
// `x + 2 − 2` are the same run in a different order and neither may draw four
// boxes where the answer is a crate. A row with nothing of the opposite sign in it
// — every case before subtraction existed — finds nothing to cancel and plays the
// sequence exactly as it always did.
//
// **KNOWN: this sequence does not read correctly on a drawn conveyor.** The
// bubble's belt used to be a plain bar; it is now the board's own
// `ConveyorBelt`, and its **rotation arrow** states that the deck is *running*.
// (The flights said it too and are gone; the arrow alone still says it, so this
// is unchanged rather than closed.) This animation has the arriving value standing still on that
// deck while unit after unit lands beside it and the dropped row shifts right —
// and a thing standing still on a running belt is not something a drawing can
// mean. The value cannot move, either: it is the term the row is being built
// around, and sliding it would say it had been carried off.
//
// So the belt now says one thing and the choreography says another. Neither is
// wrong on its own and **the fix is not to make the value travel** — it is to
// find a way to show "the deck is working, and this stays put" that a reader can
// take in. Undecided; see the rough edges in CLAUDE.md.
export class AdditionWindow extends MachinationsWindow {
  // **The class the extruder stamps out.** Whatever it is has to be a `Tile` with
  // a `SIZE`, because the drop point and the shift step are both measured off it.
  static EXTRUDES = UnitTile;

  // **The class a box out of the extruder annihilates.** Its opposite: one of each
  // is worth nothing, so the pair goes rather than standing on the belt.
  static CANCELS = NegativeUnitTile;

  static CANCEL_APPROACH_MS = 300;
  static CANCEL_HOLD_MS = 220;
  static CANCEL_FADE_MS = 300;

  static EXTRUDER_PIPE_WIDTH = 32;
  static EXTRUDER_PIPE_HEIGHT = 12;
  static EXTRUDER_BASE_WIDTH = 40;
  static EXTRUDER_BASE_HEIGHT = 8;
  static EXTRUDER_COLOR = 0xb2bec3;

  static SHIFT_DURATION_MS = 200;
  static FALL_DURATION_MS = 250;
  // How long the finished row takes to travel off the right edge of the bubble.
  // There is no `EXIT_STAGGER_MS` beside it any more: the row leaves in one piece
  // (see `_clearBubble`), and the only staggered exit left is the delivery out
  // through the machine's outlet, which reads the base class's value.
  static EXIT_DURATION_MS = 400;
  static CLOSE_WAIT_MS = 300;
  static CLEAR_MARGIN = 20;
  static LEFT_MARGIN = 20;
  // How much daylight the arriving cargo leaves in front of the drop point. A
  // single carrier never comes near it; a row can be wider than the whole left
  // half of the bubble, and a unit landing *on top of* what arrived would say
  // something false about where the new ones come from.
  static DROP_CLEARANCE = 8;

  constructor(stage, cargo, machineTile) {
    super(stage, cargo, machineTile);

    // Units travel through this layer; masked to the bubble's own shape so
    // they're clipped while inside the extruder or past the bubble's edge.
    this.beltLayer = new Container();
    this.addChild(this.beltLayer);

    const beltMask = new Graphics()
      .roundRect(0, 0, MachinationsWindow.WIDTH, MachinationsWindow.HEIGHT, MachinationsWindow.CORNER_RADIUS)
      .fill(0xffffff);
    this.addChild(beltMask);
    this.beltLayer.mask = beltMask;

    // Move the tile the base constructor already placed into the masked layer.
    this.beltLayer.addChild(this.tileOnBelt);

    this._buildExtruder();
  }

  _buildExtruder() {
    const { EXTRUDER_PIPE_WIDTH, EXTRUDER_PIPE_HEIGHT, EXTRUDER_BASE_WIDTH, EXTRUDER_BASE_HEIGHT, EXTRUDER_COLOR } =
      AdditionWindow;
    const centerX = MachinationsWindow.WIDTH / 2;

    // The pipe's top sits flush with the top of the bubble, base hanging
    // below it — both inside the bubble's frame rather than poking above it.
    // Added after beltLayer (see constructor), so a falling unit is hidden
    // behind this fixture until it clears the bottom of the base.
    const pipeY = 0;
    const pipe = new Graphics()
      .rect(centerX - EXTRUDER_PIPE_WIDTH / 2, pipeY, EXTRUDER_PIPE_WIDTH, EXTRUDER_PIPE_HEIGHT)
      .fill(EXTRUDER_COLOR);
    this.addChild(pipe);

    const baseY = pipeY + EXTRUDER_PIPE_HEIGHT;
    const base = new Graphics()
      .rect(centerX - EXTRUDER_BASE_WIDTH / 2, baseY, EXTRUDER_BASE_WIDTH, EXTRUDER_BASE_HEIGHT)
      .fill(EXTRUDER_COLOR);
    this.addChild(base);

    this._extruderTopY = pipeY;
  }

  _beltLayout() {
    return {
      centerX: MachinationsWindow.WIDTH / 2,
    };
  }

  // Whether a member of the row is the opposite of what this machine makes — the
  // only thing a box out of the extruder can annihilate.
  //
  // **Tested on the constructor itself, not with `instanceof`.**
  // `NegativeUnitTile extends UnitTile`, so `instanceof` is only unambiguous in one
  // direction: it correctly rejects a positive as a `NegativeUnitTile`, but it
  // accepts a *negative* as a `UnitTile` — which would have a `−` annihilate a
  // minus-one against a fresh minus-one, losing two boxes that should have made −2.
  // Exact class identity is true in both directions, which is what a symmetric rule
  // needs.
  static isCancellable(member) {
    return member?.constructor === this.CANCELS;
  }

  // Overrides MachinationsWindow's dot animation with the full sequence:
  // annihilate what can be annihilated, extrude whatever charges that left, close
  // the row up and leave.
  async showMachinations() {
    const belt = this._beltLayout();
    const Carrier = this.constructor.EXTRUDES;
    const dropX = belt.centerX - Carrier.SIZE / 2;

    // **Whether this window owns what it produces, captured before anything is
    // cancelled.** It cannot be asked at the end: cancelling the arriving carrier
    // away sets `tileOnBelt` to null, which would make a single-carrier run look
    // like a row and quietly stop emitting.
    const owned = !this.carriesRow;

    // 1) what arrived starts already resting on the left side of the belt — no
    // entrance animation — and stays completely still while every other unit is
    // instantiated below. One carrier or a whole row: `_standOn` reconciles the
    // two origins, and nothing below this line needs to know which it got.
    //
    // A row too wide to fit between the margin and the drop point is pushed left
    // off the bubble instead, where the belt mask cuts it — which is at least
    // true (there is more of it than there is room for) where landing units on
    // top of it would not be. See the rough edges: a collection outgrows what is
    // drawn for it, and this is that problem indoors.
    const arrivedWidth = MachinationsWindow.widthOf(this.tileOnBelt);
    const left = Math.min(
      AdditionWindow.LEFT_MARGIN,
      dropX - AdditionWindow.DROP_CLEARANCE - arrivedWidth,
    );
    this._standOn(this.tileOnBelt, left);

    // 2) **annihilate, while there is something to annihilate and a charge to do
    // it with.** `min(opposites, charges)` is never computed up front: the row is
    // asked again each pass, so the two ends cannot drift, and whichever runs out
    // first decides which tail plays. A row holding nothing of the opposite sign
    // skips this entirely, which is every case that existed before `−` did.
    let charges = this.machineFunction.number;
    let cancelled = 0;

    while (charges > 0 && this._nextCancellable()) {
      await this._cancelOne(dropX);
      charges -= 1;
      cancelled += 1;
    }

    // 3-6) whatever the cancelling did not spend comes out of the extruder the
    // ordinary way. `[1,1] − 3` arrives here with one charge left and nothing on
    // the belt to spend it against, which is why the answer is a single minus-one.
    const dropped = [];
    await this._extrude(charges, dropX, dropped);

    // 7) only once every box has been generated does what arrived finally move —
    // to the left side of the most recently dropped box (now the leftmost of the
    // group, right next to the drop point). A row is measured by its own width, so
    // `x + 3` closes up the same way `5 + 3` does.
    const cargo = this._survivingCargo();
    if (cargo) await this._closeUp(cargo, dropped, cancelled);

    const units = cargo ? [cargo, ...dropped] : [...dropped];

    // 8) slide everything right, clear of the bubble's visible area (the belt
    // mask clips them from view once they pass its right edge) — **all of it at
    // once, keeping the spacing step 7 just closed up**. The row is one value by
    // now, so it leaves as one thing rather than a box at a time.
    await this._clearBubble(units);

    // 9) hide the bubble now that the row is safely out of sight behind it.
    this.visible = false;

    // 10) **who emits the output.** Handed a single carrier, this window is the
    // thing that puts the finished row on the board, so it rides out through the
    // machine's outlet. Handed a `Consist`, it is not: the run's own cargo never
    // left the machine, the scene applies the operator and rebuilds the row at
    // the outlet itself, and what is standing on this belt is a drawing of the
    // input that has now been read. It goes with the bubble.
    if (owned) await this._emergeFromMachine(units);

    // 11) wait, then the caller closes the window.
    await new Promise((resolve) => setTimeout(resolve, AdditionWindow.CLOSE_WAIT_MS));

    return units;
  }

  // ------------------------------------------------------------- annihilation

  // The next box that can be cancelled, or null.
  //
  // Asked of the row **each pass** rather than counted once, and asked through
  // `leading` so that it can only ever be the member `detachLeading` will actually
  // hand over. A `Consist` is laid out crates first and units after, so its head is
  // the rightmost box — which is both the one the player would reach for and the
  // one that can leave without anything having to move.
  //
  // A crate at the head returns null and stops the loop, which is how crates come
  // through untouched: an unknown cannot cancel against a one of either sign, and
  // `x − 3` is a perfectly good unsimplified row.
  _nextCancellable() {
    const cargo = this.tileOnBelt;
    if (!cargo) return null;

    const head = MachinationsWindow.isRow(cargo) ? cargo.leading : cargo;
    return this.constructor.isCancellable(head) ? head : null;
  }

  // Takes the box off the cargo and leaves it standing exactly where it was. A row
  // hands its head over with the usual toGlobal/toLocal round-trip; a single
  // carrier **is** the cargo, so taking it empties the belt — and `tileOnBelt`
  // going null is why `showMachinations` captures ownership up front.
  _takeCancellable() {
    const cargo = this.tileOnBelt;

    if (MachinationsWindow.isRow(cargo)) return cargo.detachLeading(this.beltLayer);

    // Already in the belt layer — the constructor put it there.
    this.tileOnBelt = null;
    return cargo;
  }

  // One annihilation: bring the box under the extruder, drop its opposite straight
  // onto it, hold on the pair, and let both go.
  //
  // **The hold is the whole point.** Fading them the instant the opposite lands
  // reads as the extruder deleting a box. A beat with two boxes standing in exactly
  // the same place is what says they are equal and opposite, so the fade that
  // follows is the *sum* of them rather than the loss of one.
  //
  // The box on the belt travels to the drop point rather than the new one
  // travelling to it, because the drop point is where the extruder is: a box has to
  // be under the machine's mouth to be met by what comes out of it, and one that
  // flew sideways to find its partner would be a box the machine threw rather than
  // one it made.
  async _cancelOne(dropX) {
    const Carrier = this.constructor.EXTRUDES;
    const standing = this._takeCancellable();

    await tween(
      standing,
      { x: dropX, y: this._restY(standing) },
      AdditionWindow.CANCEL_APPROACH_MS,
    );

    const opposite = new Carrier(this._stage);
    opposite.eventMode = 'none';
    opposite.x = dropX;
    opposite.y = this._extruderTopY;
    this.beltLayer.addChild(opposite);
    await tween(opposite, { y: this._restY(opposite) }, AdditionWindow.FALL_DURATION_MS);

    // A box that cancels is still a box the machine made, so it costs a charge
    // exactly like one that survives. This is what makes `[1,1] − 3` spend all
    // three.
    //
    // **A no-op on this window as it is currently drawn**, because a `+` or a `−`
    // states what it holds in its hopper and so carries no gauge in here to spend
    // — see `MachinationsWindow`'s constructor. The call stays because the *fact*
    // is about the machine and not about the drawing: whatever the bubble shows,
    // this is where a charge goes.
    this.spendCharge();

    await new Promise((resolve) => setTimeout(resolve, AdditionWindow.CANCEL_HOLD_MS));

    await Promise.all([
      tween(standing, { alpha: 0 }, AdditionWindow.CANCEL_FADE_MS),
      tween(opposite, { alpha: 0 }, AdditionWindow.CANCEL_FADE_MS),
    ]);

    for (const box of [standing, opposite]) {
      box.removeFromParent();
      box.destroy({ children: true });
    }
  }

  // ------------------------------------------------------------- what is left

  // The cargo, or null if there is nothing left of it.
  //
  // A row that gave up every member is still a `Consist` standing on the belt, but
  // it is no longer a term of anything and must not be in the exit list — it is
  // zero boxes wide, and `_clearBubble` would measure its left edge and shift the
  // whole exit by it.
  _survivingCargo() {
    const cargo = this.tileOnBelt;
    if (!cargo) return null;
    if (MachinationsWindow.isRow(cargo) && !cargo.members.length) return null;
    return cargo;
  }

  // What survived closes up against the leftmost box that was made, so `x − 1`
  // reads as one row rather than as a crate, a gap, and then a box.
  //
  // **A row that gave members up has to be laid out again first.**
  // `Consist.detachLeading` deliberately leaves the survivors standing where they
  // were — the board feeds a row through a pipe one member at a time and
  // re-centring after each would drag the whole row backwards — so its
  // `consistWidth` has shrunk while its members have not moved, and every
  // measurement below would be off by the difference.
  async _closeUp(cargo, dropped, cancelled) {
    if (cancelled && MachinationsWindow.isRow(cargo)) await this._reflowRow(cargo);
    if (!dropped.length) return;

    // The last box dropped is the leftmost: every drop lands at the drop point and
    // then shoves the group right.
    const leftmost = dropped[dropped.length - 1];
    const left = leftmost.x - MachinationsWindow.widthOf(cargo);

    await tween(
      cargo,
      { x: MachinationsWindow.xForLeft(cargo, left) },
      AdditionWindow.SHIFT_DURATION_MS,
    );
  }

  // Re-centres a row on its own origin after members have left it. Asking for the
  // counts it already has adds and removes nothing, so all this does is run the
  // layout again — animated, because a row closing up is something that happened
  // and not a correction to hide.
  //
  // The sign is read off what is actually standing there rather than assumed:
  // `setContents` takes a **signed** `units`, and a row of minus-ones asked for as
  // a positive count would be rebuilt in the wrong class.
  _reflowRow(cargo) {
    const crates = cargo.members.filter((member) => member instanceof Crate).length;
    const boxes = cargo.members.length - crates;
    const negative = cargo.members.some((member) => member instanceof NegativeUnitTile);

    return cargo.setContents({ crates, units: negative ? -boxes : boxes }, { animate: true });
  }

  // Steps 2 to 5, pulled out of the sequence because **subtraction runs the same
  // loop for whatever charges its cancellations did not spend** — a box that
  // survives a `−` is extruded exactly the way a box out of a `+` is, and there is
  // no reason for two implementations of one drop.
  //
  // Appends to `dropped` in place rather than returning a fresh list, so a caller
  // that already has boxes on the belt keeps one row in one order: **first
  // dropped ends up rightmost**, because every drop lands at the drop point and
  // then shoves the whole group right.
  //
  // **Only `+` and `−` come through here now.** `DivisionWindow` briefly borrowed this
  // loop with a factory parameter, so that a `÷` could extrude the *kind* that went in;
  // it has since stopped extruding at all — its gate ejects through its own outlet the way
  // the press does — and the parameter went with it. So the premise this loop is written on
  // is intact again: **what an extruder makes is a property of the machine**, and "+3"
  // means three more ones on the belt whatever arrived.
  async _extrude(count, dropX, dropped) {
    const Carrier = this.constructor.EXTRUDES;

    for (let i = 0; i < count; i++) {
      // 2) a newly created unit — always its own class's default colour, never
      // the input tile's, because what the extruder makes is a property of the
      // *machine* and not of whatever happened to arrive — falls straight down
      // from the extruder onto the belt...
      const unit = new Carrier(this._stage);
      unit.eventMode = 'none';
      unit.x = dropX;
      unit.y = this._extruderTopY;
      this.beltLayer.addChild(unit);
      await tween(unit, { y: this._restY(unit) }, AdditionWindow.FALL_DURATION_MS);

      dropped.push(unit);

      // 3) that unit cost the machine a charge, so a slug leaves the gauge the
      // moment it lands — on a window that has one. A `+` or a `−` does not:
      // it states what it holds in its hopper, and the bubble no longer repeats
      // it. Nothing else runs this loop today, so this is the call keeping the
      // *fact* stated rather than a live second caller.
      this.spendCharge();

      // 4) ...then everything dropped so far (this one included) animates
      // right by one unit width, clearing the drop point for the next fall.
      await Promise.all(dropped.map((u) => tween(u, { x: u.x + Carrier.SIZE }, AdditionWindow.SHIFT_DURATION_MS)));
      // 5) loop continues until every charge asked for has been spent.
    }

    return dropped;
  }

  // **The row leaves as one thing.** Every box takes the same shift over the same
  // interval, so the spacing `_closeUp` has just established survives all the way
  // off the edge of the mask.
  //
  // **It used to leave staggered, and that was wrong twice over.** `units` is not
  // in belt order: what arrived leads the list and the extruded boxes follow it in
  // the order they were *made*, which is right to left — every drop lands at the
  // drop point and shoves the group right, so the **last** box made is the one
  // standing furthest **left**. Staggering by index therefore started the
  // second-from-left box, then the middle, then the rightmost, and only then what
  // arrived: boxes crossing over each other on their way out, which reads as one
  // departure per box in a scrambled order rather than as a row being carried off.
  // Sorting the delays into belt order would have fixed the crossing and left the
  // other half standing — by the time the sequence reaches here the boxes are one
  // value (`_closeUp` pushing what arrived flush against them is the drawing saying
  // exactly that), and a value does not leave a box at a time.
  //
  // The stagger is still right where the row is being **delivered** rather than
  // carried off — see `MachinationsWindow._emergeFromMachine`, which pushes the
  // boxes out through the outlet one after another because a pipe passes one at a
  // time. That one reads `EXIT_STAGGER_MS` off the base class.
  _clearBubble(units) {
    // Nothing survived. `2 − 2` is a real answer and it is the empty collection;
    // the arithmetic below would take the minimum of nothing and shift the exit by
    // Infinity.
    if (!units.length) return Promise.resolve();

    const clearX = MachinationsWindow.WIDTH + AdditionWindow.CLEAR_MARGIN;
    // Measured off the **leftmost** member, not `units[0]`. In the addition
    // sequence those are the same thing — what arrived leads the list and ends up
    // leftmost — but subtraction can cancel the arriving value away entirely,
    // leaving a list whose first entry is the *rightmost* box. Taking the minimum
    // means the whole row clears the mask whatever survived it — and, now that one
    // shift moves all of them, that it clears it without changing shape.
    const leftmost = Math.min(...units.map((unit) => MachinationsWindow.leftOf(unit)));
    const shift = clearX - leftmost;

    return Promise.all(
      units.map((unit) => tween(unit, { x: unit.x + shift }, AdditionWindow.EXIT_DURATION_MS)),
    );
  }

}
