import { Container, Graphics } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { UnitTile } from './UnitTile.js';
import { tween } from './animate.js';

// A MachinationsWindow that visualizes a "+" MachineFunction: units queue
// up on the conveyorBelt, fed one at a time by the extruder, then all exit
// together onto the machine's output row.
//
// The row that leaves *is* the value (see "How value is represented" in
// CLAUDE.md), so extruding plain UnitTiles is correct for every input type —
// "+3" means three more units on the belt whatever arrived. A variable input
// leaves as [x, 1, 1, 1], which is exactly x + 3.
export class AdditionWindow extends MachinationsWindow {
  static EXTRUDER_PIPE_WIDTH = 32;
  static EXTRUDER_PIPE_HEIGHT = 12;
  static EXTRUDER_BASE_WIDTH = 40;
  static EXTRUDER_BASE_HEIGHT = 8;
  static EXTRUDER_COLOR = 0xb2bec3;

  static SHIFT_DURATION_MS = 200;
  static FALL_DURATION_MS = 250;
  static EXIT_DURATION_MS = 400;
  static EXIT_STAGGER_MS = 150;
  static CLOSE_WAIT_MS = 300;
  static CLEAR_MARGIN = 20;
  static LEFT_MARGIN = 20;

  constructor(stage, unitTile, machineTile) {
    super(stage, unitTile, machineTile);

    // Units travel through this layer; masked to the bubble's own shape so
    // they're clipped while inside the extruder or past the bubble's edge.
    this.beltLayer = new Container();
    this.addChild(this.beltLayer);

    const beltMask = new Graphics()
      .roundRect(0, 0, MachinationsWindow.WIDTH, MachinationsWindow.HEIGHT, MachinationsWindow.CORNER_RADIUS)
      .fill(0xffffff);
    this.addChild(beltMask);
    this.beltLayer.mask = beltMask;

    // Move the tile the base constructor already placed into the masked layer.
    this.beltLayer.addChild(this.tileOnBelt);

    this._buildExtruder();
  }

  _buildExtruder() {
    const { EXTRUDER_PIPE_WIDTH, EXTRUDER_PIPE_HEIGHT, EXTRUDER_BASE_WIDTH, EXTRUDER_BASE_HEIGHT, EXTRUDER_COLOR } =
      AdditionWindow;
    const centerX = MachinationsWindow.WIDTH / 2;

    // The pipe's top sits flush with the top of the bubble, base hanging
    // below it — both inside the bubble's frame rather than poking above it.
    // Added after beltLayer (see constructor), so a falling unit is hidden
    // behind this fixture until it clears the bottom of the base.
    const pipeY = 0;
    const pipe = new Graphics()
      .rect(centerX - EXTRUDER_PIPE_WIDTH / 2, pipeY, EXTRUDER_PIPE_WIDTH, EXTRUDER_PIPE_HEIGHT)
      .fill(EXTRUDER_COLOR);
    this.addChild(pipe);

    const baseY = pipeY + EXTRUDER_PIPE_HEIGHT;
    const base = new Graphics()
      .rect(centerX - EXTRUDER_BASE_WIDTH / 2, baseY, EXTRUDER_BASE_WIDTH, EXTRUDER_BASE_HEIGHT)
      .fill(EXTRUDER_COLOR);
    this.addChild(base);

    this._extruderTopY = pipeY;
  }

  _beltLayout() {
    return {
      centerX: MachinationsWindow.WIDTH / 2,
    };
  }

  // Bottom-aligned to the belt's top edge, using the tile's own size — not a
  // shared constant — so this stays correct for any Tile subclass/size.
  _restY(tile) {
    return this.conveyorBeltY - tile.unitSize;
  }

  // Overrides MachinationsWindow's dot animation with the full addition sequence.
  async showMachinations() {
    const belt = this._beltLayout();
    const dropX = belt.centerX - UnitTile.SIZE / 2;

    // 1) original instance starts already resting on the left side of the
    // belt — no entrance animation — and stays completely still while every
    // other unit is instantiated below.
    this.tileOnBelt.x = AdditionWindow.LEFT_MARGIN;
    this.tileOnBelt.y = this._restY(this.tileOnBelt);

    const dropped = [];

    for (let i = 0; i < this.machineFunction.number; i++) {
      // 2) a newly created unit — always the carrier colour, matching the
      // "= 1" legend swatch regardless of the input tile's own color — falls
      // straight down from the extruder onto the belt...
      const unit = new UnitTile(this._stage);
      unit.eventMode = 'none';
      unit.x = dropX;
      unit.y = this._extruderTopY;
      this.beltLayer.addChild(unit);
      await tween(unit, { y: this._restY(unit) }, AdditionWindow.FALL_DURATION_MS);

      dropped.push(unit);

      // 3) that unit cost the machine a charge, so a slug leaves the gauge the
      // moment it lands.
      this.spendCharge();

      // 4) ...then everything dropped so far (this one included) animates
      // right by one unit width, clearing the drop point for the next fall.
      await Promise.all(dropped.map((u) => tween(u, { x: u.x + UnitTile.SIZE }, AdditionWindow.SHIFT_DURATION_MS)));
      // 5) loop continues until `dropped.length === machineFunction.number`,
      // by which point the gauge is empty.
    }

    // 6) only once every unit has been generated does the original tile
    // finally move — to the left side of the most recently dropped unit
    // (now the leftmost of the group, right next to the drop point).
    const mostRecent = dropped[dropped.length - 1];
    await tween(this.tileOnBelt, { x: mostRecent.x - this.tileOnBelt.unitSize }, AdditionWindow.SHIFT_DURATION_MS);

    const units = [this.tileOnBelt, ...dropped];

    // 7) slide the whole row right, clear of the bubble's visible area (the
    // belt mask clips them from view once they pass its right edge) —
    // last-in-first-out, so the most recently generated unit leads and the
    // original tile leaves last.
    await this._clearBubble(units);

    // 8) hide the bubble now that the row is safely out of sight behind it.
    this.visible = false;

    // 9) reappear hidden behind the machine tile, then slide out from behind
    // it to the right, into the final output row — same LIFO order.
    await this._emergeFromMachine(units);

    // 10) wait, then the caller closes the window.
    await new Promise((resolve) => setTimeout(resolve, AdditionWindow.CLOSE_WAIT_MS));

    return units;
  }

  _clearBubble(units) {
    const clearX = MachinationsWindow.WIDTH + AdditionWindow.CLEAR_MARGIN;
    const shift = clearX - units[0].x;
    const lastIndex = units.length - 1;

    const exits = units.map((unit, i) => {
      // LIFO: the last unit created (highest index) has zero delay; the
      // original tile (index 0) waits for everyone else to go first.
      const delay = (lastIndex - i) * AdditionWindow.EXIT_STAGGER_MS;
      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: unit.x + shift }, AdditionWindow.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits);
  }

  _emergeFromMachine(units) {
    const stage = this._stage;
    const machineTile = this.machineTile;
    // Bottom-aligned with the machine tile — a grid line, unlike centering
    // within its height, which lands on a half-cell offset at these sizes.
    const y = machineTile.y + machineTile.unitSize - UnitTile.SIZE;
    const startX = machineTile.x + machineTile.unitSize;
    const lastIndex = units.length - 1;

    const exits = units.map((unit, i) => {
      // Reparent directly behind the machine tile (lower z-index) so it's
      // fully hidden — already invisible off past the bubble mask, and now
      // tucked out of sight behind opaque machine art — until it slides out
      // past the machine's right edge.
      stage.addChildAt(unit, stage.getChildIndex(machineTile));
      unit.position.set(machineTile.x, y);

      const targetX = startX + i * UnitTile.SIZE;
      // Same LIFO order as _clearBubble.
      const delay = (lastIndex - i) * AdditionWindow.EXIT_STAGGER_MS;

      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: targetX, y }, AdditionWindow.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits);
  }
}
