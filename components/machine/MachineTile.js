import { Container, Rectangle } from 'pixi.js';
import { Tile } from '../Tile.js';
import { HopperLoad } from './HopperLoad.js';
import { MachineDrawing } from './MachineDrawing.js';
import { Magazine } from './Magazine.js';
import { Operand } from './Operand.js';
import { tween } from '../../utils/animate.js';

export class MachineTile extends Tile {
  // Line art needs room — a hopper, legs and body hatching are illegible at 64.
  // 96 is the floor that still reads, and it is what sets the conveyor's cell
  // pitch: a cell is exactly one machine wide, so the shorter the machine the
  // more operations fit on a run. Not a power of two, which Tile no longer asks
  // for. Read off the drawing so the mouth, which is derived from the same
  // number, cannot drift from it.
  static SIZE = MachineDrawing.RUN_SIZE;

  // A **mounted** machine is not square. Its width is still SIZE, because that is
  // the cell pitch and a cell has to be exactly one machine wide — but its body
  // carries on down to the belt's underside, so it stands taller than it is wide.
  // Read off the drawing for the same reason SIZE is.
  static MOUNTED_HEIGHT = MachineDrawing.RUN_HEIGHT;

  // How many charges the machine's magazine can be loaded with. The tube only
  // has the body's inner height to stand in, so this is a drawing limit, not a
  // rule about arithmetic.
  static MAX_CHARGES = Magazine.MAX_CHARGES;

  static SHED_DURATION_MS = 180;

  static SPEND_DURATION_MS = 260;

  // Where an `Operand` block stands: centred over the tile, its base just clear of
  // the machine's top edge. A `HopperLoad` does not use this — it stands *on* the
  // hopper's lip, at `hopperOffset()`, which is a place on the drawing rather than
  // a clearance above it.
  static OPERAND_LIFT = 4;

  // **Which operators load their operand into the hopper.** `+` and `−` hold a
  // count of carriers and nothing else — `+3` is three boxes, whatever arrives —
  // so the honest drawing of what they are holding is the boxes themselves,
  // standing in the throat. See `HopperLoad`.
  //
  // `×` and `÷` are deliberately not in here. What a `×3` holds is not three
  // boxes waiting to be added to the row; it is a factor, and stacking three
  // units in its hopper would say the wrong thing about what it does with them.
  // They keep what they had: an `Operand` block on the conveyor board, a
  // `Magazine` on the harness that still asks for one.
  static HOPPER_LOADED = new Set(['+', '−']);

  // **Whether the operand's boxes are drawn.** Off: the operator plate already
  // carries the number in type, so the boxes above the hopper say it a second
  // time and the machine reads as two statements rather than one.
  //
  // The block is still *built* and still holds the value — it is hidden, not
  // skipped — so `setNumber`, `spend` and the fold all keep working on it. What a
  // fold looks like with this off is an open question: the boxes it carries from
  // one machine to the next are the whole point of that animation, and they are
  // now invisible. Recorded in docs/presentation-log.md.
  static SHOW_OPERAND = false;

  // `legs: false` for a machine that will stand in a conveyor cell — see
  // MachineDrawing. It travels through Tile's option bag because _createVisual
  // runs before this constructor's own body does.
  //
  // `operand: true` draws the machine's number as a block of outline boxes above
  // the hopper instead of loading a Magazine with it. The two are alternatives,
  // not layers: a magazine says "this many firings left", an operand says "this
  // is the value I am holding", and only the second can be reached into by the
  // machine downstream. The conveyor board wants the operand; main.js and
  // animation-test.js still want the magazine.
  //
  // **Neither is what a `+` or a `−` gets.** Those load their operand into the
  // hopper as the carriers themselves — see `HOPPER_LOADED` and `HopperLoad` — and
  // that is decided by the operator rather than by this flag, so it holds on every
  // page whichever of the two a caller asked for. The flag still decides what a
  // `×` or a `÷` shows.
  //
  // `mounted: true` carries the body down to the belt's underside — see
  // MachineDrawing. It travels through the option bag alongside `legs` for the
  // same reason, and it is what makes `tileHeight` differ from `unitSize`.
  constructor(stage, { legs = true, operand = false, mounted = false } = {}) {
    super(stage, { unitSize: MachineTile.SIZE, legs, mounted });
    this.machineFunction = null;
    this.magazine = null;
    this.operand = null;
    this.card = null;

    this._showsOperand = operand;

    // Set for real in addMachineFunction, which is the first point an operator is
    // known. `setNumber` reads it, and a machine with no function set has no plate
    // to hand a number back to.
    this._hopperLoaded = false;

    // **Whether this machine draws what it is holding, or only names it.** On by
    // default, so every page that never asks draws exactly what it always did.
    // See `setLoadVisible`.
    this._loadVisible = true;
  }

  // **Whether this machine states what it holds in material**, standing in its
  // own throat, rather than as a count on a gauge. True for a `+` or a `−` — see
  // `HOPPER_LOADED`, which is the rule.
  //
  // Public because it is a question about the machine that other drawings have to
  // be able to ask: `MachinationsWindow` uses it to decide not to repeat a value
  // the machine is already stating. Asking the machine is deliberate — the
  // alternative is re-deriving `HOPPER_LOADED` at every site that cares, and then
  // there is more than one answer to what a machine is doing with its operand.
  get hopperLoaded() {
    return this._hopperLoaded;
  }

  // Where a carrier travels through this machine, measured down from the tile's
  // own top-left. The drawing authors its port line at the midpoint of the
  // NOMINAL box, so this is half the tile — but reading it off the drawing keeps
  // the two from drifting apart if that ever changes.
  static portOffset(size = MachineTile.SIZE) {
    return (MachineDrawing.portLine() * size) / MachineDrawing.NOMINAL;
  }

  // Where the two mouths are, measured from the tile's own left edge. Same shape
  // as portOffset, and for the same reason: the run feeds a row in at one and
  // pushes the result out of the other, so these cannot be allowed to drift from
  // the pipes the drawing actually draws.
  static inletOffset(size = MachineTile.SIZE) {
    return (MachineDrawing.inletMouth() * size) / MachineDrawing.NOMINAL;
  }

  static outletOffset(size = MachineTile.SIZE) {
    return (MachineDrawing.outletMouth() * size) / MachineDrawing.NOMINAL;
  }

  // ...and the hopper's, measured down from the tile's top edge. A fold sends the
  // operand back down this way and brings it back up the same way, and a
  // `HopperLoad` rests on it.
  static hopperOffset(size = MachineTile.SIZE) {
    return (MachineDrawing.hopperMouth() * size) / MachineDrawing.NOMINAL;
  }

  // How wide a box in the hopper is, at the size this machine is drawn. Same
  // shape as the four above, and for the same reason: the load has to be the
  // throat's own clear width, so the number is read off the drawing rather than
  // chosen to look right at one size.
  static hopperLoadBox(size = MachineTile.SIZE) {
    return (MachineDrawing.hopperLoadWidth() * size) / MachineDrawing.NOMINAL;
  }

  // Two layers: a content layer for whatever Tile is passing through, then the
  // machine drawn on top of it. The drawing's paper-coloured fills are what
  // conceal a carrier once it has travelled inside the body, which is why the
  // sprite's old back/front split is no longer needed.
  // `tileHeight` is set here rather than in the constructor because this runs
  // from Tile's constructor, before any field of this class has been assigned —
  // the same reason `legs` and `mounted` have to arrive through the option bag.
  // Everything that needs the tile's box (hitAreas, the tray card's inset) reads
  // this rather than assuming `unitSize` on both axes.
  _createVisual({ legs = true, mounted = false } = {}) {
    const layers = new Container();

    this.contentLayer = new Container();
    layers.addChild(this.contentLayer);

    layers.addChild(new MachineDrawing({ size: this.unitSize, legs, mounted }));

    this.tileHeight = mounted ? MachineTile.MOUNTED_HEIGHT : this.unitSize;

    return layers;
  }

  addMachineFunction(machineFunction) {
    const held = machineFunction.number;

    // **A held value is not always a count**, and neither drawing of one can show a
    // fraction. A `÷½` machine holds half of one box: that is not half a firing, so a
    // `Magazine`'s slots cannot state it, and it is not half an outline box, so an
    // `Operand`'s block cannot either. A non-integer number is therefore allowed and gets
    // **neither** — the plate carries it alone until there is a drawing for a fraction of
    // a held value. See `DivisionWindow` and `test/division-machine.html`.
    const countable = Number.isInteger(held);

    // Which of the three drawings of a held value this machine gets. Decided once,
    // here, because the plate and the drawing have to agree about who is stating
    // the number — see `MachineFunction`'s `showNumber`.
    const hopperLoaded = MachineTile.HOPPER_LOADED.has(machineFunction.operator);

    if (countable) {
      // The magazine's ten slots are a drawing limit — the tube only has the body's
      // inner height to stand in. An operand and a hopper load have no such
      // ceiling: they are a value, and a fold can push one past ten (`+3` under a
      // `×4` is twelve). The boxes go short in that case rather than the machine
      // refusing to exist, so only the magazine path enforces the cap.
      const capped = hopperLoaded || this._showsOperand ? Infinity : MachineTile.MAX_CHARGES;

      // **Only a hopper-loaded machine may hold a negative.** `+−3` is a real
      // machine on this board — a plus over three negative boxes — because a
      // negative is a kind of carrier and a hopper can be loaded with them. A
      // magazine cannot be charged minus three times and a `×−3` is not a drawing
      // anything has, so those still take the magnitude at face value and throw.
      const magnitude = hopperLoaded ? Math.abs(held) : held;

      if (magnitude < 1 || magnitude > capped) {
        throw new Error(`MachineTile can only draw 1 to ${capped} charges, got ${held}`);
      }
    } else if (!(held > 0)) {
      throw new Error(`A machine's held value must be positive, got ${held}`);
    }

    // Which drawing this machine gets is settled here; **who carries the number**
    // is settled by `_syncHolding`, once the plate and the boxes both exist.
    this._hopperLoaded = hopperLoaded;

    this.machineFunction = machineFunction;

    const ratio = this.unitSize / MachineDrawing.NOMINAL;

    // Sit the glyph on the machine's operator plate rather than at the tile's
    // centre — the plate is offset to clear the hatching on the body's left.
    const centre = MachineDrawing.plateCentre();
    machineFunction.x = centre.x * ratio;
    machineFunction.y = centre.y * ratio;
    this.addChild(machineFunction);

    // Standing **on** the hopper's lip rather than clear of the tile's top edge:
    // it is material loaded into the mouth, so it rests where the mouth is. Both
    // numbers come off the drawing, so the stack follows the hopper if the machine
    // is ever redrawn or resized.
    //
    // Visible unconditionally — `SHOW_OPERAND` does not apply. That switch exists
    // because the plate was already saying the number; here the plate has given
    // the number up (when the boxes can state it), so hiding these would leave the
    // machine saying nothing at all about what it holds.
    //
    // **Built even when it draws nothing** — a `+½` or a `+12` gets an empty block
    // rather than none. It is what `_fold` reaches for, and a fold's target is
    // always a `+` or a `−`, so `holder.operand` being null is a crash rather than
    // a missing drawing. This is above the `countable` gate for that reason.
    if (hopperLoaded) {
      this.operand = new HopperLoad(held, { box: MachineTile.hopperLoadBox(this.unitSize) });
      this.operand.position.set(this.unitSize / 2, MachineTile.hopperOffset(this.unitSize));
      this.addChild(this.operand);

      // Both drawings exist now, so the one question can be asked.
      this._syncHolding();
      return;
    }

    // Nothing countable to draw: no tube, no block, just the plate.
    if (!countable) return;

    if (this._showsOperand) {
      // Above the hopper, in tile-local pixels rather than NOMINAL units — the
      // block is its own drawing at its own scale, not part of the machine's.
      this.operand = new Operand(held);
      this.operand.position.set(this.unitSize / 2, -MachineTile.OPERAND_LIFT);
      this.operand.visible = MachineTile.SHOW_OPERAND;
      this.addChild(this.operand);
      return;
    }

    // The machine's number is also how many times it can fire, so the magazine
    // is loaded to it: one slug per charge, standing on the body's flank.
    // Added after the drawing so it reads as fixed to the machine's face.
    const { x, floor, width, pitch } = MachineDrawing.MAGAZINE;
    this.magazine = new Magazine({
      capacity: held,
      pitch,
      width,
      strokeWidth: MachineDrawing.DETAIL_WIDTH,
    });
    this.magazine.scale.set(ratio);
    this.magazine.position.set(x * ratio, (floor - this.magazine.tubeHeight) * ratio);
    this.addChild(this.magazine);
  }

  // The machine downstream reached back and multiplied what this one is holding.
  // Plate and boxes are two views of one number, so they move together — letting
  // them drift is how a board ends up saying `+3` while adding six.
  setNumber(number) {
    this.machineFunction?.setNumber(number);
    this.operand?.setCount(number);

    // **The plate takes the number back the moment the boxes stop being able to
    // state it**, which is exactly when a fold makes this interesting: a `+3` under
    // a `×4` is twelve, too many to stand in a throat, so the boxes go and the
    // plate reads `+12`; a `+1` under a `÷2` is `+½`, which is not a box at all, so
    // the plate reads `+½`.
    this._syncHolding();
  }

  // **Whether this machine draws what it is holding, or only names it.**
  //
  // The rule is unchanged — *either the boxes state the count or the plate does,
  // never both and never neither* — and this is simply a second reason the boxes
  // may decline, alongside `HopperLoad.statesInBoxes`. Turning them off hands the
  // number straight back to the plate, so "saying nothing" is not a state this can
  // reach.
  //
  // **A machine on a card and a machine in the run are answering different
  // questions.** On the table it is a part being *chosen*: `+3` names it, and three
  // boxes standing in its throat are a quantity nothing is being done to yet.
  // Standing in a cell it is an operator holding an operand the row is about to
  // meet, and the material is the whole argument for drawing it in boxes at all.
  //
  // It also closes the tray's own rough edge: a box is a full `UnitTile` and a card
  // leaves 36px above the machine, so a `+2` stood 28px off the top of its card and
  // a `+3` stood 60px off. A card that names its machine has nothing to overhang.
  //
  // Defaults to **on**, so `game.html` and the harnesses draw what they always did;
  // `SchematicScene` turns it off for the tray and back on at placement.
  setLoadVisible(visible) {
    this._loadVisible = visible;
    this._syncHolding();
  }

  // **Who is carrying the number, asked in one place.** Two things can stop the
  // boxes from stating it — a value they cannot draw, and this machine not drawing
  // them at all — and the plate has to take it back for either. Called from
  // `addMachineFunction`, `setNumber` and `setLoadVisible`, so no caller has to
  // remember the other half and the two can never disagree.
  //
  // A no-op for anything that is not hopper-loaded: a `×` or a `÷` keeps its
  // `Operand` block and its plate has never given the number up.
  _syncHolding() {
    if (!this._hopperLoaded) return;

    const held = this.machineFunction?.number;
    const inBoxes = this._loadVisible && HopperLoad.statesInBoxes(held);

    if (this.operand) this.operand.visible = inBoxes;
    this.machineFunction?.setShowsNumber(!inBoxes);
  }

  // Spent: it has run and will not run again.
  //
  // **The machine stays fully opaque; what it was carrying is what goes.** The
  // plate goes blank and the operand block empties, so a spent machine reads as
  // one whose contents have been handed over — which is exactly what happened.
  // Fading the whole tile said something else: a dimmed machine reads as absent
  // or disabled, when the machine is still very much standing in the run and its
  // work is still part of the expression.
  //
  // The two are hidden rather than destroyed. `machineFunction` is where the
  // operator and number live, and the ledger reads them back off a spent station
  // when it rewrites its rows.
  spend() {
    const carried = [this.machineFunction, this.operand].filter(Boolean);

    return Promise.all(
      carried.map((part) => tween(part, { alpha: 0 }, MachineTile.SPEND_DURATION_MS)),
    ).then(() => {
      for (const part of carried) part.visible = false;
    });
  }

  // **The hopper goes down the throat once the cargo is inside.** The moment is
  // the same on both paths that have one — the run's, after the row has been fed
  // in; the harness's, after the carrier has travelled to the machine's centre —
  // because it is the same moment: the machine is holding both operands and
  // nothing else is moving.
  //
  // Only a hopper load drains. A `Magazine` is a gauge of firings and empties as
  // the window spends it; an `Operand` is emptied by `SchematicScene` at the step
  // the new row is built out of it, which is a truer moment for that drawing than
  // this one. Safe on a machine holding neither, so no caller has to ask which.
  drainLoad() {
    return this.operand instanceof HopperLoad ? this.operand.drain() : Promise.resolve();
  }

  // A run spends everything the machine was loaded with, so once applyMachine has
  // finished the machine stands empty — see applyMachine.js.
  //
  // **Whichever of the three drawings it was carrying.** It was `emptyMagazine`
  // while a tube was the only thing a run could spend; a hopper-loaded `+` has no
  // tube and would otherwise finish a run still showing three boxes it has already
  // given away. The `Operand` path is left alone deliberately: on the board
  // `SchematicScene` empties that itself, at the exact step the new row is built
  // out of it, which is a truer moment than "the wrapper has returned".
  emptyLoad() {
    if (this.magazine) this.magazine.setCharges(0);
    if (this.operand instanceof HopperLoad) this.operand.setCount(0);
  }

  // Hangs the tray card behind the machine, centred, as a child rather than a
  // sibling — so the whole card is what the player grabs and drags.
  //
  // Added at index 0 so it sits under the contentLayer and the drawing: a
  // carrier passing through the machine must not slide over the card.
  //
  // The explicit hitArea is required, not a nicety. Pixi's default eventMode is
  // 'passive', which skips hit testing on non-interactive children, so the
  // card's graphics alone would leave the machine as the only grabbable part —
  // the card would look draggable everywhere and only work in the middle.
  attachCard(card) {
    const inset = card.inset(this.unitSize, this.tileHeight);
    card.position.set(-inset.x, -inset.y);
    this.addChildAt(card, 0);
    this.card = card;
    this.hitArea = new Rectangle(-inset.x, -inset.y, card.cardWidth, card.cardHeight);

    // A flippable card carries the control and this owns the consequence, so the two are
    // wired here rather than at every call site that builds a tray.
    if (card.flippable) card.on('fliptapped', () => this.flip());
  }

  // **Turns the machine over into its inverse** — `×3` becomes `÷3`, keeping the number. See
  // `MachineFunction.INVERSE` for why the number is untouched.
  //
  // Only meaningful while the machine is still on a card: one standing in the run is
  // committed, and nothing offers this there. Emits `machineflipped` so a scene can react —
  // re-record a ledger row, say — without having to poll the plate.
  flip() {
    if (!this.machineFunction?.flip()) return false;

    this.emit('machineflipped', this);
    return true;
  }

  // Once the machine is placed on the sheet it stops being a card and becomes
  // part of the drawing, so the backing fades out and goes away. Safe to call
  // when there's no card. Resolves when the card is gone.
  shedCard() {
    const card = this.card;
    if (!card) return Promise.resolve();

    this.card = null;

    // Back to the machine's own footprint now that there's no card around it.
    this.hitArea = new Rectangle(0, 0, this.unitSize, this.tileHeight);

    return tween(card, { alpha: 0 }, MachineTile.SHED_DURATION_MS).then(() => {
      this.removeChild(card);
      card.destroy({ children: true });
    });
  }
}
