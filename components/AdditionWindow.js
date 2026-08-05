import { Container, Graphics } from 'pixi.js';
import { MachinationsWindow } from './MachinationsWindow.js';
import { UnitTile } from './UnitTile.js';
import { tween } from '../utils/animate.js';

// A MachinationsWindow that visualizes a "+" MachineFunction: units queue
// up on the conveyorBelt, fed one at a time by the extruder, then all exit
// together onto the machine's output row.
//
// The row that leaves *is* the value (see "How value is represented" in
// CLAUDE.md), so extruding plain UnitTiles is correct for every input type —
// "+3" means three more units on the belt whatever arrived. A variable input
// leaves as [x, 1, 1, 1], which is exactly x + 3.
//
// **KNOWN: this sequence does not read correctly on a drawn conveyor.** The
// bubble's belt used to be a plain bar; it is now the board's own
// `ConveyorBelt`, with flights and a rotation arrow, so it states that the deck
// is *running*. This animation has the arriving value standing still on that
// deck while unit after unit lands beside it and the dropped row shifts right —
// and a thing standing still on a running belt is not something a drawing can
// mean. The value cannot move, either: it is the term the row is being built
// around, and sliding it would say it had been carried off.
//
// So the belt now says one thing and the choreography says another. Neither is
// wrong on its own and **the fix is not to make the value travel** — it is to
// find a way to show "the deck is working, and this stays put" that a reader can
// take in. Undecided; see the rough edges in CLAUDE.md.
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
  // How much daylight the arriving cargo leaves in front of the drop point. A
  // single carrier never comes near it; a row can be wider than the whole left
  // half of the bubble, and a unit landing *on top of* what arrived would say
  // something false about where the new ones come from.
  static DROP_CLEARANCE = 8;

  constructor(stage, cargo, machineTile) {
    super(stage, cargo, machineTile);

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

  // Overrides MachinationsWindow's dot animation with the full addition sequence.
  async showMachinations() {
    const belt = this._beltLayout();
    const dropX = belt.centerX - UnitTile.SIZE / 2;

    // 1) what arrived starts already resting on the left side of the belt — no
    // entrance animation — and stays completely still while every other unit is
    // instantiated below. One carrier or a whole row: `_standOn` reconciles the
    // two origins, and nothing below this line needs to know which it got.
    //
    // A row too wide to fit between the margin and the drop point is pushed left
    // off the bubble instead, where the belt mask cuts it — which is at least
    // true (there is more of it than there is room for) where landing units on
    // top of it would not be. See the rough edges: a collection outgrows what is
    // drawn for it, and this is that problem indoors.
    const arrivedWidth = MachinationsWindow.widthOf(this.tileOnBelt);
    const left = Math.min(
      AdditionWindow.LEFT_MARGIN,
      dropX - AdditionWindow.DROP_CLEARANCE - arrivedWidth,
    );
    this._standOn(this.tileOnBelt, left);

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

    // 6) only once every unit has been generated does what arrived finally
    // move — to the left side of the most recently dropped unit (now the
    // leftmost of the group, right next to the drop point). A row is measured
    // by its own width, so `x + 3` closes up the same way `5 + 3` does.
    const mostRecent = dropped[dropped.length - 1];
    const cargo = this.tileOnBelt;
    const arrivedLeft = mostRecent.x - MachinationsWindow.widthOf(cargo);
    await tween(
      cargo,
      { x: MachinationsWindow.xForLeft(cargo, arrivedLeft) },
      AdditionWindow.SHIFT_DURATION_MS,
    );

    const units = [cargo, ...dropped];

    // 7) slide everything right, clear of the bubble's visible area (the belt
    // mask clips them from view once they pass its right edge) —
    // last-in-first-out, so the most recently generated unit leads and what
    // arrived leaves last.
    await this._clearBubble(units);

    // 8) hide the bubble now that the row is safely out of sight behind it.
    this.visible = false;

    // 9) **who emits the output.** Handed a single carrier, this window is the
    // thing that puts the finished row on the board, so it rides out through the
    // machine's outlet. Handed a `Consist`, it is not: the run's own cargo never
    // left the machine, the scene applies the operator and rebuilds the row at
    // the outlet itself, and what is standing on this belt is a drawing of the
    // input that has now been read. It goes with the bubble.
    if (!this.carriesRow) await this._emergeFromMachine(units);

    // 10) wait, then the caller closes the window.
    await new Promise((resolve) => setTimeout(resolve, AdditionWindow.CLOSE_WAIT_MS));

    return units;
  }

  _clearBubble(units) {
    const clearX = MachinationsWindow.WIDTH + AdditionWindow.CLEAR_MARGIN;
    const shift = clearX - MachinationsWindow.leftOf(units[0]);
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

}
