import { Container, Graphics } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { Magazine } from './Magazine.js';
import { Crate } from '../units/Crate.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { UnitTile } from '../units/UnitTile.js';
import { EASE, tween } from '../../utils/animate.js';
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
// **How a section is split off and how a box is copied are both the base's now** —
// `MachinationsWindow._sections`, `_sectionWidth` and `_cloneOf`. They were written here
// and moved when `DivisionWindow` turned out to need all three for the same reasons: the
// gate has to go through a row one kind at a time as well, because `applyOperator`
// divides `crates` and `units` independently. The arguments have gone with them; what is
// worth keeping in view from here is that a clone matches what went in **by class**, so a
// value copies into values and a variable into variables, and that a bare `Crate` is the
// one thing a constructor cannot make.
//
// ------------------------------------------------------------------ the readout
//
// **The press states what it is holding, and it states it in boxes.** A window in the
// middle of the body carries one small mark per box that has crossed the mouth, put
// there as each one arrives — so the readout *is* what has gone in rather than a
// caption for it. Three units in, three marks.
//
// **A mark answers two questions and keeps them apart.** A box is a crate or a unit,
// and it is held or owed, and neither implies the other — a negative crate is a real
// member of a row. So the ink carries the **sign** (`theme.negative` against the
// carrier's own ink, exactly as the carriers do outside) and the field carries the
// **kind**: a unit is hatched, because hatching is what a unit's face is, and a crate
// gets the single diagonal brace that is what makes a box read as a crate. The lean
// says the sign a second time — rising held, falling owed — which is the one
// convention `UnitTile` and `Crate` already share, and it is what keeps the two apart
// for a reader who cannot separate two reds at twelve pixels.
//
// **The read is a sweep across that window**, and it replaced the whole fixture
// blinking. A blink said *something happened* without saying what; a line travelling
// over the tally says the machine is reading what it is holding, and the copy that
// follows out of the outlet is the thing it read.
//
// --------------------------------------------------------------------- charges
//
// The gauge holds `number` and is spent one slug per firing, so it empties exactly as
// a section finishes — and it is **recharged between sections**. That is the honest
// reading of the tube: a machine set to `×3` spends three charges cloning whatever it
// was handed, and a row of two kinds is two things to clone.
//
// **It stands on the press's roof**, where the multiplier used to be written out as a
// numeral. That number and this tube said the same thing in two notations, only one of
// which the rest of the bubble uses — the same redundancy `HopperLoad` settled outside
// the window, and the same answer: say it once, in the material. What a firing spends
// is a charge, so charges are what stands over the machine that spends them.
//
// -------------------------------------------------------------- what is not built
//
// **The press is drawn now, and it is drawn as a machine**: a body standing on the
// deck with an inlet and an outlet cut to a crate, each with a flange at its open end
// — the two parts of `MachineDrawing` that say material passes *through* a thing. It
// is a **simplification and not a miniature**. There is no hopper, because the press is
// not holding an operand; no plate, because the body's whole interior is the readout's;
// no legs, because it is plugged into the run rather than standing beside it; and no
// hatching, because a hatched body behind a row of hatched marks is two hatches
// arguing. It is drawn in `theme.line`, not the gate's debug red — which is now
// load-bearing rather than tidy, since `theme.negative` in here has to go on meaning
// *owed* for the marks in the window.
//
// **The readout can outgrow its window.** The mark size is fitted to the section, so
// three boxes draw at full size and six halve themselves and still stand in one row;
// a long enough section draws marks too small to count. That is the same gap this
// bubble already has for a row too wide to stand on its belt, one step further in.
//
// **The press is bigger than the fixture it replaced, and the bubble did not grow**,
// so the size gap below bites sooner at both ends: there is less deck to the left for
// a row to arrive across, and less to the right for the copies to stand on.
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
  //
  // `width` and `height` are the **body** alone; the stub, the flanges, the corner
  // radius and the line weights are `MachinationsWindow.FIXTURE`'s, because the gate is
  // the same shell with different work inside it. Nothing here is a port dimension
  // either: the opening is cut to `Crate.HEIGHT` and its floor is the deck, which is
  // what puts the port line on the cargo's own centreline without it being written
  // down. See `_fixtureBox`.
  static PRESS = {
    at: MachinationsWindow.FIXTURE.at,
    width: 64,
    height: 84,
    // The readout window, in from the body's walls and clear of the port below it.
    windowInset: 8,
    windowFloor: 6,
    // Daylight over the roof for the gauge, and over the gauge for the bubble.
    gaugeGap: 8,
    gaugeMargin: 8,
  };

  // One mark in the readout. `max` is the size a mark draws at when the section leaves
  // room for it; `gapRatio` is the daylight between two marks as a fraction of one, so a
  // tally that has to shrink shrinks its gaps with it.
  //
  // `hatchRatio` is the hatch step as a fraction of the mark, and a third is not a taste:
  // a full-size `UnitTile` hatches its 22px core at a 4px step, about one stroke every
  // 2.2px, and a third of a 12px mark comes out at about one every 2.4. So a mark is the
  // same *density* as the box it stands for at whatever size it ends up drawn — which
  // `UnitTile.HATCH_STEP` scaled down would not be, because the step scales and the
  // stroke width cannot go below `MIN_LINE_WIDTH`.
  static MARK = { max: 12, gapRatio: 1 / 3, hatchRatio: 1 / 3 };

  // The read: a line travelling across the tally, then a beat before the copy comes
  // out, so the second reads as caused by the first rather than as part of it.
  static SCAN = { ms: 420, width: 2, settle: 90 };

  // Per box of material, so feeding is a constant *rate* — a two-box section visibly
  // takes twice as long to swallow as a one-box section. Same reason
  // `DivisionWindow.FEED_MS` is written per box.
  static FEED_MS = 620;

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

    this._buildPress();
    this._outLayer = this._buildOutLayer(this._ejectX);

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
        await this._scan();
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

  // ------------------------------------------------------------------ the press

  // **A machine, simplified.** A body standing on the deck, an inlet and an outlet cut
  // to a crate, a flange at each open end, and a window in the middle with the tally
  // in it. What is deliberately absent is listed on the class: no hopper, no plate, no
  // legs, no hatching.
  //
  // Drawn in `theme.line` rather than the gate's debug red, and that is load-bearing
  // now rather than tidy — `theme.negative` inside this window has to go on meaning
  // *owed*, which it cannot do if the fixture around it is already red.
  _buildPress() {
    const { detail } = MachinationsWindow.FIXTURE.line;
    const ink = theme.line;

    const box = this._fixtureBox(MultiplicationWindow.PRESS);
    const press = this._buildFixtureBody(box);

    // --- the readout window, and what stands in it ---
    const win = this._readoutBox(MultiplicationWindow.PRESS);
    const field = new Graphics().rect(win.x, win.y, win.width, win.height).fill(theme.sheet);
    field.rect(win.x, win.y, win.width, win.height).stroke({ width: detail, color: ink });
    press.addChild(field);

    // One mark per box that has crossed the mouth. Filled by `_feed`, cleared and
    // re-fitted for every section.
    this._marks = new Container();
    press.addChild(this._marks);

    this._scanLine = this._buildScanLine(win);
    press.addChild(this._scanLine);

    // After `beltLayer`, so material feeding in passes *behind* the press rather than
    // over it.
    this.addChild(press);

    this._press = press;
    this._mouthX = box.mouthX;
    this._ejectX = box.ejectX;
  }

  // The sweep, parked at the window's left edge and moved by its own `x`.
  //
  // **No mask.** It is drawn at x = 0 and its own position carries it, so the travel
  // is one number — and stopping a line's width short of the right edge is cheaper and
  // more exact than clipping something that ran past it.
  _buildScanLine(win) {
    const line = new Graphics()
      .rect(0, win.y, MultiplicationWindow.SCAN.width, win.height)
      .fill(theme.line);

    line.x = win.x;
    line.visible = false;

    return line;
  }

  // **The gauge stands on the press's roof**, where the multiplier used to be written
  // out as a numeral — see the class header for why a number there was one notation
  // too many.
  //
  // **The pitch is fitted rather than fixed.** The base stands its tube against the
  // bubble's right edge, where there is a whole wall to grow into and ten charges fit
  // exactly; a roof at `box.top` leaves far less, and a full tube at the base's own
  // pitch would run out of the top of the bubble. So the pitch is whatever the
  // headroom takes, **capped at the base's** — which means every count a request
  // actually offers draws at exactly the size it always did, and only an implausibly
  // large one gets a tighter stack instead of one hanging out of the drawing.
  _buildMagazine() {
    const { width, pitch } = MachinationsWindow.MAGAZINE;
    const { gaugeGap, gaugeMargin } = MultiplicationWindow.PRESS;

    const box = this._fixtureBox(MultiplicationWindow.PRESS);
    const capacity = this.machineFunction.number;
    const headroom = box.top - gaugeGap - gaugeMargin - Magazine.WALL_INSET * 2;

    const magazine = new Magazine({
      capacity,
      pitch: Math.min(pitch, headroom / capacity),
      width,
      strokeWidth: MachinationsWindow.BUBBLE_BORDER_WIDTH,
    });

    magazine.position.set(box.centreX - width / 2, box.top - gaugeGap - magazine.tubeHeight);
    this.addChild(magazine);

    return magazine;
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

  // ------------------------------------------------------------------- the tally

  // **What the readout has to tell apart, and it is two questions rather than one.** A
  // box is a crate or a unit, and it is held or owed, and neither implies the other —
  // a negative crate is a real member of a row. So the two are answered separately and
  // drawn separately; see `paintMark`.
  //
  // A crate is asked for its own `negative` flag, which is what it draws itself from. A
  // unit is asked by class, and `instanceof` is safe in this direction: `NegativeUnitTile`
  // extends `UnitTile`, so the test correctly rejects a positive and correctly accepts a
  // negative. (`AdditionWindow.isCancellable` needs exact class identity for the opposite
  // reason — it asks the question in both directions, and this only asks it in one.)
  static markOf(member) {
    if (MachinationsWindow.isCrate(member)) return { crate: true, negative: !!member.negative };
    return { crate: false, negative: member instanceof NegativeUnitTile };
  }

  // One mark, painted into a `Graphics` of its own at whatever size the tally fitted.
  //
  // **A simplification and not a miniature.** `UnitTile.paintBox` scales honestly and is
  // built to — but its band, mitres and core edge come out as three concentric squares
  // inside twelve pixels, and a crate's rails and posts are inset by an absolute five
  // and would cross each other outright. What survives at this size is the hatch and
  // the brace, so those are what the mark is.
  //
  // **The ink carries the sign and the field carries the kind**, and the lean says the
  // sign a second time: rising held, falling owed. That doubling is deliberate — it is
  // the one convention `UnitTile` and `Crate` already share, and it is what keeps the
  // two apart for a reader who cannot separate two reds this small.
  static paintMark(graphics, size, { crate, negative }) {
    const { hatchRatio } = MultiplicationWindow.MARK;
    const { detail, hairline } = MachinationsWindow.FIXTURE.line;

    // A crate's ink is the sheet's own and a unit's is the carrier's. They are the same
    // value in both palettes today; asking each for its own is what keeps that a
    // coincidence rather than a dependency.
    const color = negative ? theme.negative : crate ? theme.line : UnitTile.DEFAULT_COLOR;
    const rising = !negative;

    if (crate) {
      // Corner to corner of the whole field, rather than of a framed one — there are no
      // rails at this size for the brace to stop inside.
      graphics
        .moveTo(0, rising ? size : 0)
        .lineTo(size, rising ? 0 : size)
        .stroke({ width: detail, color, cap: 'round' });
    } else {
      UnitTile.hatchSquare(graphics, 0, 0, size, {
        lean: rising ? UnitTile.LEAN.RISING : UnitTile.LEAN.FALLING,
        step: size * hatchRatio,
        width: hairline,
        color,
        // The carrier's own hatch alpha, read off it rather than repeated — the mark is
        // meant to be the same ink at the same weight, not a second opinion about it.
        alpha: UnitTile.HATCH_ALPHA,
      });
    }

    // Last, so it closes off the ends of whatever ran under it — the order `paintBox`
    // draws a box in, and `MachineDrawing` a hatched body.
    graphics.rect(0, 0, size, size).stroke({ width: detail, color, join: 'round' });
  }

  // Clears the tally and works out how a section's worth of marks will stand in the
  // window.
  //
  // **The size is fitted, because the window is fixed and a section is not.** Three
  // boxes draw at `MARK.max` with room to spare; six halve themselves and still stand in
  // one row. Nothing here caps the count — a long enough section draws marks too small
  // to count, which is the same gap this bubble already has for a row too wide to stand
  // on its belt, one step further in.
  _beginTally(section) {
    for (const mark of this._marks.removeChildren()) mark.destroy();

    const { max, gapRatio } = MultiplicationWindow.MARK;
    const win = this._readoutBox(MultiplicationWindow.PRESS);
    const count = section.length;

    // The run is `count` marks plus `count - 1` gaps, and a gap is `gapRatio` of a mark —
    // so the whole run is that many marks wide, and this is it solved for the mark.
    const size = Math.min(max, win.width / (count + (count - 1) * gapRatio));
    const pitch = size * (1 + gapRatio);
    const run = count * size + (count - 1) * size * gapRatio;

    this._tally = {
      size,
      pitch,
      x: win.x + (win.width - run) / 2,
      y: win.y + (win.height - size) / 2,
      count: 0,
    };
  }

  // One box has crossed the mouth, so one more mark stands in the window.
  //
  // **A tally, not a picture of the row.** It fills left to right in arrival order, and
  // the row is fed rightward so its *rightmost* member arrives first — the two orders
  // are opposite, and it does not matter, because a section is one kind throughout: a
  // `Consist` keeps its crates and its units apart and `_sections` splits on exactly
  // that. If a section ever holds two kinds, this is the line that has to start caring
  // which end it filled from.
  _tallyOne(member) {
    const mark = new Graphics();
    MultiplicationWindow.paintMark(mark, this._tally.size, MultiplicationWindow.markOf(member));
    mark.position.set(this._tally.x + this._tally.count * this._tally.pitch, this._tally.y);

    this._marks.addChild(mark);
    this._tally.count += 1;
  }

  // ------------------------------------------------------------ feeding, reading

  // Material in, at a constant rate, one box at a time — and a mark appears in the
  // window as each one crosses the mouth, so the readout **is** what has gone in rather
  // than a caption for it.
  //
  // **Linear, and now it has to be.** This was one tween for the whole section, where
  // the default ease read as the row being placed by a hand. A box at a time with that
  // ease would accelerate and stop once per box, which is not something a belt can do —
  // and `EASE.linear` is what `animate.js` says machinery moves at anyway. The rate is
  // unchanged: `FEED_MS` per box-width, so a two-box section still takes exactly twice
  // as long to swallow as a one-box section.
  async _feed(section) {
    this._beginTally(section);

    for (const member of section) {
      const step = MachinationsWindow.widthOf(member);

      await tween(
        this.tileOnBelt,
        { x: this.tileOnBelt.x + step },
        MultiplicationWindow.FEED_MS * (step / UnitTile.SIZE),
        EASE.linear,
      );

      this._tallyOne(member);
    }
  }

  // The press reads what it is holding: a line travelling across the tally, then a beat
  // before the copy comes out of the outlet.
  //
  // **This replaced the whole fixture blinking**, and it is a better statement of the
  // same event. A blink said *something happened* without saying what; a sweep over the
  // marks says the machine is reading the boxes in it, which is what makes the copy
  // that follows read as *caused* rather than as coincident. The beat afterwards is the
  // rest of that: two things at once are one thing.
  //
  // Linear for the same reason the feed is — it is an instrument travelling at its own
  // rate, and an eased sweep reads as a hand moving something.
  async _scan() {
    const { ms, width, settle } = MultiplicationWindow.SCAN;
    const win = this._readoutBox(MultiplicationWindow.PRESS);

    this._scanLine.x = win.x;
    this._scanLine.visible = true;

    await tween(this._scanLine, { x: win.x + win.width - width }, ms, EASE.linear);

    this._scanLine.visible = false;
    await pause(settle);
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
