import { Container, Rectangle } from 'pixi.js';
import { Tile } from './Tile.js';
import { MachineDrawing } from './MachineDrawing.js';
import { Magazine } from './Magazine.js';
import { Operand } from './Operand.js';
import { tween } from '../utils/animate.js';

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

  // Where the operand block stands: centred over the tile, its base just clear of
  // the machine's top edge, so the boxes read as sitting *in* the hopper's mouth.
  static OPERAND_LIFT = 4;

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
  // operand back down this way and brings it back up the same way.
  static hopperOffset(size = MachineTile.SIZE) {
    return (MachineDrawing.hopperMouth() * size) / MachineDrawing.NOMINAL;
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

    if (countable) {
      // The magazine's ten slots are a drawing limit — the tube only has the body's
      // inner height to stand in. An operand has no such ceiling: it is a value,
      // and a fold can push it past ten (`+3` under a `×4` is twelve). The boxes go
      // short in that case rather than the machine refusing to exist, so only the
      // magazine path enforces the cap.
      const capped = this._showsOperand ? Infinity : MachineTile.MAX_CHARGES;

      if (held < 1 || held > capped) {
        throw new Error(`MachineTile can only draw 1 to ${capped} charges, got ${held}`);
      }
    } else if (!(held > 0)) {
      throw new Error(`A machine's held value must be positive, got ${held}`);
    }

    this.machineFunction = machineFunction;

    const ratio = this.unitSize / MachineDrawing.NOMINAL;

    // Sit the glyph on the machine's operator plate rather than at the tile's
    // centre — the plate is offset to clear the hatching on the body's left.
    const centre = MachineDrawing.plateCentre();
    machineFunction.x = centre.x * ratio;
    machineFunction.y = centre.y * ratio;
    this.addChild(machineFunction);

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

  // A run spends everything the machine was loaded with, so once applyMachine
  // has finished the tube stands empty — see applyMachine.js.
  emptyMagazine() {
    if (this.magazine) this.magazine.setCharges(0);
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
