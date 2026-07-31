import { Container } from 'pixi.js';
import { Tile } from './Tile.js';
import { MachineDrawing } from './MachineDrawing.js';

export class FactoryTile extends Tile {
  // Line art needs room — a hopper, legs and body hatching are illegible at 64.
  // Still a power of two, so Tile's constructor check is satisfied.
  static SIZE = 128;

  constructor(stage) {
    super(stage, { unitSize: FactoryTile.SIZE });
    this.factoryFunction = null;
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
    this.factoryFunction = factoryFunction;

    // Sit the glyph on the machine's operator plate rather than at the tile's
    // centre — the plate is offset to clear the hatching on the body's left.
    const centre = MachineDrawing.plateCentre();
    const ratio = this.unitSize / MachineDrawing.NOMINAL;
    factoryFunction.x = centre.x * ratio;
    factoryFunction.y = centre.y * ratio;

    this.addChild(factoryFunction);
  }
}
