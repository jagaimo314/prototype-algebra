import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';
import { Consist } from '../schematics/Consist.js';
import { Crate } from '../units/Crate.js';
import { ConveyorBelt } from '../schematics/ConveyorBelt.js';
import { Magazine } from './Magazine.js';
import { MachineDrawing } from './MachineDrawing.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween } from '../../utils/animate.js';

// A paper "bubble" that pops up over a MachineTile to show that its
// MachineFunction is operating on an input UnitTile. It's drawn in the sheet's
// own stock, so it needs an outline to separate it from the sheet underneath.
export class MachinationsWindow extends Container {
  static WIDTH = 320;
  static HEIGHT = 200;

  static CORNER_RADIUS = 20;
  static BUBBLE_COLOR = theme.sheet;
  static BUBBLE_BORDER_COLOR = theme.line;
  static BUBBLE_BORDER_WIDTH = 2;

  // **The belt inside the bubble is the board's own `ConveyorBelt`**, not a bar
  // drawn to look like one. What a machine is doing to a row should be drawn in
  // the same hand as the run the row came off, and there is no second drawing of
  // a conveyor to keep in step.
  //
  // It is **scaled to half**, which is what fits a run with barrels, flights and
  // return rollers inside a 320 x 200 bubble. Everything halves with it, line
  // weights included, so the mechanism reads as lighter than the bubble around
  // it — correct for something this size, and the reason to reach for an
  // instance-level radius instead would be if it ever stopped reading at all.
  //
  // `cells` is a count and `clearance` is the gap left under the belt's lowest
  // part, so the run no longer sits *in* the bubble's bottom edge. The pitch is
  // derived rather than chosen: it is whatever makes the drawn belt exactly the
  // bubble's width, so the run reaches both edges however many cells it is cut
  // into.
  static BELT = { scale: 0.5, cells: 10, clearance: 6 };

  static DOT_COLOR = theme.line;
  static DOT_RADIUS = 8;
  static DOT_GAP = 24;
  static DOT_COUNT = 3;
  static DOTS_VISIBLE_MS = 3000;

  // The machine's magazine, repeated large against the bubble's right edge so
  // the charge being spent is visible while the work that spends it happens.
  //
  // **Its floor is derived from the deck**, not written down: it has to clear a
  // carrier standing on the belt by `lift`, or a unit crossing to the exit runs
  // over the gauge. That relationship used to be a literal that happened to
  // hold, and raising the belt is exactly the change that would have broken it.
  static MAGAZINE = { right: 22, lift: 4, width: 26, pitch: 12 };

  // Defaults for the exit sequence; subclasses override the first two to tune
  // their own pacing, and `this.constructor` is what _emergeFromMachine reads.
  static EXIT_DURATION_MS = 400;
  static EXIT_STAGGER_MS = 150;
  static EXIT_LANE_MARGIN = 8;

  // **`cargo` is what arrived, and it is one of three things.**
  //
  //   a `Tile`     one carrier, the way the single-station board fed a machine.
  //                The window takes ownership of the actual tile (not a copy),
  //                so it is the one that travels the sequence and leaves through
  //                the outlet — see `_emergeFromMachine`.
  //   a `Consist`  a whole row, which is what the conveyor carries. **The window
  //                does not own the run's cargo** — the real row is inside the
  //                machine, masked, and the scene puts it back on the deck
  //                itself. What comes in here is a row built to be looked at,
  //                and it is destroyed with the bubble.
  //   `null`       a machine thinking, with nothing drawn on the belt.
  //
  // The difference that matters downstream is **who emits the output**: with a
  // tile, this window does; with a row, the caller already has one and this is
  // only showing the work. See `AdditionWindow`.
  constructor(stage, cargo = null, machineTile = null) {
    super();
    this._stage = stage;
    this.machineTile = machineTile;
    this.machineFunction = machineTile ? machineTile.machineFunction : null;

    const { WIDTH, HEIGHT, CORNER_RADIUS, BUBBLE_COLOR } = MachinationsWindow;

    const bubble = new Graphics()
      .roundRect(0, 0, WIDTH, HEIGHT, CORNER_RADIUS)
      .fill(BUBBLE_COLOR)
      .stroke({ width: MachinationsWindow.BUBBLE_BORDER_WIDTH, color: MachinationsWindow.BUBBLE_BORDER_COLOR });
    this.addChild(bubble);

    this.conveyorBelt = this._buildConveyorBelt();
    const beltY = this.conveyorBeltY;

    // Parked in the middle of the belt, and disabled — nothing in here is
    // draggable mid-animation.
    if (cargo) {
      cargo.eventMode = 'none';
      this._standOn(cargo, (WIDTH - this.constructor.widthOf(cargo)) / 2);
      this.addChild(cargo);
    }
    this.tileOnBelt = cargo;

    // **A bubble does not repeat a value the machine is already stating.**
    //
    // A `+` or a `−` stands its operand in its hopper as the carriers themselves
    // (see `HopperLoad`), so a tube of slugs in here was the same number said a
    // second time in a notation the machine outside no longer uses — three boxes
    // in the throat and three slugs in the bubble, and nothing to tell the reader
    // they were one value rather than two. That is the same redundancy that got
    // `Operand`'s boxes hidden once; the answer both times is to say it once, in
    // the material. `×` and `÷` hold an `Operand` rather than a hopper load, so
    // they keep the gauge and are unaffected.
    //
    // **The machine is asked rather than the operator being re-derived here.**
    // `MachineTile.hopperLoaded` is the one answer to what a machine is doing with
    // its operand, and a second copy of `HOPPER_LOADED` in this file is exactly
    // how the two drift.
    //
    // Same rule as `MachineTile.addMachineFunction` for the rest of it: a gauge
    // counts firings, and a held value that is not a count has none to show. A `÷½`
    // bubble carries no magazine — and neither did a `+−3`, because a tube cannot be
    // charged minus three times. The lower bound was never defensive: a hopper-loaded
    // machine may legitimately hold a negative, which is now moot here because a
    // hopper-loaded machine gets no magazine at all.
    const held = this.machineFunction?.number;
    const states = machineTile?.hopperLoaded ?? false;

    this.magazine = !states && Number.isInteger(held) && held >= 1 ? this._buildMagazine() : null;
  }

  // ------------------------------------------------------------------- cargo
  //
  // **Three origins, reconciled once.** A `Tile` hangs from its top-left corner;
  // a `Consist` stands on the deck at the **centre** of its row; a bare `Crate`
  // stands on the deck at the centre of *itself*. Every sequence in here is
  // written in terms of a left edge and a width, so the three are reconciled
  // here rather than at each `tween` — and a tween has to be given the object's
  // own `x`, which is why `xForLeft` exists as well as `leftOf`.
  //
  // **The bare crate is the newest of the three and the least obvious.** It is
  // not a `Tile` — no `unitSize`, no top-left origin — and it only ever turns up
  // once something takes a `Consist` apart and handles the members one kind at a
  // time, which is what `MultiplicationWindow` does. Answering it here rather
  // than in that class keeps one answer to "where is this thing's left edge",
  // and it is purely additive: nothing else in this folder has ever handed a
  // bare `Crate` to these.
  static isRow(cargo) {
    return cargo instanceof Consist;
  }

  static isCrate(cargo) {
    return cargo instanceof Crate;
  }

  static widthOf(cargo) {
    if (this.isRow(cargo)) return cargo.consistWidth;
    if (this.isCrate(cargo)) return Crate.WIDTH;
    return cargo.unitSize;
  }

  static leftOf(cargo) {
    if (this.isRow(cargo)) return cargo.x - cargo.consistWidth / 2;
    if (this.isCrate(cargo)) return cargo.x - Crate.WIDTH / 2;
    return cargo.x;
  }

  static xForLeft(cargo, left) {
    if (this.isRow(cargo)) return left + cargo.consistWidth / 2;
    if (this.isCrate(cargo)) return left + Crate.WIDTH / 2;
    return left;
  }

  // Whether the thing on the belt is a whole row. The one question that changes
  // what a sequence has to do, so it is asked by name.
  get carriesRow() {
    return MachinationsWindow.isRow(this.tileOnBelt);
  }

  // Standing on the belt's top edge, from each kind's own origin — a row's
  // origin *is* the deck and so is a crate's, where a tile's is its top-left
  // corner a tile-height above it. Shared by every sequence, which is why it is
  // here and not in each.
  _restY(cargo) {
    if (MachinationsWindow.isRow(cargo) || MachinationsWindow.isCrate(cargo)) return this.conveyorBeltY;
    return this.conveyorBeltY - cargo.unitSize;
  }

  _standOn(cargo, left) {
    cargo.x = MachinationsWindow.xForLeft(cargo, left);
    cargo.y = this._restY(cargo);
  }

  // A run the width of the bubble, standing clear of its bottom edge.
  //
  // The belt's own origin is its deck, so positioning it *is* setting the line
  // cargo stands on — `conveyorBeltY` stays the deck line every subclass already
  // measures against, and `_restY` needs no change.
  _buildConveyorBelt() {
    const { WIDTH, HEIGHT, BELT } = MachinationsWindow;

    // What the drawn belt has to be in its own units to come out the bubble's
    // width once scaled, less the barrel that overhangs each axis.
    const span = WIDTH / BELT.scale - ConveyorBelt.OUTER_RADIUS * 2;

    const belt = new ConveyorBelt({ cells: BELT.cells, cellPitch: span / BELT.cells });
    belt.scale.set(BELT.scale);

    this.conveyorBeltY = HEIGHT - BELT.clearance - belt.depth * BELT.scale;
    belt.position.set(0, this.conveyorBeltY);
    this.addChild(belt);

    return belt;
  }

  _buildMagazine() {
    const { right, lift, width, pitch } = MachinationsWindow.MAGAZINE;
    // Clear of anything standing on the deck, so a unit on its way to the exit
    // passes under the gauge rather than through it.
    const floor = this.conveyorBeltY - UnitTile.SIZE - lift;

    const magazine = new Magazine({
      capacity: this.machineFunction.number,
      pitch,
      width,
      strokeWidth: MachinationsWindow.BUBBLE_BORDER_WIDTH,
    });
    magazine.position.set(
      MachinationsWindow.WIDTH - right - width,
      floor - magazine.tubeHeight,
    );
    this.addChild(magazine);

    return magazine;
  }

  // Subclasses call this as each output leaves the machinery, so the gauge
  // empties in step with the work rather than all at once at the end.
  //
  // **A no-op when there is no gauge, and that is the whole of how `+` and `−`
  // stopped discharging one.** The call sites in `AdditionWindow` are unchanged
  // and deliberately so: a box that leaves the extruder still costs the machine a
  // charge whatever notation the bubble happens to be keeping, so the sequence
  // goes on saying it and this decides whether there is anything to say it *to*.
  // Stripping the calls instead would have put the rule in two places and made
  // `DivisionWindow` — which runs `_extrude` — quietly stop spending its own.
  spendCharge() {
    if (this.magazine) this.magazine.spend();
  }

  // Delivers the finished row out of the machine and into its output row.
  //
  // The units arrive here already off the bubble's right edge (see each
  // subclass's _clearBubble) and invisible. They ride out along the machine's
  // **port line** — the same line the carrier travelled in on — through a lane
  // clipped to the outlet's open end, so the only place a unit can appear is
  // the mouth of the pipe.
  //
  // The mask is what makes that true. Parking a unit behind the machine tile
  // and trusting the art to cover it doesn't work: the drawing is line work on
  // a mostly empty 128 box, so a unit "hidden behind" it shows through the gaps
  // around the body — most visibly at the machine's lower left.
  _emergeFromMachine(units) {
    const machineTile = this.machineTile;
    const board = machineTile.parent;
    const ratio = machineTile.unitSize / MachineDrawing.NOMINAL;

    const portY = machineTile.y + Math.round(MachineDrawing.PORT_Y * ratio);
    const mouthX = machineTile.x + Math.round(MachineDrawing.outletMouth() * ratio);

    // Resting positions, laid end to end from the machine's right edge. Each
    // unit contributes its own width rather than a shared constant, so a row
    // of mixed tile sizes still packs flush.
    const targets = [];
    let rowEnd = machineTile.x + machineTile.unitSize;
    for (const unit of units) {
      targets.push(rowEnd);
      rowEnd += unit.unitSize;
    }

    const tallest = Math.max(...units.map((unit) => unit.unitSize));

    const lane = new Container();
    const laneMask = new Graphics()
      .rect(
        mouthX,
        portY - tallest,
        rowEnd - mouthX + MachinationsWindow.EXIT_LANE_MARGIN,
        tallest * 2,
      )
      .fill(0xffffff);
    lane.addChild(laneMask);
    lane.mask = laneMask;
    board.addChildAt(lane, board.getChildIndex(machineTile));

    const lastIndex = units.length - 1;

    const exits = units.map((unit, i) => {
      lane.addChild(unit);
      // Parked just inside the pipe, so the slide out is a short push through
      // the outlet rather than a march across the whole machine.
      unit.position.set(mouthX - unit.unitSize, portY - unit.unitSize / 2);

      // Same LIFO order as _clearBubble: the last one made leads.
      const delay = (lastIndex - i) * this.constructor.EXIT_STAGGER_MS;

      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: targets[i] }, this.constructor.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits).then(() => {
      // Hand the row back to the board before the lane goes: the caller tweens
      // these on to the goal panel next, and anything still inside the lane
      // would be clipped the moment it left the mask.
      const laneIndex = board.getChildIndex(lane);
      for (const unit of units) {
        const { x, y } = unit;
        board.addChildAt(unit, laneIndex);
        unit.position.set(x, y);
      }

      board.removeChild(lane);
      lane.destroy({ children: true });
    });
  }

  // Shows a row of dots centered in the bubble; resolves once they've
  // been visible for 3 seconds and are removed.
  showMachinations() {
    return new Promise((resolve) => {
      const { WIDTH, HEIGHT, DOT_COLOR, DOT_RADIUS, DOT_GAP, DOT_COUNT, DOTS_VISIBLE_MS } = MachinationsWindow;

      const dotsContainer = new Container();
      const totalWidth = (DOT_COUNT - 1) * DOT_GAP;
      const centerX = WIDTH / 2;
      const centerY = HEIGHT / 2;

      for (let i = 0; i < DOT_COUNT; i++) {
        const dot = new Graphics().ellipse(0, 0, DOT_RADIUS, DOT_RADIUS).fill(DOT_COLOR);
        dot.x = centerX - totalWidth / 2 + i * DOT_GAP;
        dot.y = centerY;
        dotsContainer.addChild(dot);
      }

      this.addChild(dotsContainer);

      setTimeout(() => {
        dotsContainer.destroy({ children: true });
        resolve();
      }, DOTS_VISIBLE_MS);
    });
  }
}
