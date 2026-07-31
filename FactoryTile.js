import { Container, Sprite } from 'pixi.js';
import { Tile } from './Tile.js';

export const FACTORY_TILE_BACK_TEXTURE = '/assets/factory_64_64_back.png';
export const FACTORY_TILE_FRONT_TEXTURE = '/assets/factory_64_64_front.png';

export class FactoryTile extends Tile {
  constructor(stage) {
    super(stage, { unitSize: 64 });
    this.factoryFunction = null;
  }

  // Three layers, back-to-front: the door's far side, a content layer for
  // whatever Tile is passing through, then the door's near side — so a tile
  // in contentLayer reads as behind the front of the door but in front of
  // the back of it. The textures must already be loaded (see Assets.load in
  // main.js) since this runs synchronously from the Tile constructor.
  _createVisual() {
    const layers = new Container();

    const back = Sprite.from(FACTORY_TILE_BACK_TEXTURE);
    back.width = this.unitSize;
    back.height = this.unitSize;
    layers.addChild(back);

    this.contentLayer = new Container();
    layers.addChild(this.contentLayer);

    const front = Sprite.from(FACTORY_TILE_FRONT_TEXTURE);
    front.width = this.unitSize;
    front.height = this.unitSize;
    layers.addChild(front);

    return layers;
  }

  addFactoryFunction(factoryFunction) {
    this.factoryFunction = factoryFunction;
    factoryFunction.x = this.unitSize / 2;
    factoryFunction.y = this.unitSize / 2 - 6;
    this.addChild(factoryFunction);
  }
}
