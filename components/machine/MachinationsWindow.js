import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';
import { Consist } from '../schematics/Consist.js';
import { Crate } from '../units/Crate.js';
import { ConveyorBelt } from '../schematics/ConveyorBelt.js';
import { Magazine } from './Magazine.js';
import { MachineDrawing } from './MachineDrawing.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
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
  // It is **scaled to half**, which is what fits a run with barrels, idlers and a
  // rotation arrow inside a 320 x 200 bubble. Everything halves with it, line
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

  // **The sub-machine inside the bubble, and both of them are one drawing now.**
  // `MultiplicationWindow`'s press and `DivisionWindow`'s gate are the same fixture with
  // different work going on inside it: a body standing on the deck a third of the way
  // along, an inlet and an outlet cut to a crate with a flange at each open end, material
  // in at the left and finished work out of the right. They differ in what stands in the
  // middle of the body and in what a firing *is*, and in nothing else — so the shell, the
  // geometry and the out-layer are here, and each window brings its own `width`,
  // `height` and contents.
  //
  // The parts kept from `MachineDrawing`: the stubs and their flanges, because those are
  // what say material passes *through* a thing. The parts deliberately dropped: the
  // hopper (neither fixture holds an operand), the plate (the body's interior is the
  // readout's), the legs (it is plugged into the run) and the hatching (a hatched body
  // behind a readout is two drawings arguing).
  //
  // `line` is **not** `MachineDrawing`'s weights: those are authored in NOMINAL units and
  // come out three quarters of themselves once a machine is scaled to the run, where this
  // is drawn at sheet scale. `outline` is the bubble's own border width, which is the hand
  // the rest of this window is drawn in.
  static FIXTURE = {
    at: 1 / 3,
    radius: 3,
    stub: 13,
    flangeInset: 2,
    flangeOverhang: 4,
    line: { outline: 2, detail: 1.2, hairline: 0.9 },
  };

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

  // **Which origin a thing hangs from, and it is not the same question as what kind it
  // is.** A `Crate` stands on its bottom-centre; a `Tile` hangs from its top-left. So does
  // a **`PartBox`** — but only the ones drawn as units, because `PartBox` deliberately
  // keeps each kind's own origin so a part drops into a row exactly where the whole thing
  // would. A part-crate is therefore bottom-centre and is *not* an `instanceof Crate`,
  // which is a trap: asking `isCrate` alone gets its left edge, its rest position and its
  // drop point all wrong at once, and gets them wrong by half a box in one axis and a
  // whole box in the other.
  //
  // `widthOf` does not need this — `PartBox.unitSize` already reports a **whole** box's
  // footprint for either kind, which is rule 1 of that class. It is only the two origins
  // that have to be told apart.
  static standsOnDeck(cargo) {
    return this.isCrate(cargo) || cargo?.kind === PartBox.KIND.CRATE;
  }

  static widthOf(cargo) {
    if (this.isRow(cargo)) return cargo.consistWidth;
    if (this.isCrate(cargo)) return Crate.WIDTH;
    return cargo.unitSize;
  }

  static leftOf(cargo) {
    if (this.isRow(cargo)) return cargo.x - cargo.consistWidth / 2;
    if (this.standsOnDeck(cargo)) return cargo.x - this.widthOf(cargo) / 2;
    return cargo.x;
  }

  static xForLeft(cargo, left) {
    if (this.isRow(cargo)) return left + cargo.consistWidth / 2;
    if (this.standsOnDeck(cargo)) return left + this.widthOf(cargo) / 2;
    return left;
  }

  // Whether the thing on the belt is a whole row. The one question that changes
  // what a sequence has to do, so it is asked by name.
  get carriesRow() {
    return MachinationsWindow.isRow(this.tileOnBelt);
  }

  // ----------------------------------------------------------------- by section
  //
  // **What a sequence swallows, in the order it swallows it: one entry per kind,
  // leading kind first.**
  //
  // A `Consist` is laid out crates first and units after, and every sequence in here
  // feeds it *rightward*, so the units are the leading section and the crates follow. A
  // single carrier is a section of one and needs no case of its own.
  //
  // **This is in the base because two windows now reach for it, and for the same
  // reason.** The press goes through a row one kind at a time because a copy is a copy
  // *of a section*; the gate does because `applyOperator` divides `crates` and `units`
  // independently, so a drawing that measured the row whole would disagree with the
  // arithmetic that grades it. Two operators, one shape — which is the test this file's
  // other helpers were promoted on.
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

  // **A box that matches one already on the belt.** For a tile this is
  // `new tile.constructor(stage, { color, value, displayMode })`, and that polymorphism
  // is the mechanic rather than a convenience: a value clones into values and a variable
  // into variables, so `×3` on an unknown gives `3x` and `x ÷ 2` gives half a crate of
  // the same unknown. Hardcoding a `UnitTile` here would break every input type but a
  // plain unit.
  //
  // **A bare `Crate` has no such constructor.** It is not a `Tile` — no stage argument,
  // no `unitSize` — and its face is not carried in a `value` the way a tile's is. So a
  // crate copy is built the way the row built the original: through
  // `VariableTile.cargoFace`, off the row's own label and display mode, which is the one
  // place that decides how cargo states an unknown.
  //
  // In the base for the same reason `_sections` is: the press clones a section to copy
  // it and the gate clones one to say what a measure of it came to, and neither wants a
  // second answer to "make me one of these".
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
      // and a copy that fell back to the default would come out of the machine stating
      // itself differently from what went in. `undefined` for every other tile class,
      // which is what they already expect.
      displayMode: member.displayMode,
    });
  }

  // Standing on the belt's top edge, from each kind's own origin — a row's
  // origin *is* the deck and so is a crate's, where a tile's is its top-left
  // corner a tile-height above it. Shared by every sequence, which is why it is
  // here and not in each.
  _restY(cargo) {
    if (MachinationsWindow.isRow(cargo) || MachinationsWindow.standsOnDeck(cargo)) return this.conveyorBeltY;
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

  // --------------------------------------------------------------- the fixture

  // Every part of a sub-machine, derived from the deck line rather than written down.
  //
  // **Pure geometry, and it has to stay that way.** `MultiplicationWindow` overrides
  // `_buildMagazine` to stand its gauge on the roof, and that runs from **this**
  // constructor — before the subclass's own constructor body, and long before anything
  // builds the fixture. Anything this read off a field of the subclass it would be
  // reading before that field existed.
  _fixtureBox({ width, height, at = MachinationsWindow.FIXTURE.at }) {
    const { stub } = MachinationsWindow.FIXTURE;

    const centreX = MachinationsWindow.WIDTH * at;
    const left = centreX - width / 2;
    const right = left + width;
    const deck = this.conveyorBeltY;

    // **The ports are cut to the cargo**, exactly the way `MachineDrawing.PORT_HEIGHT`
    // is: a crate travels through this thing, so the opening is a crate tall. Its floor
    // is the deck, because that is the line the cargo stands on — which puts the port on
    // the crate's own centreline without either of them being stated.
    return {
      centreX,
      left,
      right,
      top: deck - height,
      bottom: deck,
      portTop: deck - Crate.HEIGHT,
      portBottom: deck,
      // The two open ends, named the way `MachineDrawing` names them, because they are
      // the same two facts: the only place material can go in, and the only place
      // anything can come out.
      mouthX: left - stub,
      ejectX: right + stub,
    };
  }

  // The clear field a readout stands in: inside the body's walls and clear of the port
  // below it, so nothing in the middle lands on the throat the material is in.
  _readoutBox(spec) {
    const { windowInset, windowFloor } = spec;
    const box = this._fixtureBox(spec);

    const x = box.left + windowInset;
    const y = box.top + windowInset;

    return { x, y, width: box.right - windowInset - x, height: box.portTop - windowFloor - y };
  }

  // The shell: two stubs with a flange apiece, and the body over them.
  //
  // **The lower flange overhang crosses the deck**, because the port's floor *is* the
  // deck. That is what a machine plugged into a run looks like — the same thing a
  // `mounted` MachineTile does out on the board — rather than a fixture resting on top
  // of a belt that is running underneath it.
  //
  // **Paper first and the outline after**, the order `MachineDrawing` builds a body in
  // and for the same reason: the fill is load-bearing. It is what conceals the material
  // once it is inside, and whatever is taking shape in there before the fixture lets go
  // of it.
  _buildFixtureBody(box) {
    const { stub, radius, flangeInset, flangeOverhang, line } = MachinationsWindow.FIXTURE;
    const paper = theme.sheet;
    const ink = theme.line;

    const shell = new Container();

    const stubs = new Graphics()
      .rect(box.mouthX, box.portTop, stub, Crate.HEIGHT)
      .rect(box.right, box.portTop, stub, Crate.HEIGHT)
      .fill(paper);
    stubs
      .rect(box.mouthX, box.portTop, stub, Crate.HEIGHT)
      .rect(box.right, box.portTop, stub, Crate.HEIGHT);

    for (const edge of [box.mouthX + flangeInset, box.ejectX - flangeInset]) {
      stubs
        .moveTo(edge, box.portTop - flangeOverhang)
        .lineTo(edge, box.portBottom + flangeOverhang);
    }

    stubs.stroke({ width: line.detail, color: ink });
    shell.addChild(stubs);

    const width = box.right - box.left;
    const height = box.bottom - box.top;

    const body = new Graphics()
      .roundRect(box.left, box.top, width, height, radius)
      .fill(paper);
    body
      .roundRect(box.left, box.top, width, height, radius)
      .stroke({ width: line.outline, color: ink, join: 'round' });
    shell.addChild(body);

    return shell;
  }

  // Where finished work lives: a layer that cannot draw anything left of the fixture's
  // outlet, so a box wider than the fixture itself is hidden until it is given up rather
  // than sticking out of the back of it.
  //
  // **Nested inside `beltLayer`** rather than beside it, so the bubble's own rounded mask
  // still applies on the way out and a box clears at the bubble's edge exactly the way
  // the material was cut at the mouth on the way in.
  //
  // The clip itself hangs off the **window**, not off `beltLayer` — a mask that is a
  // child of a masked container is a mask being masked, and there is no reason to find
  // out how that resolves. Same place a subclass's `_clipAtMouth` puts its own, and the
  // two spaces are identical because `beltLayer` sits at the window's origin.
  //
  // Requires `beltLayer`, which is each subclass's to build — the base bubble has no
  // masked layer of its own.
  _buildOutLayer(ejectX) {
    const out = new Container();
    this.beltLayer.addChild(out);

    const clip = new Graphics()
      .rect(ejectX, 0, MachinationsWindow.WIDTH - ejectX, MachinationsWindow.HEIGHT)
      .fill(0xffffff);
    this.addChild(clip);
    out.mask = clip;

    return out;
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
