import { Container, Graphics } from 'pixi.js';

export class Tile extends Container {
  constructor(stage, options = {}) {
    const { unitSize = 32, color = 0xe67e22 } = options;

    super();

    // `unitSize` is free-form. It was once required to be a power of two so
    // tiles stayed commensurate with the grid they snapped to; nothing snaps to
    // that grid any more — it is purely visual — so the constraint only ever
    // cost the board sizes it wanted. A machine standing in a conveyor cell is
    // 96px for exactly that reason.
    this.unitSize = unitSize;
    this.color = color;
    this._stage = stage;
    this._dragOffset = { x: 0, y: 0 };

    this.eventMode = 'static';
    this.cursor = 'grab';

    // The whole option bag reaches _createVisual, not just the colour. A
    // subclass's visual can need more than that — MachineTile's `legs` — and it
    // has no other way in: _createVisual runs from this constructor, before any
    // subclass field has been assigned.
    this._visual = this._createVisual({ ...options, color });
    this.addChild(this._visual);

    this._onDragMove = this._onDragMove.bind(this);
    this.on('pointerdown', this._onDragStart, this);
    this.on('pointerup', this._onDragEnd, this);
    this.on('pointerupoutside', this._onDragEnd, this);
  }

  // The stage this tile listens to while it is being dragged. Exposed because
  // anything that makes *more* tiles on a tile's behalf — see
  // utils/convertVariable.js — needs the same one, and reaching into `_stage`
  // from outside would be worse than saying so.
  get stage() {
    return this._stage;
  }

  // Subclasses override this to swap in their own UI (e.g. a sprite) while
  // keeping the drag/drop/snap behavior defined here.
  _createVisual({ color }) {
    const visual = new Graphics();
    this._paintVisual(visual, color);
    return visual;
  }

  _paintVisual(graphics, color) {
    graphics.rect(0, 0, this.unitSize, this.unitSize).fill(color).stroke({ width: 2, color: 0x2c3e50 });
  }

  // Redraws the visual in a new fill color, e.g. to gray out a tile.
  // Pixi's `tint` multiplies with the existing fill instead of replacing it,
  // so it can't produce a true neutral gray from an arbitrary base color.
  setColor(color) {
    this.color = color;
    this._visual.clear();
    this._paintVisual(this._visual, color);
  }

  // Tracks the pointer via the stage (not this tile's own hit area) so the
  // drag keeps following the cursor even if it outruns the tile between events.
  _onDragStart(event) {
    const local = this.parent.toLocal(event.global);
    this._dragOffset.x = local.x - this.x;
    this._dragOffset.y = local.y - this.y;
    this.alpha = 0.7;
    this.cursor = 'grabbing';
    this._stage.on('pointermove', this._onDragMove);
  }

  _onDragMove(event) {
    const local = this.parent.toLocal(event.global);
    this.x = local.x - this._dragOffset.x;
    this.y = local.y - this._dragOffset.y;
  }

  _onDragEnd() {
    this._stage.off('pointermove', this._onDragMove);
    this.alpha = 1;
    this.cursor = 'grab';
    this.emit('tiledragend', this);
  }
}
