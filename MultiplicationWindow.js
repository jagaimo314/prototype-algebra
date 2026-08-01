import { Container, Graphics, Ticker } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { UnitTile } from './UnitTile.js';
import { tween } from './animate.js';

// A MachinationsWindow that visualizes a "×" MachineFunction: a claw grabs
// the input tile, grays it out as a stamping template, then repeatedly lowers
// it onto the belt to stamp out fresh copies until `number` have been made.
export class MultiplicationWindow extends MachinationsWindow {
  static ARM_WIDTH = 5;
  static ARM_COLOR = 0xb2bec3;

  static CLAW_WIDTH = 28;
  static CLAW_HEIGHT = 9;
  static CLAW_COLOR = 0x636e72;

  static LEFT_MARGIN = 10;
  static LIFT_HEIGHT = 40;
  static GRAY_TINT = 0x888888;

  static DESCEND_DURATION_MS = 200;
  static LIFT_DURATION_MS = 200;
  static TRAVEL_DURATION_MS = 250;
  static LOWER_DURATION_MS = 200;
  static SHIFT_DURATION_MS = 200;
  static EXIT_DURATION_MS = 400;
  static EXIT_STAGGER_MS = 150;
  static CLOSE_WAIT_MS = 300;
  static CLEAR_MARGIN = 20;

  constructor(stage, unitTile, machineTile) {
    super(stage, unitTile, machineTile);

    // Units travel through this layer; masked to the bubble's own shape so
    // they're clipped past the bubble's edge.
    this.beltLayer = new Container();
    this.addChild(this.beltLayer);

    const beltMask = new Graphics()
      .roundRect(0, 0, MachinationsWindow.WIDTH, MachinationsWindow.HEIGHT, MachinationsWindow.CORNER_RADIUS)
      .fill(0xffffff);
    this.addChild(beltMask);
    this.beltLayer.mask = beltMask;

    // Move the tile the base constructor already placed into the masked layer.
    this.beltLayer.addChild(this.tileOnBelt);

    // The rod is redrawn every frame (see _redrawArm) to stay connected
    // between its fixed mount at the top of the bubble and the moving head.
    this.armRod = new Graphics();
    this.beltLayer.addChild(this.armRod);

    const { CLAW_WIDTH, CLAW_HEIGHT, CLAW_COLOR } = MultiplicationWindow;
    this.clawHead = new Graphics().rect(-CLAW_WIDTH / 2, 0, CLAW_WIDTH, CLAW_HEIGHT).fill(CLAW_COLOR);
    this.beltLayer.addChild(this.clawHead);

    this._onTick = () => this._redrawArm();
    Ticker.shared.add(this._onTick);
  }

  _redrawArm() {
    const { ARM_WIDTH, ARM_COLOR } = MultiplicationWindow;
    this.armRod.clear().rect(this.clawHead.x - ARM_WIDTH / 2, 0, ARM_WIDTH, this.clawHead.y).fill(ARM_COLOR);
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

  // Overrides MachinationsWindow's dot animation with the full multiplication
  // (stamping) sequence.
  async showMachinations() {
    const { LEFT_MARGIN, LIFT_HEIGHT, GRAY_TINT } = MultiplicationWindow;
    const belt = this._beltLayout();
    const tile = this.tileOnBelt;

    // 1) Start with the tile on the left side of the belt.
    tile.x = LEFT_MARGIN;
    tile.y = this._restY(tile);

    const centerX = belt.centerX;
    const downY = tile.y;
    const upY = downY - LIFT_HEIGHT;

    this.clawHead.x = tile.x + tile.unitSize / 2;
    this.clawHead.y = upY;
    this._redrawArm();

    // Stamped copies use these, since the tile's own color is about to
    // become gray (originalValue is only meaningful for a ValueTile input;
    // undefined — and harmless — for a plain UnitTile).
    const originalColor = tile.color;
    const originalValue = tile.value;

    // 2) The claw descends and grabs the tile; it turns gray to mark it as
    // the stamping template rather than an output.
    await tween(this.clawHead, { y: downY }, MultiplicationWindow.DESCEND_DURATION_MS);
    tile.setColor(GRAY_TINT);

    // 3) Lift, then pull the gray tile to the center of the machine.
    await tween(this.clawHead, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS);
    await Promise.all([
      tween(this.clawHead, { x: centerX }, MultiplicationWindow.TRAVEL_DURATION_MS),
      tween(tile, { x: centerX - tile.unitSize / 2 }, MultiplicationWindow.TRAVEL_DURATION_MS),
    ]);

    const stampX = centerX - UnitTile.SIZE / 2;
    const created = [];

    for (let i = 0; i < this.machineFunction.number; i++) {
      // 4) Lower the gray tile back down onto the belt.
      await Promise.all([
        tween(this.clawHead, { y: downY }, MultiplicationWindow.LOWER_DURATION_MS),
        tween(tile, { y: downY }, MultiplicationWindow.LOWER_DURATION_MS),
      ]);

      // 5) Stamp out a fresh instance in its place, matching the input tile's
      // own class. This polymorphism is the mechanic, not a convenience: a
      // value stamps copies of its value, a variable stamps variables, and the
      // resulting row *is* the product — three copies of `x` is 3x. Hardcoding
      // a UnitTile here would break every input type except a plain unit.
      const stamped = new tile.constructor(this._stage, { color: originalColor, value: originalValue });
      stamped.eventMode = 'none';
      stamped.x = stampX;
      stamped.y = this._restY(stamped);
      this.beltLayer.addChild(stamped);
      created.push(stamped);

      // 6) Each stamp costs the machine a charge, so a slug leaves the gauge
      // as the copy appears.
      this.spendCharge();

      // 7) Lift the gray tile back up while the new copy slides right to
      // clear the stamping spot for the next one.
      await Promise.all([
        tween(this.clawHead, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
        tween(tile, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
        tween(stamped, { x: stampX + i * UnitTile.SIZE }, MultiplicationWindow.SHIFT_DURATION_MS),
      ]);
      // 8) loop continues until `created.length === machineFunction.number`,
      // by which point the gauge is empty.
    }

    Ticker.shared.remove(this._onTick);

    // 9) slide the stamped row right, clear of the bubble's visible area —
    // last-in-first-out, so the most recently stamped copy leads. The gray
    // template tile isn't part of `created`, so it's simply left behind.
    await this._clearBubble(created);

    // 10) hide the bubble now that the row is safely out of sight behind it.
    this.visible = false;

    // 11) reappear hidden behind the machine tile, then slide out from
    // behind it to the right, into the final output row — same LIFO order.
    // The gray template tile is discarded along with the window.
    await this._emergeFromMachine(created);

    // 12) wait, then the caller closes the window.
    await new Promise((resolve) => setTimeout(resolve, MultiplicationWindow.CLOSE_WAIT_MS));

    return created;
  }

  _clearBubble(units) {
    const clearX = MachinationsWindow.WIDTH + MultiplicationWindow.CLEAR_MARGIN;
    const shift = clearX - units[0].x;
    const lastIndex = units.length - 1;

    const exits = units.map((unit, i) => {
      // LIFO: the last stamped copy (highest index) has zero delay; the
      // first one stamped waits for everyone else to go first.
      const delay = (lastIndex - i) * MultiplicationWindow.EXIT_STAGGER_MS;
      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: unit.x + shift }, MultiplicationWindow.EXIT_DURATION_MS).then(resolve);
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
      const delay = (lastIndex - i) * MultiplicationWindow.EXIT_STAGGER_MS;

      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: targetX, y }, MultiplicationWindow.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits);
  }
}
