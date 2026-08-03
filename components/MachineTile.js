import { Container, Rectangle } from 'pixi.js';
import { Tile } from './Tile.js';
import { MachineDrawing } from './MachineDrawing.js';
import { Magazine } from './Magazine.js';
import { tween } from '../utils/animate.js';

export class MachineTile extends Tile {
  // Line art needs room — a hopper, legs and body hatching are illegible at 64.
  // Still a power of two, so Tile's constructor check is satisfied.
  static SIZE = 128;

  // How many charges the machine's magazine can be loaded with. The tube only
  // has the body's inner height to stand in, so this is a drawing limit, not a
  // rule about arithmetic.
  static MAX_CHARGES = Magazine.MAX_CHARGES;

  static SHED_DURATION_MS = 180;

  // `legs: false` for a machine that will stand in a conveyor cell — see
  // MachineDrawing. It travels through Tile's option bag because _createVisual
  // runs before this constructor's own body does.
  constructor(stage, { legs = true } = {}) {
    super(stage, { unitSize: MachineTile.SIZE, legs });
    this.machineFunction = null;
    this.magazine = null;
    this.card = null;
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

    if (!Number.isInteger(charges) || charges < 1 || charges > MachineTile.MAX_CHARGES) {
      throw new Error(
        `MachineTile can only draw 1 to ${MachineTile.MAX_CHARGES} charges, got ${charges}`,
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
