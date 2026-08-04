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

  // How many charges the machine's magazine can be loaded with. The tube only
  // has the body's inner height to stand in, so this is a drawing limit, not a
  // rule about arithmetic.
  static MAX_CHARGES = Magazine.MAX_CHARGES;

  static SHED_DURATION_MS = 180;

  // How far a spent machine fades. It has done its work and cannot run again, so
  // it drops back into the drawing rather than leaving — what it did is still
  // part of the expression and has to stay legible.
  static SPENT_ALPHA = 0.3;
  static SPEND_DURATION_MS = 260;

  // Where the operand block stands: centred over the tile, its base just clear of
  // the machine's top edge, so the boxes read as sitting *in* the hopper's mouth.
  static OPERAND_LIFT = 4;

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
  constructor(stage, { legs = true, operand = false } = {}) {
    super(stage, { unitSize: MachineTile.SIZE, legs });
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

  // Two layers: a content layer for whatever Tile is passing through, then the
  // machine drawn on top of it. The drawing's paper-coloured fills are what
  // conceal a carrier once it has travelled inside the body, which is why the
  // sprite's old back/front split is no longer needed.
  _createVisual({ legs = true } = {}) {
    const layers = new Container();

    this.contentLayer = new Container();
    layers.addChild(this.contentLayer);

    layers.addChild(new MachineDrawing({ size: this.unitSize, legs }));

    return layers;
  }

  addMachineFunction(machineFunction) {
    const charges = machineFunction.number;

    // The magazine's ten slots are a drawing limit — the tube only has the body's
    // inner height to stand in. An operand has no such ceiling: it is a value,
    // and a fold can push it past ten (`+3` under a `×4` is twelve). The boxes go
    // short in that case rather than the machine refusing to exist, so only the
    // magazine path enforces the cap.
    const capped = this._showsOperand ? Infinity : MachineTile.MAX_CHARGES;

    if (!Number.isInteger(charges) || charges < 1 || charges > capped) {
      throw new Error(
        `MachineTile can only draw 1 to ${capped} charges, got ${charges}`,
      );
    }

    this.machineFunction = machineFunction;

    const ratio = this.unitSize / MachineDrawing.NOMINAL;

    // Sit the glyph on the machine's operator plate rather than at the tile's
    // centre — the plate is offset to clear the hatching on the body's left.
    const centre = MachineDrawing.plateCentre();
    machineFunction.x = centre.x * ratio;
    machineFunction.y = centre.y * ratio;
    this.addChild(machineFunction);

    if (this._showsOperand) {
      // Above the hopper, in tile-local pixels rather than NOMINAL units — the
      // block is its own drawing at its own scale, not part of the machine's.
      this.operand = new Operand(charges);
      this.operand.position.set(this.unitSize / 2, -MachineTile.OPERAND_LIFT);
      this.addChild(this.operand);
      return;
    }

    // The machine's number is also how many times it can fire, so the magazine
    // is loaded to it: one slug per charge, standing on the body's flank.
    // Added after the drawing so it reads as fixed to the machine's face.
    const { x, floor, width, pitch } = MachineDrawing.MAGAZINE;
    this.magazine = new Magazine({
      capacity: charges,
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

  // Spent: it has run and will not run again. Alpha rather than a colour wash,
  // so it recedes without joining the correct/incorrect vocabulary — a machine
  // that has done its job is not a verdict on anything.
  spend() {
    return tween(this, { alpha: MachineTile.SPENT_ALPHA }, MachineTile.SPEND_DURATION_MS);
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
    const inset = card.inset(this.unitSize);
    card.position.set(-inset.x, -inset.y);
    this.addChildAt(card, 0);
    this.card = card;
    this.hitArea = new Rectangle(-inset.x, -inset.y, card.cardWidth, card.cardHeight);
  }

  // Once the machine is placed on the sheet it stops being a card and becomes
  // part of the drawing, so the backing fades out and goes away. Safe to call
  // when there's no card. Resolves when the card is gone.
  shedCard() {
    const card = this.card;
    if (!card) return Promise.resolve();

    this.card = null;

    // Back to the machine's own footprint now that there's no card around it.
    this.hitArea = new Rectangle(0, 0, this.unitSize, this.unitSize);

    return tween(card, { alpha: 0 }, MachineTile.SHED_DURATION_MS).then(() => {
      this.removeChild(card);
      card.destroy({ children: true });
    });
  }
}
