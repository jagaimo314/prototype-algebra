import { Container } from 'pixi.js';
import { Tile } from './Tile.js';
import { MachineDrawing } from './MachineDrawing.js';
import { Magazine } from './Magazine.js';

export class FactoryTile extends Tile {
  // Line art needs room — a hopper, legs and body hatching are illegible at 64.
  // Still a power of two, so Tile's constructor check is satisfied.
  static SIZE = 128;

  // How many charges the machine's magazine can be loaded with. The tube only
  // has the body's inner height to stand in, so this is a drawing limit, not a
  // rule about arithmetic.
  static MAX_CHARGES = Magazine.MAX_CHARGES;

  constructor(stage) {
    super(stage, { unitSize: FactoryTile.SIZE });
    this.factoryFunction = null;
    this.magazine = null;
  }

  // Two layers: a content layer for whatever Tile is passing through, then the
  // machine drawn on top of it. The drawing's paper-coloured fills are what
  // conceal a carrier once it has travelled inside the body, which is why the
  // sprite's old back/front split is no longer needed.
  _createVisual() {
    const layers = new Container();

    this.contentLayer = new Container();
    layers.addChild(this.contentLayer);

    layers.addChild(new MachineDrawing({ size: this.unitSize }));

    return layers;
  }

  addFactoryFunction(factoryFunction) {
    const charges = factoryFunction.number;

    if (!Number.isInteger(charges) || charges < 1 || charges > FactoryTile.MAX_CHARGES) {
      throw new Error(
        `FactoryTile can only draw 1 to ${FactoryTile.MAX_CHARGES} charges, got ${charges}`,
      );
    }

    this.factoryFunction = factoryFunction;

    const ratio = this.unitSize / MachineDrawing.NOMINAL;

    // Sit the glyph on the machine's operator plate rather than at the tile's
    // centre — the plate is offset to clear the hatching on the body's left.
    const centre = MachineDrawing.plateCentre();
    factoryFunction.x = centre.x * ratio;
    factoryFunction.y = centre.y * ratio;
    this.addChild(factoryFunction);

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

  // A run spends everything the machine was loaded with, so once applyFactory
  // has finished the tube stands empty — see applyFactory.js.
  emptyMagazine() {
    if (this.magazine) this.magazine.setCharges(0);
  }
}
