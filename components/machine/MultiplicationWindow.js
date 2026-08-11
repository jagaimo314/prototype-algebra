import { Container, Graphics, Ticker } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween } from '../../utils/animate.js';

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

    // **This one still needs a single carrier.** Stamping is `new
    // tile.constructor(stage, { color, value, displayMode })` — a copy that
    // matches the input's own class, which is what makes `×3` on a variable
    // produce three variables. A `Consist` is not a `Tile`, its head is a
    // `Crate`, and neither has that constructor or a `unitSize`. Said out loud
    // rather than left to fail three steps into the sequence; `AdditionWindow`
    // takes a row, this is the half that does not yet. See the rough edges.
    if (this.carriesRow) {
      throw new Error('MultiplicationWindow cannot stamp a row yet — it needs a single Tile');
    }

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

    // Drawn *above* its own origin, so the head grips the tile's top edge
    // instead of covering it. The origin is the gripping face: park it at a
    // tile's y and the claw sits on the tile rather than over its first 9px.
    const { CLAW_WIDTH, CLAW_HEIGHT, CLAW_COLOR } = MultiplicationWindow;
    this.clawHead = new Graphics().rect(-CLAW_WIDTH / 2, -CLAW_HEIGHT, CLAW_WIDTH, CLAW_HEIGHT).fill(CLAW_COLOR);
    this.beltLayer.addChild(this.clawHead);

    this._onTick = () => this._redrawArm();
    Ticker.shared.add(this._onTick);
  }

  // Runs from the mount at the top of the bubble down to the head's top edge,
  // stopping short of the head itself so the rod never overdraws it.
  _redrawArm() {
    const { ARM_WIDTH, ARM_COLOR, CLAW_HEIGHT } = MultiplicationWindow;
    this.armRod
      .clear()
      .rect(this.clawHead.x - ARM_WIDTH / 2, 0, ARM_WIDTH, this.clawHead.y - CLAW_HEIGHT)
      .fill(ARM_COLOR);
  }

  _beltLayout() {
    return {
      centerX: MachinationsWindow.WIDTH / 2,
    };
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

    // 3) Lift the tile *with* the claw — tweening the head alone leaves the
    // template sitting on the belt, so the claw travels holding nothing and
    // the tile drags along under it.
    await Promise.all([
      tween(this.clawHead, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
      tween(tile, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
    ]);

    // 4) Carry it to the centre of the machine.
    await Promise.all([
      tween(this.clawHead, { x: centerX }, MultiplicationWindow.TRAVEL_DURATION_MS),
      tween(tile, { x: centerX - tile.unitSize / 2 }, MultiplicationWindow.TRAVEL_DURATION_MS),
    ]);

    const stampX = centerX - UnitTile.SIZE / 2;
    const created = [];

    for (let i = 0; i < this.machineFunction.number; i++) {
      // 5) Lower the gray tile back down onto the belt.
      await Promise.all([
        tween(this.clawHead, { y: downY }, MultiplicationWindow.LOWER_DURATION_MS),
        tween(tile, { y: downY }, MultiplicationWindow.LOWER_DURATION_MS),
      ]);

      // 6) Stamp out a fresh instance in its place, matching the input tile's
      // own class. This polymorphism is the mechanic, not a convenience: a
      // value stamps copies of its value, a variable stamps variables, and the
      // resulting row *is* the product — three copies of `x` is 3x. Hardcoding
      // a UnitTile here would break every input type except a plain unit.
      const stamped = new tile.constructor(this._stage, {
        color: originalColor,
        value: originalValue,
        // Carried for the same reason as `value`: a VariableTile draws itself
        // two ways, and a copy that fell back to the default would come out of
        // the machine stating itself differently from what went in. `undefined`
        // for every other tile class, which is what they already expect.
        displayMode: tile.displayMode,
      });
      stamped.eventMode = 'none';
      stamped.x = stampX;
      stamped.y = this._restY(stamped);
      this.beltLayer.addChild(stamped);
      created.push(stamped);

      // 7) Each stamp costs the machine a charge, so a slug leaves the gauge
      // as the copy appears.
      this.spendCharge();

      // 8) Lift the gray tile back up while every copy made so far — the new
      // one included — steps one unit right, so the press is always clear for
      // the next stamp. Each copy is pushed along by every stamp that follows
      // it: by the third, the first copy has travelled three units, the second
      // two, the newest one.
      await Promise.all([
        tween(this.clawHead, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
        tween(tile, { y: upY }, MultiplicationWindow.LIFT_DURATION_MS),
        ...created.map((copy) =>
          tween(copy, { x: copy.x + UnitTile.SIZE }, MultiplicationWindow.SHIFT_DURATION_MS),
        ),
      ]);
      // 9) loop continues until `created.length === machineFunction.number`,
      // by which point the gauge is empty. The row therefore reads right to
      // left in creation order — see _clearBubble, which depends on that.
    }

    Ticker.shared.remove(this._onTick);

    // 10) slide the stamped row right, clear of the bubble's visible area —
    // last-in-first-out, so the most recently stamped copy leads. The gray
    // template tile isn't part of `created`, so it's simply left behind.
    await this._clearBubble(created);

    // 11) hide the bubble now that the row is safely out of sight behind it.
    this.visible = false;

    // 12) reappear inside the machine, then ride out through the outlet into
    // the final output row. The gray template tile isn't in `created`, so it
    // is discarded along with the window.
    await this._emergeFromMachine(created);

    // 13) wait, then the caller closes the window.
    await new Promise((resolve) => setTimeout(resolve, MultiplicationWindow.CLOSE_WAIT_MS));

    return created;
  }

  _clearBubble(units) {
    const clearX = MachinationsWindow.WIDTH + MultiplicationWindow.CLEAR_MARGIN;

    // Every stamp shoves the row along, so the copies run right to left in
    // creation order: units[0] was pushed the most and sits furthest right,
    // the newest sits against the press. Measure the shift from the leftmost
    // of them or the tail of the row never makes it past the mask.
    const leftmost = Math.min(...units.map((unit) => unit.x));
    const shift = clearX - leftmost;

    const exits = units.map((unit, i) => {
      // The whole row travels the same distance, so the rightmost has to lead
      // or it gets run into from behind — and index order is already
      // right-to-left, so the first copy stamped leaves first.
      const delay = i * MultiplicationWindow.EXIT_STAGGER_MS;
      return new Promise((resolve) => {
        setTimeout(() => {
          tween(unit, { x: unit.x + shift }, MultiplicationWindow.EXIT_DURATION_MS).then(resolve);
        }, delay);
      });
    });

    return Promise.all(exits);
  }
}
