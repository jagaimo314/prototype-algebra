import { Container, Graphics } from 'pixi.js';
import { theme } from './theme.js';
import { Magazine } from './Magazine.js';

// A paper "bubble" that pops up over a FactoryTile to show that its
// FactoryFunction is operating on an input UnitTile. It's drawn in the sheet's
// own stock, so it needs an outline to separate it from the sheet underneath.
export class MachinationsWindow extends Container {
  static WIDTH = 320;
  static HEIGHT = 200;

  static CONVEYOR_BELT_HEIGHT = 16;
  static CONVEYOR_BELT_CORNER_RADIUS = 8;
  static CORNER_RADIUS = 20;
  static BUBBLE_COLOR = theme.sheet;
  static BUBBLE_BORDER_COLOR = theme.line;
  static BUBBLE_BORDER_WIDTH = 2;
  static CONVEYOR_BELT_COLOR = theme.sheetEdge;

  static DOT_COLOR = theme.line;
  static DOT_RADIUS = 8;
  static DOT_GAP = 24;
  static DOT_COUNT = 3;
  static DOTS_VISIBLE_MS = 3000;

  // The machine's magazine, repeated large against the bubble's right edge so
  // the charge being spent is visible while the work that spends it happens.
  // Its floor clears the belt, so units crossing to the exit never run over it.
  static MAGAZINE = { right: 22, floor: 148, width: 26, pitch: 12 };

  constructor(stage, unitTile, factoryTile = null) {
    super();
    this._stage = stage;
    this.factoryTile = factoryTile;
    this.factoryFunction = factoryTile ? factoryTile.factoryFunction : null;

    const { WIDTH, HEIGHT, CORNER_RADIUS, CONVEYOR_BELT_HEIGHT, CONVEYOR_BELT_CORNER_RADIUS, BUBBLE_COLOR, CONVEYOR_BELT_COLOR } =
      MachinationsWindow;

    const bubble = new Graphics()
      .roundRect(0, 0, WIDTH, HEIGHT, CORNER_RADIUS)
      .fill(BUBBLE_COLOR)
      .stroke({ width: MachinationsWindow.BUBBLE_BORDER_WIDTH, color: MachinationsWindow.BUBBLE_BORDER_COLOR });
    this.addChild(bubble);

    const beltY = HEIGHT - CONVEYOR_BELT_HEIGHT;
    const conveyorBelt = new Graphics()
      .roundRect(0, beltY, WIDTH, CONVEYOR_BELT_HEIGHT, CONVEYOR_BELT_CORNER_RADIUS)
      .fill(CONVEYOR_BELT_COLOR);
    this.addChild(conveyorBelt);
    this.conveyorBeltY = beltY;

    // Take ownership of the actual input tile (not a copy) so it's the one
    // that travels through the belt/extruder sequence and exits the factory;
    // disabled here since it's no longer draggable mid-animation.
    unitTile.eventMode = 'none';
    unitTile.x = (WIDTH - unitTile.unitSize) / 2;
    unitTile.y = beltY - unitTile.unitSize;
    this.addChild(unitTile);
    this.tileOnBelt = unitTile;

    this.magazine = this.factoryFunction ? this._buildMagazine() : null;
  }

  _buildMagazine() {
    const { right, floor, width, pitch } = MachinationsWindow.MAGAZINE;

    const magazine = new Magazine({
      capacity: this.factoryFunction.number,
      pitch,
      width,
      strokeWidth: MachinationsWindow.BUBBLE_BORDER_WIDTH,
    });
    magazine.position.set(
      MachinationsWindow.WIDTH - right - width,
      floor - magazine.tubeHeight,
    );
    this.addChild(magazine);

    return magazine;
  }

  // Subclasses call this as each output leaves the machinery, so the gauge
  // empties in step with the work rather than all at once at the end.
  spendCharge() {
    if (this.magazine) this.magazine.spend();
  }

  // Shows a row of dots centered in the bubble; resolves once they've
  // been visible for 3 seconds and are removed.
  showMachinations() {
    return new Promise((resolve) => {
      const { WIDTH, HEIGHT, DOT_COLOR, DOT_RADIUS, DOT_GAP, DOT_COUNT, DOTS_VISIBLE_MS } = MachinationsWindow;

      const dotsContainer = new Container();
      const totalWidth = (DOT_COUNT - 1) * DOT_GAP;
      const centerX = WIDTH / 2;
      const centerY = HEIGHT / 2;

      for (let i = 0; i < DOT_COUNT; i++) {
        const dot = new Graphics().ellipse(0, 0, DOT_RADIUS, DOT_RADIUS).fill(DOT_COLOR);
        dot.x = centerX - totalWidth / 2 + i * DOT_GAP;
        dot.y = centerY;
        dotsContainer.addChild(dot);
      }

      this.addChild(dotsContainer);

      setTimeout(() => {
        dotsContainer.destroy({ children: true });
        resolve();
      }, DOTS_VISIBLE_MS);
    });
  }
}
