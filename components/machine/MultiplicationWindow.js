import { Container, Graphics, Text } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { MachineFunction } from './MachineFunction.js';
import { Crate } from '../units/Crate.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// A MachinationsWindow that visualizes a `×` MachineFunction. **What arrives is fed
// into a cloning press, and the press runs off `number` copies of it.**
//
// ------------------------------------------------------------ the sub-machine
//
// The press is the same *kind* of fixture as `DivisionWindow`'s gate and stands in
// the same place — a third of the way along the belt, material in at its left face,
// finished work out of its right — but it is not the same mechanism, and this class
// deliberately inherits neither it nor `AdditionWindow`'s extruder.
//
// **A gate measures; a press stamps.** A gate fills, goes off, and triggers an
// extruder that makes one plain box — and what that extruder makes is a property of
// the *machine*. A press swallows what it is given and reproduces *that*, so what it
// makes is a property of what went **in**. The extruder cannot do the second job, so
// the note in `AdditionWindow` about a fourth window pulling it into a shared base
// does not apply to this one. What is borrowed from `DivisionWindow` is the *idiom* —
// feed at a constant rate, clip at the mouth, flash on firing — and it is borrowed by
// being written out here, not by extending it.
//
// ------------------------------------------------------------------ by section
//
// **A row goes through one section at a time, and a section is a kind.** A `Consist`
// is laid out crates first and units after, so feeding it rightward puts the **units
// in first** and the crates in behind them. Each section is fed in whole, and then
// the press fires `number` times, each firing ejecting one copy of the entire
// section.
//
//   `{ crates: 1, units: 2 } × 3`   two units go in, three firings put out
//                                   `1 1 | 1 1 | 1 1`; then one crate goes in and
//                                   three firings put out `x | x | x`. Six units and
//                                   three crates, which is `3x + 6`.
//
// **The output lands in a `Consist`'s own order for free.** Every copy is ejected
// against the press and shoves the group right, so the first thing made ends up
// furthest right — and the units were made first. Crates left, units right, which is
// exactly how the row would be laid out again.
//
// **A single `Tile` is a section of one.** There is no separate sequence for it: it
// feeds into the press and the press runs off `number` copies, which is the answer
// the retired claw gave by a different picture. The claw — grab the input, gray it
// into a template, press it down `number` times — is gone, along with the
// `Ticker.shared` listener that drew its arm.
//
// ------------------------------------------------------------------ the copies
//
// Cloning a tile is still `new tile.constructor(stage, { color, value, displayMode
// })`, and that polymorphism is still the mechanic: a value clones into values, a
// variable into variables. **A bare `Crate` cannot be cloned that way** — it is not a
// `Tile`, takes no stage, and its constructor is one options bag — so a crate copy is
// rebuilt from the row's own face through the same `VariableTile.cargoFace` a
// `Consist` uses. See `_cloneOf`.
//
// --------------------------------------------------------------------- charges
//
// The gauge holds `number` and is spent one slug per firing, so it empties exactly as
// a section finishes — and it is **recharged between sections**. That is the honest
// reading of the tube: a machine set to `×3` spends three charges cloning whatever it
// was handed, and a row of two kinds is two things to clone.
//
// -------------------------------------------------------------- what is not built
//
// **The press is a placeholder**, drawn in the same debug register as the gate —
// `theme.negative`, the one ink on this board that reads as *not the drawing*. What a
// cloning press actually looks like is open, and it is the same open question as the
// gate's.
//
// **A whole number of copies only.** `×½` is not a press running off half a copy; it
// falls back to the base bubble's three dots and produces nothing, which is what the
// old sequence's `for` loop did in silence. Nothing builds a fractional `×` yet.
//
// **A big row outgrows the bubble.** The press stands a third of the way along and
// the finished work fills to the right of it, so past about six boxes the tail is cut
// by the belt mask. That is the same gap `AdditionWindow` documents for a wide row at
// its left margin, and it is at least true: there is more of it than there is room
// for.
export class MultiplicationWindow extends MachinationsWindow {
  // **The press.** A third of the way along the belt, the same station the gate
  // takes, so material goes in on the left and copies stack to the right without the
  // two ever crossing.
  static PRESS = {
    at: 1 / 3,
    width: 44,
    height: 48,
    dieInset: 7,
    readoutSize: 13,
    readoutGap: 6,
  };

  // Per box of material, so feeding is a constant *rate* — a two-box section visibly
  // takes twice as long to swallow as a one-box section. Same reason
  // `DivisionWindow.FEED_MS` is written per box.
  static FEED_MS = 620;

  // The press going off: a blink, dropped to almost nothing and coming back. An
  // **event**, the way a shutter reads — it cannot flash brighter instead, because
  // the fixture is already drawn at full strength and alpha has nowhere above 1 to
  // go. Borrowed from the gate wholesale, because it is the same statement.
  static TRIGGER_MS = 220;
  static TRIGGER_ALPHA = 0.25;

  // A copy clearing the press, and everything already made stepping aside for it. One
  // move for the whole copy rather than one per box: the press produced a *section*,
  // and boxes arriving one at a time would say it produced boxes.
  static EJECT_MS = 260;

  // **Daylight between one copy and the next, and it exists only in here.** Inside the
  // bubble the reader is being shown that `×3` produced *three of something*, and a
  // flush run of six units is a run of six — the sets have to be countable as sets. So
  // every firing pushes the work already made one gap further than the new copy
  // travels, and the boundary shows.
  //
  // **The output has no gaps and must not get any.** What leaves the machine is a
  // *value*, and a value is read by adding its terms — a gap in it would be a space in
  // a number. Nothing has to be undone for that: `_emergeFromMachine` lays its targets
  // end to end from the machine's right edge and never reads a box's position in here,
  // so the row it delivers is flush whatever this did. On the run the scene rebuilds
  // the row itself and never sees these boxes at all. Keep it that way — anything that
  // starts deriving output positions from bubble positions inherits this gap.
  static COPY_GAP = 20;

  // Reloading between sections, pulsed for the same reason the press flashes — slugs
  // reappearing with no beat under them reads as a redraw rather than as an act.
  static RECHARGE_MS = 320;
  static RECHARGE_ALPHA = 0.3;

  static EXIT_DURATION_MS = 400;
  static EXIT_STAGGER_MS = 150;
  static CLOSE_WAIT_MS = 300;
  static CLEAR_MARGIN = 20;

  constructor(stage, cargo, machineTile) {
    super(stage, cargo, machineTile);

    // Material travels through this layer; masked to the bubble's own shape so it is
    // clipped past the bubble's edge.
    this.beltLayer = new Container();
    this.addChild(this.beltLayer);

    const beltMask = new Graphics()
      .roundRect(0, 0, MachinationsWindow.WIDTH, MachinationsWindow.HEIGHT, MachinationsWindow.CORNER_RADIUS)
      .fill(0xffffff);
    this.addChild(beltMask);
    this.beltLayer.mask = beltMask;

    // Move whatever the base constructor placed into the masked layer. It may have
    // placed nothing: a bubble with no cargo is a machine thinking.
    if (this.tileOnBelt) this.beltLayer.addChild(this.tileOnBelt);
  }

  // Overrides MachinationsWindow's dot animation with the full cloning sequence.
  async showMachinations() {
    const copies = this.machineFunction?.number;
    const sections = this._sections();

    // A case the press cannot draw falls back to the base bubble's three dots rather
    // than to a sequence that plays wrong. Nothing is produced, which is what the old
    // `for` loop did for a fractional multiplier without saying so.
    if (!Number.isInteger(copies) || copies < 1 || !sections.length) {
      await super.showMachinations();
      return [];
    }

    // **Whether this window owns what it produces.** Handed a single carrier it is
    // the thing that puts the finished row on the board, so the copies ride out
    // through the machine's outlet. Handed a `Consist` it is not: the run's own cargo
    // never left the machine and the scene rebuilds the row at the outlet itself, so
    // what is standing on this belt is a drawing of the input that has now been read.
    const owned = !this.carriesRow;

    this._buildPress(copies);
    this._outLayer = this._buildOutLayer();

    // The row starts **at the press's mouth**, leading edge touching, so all of its
    // travel from here is material going in and none of it is a run-up. Same stop
    // line `SchematicScene` feeds a machine from.
    const width = MachinationsWindow.widthOf(this.tileOnBelt);
    this._standOn(this.tileOnBelt, this._mouthX - width);
    this._clipAtMouth();

    const created = [];

    for (let s = 0; s < sections.length; s++) {
      // The gauge was sized to one section's worth of firings, so a second kind of
      // box needs the tube filled again before the press can work on it.
      if (s > 0) await this._recharge();

      await this._feed(sections[s]);

      for (let i = 0; i < copies; i++) {
        await this._trigger();
        await this._ejectCopy(sections[s], created);
        this.spendCharge();
      }
    }

    // Slide everything made clear of the bubble's visible area, then hide the bubble
    // now the row is safely out of sight behind it.
    await this._clearBubble(created);
    this.visible = false;

    // Only ever reached with a single carrier's copies, which are all `Tile`s.
    // `_emergeFromMachine` measures `unitSize` and hangs each box from its top-left
    // corner, and a bare crate has neither — but a row's copies never get here,
    // because a row's window owns nothing.
    if (owned) await this._emergeFromMachine(created);

    await pause(MultiplicationWindow.CLOSE_WAIT_MS);

    return created;
  }

  // ------------------------------------------------------------------- sections

  // What the press swallows, in the order it swallows it: **one entry per kind**,
  // leading kind first.
  //
  // A `Consist` is laid out crates first and units after, and it is fed rightward, so
  // the units are the leading section and the crates follow. A single carrier is a
  // section of one and needs no case of its own below this line.
  _sections() {
    const cargo = this.tileOnBelt;
    if (!cargo) return [];
    if (!MachinationsWindow.isRow(cargo)) return [[cargo]];

    const crates = [];
    const units = [];
    for (const member of cargo.members) {
      (MachinationsWindow.isCrate(member) ? crates : units).push(member);
    }

    return [units, crates].filter((section) => section.length);
  }

  _sectionWidth(section) {
    return section.reduce((total, member) => total + MachinationsWindow.widthOf(member), 0);
  }

  // ------------------------------------------------------------------ the press

  // **A placeholder, and drawn to look like one**: `theme.negative` outlines, the one
  // ink on this board that reads as *not the drawing*. A die inboard of the body is
  // what tells it apart from the gate at a glance — a gate is an opening, a press is
  // a form.
  //
  // Unlike the gate it is **filled** in the sheet's own stock first. The gate never
  // has anything behind it; this one has a copy taking shape inside it on every
  // firing, and an outline alone would show that copy before the press let go of it.
  _buildPress(copies) {
    const { at, width, height, dieInset, readoutSize, readoutGap } = MultiplicationWindow.PRESS;

    const centreX = MachinationsWindow.WIDTH * at;
    const left = centreX - width / 2;
    const top = this.conveyorBeltY - height;

    const press = new Container();

    const body = new Graphics()
      .rect(left, top, width, height)
      .fill(theme.sheet)
      .rect(left, top, width, height)
      .stroke({ width: 2, color: theme.negative })
      .rect(left + dieInset, top + dieInset, width - dieInset * 2, height - dieInset * 2)
      .stroke({ width: 2, color: theme.negative });
    press.addChild(body);

    // How many copies the press is set to, over its head — the same glyph the
    // machine's own plate carries, read off the same `MachineFunction`, because a
    // readout that disagreed with the plate would be a third opinion about the
    // multiplier.
    const readout = new Text({
      text: `${MachineFunction.GLYPHS[copies] ?? copies}`,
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
    press.addChild(readout);

    // After `beltLayer`, so material feeding in passes *behind* the press rather than
    // over it.
    this.addChild(press);

    this._press = press;
    this._mouthX = left;
    this._ejectX = left + width;
  }

  // Where finished work lives: a layer that cannot draw anything left of the press's
  // exit face, so a copy wider than the press itself is hidden until the press gives
  // it up rather than sticking out of the back of it.
  //
  // **Nested inside `beltLayer`** rather than beside it, so the bubble's own rounded
  // mask still applies on the way out and a box clears at the bubble's edge exactly
  // the way the material was cut at the mouth on the way in.
  //
  // The clip itself hangs off the **window**, not off `beltLayer` — a mask that is a
  // child of a masked container is a mask being masked, and there is no reason to
  // find out how that resolves. Same place `_clipAtMouth` puts its own, and the two
  // spaces are identical because `beltLayer` sits at the window's origin.
  _buildOutLayer() {
    const out = new Container();
    this.beltLayer.addChild(out);

    const clip = new Graphics()
      .rect(this._ejectX, 0, MachinationsWindow.WIDTH - this._ejectX, MachinationsWindow.HEIGHT)
      .fill(0xffffff);
    this.addChild(clip);
    out.mask = clip;

    return out;
  }

  // Everything past the press's mouth is inside it. Masked rather than hidden, so a
  // box is cut off at the intake instead of winking out whole — the same reason
  // `SchematicScene` clips its consist at a machine's mouth.
  _clipAtMouth() {
    if (!this.tileOnBelt) return;

    const clip = new Graphics()
      .rect(0, 0, this._mouthX, MachinationsWindow.HEIGHT)
      .fill(0xffffff);

    this.addChild(clip);
    this.tileOnBelt.mask = clip;
  }

  // Material in, at a constant rate, until the whole section is inside.
  _feed(section) {
    const distance = this._sectionWidth(section);

    return tween(
      this.tileOnBelt,
      { x: this.tileOnBelt.x + distance },
      MultiplicationWindow.FEED_MS * (distance / UnitTile.SIZE),
    );
  }

  // The press fires. A flash rather than a state, because what happened is an event —
  // and it is what makes the copy that follows read as *caused* rather than as
  // coincident.
  async _trigger() {
    const { TRIGGER_MS, TRIGGER_ALPHA } = MultiplicationWindow;

    this._press.alpha = TRIGGER_ALPHA;
    await tween(this._press, { alpha: 1 }, TRIGGER_MS);
  }

  // The tube filled again between sections. A no-op on a window that has no gauge,
  // the same way `spendCharge` is.
  async _recharge() {
    const magazine = this.magazine;
    if (!magazine) return;

    magazine.setCharges(magazine.capacity);
    magazine.alpha = MultiplicationWindow.RECHARGE_ALPHA;
    await tween(magazine, { alpha: 1 }, MultiplicationWindow.RECHARGE_MS);
  }

  // -------------------------------------------------------------------- copying

  // One firing: a copy of the whole section forms inside the press and comes out of
  // it, while everything already made steps right to make room.
  //
  // **The group moves as one.** A copy is a copy *of a section*, so its boxes leave
  // together; ejecting them one at a time would say the press made boxes. It also
  // keeps the order right — every copy shoves the group right, so the first thing
  // made ends up furthest right, which is what `_clearBubble` reads and what makes a
  // row come out crates-left, units-right.
  //
  // **The two move different distances, and that difference is the gap.** The new copy
  // travels its own width, landing flush against the press's exit face; the work
  // already standing there travels that plus `COPY_GAP`, so a boundary opens behind
  // the newest copy and the sets stay countable as sets. Boxes *within* a copy stay
  // flush — two units the press made together are two, not two separated.
  async _ejectCopy(section, created) {
    const copyWidth = this._sectionWidth(section);
    const clones = [];

    // Laid out inside the press in the section's own left-to-right order, so what
    // comes out is the section again and not a mirror of it.
    let left = this._ejectX - copyWidth;
    for (const member of section) {
      const clone = this._cloneOf(member);
      clone.eventMode = 'none';
      clone.x = MachinationsWindow.xForLeft(clone, left);
      clone.y = this._restY(clone);
      this._outLayer.addChild(clone);

      clones.push(clone);
      left += MachinationsWindow.widthOf(clone);
    }

    const { EJECT_MS, COPY_GAP } = MultiplicationWindow;

    await Promise.all([
      ...clones.map((box) => tween(box, { x: box.x + copyWidth }, EJECT_MS)),
      ...created.map((box) => tween(box, { x: box.x + copyWidth + COPY_GAP }, EJECT_MS)),
    ]);

    created.push(...clones);
  }

  // **A copy that matches what went in.** For a tile this is still
  // `new tile.constructor(stage, { color, value, displayMode })`, and that
  // polymorphism is the mechanic rather than a convenience: a value clones into
  // values and a variable into variables, so `×3` on an unknown gives `3x`.
  // Hardcoding a `UnitTile` here would break every input type but a plain unit.
  //
  // **A bare `Crate` has no such constructor.** It is not a `Tile` — no stage
  // argument, no `unitSize` — and its face is not carried in a `value` the way a
  // tile's is. So a crate copy is built the way the row built the original: through
  // `VariableTile.cargoFace`, off the row's own label and display mode, which is the
  // one place that decides how cargo states an unknown.
  _cloneOf(member) {
    if (MachinationsWindow.isCrate(member)) {
      const row = MachinationsWindow.isRow(this.tileOnBelt) ? this.tileOnBelt : null;

      return new Crate(
        row
          ? VariableTile.cargoFace(row.displayMode, row.label)
          : VariableTile.cargoFace(VariableTile.DEFAULT_DISPLAY_MODE),
      );
    }

    return new member.constructor(this._stage, {
      color: member.color,
      value: member.value,
      // Carried for the same reason as `value`: a VariableTile draws itself two ways,
      // and a copy that fell back to the default would come out of the machine
      // stating itself differently from what went in. `undefined` for every other
      // tile class, which is what they already expect.
      displayMode: member.displayMode,
    });
  }

  // ----------------------------------------------------------------------- exit

  _clearBubble(boxes) {
    // Nothing was made. Only reachable for a case the press bailed on, but the
    // arithmetic below would take the minimum of nothing and shift by Infinity.
    if (!boxes.length) return Promise.resolve();

    const clearX = MachinationsWindow.WIDTH + MultiplicationWindow.CLEAR_MARGIN;

    // Measure the shift from the **leftmost** box — through `leftOf`, since a crate
    // is measured from its centre — or the tail of the row never makes it past the
    // mask.
    const leftmost = Math.min(...boxes.map((box) => MachinationsWindow.leftOf(box)));
    const shift = clearX - leftmost;

    // **Staggered by position, not by index.** Every box travels the same distance,
    // so whichever leaves first is ahead for the whole trip — and a box that starts
    // behind a later leaver will run into it. Creation order is *nearly* right to
    // left (each firing shoves the group along, so the first copy made sits furthest
    // right) but not exactly: within one copy the boxes were laid out left to right,
    // so `boxes[0]` is only the leftmost member of the rightmost copy. Sorting by
    // where they actually stand is true whatever the sections did.
    const order = [...boxes].sort(
      (a, b) => MachinationsWindow.leftOf(b) - MachinationsWindow.leftOf(a),
    );

    const exits = order.map((box, i) => {
      const delay = i * MultiplicationWindow.EXIT_STAGGER_MS;

      return new Promise((resolve) => {
        setTimeout(() => {
          tween(box, { x: box.x + shift }, MultiplicationWindow.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits);
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
