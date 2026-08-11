import { Container, Graphics, Text } from 'pixi.js';
import { AdditionWindow } from './AdditionWindow.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { MachineFunction } from './MachineFunction.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween } from '../../utils/animate.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// A MachinationsWindow that visualizes a `÷` MachineFunction. **The row is fed through a
// gate set to the divisor, and every time the gate is satisfied the extruder fires once.**
//
// ------------------------------------------------- what division has to mean here
//
// There are two readings of `a ÷ n` and the board has to pick one, because **only one of
// them survives a fractional divisor.**
//
//   **partitive** — "deal `a` into `n` equal piles; one pile leaves". Intuitive for `÷2`
//   and the exact inverse of `×n` making `n` copies. Also **meaningless for `÷½`**: you
//   cannot deal a collection into half a pile.
//
//   **quotitive** — "how many `n`-sized pieces fit in `a`?" Works for every divisor, and it
//   is what makes `1 ÷ ½ = 2` a *physical* fact rather than a rule to memorise.
//
// The numbers do not care which reading is used — `3 ÷ 2` is 1½ either way — so nothing
// already drawn has to change. What differs is only *what an output box stands for*: a
// share, or a group.
//
// -------------------------------------------------------------- the sequence
//
// Quotitive division is **measuring**, so the bubble measures: a gate stands a third of the
// way along the belt with the divisor written on it, the row feeds into it, and each time a
// divisor's worth of material has gone in the gate has found one whole piece and **triggers
// the extruder**, which makes one whole box.
//
//   `2 ÷ ½`  half a unit goes in, the gate is satisfied, one box is extruded. Four times
//            over, and the row is gone. Four boxes out of two — which is the answer, and
//            no amount of sharing a collection into piles could ever produce it.
//   `3 ÷ 2`  two boxes go in, one is extruded. The third box is only half a measure, so it
//            goes in and a **part-box** drops instead: `1½`.
//
// Three things this gets that counting-then-loading did not. The count is never *stated* —
// it happens, one firing at a time, and the answer is however many times the gate went off.
// A fractional divisor stops being strange: half a box satisfying a half-box measure is the
// same event as two boxes satisfying a two-box measure. And the leftover needs no special
// case in the arithmetic — it is simply the last feed, the one that did not fill the gate.
//
// **What arrives is consumed**, and that falls out of the mechanism rather than being a rule:
// everything that goes into the gate stays there. The boxes that leave are new, which is the
// one place division differs from `+` and `−`, which keep what arrived and add to it.
//
// -------------------------------------------------------------------- inheritance
//
// **It extends `AdditionWindow` for the extruder, not because division is addition.** What
// it takes is the mechanism and the exits — `_buildExtruder`, `_extrude`, `_clearBubble`,
// `_emergeFromMachine` — and it overrides the sequence entirely. That is a weaker
// justification than `SubtractionWindow`'s (where `−n` really is `+(−n)`), and if a fourth
// window wants the extruder the honest move is to pull it out into a shared base rather than
// to deepen this chain.
//
// -------------------------------------------------------------- what is not built
//
// **The gate is a placeholder** — a red outline with a diagonal through it, so it reads as
// debug rather than as a drawing anybody signed off. What it eventually looks like is the
// same open question as what a part-box looks like on the deck.
//
// **Units only.** A row with a crate in it returns null from `_measure` and the bubble falls
// back to **holding open** — a promise nothing resolves, closed by `release()`. That is what
// this class was before it had a sequence, and it is kept because the undrawn cases are the
// ones that want looking at. It is also why `÷` is still absent from `applyMachine`'s switch
// and from `precedence.js`: a real run reaching an undrawn case would stall.
export class DivisionWindow extends AdditionWindow {
  static EXTRUDES = UnitTile;

  // Nothing annihilates in here. `isCancellable` compares against this, and no member's
  // constructor is ever `null`, so the inherited cancel loop could not fire even if the
  // overridden sequence let it.
  static CANCELS = null;

  // **The gate.** A third of the way along the belt, which puts its intake clear to the left
  // of the extruder's drop point — material goes in on the left, boxes come out in the middle
  // and stack to the right, and the two never cross.
  static GATE = {
    at: 1 / 3,
    width: 40,
    height: 44,
    readoutSize: 13,
    readoutGap: 6,
  };

  // Per box of material, so the feed is a constant *rate* — half a box takes half as long as
  // a whole one, and a `÷2` gate visibly takes longer to fill than a `÷½` one. Same reason
  // `convertVariable`'s extract runs at a rate rather than a duration.
  static FEED_MS = 620;

  // The gate going off: a blink, dropped to almost nothing and coming back. Not a fade *out*
  // — the gate is still standing there and still set to the same measure, so what has to read
  // is an **event**, the way a shutter reads. It cannot flash brighter instead, because the
  // gate is already drawn at full strength and alpha has nowhere above 1 to go.
  static TRIGGER_MS = 220;
  static TRIGGER_ALPHA = 0.25;

  async showMachinations() {
    const measured = this._measure();
    if (!measured) return this._hold();

    const { divisor, whole, part } = measured;
    const dropX = this._beltLayout().centerX - UnitTile.SIZE / 2;
    const owned = !this.carriesRow;

    this._buildGate(divisor);

    // The row starts **at the gate's mouth**, leading edge touching, so the whole of its
    // travel from here is material going in and nothing is a run-up. Same stop line
    // `SchematicScene` feeds a machine from. A row too wide for the space between the
    // bubble's edge and the gate is pushed left and cut by the belt mask, which is at least
    // true — there is more of it than there is room for.
    const width = MachinationsWindow.widthOf(this.tileOnBelt);
    this._standOn(this.tileOnBelt, this._mouthX - width);
    this._clipAtMouth();

    const dropped = [];

    // One measure at a time: feed the gate its fill, let it go off, extrude one whole box.
    for (let i = 0; i < whole; i++) {
      await this._feed(divisor);
      await this._trigger();
      await this._extrude(1, dropX, dropped);
    }

    // Whatever is left is less than the gate takes. It still goes in — nothing comes back out
    // of a gate — and what drops for it is a **part-box**: the same drawing the deck uses,
    // filled to as much of a measure as arrived.
    if (part > 0) {
      await this._feed(part * divisor);
      await this._trigger();
      await this._dropPart(this._partFor(part, divisor), dropX, dropped);
    }

    await this._clearBubble(dropped);
    this.visible = false;
    if (owned) await this._emergeFromMachine(dropped);

    await pause(AdditionWindow.CLOSE_WAIT_MS);

    return dropped;
  }

  // ------------------------------------------------------------------ measuring

  // How the row divides, or null for a case the sequence cannot draw — see the note on the
  // class. `whole` is how many times the gate fills; `part` is the fraction of a measure left
  // over, and the two together are just `total / divisor` split at the decimal point.
  _measure() {
    const cargo = this.tileOnBelt;
    if (!cargo || !this.machineFunction) return null;

    const members = MachinationsWindow.isRow(cargo) ? cargo.members : [cargo];
    if (!members.length) return null;

    // Exact class rather than `instanceof`: `NegativeUnitTile` extends `UnitTile`, and what a
    // box worth minus one divided by a half comes to is a question nobody has asked yet.
    if (!members.every((member) => member.constructor === UnitTile)) return null;

    const divisor = this.machineFunction.number;
    if (!(divisor > 0)) return null;

    const measures = members.length / divisor;
    const whole = Math.floor(measures + 1e-9);
    const part = measures - whole;

    return { divisor, whole, part: part < 1e-9 ? 0 : part };
  }

  // The drawing for the leftover. The fraction is how much of a measure arrived; the
  // denominator is the measure itself, since the leftover is so many boxes out of a
  // `divisor`-box measure. A measure *smaller* than a box (`÷½` and friends) can only ever
  // leave a scrap of a scrap, which is a case the bench has not asked for — it falls back to
  // halves so the drawing still says something rather than nothing.
  _partFor(part, divisor) {
    return new PartBox({
      kind: PartBox.KIND.UNIT,
      fraction: part,
      parts: Number.isInteger(divisor) ? divisor : 2,
    });
  }

  // ----------------------------------------------------------------------- the gate

  // **A placeholder, and drawn to look like one**: a red outline with a diagonal through it.
  // The red is `theme.negative` rather than a hex — nothing on this board hardcodes a colour —
  // borrowed purely because it is the one ink that reads as *not the drawing*.
  _buildGate(divisor) {
    const { at, width, height, readoutSize, readoutGap } = DivisionWindow.GATE;

    const centreX = MachinationsWindow.WIDTH * at;
    const left = centreX - width / 2;
    const top = this.conveyorBeltY - height;

    const gate = new Container();

    const body = new Graphics()
      .rect(left, top, width, height)
      .stroke({ width: 2, color: theme.negative })
      .moveTo(left, top + height)
      .lineTo(left + width, top)
      .stroke({ width: 2, color: theme.negative });
    gate.addChild(body);

    // What the gate is set to, over its head. The same glyph the machine's own plate carries,
    // because a readout that disagreed with the plate would be a third opinion about the
    // divisor.
    const readout = new Text({
      text: `${MachineFunction.GLYPHS[divisor] ?? divisor}`,
      style: {
        fontFamily: 'Arial',
        fontSize: readoutSize,
        fontWeight: 'bold',
        fill: theme.negative,
      },
      resolution: textResolution(),
    });
    readout.anchor.set(0.5, 1);
    readout.position.set(centreX, top - readoutGap);
    gate.addChild(readout);

    // After `beltLayer`, so material feeding in passes *behind* the gate rather than over it.
    this.addChild(gate);

    this._gate = gate;
    this._mouthX = left;
  }

  // Everything past the gate's mouth is inside it. Masked rather than hidden, so a box is cut
  // off at the intake instead of winking out whole — the same reason `SchematicScene` clips
  // its consist at a machine's mouth rather than toggling `visible`.
  _clipAtMouth() {
    const clip = new Graphics()
      .rect(0, 0, this._mouthX, MachinationsWindow.HEIGHT)
      .fill(0xffffff);

    this.addChild(clip);
    this.tileOnBelt.mask = clip;
  }

  // Material in, at a constant rate. `boxes` is how much of a box goes in, so `÷½` feeds half
  // a box per measure and `÷2` feeds two.
  _feed(boxes) {
    return tween(
      this.tileOnBelt,
      { x: this.tileOnBelt.x + boxes * UnitTile.SIZE },
      DivisionWindow.FEED_MS * boxes,
    );
  }

  // The gate has its fill. A flash rather than a state, because what happened is an event —
  // and it is what makes the extruder's firing read as *caused* rather than as coincident.
  async _trigger() {
    const { TRIGGER_MS, TRIGGER_ALPHA } = DivisionWindow;

    this._gate.alpha = TRIGGER_ALPHA;
    await tween(this._gate, { alpha: 1 }, TRIGGER_MS);
  }

  // ------------------------------------------------------------------- extruding

  // `_extrude`'s single pass, with the thing that falls handed in rather than stamped out.
  // The part-box reports a whole box's `unitSize`, so the drop, the rest position and the
  // shift are all the same arithmetic a unit gets — see `PartBox`.
  async _dropPart(part, dropX, dropped) {
    part.x = dropX;
    part.y = this._extruderTopY;
    this.beltLayer.addChild(part);

    await tween(part, { y: this._restY(part) }, AdditionWindow.FALL_DURATION_MS);
    dropped.push(part);

    await Promise.all(dropped.map((box) => tween(
      box,
      { x: box.x + UnitTile.SIZE },
      AdditionWindow.SHIFT_DURATION_MS,
    )));
  }

  // ---------------------------------------------------------------------- held

  _hold() {
    return new Promise((resolve) => {
      this._release = resolve;
    });
  }

  release() {
    const release = this._release;
    this._release = null;
    release?.();
  }

  get held() {
    return Boolean(this._release);
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
