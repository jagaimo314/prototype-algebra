import { Container, Graphics } from 'pixi.js';
import { AdditionWindow } from './AdditionWindow.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { CutMarks } from '../units/CutMarks.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { EASE, tween } from '../../utils/animate.js';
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
// Quotitive division is **measuring**, so the bubble measures. A gate stands a third of the
// way along the belt — the same fixture the press is, at the same station — with a row of
// **measure slots** in its window: one slot per box the measure takes, ghosted. The row
// feeds in and the slots fill as material crosses the mouth. A full set is one whole piece
// found, so the gate fires and puts one box out of its outlet.
//
//   `2 ÷ ½`  one half-width slot. Half a unit goes in, it fills, the gate fires, one box
//            leaves. Four times over, and the row is gone. Four boxes out of two — which is
//            the answer, and no amount of sharing a collection into piles could produce it.
//   `3 ÷ 2`  two slots. Two boxes fill them and one box leaves; the third box fills one
//            slot and there is nothing left for the other, so that slot goes **dashed** and
//            the gate fires anyway on a **part-box**: `1½`.
//
// **The slot count is the readout**, which is why nothing states the divisor in words over
// this fixture and nothing gauges it beside one: three ghosted rectangles *are* `÷3`, said
// in the same material the rest of the bubble is said in. Same argument that took the
// numeral off the press's roof and the tube off a hopper-loaded machine.
//
// **What a firing looks like is the whole of what a sealed box can show.** The finished
// readout holds for a beat, then collapses to nothing, resets while it cannot be seen, a
// box leaves the outlet, and the readout comes back. The reset at zero is deliberate: slots going from filled to ghosted
// in plain sight would read as the machine *losing* what it had. The fixture used to shake
// in the middle of that, and it does not any more — see `MEASURE`.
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
// ------------------------------------------------------------------ a whole row
//
// **A row goes through one kind at a time, and that is forced rather than chosen.**
// `SchematicScene`'s `applyOperator` divides `crates` and `units` independently —
// `{ crates: 3, units: 2 } ÷ 2` is `{ 1.5, 1 }` — so a gate that measured the row whole
// would be drawing something the arithmetic that grades it does not agree with. It reads as
// well as it computes: the gate never has to swallow a crate and a unit in the same measure,
// which is the one combination that means nothing.
//
//   `3x + 2 ÷ 2`  two units in, the gate fills once, one unit out. Then three crates: the
//                 gate fills once for the first two and one crate comes out, and the third
//                 is half a measure, so half a crate drops. `1.5x + 1`.
//
// **And what comes out is the kind that went in**, which revises the premise stated above.
// That premise — a gate measures, and what the extruder makes is a property of the *machine*
// — was true while only plain units went through. Dividing a quantity gives you the same
// **kind** of quantity: `4x ÷ 2` is `2x`, not two ones. So every box is cloned from the
// section's own first member through `MachinationsWindow._cloneOf`, which is the same
// factory the press copies a section with.
//
// Two things fall out of that with no case of their own. **Negatives divide**: `−4 ÷ 2` is
// `−2`, because the clone matches what went in. And the **output order is a `Consist`'s
// own**: a row is laid out crates-left and fed rightward, so the units go in first, and every
// drop shoves the group right, so the units end up rightmost. Crates left, units right, with
// nothing sorting it — the same free result the press gets, for the same reason.
//
// -------------------------------------------------------------------- inheritance
//
// **It extends `AdditionWindow` for the exits, and the reason has got thinner.** What it
// still takes from it is `_clearBubble` and, through that, `_emergeFromMachine` — and it
// overrides everything else. It used to take the extruder as well, which was the original
// justification; the gate has no extruder now, so `_buildExtruder` is overridden to build
// **nothing** and `_extrude` is never called. `_buildMagazine` is overridden to return null
// for the same kind of reason.
//
// So the chain is now two overrides-to-nothing deep, and the honest reading is that this
// class and `MultiplicationWindow` are **siblings that both want a fixture**, not that
// either is a kind of addition. What they share went to the base instead —
// `MachinationsWindow.FIXTURE`, `_fixtureBox`, `_readoutBox`, `_buildFixtureBody`,
// `_buildOutLayer`, and the cargo helpers before them — which is the move the old note here
// called for. What is left in the way of finishing it is the two lines above: if a third
// window ever wants the exits, take `_clearBubble` to the base too and this `extends` can
// go.
//
// **One trap the chain still sets, and the bail-out steps in it.** `super.showMachinations()`
// here is *`AdditionWindow`'s*, which is the whole addition sequence — so an undrawable case
// that reached for it would quietly extrude a row. The bail below names
// `MachinationsWindow.prototype` for that reason.
//
// -------------------------------------------------------------- what is not built
//
// **The gate is drawn now, and it is the press's own shell** — body, inlet, outlet,
// flanges, all of it `MachinationsWindow.FIXTURE`'s, at the same size. It was a red outline
// with a diagonal through it in the debug register, and `theme.negative` in here has since
// been needed for something true: a measure of minus-ones fills its slots red, the way
// every other drawing on this board states a sign.
//
// **The bubble draws a whole row now, and the deck still cannot carry the answer.** This
// window will state `1.5x + 1` honestly; `Consist.setContents` keeps `{ crates, units }` as
// integer counts and **rounds up** when it lays a row out, so the belt behind the bubble
// draws two crates where the bubble drew one and a half. Nothing here can fix that — it is
// `Consist` that has to learn to stand a `PartBox` in a row. **Until it does, a `÷` in a
// request with crates in play still grades right and draws wrong**, which is the same
// standing gap `applyOperator` documents rather than a new one.
//
// **A leftover cannot state a sign.** `PartBox` has no `negative`, and `_drawUnit` fills to
// its level in `UnitTile.DEFAULT_COLOR` — so a section of minus-ones with a remainder drops a
// *positive* part-unit and the row comes out worth the wrong number (`−3 ÷ 2` draws
// `−1 + ½` where the answer is `−1½`). Whole negatives are fine; it is only the remainder.
// Nothing reaches it today — no request offers a `÷` at all and the harness's row is all
// positive — and the fix is a drawing decision rather than a wiring one, because rule 3 of
// that class says a part-unit's material is a **solid fill** while a `NegativeUnitTile` is
// deliberately hollow. Filling to the level in `theme.negative` is probably the answer, and
// it is `PartBox`'s to make.
//
// **The gauge counted the wrong thing, and is gone rather than fixed.**
// `MachinationsWindow` builds a tube to `capacity: machineFunction.number`, which for `×n`
// is the number of firings and for `÷n` is the **divisor** — unrelated to how many times
// this gate goes off. A `÷2` on three boxes fires twice against a two-slug tube and
// `Magazine.setCharges` clamped it silently. `_buildMagazine` returns null here now: what a
// measure costs is said by the readout emptying, which is the one notation in this bubble
// that can say it truthfully.
//
// **A large divisor draws slots too thin to count.** The window is fixed and the slot count
// is not, so `÷9` is nine slivers. Same gap the press's tally has and the same non-answer
// so far; nothing offers a divisor near it.
export class DivisionWindow extends AdditionWindow {
  static EXTRUDES = UnitTile;

  // Nothing annihilates in here. `isCancellable` compares against this, and no member's
  // constructor is ever `null`, so the inherited cancel loop could not fire even if the
  // overridden sequence let it.
  static CANCELS = null;

  // **The gate**, and it is the press's shell with different work inside it — same size,
  // same inlet and outlet, same flanges, all of it `MachinationsWindow.FIXTURE`'s. Only
  // `width` and `height` are stated here, and they match `MultiplicationWindow.PRESS`
  // deliberately: two sub-machines that differ in what they *do* should not also differ in
  // how big they are, or the difference in size becomes the thing a reader notices.
  static GATE = {
    at: MachinationsWindow.FIXTURE.at,
    width: 64,
    height: 84,
    windowInset: 8,
    windowFloor: 6,
  };

  // **One slot per box the measure takes**, standing in the window. A `÷3` shows three;
  // they fill as material goes in, and a full set is one whole piece found.
  //
  // **The slot count is the readout.** There is no `÷n` written over this fixture and no
  // gauge beside it any more — three ghosted rectangles *are* `÷3`, said in the same
  // material the rest of the bubble is said in. Same argument that took the numeral off the
  // press's roof and the tube off a hopper-loaded machine: say it once, in the boxes.
  //
  // **A fractional divisor gets a narrow slot rather than a fraction of one.** `÷½` is a
  // measure half a box wide, so it is one slot drawn half width, and it fills completely —
  // which is what keeps "a full set is one piece" true for every divisor. `÷2½` is two
  // full slots and a half one. See `_slotSpans`.
  static SLOT = {
    max: 18,
    gapRatio: 1 / 3,
    radius: 2,
    // How faint an unfilled slot is. It has to read as *a place for one* rather than as
    // one, and it has to survive being the only thing in the window at the start of a
    // measure.
    ghostAlpha: 0.22,
  };

  // The firing, which is now the whole of what a full measure looks like — the gate no
  // longer blinks and there is no extruder for it to trigger.
  //
  //   the readout collapses to nothing        the measure is spent
  //   its slots reset while they cannot be seen   ...and ready again
  //   one box leaves the outlet                the piece that was found
  //   the readout comes back                   ready for the next measure
  //
  // **The reset happens at zero on purpose.** Slots going from filled to ghosted in plain
  // sight would read as the machine *losing* what it had; hidden inside the collapse, the
  // readout simply comes back empty, which is what a spent measure is.
  //
  // **The fixture used to shake between the reset and the box, and it is gone.** It was
  // meant to be the work happening — the only thing a sealed box can show of it — but a
  // drawing that judders reads as something having gone *wrong*, and this board has one
  // verdict already. A machine doing its job correctly should not look like it is
  // objecting. Nothing replaced it: the collapse is the beat, and the box coming out of
  // the outlet is the event.
  static MEASURE = {
    // **How long a finished readout stands before it is spent.** The filling and the
    // collapse are back to back without it: the last slot goes solid and the whole thing
    // is gone in the same breath, so the one frame that says *the measure is complete* —
    // the thing every fill in this window has been working towards — is the one frame
    // nobody gets to see. A held beat is what makes the collapse read as a consequence of
    // being full rather than as part of filling.
    //
    // Long, deliberately, and the longest number in this class. It is the only moment in
    // the sequence where nothing is moving, and that is what it is for.
    readMs: 500,
    collapseMs: 140,
    restoreMs: 200,
  };

  // A measure that ran out of material: the slots that never filled pulse up, change from
  // ghosted to a dashed outline, and pulse back. **Dashed is the board's word for "could
  // be" and solid for "is"** — the same distinction `PartBox` and `CutMarks` are built
  // on — so a slot that will never be filled stops being a place for one and becomes the
  // shape of one that is not coming.
  static SHORT = { scale: 1.2, ms: 180 };

  // A box leaving the outlet, and everything already out stepping aside for it. The same
  // move the press makes, at the same station on the belt.
  static EJECT_MS = 300;

  // Per box of material, so the feed is a constant *rate* — half a box takes half as long as
  // a whole one, and a `÷2` gate visibly takes longer to fill than a `÷½` one. Same reason
  // `convertVariable`'s extract runs at a rate rather than a duration.
  static FEED_MS = 620;

  // **No extruder and no gauge.** Both are inherited and both are turned off here rather
  // than made conditional upstream, because the two answers are this class's alone.
  //
  // The extruder is `AdditionWindow`'s pipe over the drop point, and a `÷` has nothing to
  // drop: what it produces comes out of its own outlet, the way the press's copies do. The
  // gauge counted the wrong thing outright — `MachinationsWindow` builds a tube to
  // `machineFunction.number`, which for `×n` is the number of firings and for `÷n` is the
  // **divisor**, unrelated to how many times this gate goes off. A `÷2` on three boxes
  // fires twice against a two-slug tube and the clamp hid it. What a measure costs is now
  // said by the readout emptying, which is the one place that can say it truthfully.
  _buildExtruder() {}

  _buildMagazine() {
    return null;
  }

  async showMachinations() {
    const divisor = this.machineFunction?.number;
    const sections = this._sections();

    // **A case the gate cannot be set to resolves rather than holding.** It used to fall
    // back to `_hold()` — a promise nothing resolves — and that is a board-wide stall:
    // `runDrive` awaits this, so a bubble that never closes leaves `_driving` stuck true
    // and the whole board inert. What is left in here is a divisor that is not a positive
    // number, which is a `MachineFunction` that should not exist; the base bubble's three
    // dots say *the machine thought about it* and let the run carry on.
    //
    // **`MachinationsWindow.prototype` by name, and it has to be.** This class extends
    // `AdditionWindow` for the shell and the exits, so plain `super.showMachinations()` is
    // the whole *addition* sequence — it would quietly extrude a row instead of bailing.
    if (!(divisor > 0) || !sections.length) {
      await MachinationsWindow.prototype.showMachinations.call(this);
      return [];
    }

    const owned = !this.carriesRow;

    this._buildGate(divisor);
    this._outLayer = this._buildOutLayer(this._ejectX);

    // The row starts **at the gate's mouth**, leading edge touching, so the whole of its
    // travel from here is material going in and nothing is a run-up. Same stop line
    // `SchematicScene` feeds a machine from. A row too wide for the space between the
    // bubble's edge and the gate is pushed left and cut by the belt mask, which is at least
    // true — there is more of it than there is room for.
    const width = MachinationsWindow.widthOf(this.tileOnBelt);
    this._standOn(this.tileOnBelt, this._mouthX - width);
    this._clipAtMouth();

    const made = [];

    // **One kind at a time, and that is what division of a row means.**
    // `SchematicScene`'s `applyOperator` divides `crates` and `units` independently —
    // `{ crates: 3, units: 2 } ÷ 2` is `{ 1.5, 1 }` — so a gate that measured the row whole
    // would be drawing something the arithmetic that grades it does not agree with. It also
    // reads: the gate never has to swallow a crate and a unit in the same measure, which is
    // the one thing that has no meaning.
    //
    // A `Consist` is laid out crates-left and fed rightward, so the **units go in first**
    // — and every box out of the outlet shoves what is already there right, so the units end
    // up **rightmost**. Crates left, units right, which is the row's own layout again with
    // nothing sorting it. The same order the press gets for free, for the same reason.
    for (const section of sections) await this._divide(section, divisor, made);

    await this._clearBubble(made);
    this.visible = false;
    if (owned) await this._emergeFromMachine(made);

    await pause(AdditionWindow.CLOSE_WAIT_MS);

    return made;
  }

  // One section through the gate: fill the readout a slot at a time, and every time it
  // comes up full, fire — which spends it and puts one box of **the kind that went in** out
  // of the outlet. What is left at the end is less than a measure, and it fires anyway.
  //
  // **What comes out matches what went in, and that revises this class's own premise.** The
  // note above says a gate measures and what it produces is a property of the *machine* —
  // true while only plain units went through it, and false the moment a row does: dividing
  // a quantity gives you the same **kind** of quantity. `4x ÷ 2` is `2x`, not two ones.
  // So the section's own first member is what every box is cloned from, through the base's
  // `_cloneOf` — which is also what makes `−4 ÷ 2 = −2` fall out with no case of its own,
  // and why the old "every member must be exactly a `UnitTile`" gate could simply be
  // deleted rather than widened.
  async _divide(section, divisor, made) {
    const { whole, part } = this._measure(section, divisor);
    const box = MachinationsWindow.widthOf(section[0]);
    const ink = section[0] instanceof NegativeUnitTile ? theme.negative : theme.line;

    for (let i = 0; i < whole; i++) {
      await this._fill(1, box, ink);
      await this._fire(this._cloneOf(section[0]), made);
    }

    // Whatever is left is less than the gate takes. It still goes in — nothing comes back
    // out of a gate — and the slots it could not reach say so before the gate fires anyway:
    // what drops is a **part-box** of the kind that went in, filled to as much of a measure
    // as arrived.
    if (part > 0) {
      await this._fill(part, box, ink);
      await this._short();
      await this._fire(this._partFor(part, divisor, section[0]), made);
    }
  }

  // ------------------------------------------------------------------ measuring

  // How one section divides. `whole` is how many times the readout comes up full; `part`
  // is the fraction of a measure left over, and the two together are just
  // `length / divisor` split at the decimal point.
  //
  // **Asked per section rather than per row**, which is the whole of what let the old
  // refusal go. It used to measure `cargo.members` entire and return null unless every one
  // of them was exactly a `UnitTile` — a test that rejected crates and negatives alike, and
  // that a section makes meaningless: a `Consist` keeps its kinds apart, so a section is
  // one class throughout by construction.
  _measure(section, divisor) {
    const measures = section.length / divisor;
    const whole = Math.floor(measures + 1e-9);
    const part = measures - whole;

    return { whole, part: part < 1e-9 ? 0 : part };
  }

  // **How much of a box each slot stands for**, left to right, summing to the divisor.
  //
  // A whole divisor is that many slots of one box each. A fractional one gets a **narrow
  // last slot** rather than a partly-filled one — `÷½` is a single half-width slot, `÷2½`
  // is two full ones and a half. That is what keeps the reading "a full set is one piece
  // found" true at every divisor, which is the whole claim quotitive division is chosen
  // for: half a box satisfying a half-box measure is the same event as two boxes
  // satisfying a two-box measure, and it should look like the same event.
  _slotSpans(divisor) {
    const spans = Array.from({ length: Math.floor(divisor + 1e-9) }, () => 1);
    const remainder = divisor - spans.length;
    if (remainder > 1e-9) spans.push(remainder);

    return spans;
  }

  // ------------------------------------------------------------------- the gate

  // The press's shell with a row of measure slots in the window instead of a tally and a
  // scan. See `MachinationsWindow._buildFixtureBody` for the parts, and the class header
  // for the two it deliberately does without.
  _buildGate(divisor) {
    const { detail } = MachinationsWindow.FIXTURE.line;

    const box = this._fixtureBox(DivisionWindow.GATE);
    const gate = this._buildFixtureBody(box);

    const win = this._readoutBox(DivisionWindow.GATE);
    const field = new Graphics().rect(win.x, win.y, win.width, win.height).fill(theme.sheet);
    field.rect(win.x, win.y, win.width, win.height).stroke({ width: detail, color: theme.line });
    gate.addChild(field);

    // **The readout is its own container, centred in the window**, because the firing
    // collapses it to nothing and back — and a thing that scales about its own middle has
    // to be positioned by that middle. Each slot is drawn about *its* own centre for the
    // same reason: the short-measure pulse scales them individually.
    this._display = new Container();
    this._display.position.set(win.x + win.width / 2, win.y + win.height / 2);
    gate.addChild(this._display);

    this._buildSlots(divisor, win);

    // After `beltLayer`, so material feeding in passes *behind* the gate rather than over
    // it.
    this.addChild(gate);

    this._mouthX = box.mouthX;
    this._ejectX = box.ejectX;
  }

  // One rectangle per slot, laid in a row about the display's centre.
  //
  // **The size is fitted to the window and the count.** A `÷2` draws two fat slots and a
  // `÷9` nine thin ones; nothing caps it, so a large enough divisor draws slots too thin
  // to count — the same gap the press's tally has, and the same answer: the window is fixed
  // and what stands in it is not.
  _buildSlots(divisor, win) {
    const { max, gapRatio } = DivisionWindow.SLOT;
    const spans = this._slotSpans(divisor);

    // The run is the spans plus a gap between each, and a gap is `gapRatio` of a **full**
    // slot — so the arithmetic is in slot-widths and this is it solved for the slot.
    const widths = spans.reduce((total, span) => total + span, 0);
    const unit = Math.min(max, win.width / (widths + (spans.length - 1) * gapRatio));
    const gap = unit * gapRatio;
    const height = Math.min(win.height * 0.72, unit * 1.6);

    const run = widths * unit + (spans.length - 1) * gap;
    let left = -run / 2;

    this._slots = spans.map((span) => {
      const width = span * unit;
      const mark = new Graphics();
      // Positioned by its own centre, drawn about its own origin — so a pulse scales it in
      // place rather than about the display's middle.
      mark.position.set(left + width / 2, 0);
      this._display.addChild(mark);

      left += width + gap;

      const slot = { mark, width, height, span, filled: false };
      this._paintSlot(slot, 'ghost');
      return slot;
    });
  }

  // **Three states, and the two words the board already has for them.** A ghosted slot is
  // a faint solid: a place for a box. A filled one is the same solid at full strength, in
  // the ink of whatever went in — so a measure of minus-ones fills red, the way every other
  // drawing on this board states a sign. A **missing** one is transparent behind a dashed
  // outline, because dashed is where something *could* be and solid is where it is —
  // exactly the reading `PartBox` and `CutMarks` are built on, which is why the dashes
  // come from `CutMarks.dashedLine` rather than from a second dash routine.
  _paintSlot(slot, state, ink = theme.line) {
    const { radius, ghostAlpha } = DivisionWindow.SLOT;
    const { detail } = MachinationsWindow.FIXTURE.line;

    const g = slot.mark;
    const x = -slot.width / 2;
    const y = -slot.height / 2;

    g.clear();

    if (state === 'missing') {
      CutMarks.dashedLine(g, x, y, x + slot.width, y);
      CutMarks.dashedLine(g, x + slot.width, y, x + slot.width, y + slot.height);
      CutMarks.dashedLine(g, x + slot.width, y + slot.height, x, y + slot.height);
      CutMarks.dashedLine(g, x, y + slot.height, x, y);
      g.stroke({ width: detail, color: ink });
    } else {
      g.roundRect(x, y, slot.width, slot.height, radius).fill({
        color: ink,
        alpha: state === 'filled' ? 1 : ghostAlpha,
      });
    }

    slot.state = state;
  }

  // ------------------------------------------------------------------- feeding

  // Material in, at a constant rate, **a slot at a time** — each slot fills as the box's
  // worth of material that it stands for crosses the mouth, so the readout is what has gone
  // in rather than a caption for it.
  //
  // `fraction` is how much of a whole measure to take: 1 for a full one, and the leftover
  // for the last. A slot only fills if the whole of its own span arrived; a fraction that
  // stops part way through a slot still feeds what is left (nothing comes back out of a
  // gate) and leaves that slot standing empty, which is what `_short` then says out loud.
  async _fill(fraction, boxWidth, ink) {
    let remaining = fraction * this._slots.reduce((total, slot) => total + slot.span, 0);

    for (const slot of this._slots) {
      if (remaining <= 1e-9) break;

      const taken = Math.min(slot.span, remaining);
      await this._feed(taken, boxWidth);
      remaining -= taken;

      if (taken >= slot.span - 1e-9) {
        slot.filled = true;
        this._paintSlot(slot, 'filled', ink);
      }
    }

    // **The beat on the finished readout**, and it is here rather than in `_fire` so that
    // both endings get it: a full set holds before it collapses, and a short one holds
    // before its empty slots pulse and go dashed. Either way the reader is being shown what
    // the gate found, and neither is worth showing for no time at all.
    await pause(DivisionWindow.MEASURE.readMs);
  }

  // `boxes` is how much of a box goes in, so a `÷½` slot feeds half a box and a `÷2`
  // slot feeds a whole one.
  //
  // **The width is the section's own**, handed in rather than assumed. It is
  // `UnitTile.SIZE` either way today — `Crate.WIDTH` is the same 32, and the `Tally`
  // asserts as much — but a gate that fed crates by a unit's width would be leaning on that
  // coincidence rather than on the measurement, and this is a file that now feeds both.
  _feed(boxes, boxWidth = UnitTile.SIZE) {
    return tween(
      this.tileOnBelt,
      { x: this.tileOnBelt.x + boxes * boxWidth },
      DivisionWindow.FEED_MS * boxes,
      EASE.linear,
    );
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

  // ------------------------------------------------------------------- firing

  // **A measure spent.** The readout collapses to nothing, resets while it cannot be seen,
  // one box leaves the outlet, and the readout comes back.
  //
  // The order is the whole of it. Resetting the slots *at zero* is what keeps the change
  // from reading as the machine losing what it had — it simply comes back empty, which is
  // what a spent measure is. And the box leaves while the readout is still collapsed, so
  // the gate is visibly holding nothing at the moment it delivers.
  async _fire(box, made) {
    const { collapseMs, restoreMs } = DivisionWindow.MEASURE;

    await tween(this._display.scale, { x: 0, y: 0 }, collapseMs, EASE.linear);
    this._resetSlots();

    await this._eject(box, made);

    await tween(this._display.scale, { x: 1, y: 1 }, restoreMs);
  }

  _resetSlots() {
    for (const slot of this._slots) {
      slot.filled = false;
      slot.mark.scale.set(1);
      this._paintSlot(slot, 'ghost');
    }
  }

  // **The material ran out mid-measure**, so the slots that never filled say so: they pulse
  // up, change from a place for a box to the dashed shape of one that is not coming, and
  // pulse back. Then the gate fires anyway, and what comes out is the part-box.
  //
  // A no-op when the last measure happened to come out even, which is why the caller can
  // ask for it unconditionally on the leftover.
  async _short() {
    const empty = this._slots.filter((slot) => !slot.filled);
    if (!empty.length) return;

    const { scale, ms } = DivisionWindow.SHORT;

    await Promise.all(empty.map((slot) => tween(slot.mark.scale, { x: scale, y: scale }, ms)));
    for (const slot of empty) this._paintSlot(slot, 'missing');
    await Promise.all(empty.map((slot) => tween(slot.mark.scale, { x: 1, y: 1 }, ms)));
  }

  // ------------------------------------------------------------------ the outlet

  // One box out, and everything already out stepping aside for it — the same move the
  // press makes at the same station, into the same kind of masked out-layer, so a box
  // forms inside the fixture and can only appear at the open end of the outlet.
  //
  // **The gate has no extruder now** (see the class), and this is what replaced it: what a
  // machine produces comes out of its outlet, which is the one thing the drawing has always
  // said an outlet is for.
  async _eject(box, made) {
    box.eventMode = 'none';

    const width = MachinationsWindow.widthOf(box);
    box.x = MachinationsWindow.xForLeft(box, this._ejectX - width);
    box.y = this._restY(box);
    this._outLayer.addChild(box);

    await Promise.all([
      tween(box, { x: box.x + width }, DivisionWindow.EJECT_MS),
      ...made.map((out) => tween(out, { x: out.x + width }, DivisionWindow.EJECT_MS)),
    ]);

    made.push(box);
  }

  // ------------------------------------------------------------------- leftover

  // The drawing for the leftover. The fraction is how much of a measure arrived; the
  // denominator is the measure itself, since the leftover is so many boxes out of a
  // `divisor`-box measure. A measure *smaller* than a box (`÷½` and friends) can only ever
  // leave a scrap of a scrap, which is a case the bench has not asked for — it falls back to
  // halves so the drawing still says something rather than nothing.
  _partFor(part, divisor, member) {
    const crate = MachinationsWindow.isCrate(member);
    const row = MachinationsWindow.isRow(this.tileOnBelt) ? this.tileOnBelt : null;

    return new PartBox({
      kind: crate ? PartBox.KIND.CRATE : PartBox.KIND.UNIT,
      fraction: part,
      parts: Number.isInteger(divisor) ? divisor : 2,
      // Only a crate has a face to carry, and `PartBox` defaults it. **It takes a label
      // where `_cloneOf` takes a whole `cargoFace`**, so a part-crate off a row drawn in
      // `VariableTile.DISPLAY.VISUAL` states its unknown as a letter where the whole crates
      // beside it state it as a cross. One notation short of the row it came out of; the
      // fix is `PartBox`'s to make, not this call's.
      label: crate ? row?.label : undefined,
    });
  }

  // ---------------------------------------------------------------------- held

  // **A bench affordance now, not a failure path.** This is what the class did before it
  // had a sequence, and `showMachinations` no longer reaches for it — an undrawable case
  // resolves with the base's three dots instead, because a promise that never settles stalls
  // `runDrive` and takes the board with it.
  //
  // It stays because `test/division-machine.js` is built around being able to stop a bubble
  // and look at it (`Release window`, and `__PROBE__.release()`). Nothing calls it
  // automatically any more, so that page's button now has nothing to trigger it — the hold
  // is available to a bench that wants it rather than something the operator falls into.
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
