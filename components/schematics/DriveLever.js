import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';
import { tween } from '../../utils/animate.js';

// The control that starts the run: a hand lever on a mounting plate, drawn in
// the same line art as everything else on the sheet.
//
// It is a lever rather than a button because the board carries no words. You
// start a conveyor by throwing its drive — the shape says what it does, and a
// lever that has been thrown stays visibly thrown, which a button can't do. It
// also leaves the reverse position sitting there for free: the same part, moved
// the other way, is what a reverse run will need.
//
// Local origin is the **base of the mounting plate at the pivot's centreline**,
// so the lever stands on a given point the way a Crate stands in a cell.
//
// Emits `driverthrown` once, when the handle is pulled.
export class DriveLever extends Container {
  static PLATE = { width: 46, height: 9 };
  static PIVOT_HEIGHT = 16; // pivot centre above the plate's top face
  static PIVOT_RADIUS = 5;
  static BOSS_RADIUS = 2;

  static ARM_LENGTH = 42;
  static HANDLE_RADIUS = 6;

  // How far either side of vertical the arm sits. Idle leans back against the
  // travel, thrown leans forward along it.
  static SWING = 0.44; // radians, ~25°

  static QUADRANT_RADIUS = 54;
  static DETENT = 5; // tick length at each end of the quadrant

  static THROW_DURATION_MS = 260;

  static HATCH_STEP = 4;

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.3;
  static HAIRLINE_WIDTH = 0.9;
  static HAIRLINE_ALPHA = 0.8;

  constructor() {
    super();

    this.thrown = false;
    this.enabled = true;

    this._pivotY = -DriveLever.PLATE.height - DriveLever.PIVOT_HEIGHT;

    this._drawQuadrant();
    this._drawPlate();
    this._buildArm();
    this._drawPivot();

    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', this._onTap, this);
  }

  // The arc the handle travels, with a detent tick at each end. This is the
  // whole of the affordance: two positions, and the handle standing at one of
  // them.
  _drawQuadrant() {
    const { SWING, QUADRANT_RADIUS: r, DETENT, HAIRLINE_WIDTH, HAIRLINE_ALPHA } = DriveLever;
    const cy = -DriveLever.PLATE.height - DriveLever.PIVOT_HEIGHT;

    // Measured from straight up, which is -PI/2 in screen angles.
    const from = -Math.PI / 2 - SWING;
    const to = -Math.PI / 2 + SWING;

    const quadrant = new Graphics();
    quadrant.arc(0, cy, r, from, to);

    for (const angle of [from, to]) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      quadrant
        .moveTo(cos * r, cy + sin * r)
        .lineTo(cos * (r + DETENT), cy + sin * (r + DETENT));
    }

    quadrant.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });
    this.addChild(quadrant);
  }

  // A plate bolted to the sheet, hatched along its underside the way a cut face
  // is hatched everywhere else in the drawing.
  _drawPlate() {
    const { PLATE, OUTLINE_WIDTH, HAIRLINE_WIDTH } = DriveLever;
    const left = -PLATE.width / 2;
    const top = -PLATE.height;

    const plate = new Graphics().rect(left, top, PLATE.width, PLATE.height).fill(theme.sheet);
    plate
      .rect(left, top, PLATE.width, PLATE.height)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line, join: 'round' });
    this.addChild(plate);

    // Same clipped-diagonals technique as MachineDrawing, since Pixi has no
    // hatch fill.
    const lines = new Graphics();
    for (let x = left - PLATE.height; x <= left + PLATE.width; x += DriveLever.HATCH_STEP) {
      lines.moveTo(x, top).lineTo(x + PLATE.height, top + PLATE.height);
    }
    lines.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

    const clip = new Graphics().rect(left, top, PLATE.width, PLATE.height).fill(0xffffff);
    lines.mask = clip;
    this.addChild(lines, clip);
  }

  // The arm is authored pointing straight up from the pivot and then rotated,
  // so a position is an angle and nothing has to be redrawn to move it.
  _buildArm() {
    const { ARM_LENGTH, HANDLE_RADIUS, OUTLINE_WIDTH, DETAIL_WIDTH } = DriveLever;

    this._arm = new Container();
    this._arm.position.set(0, this._pivotY);
    this._arm.rotation = -DriveLever.SWING;

    const shaft = new Graphics()
      .moveTo(0, 0)
      .lineTo(0, -ARM_LENGTH)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line, cap: 'round' });
    this._arm.addChild(shaft);

    const handle = new Graphics().circle(0, -ARM_LENGTH, HANDLE_RADIUS).fill(theme.sheet);
    handle
      .circle(0, -ARM_LENGTH, HANDLE_RADIUS)
      .stroke({ width: DETAIL_WIDTH, color: theme.line });
    this._arm.addChild(handle);

    this.addChild(this._arm);
  }

  // Drawn after the arm so the boss caps the shaft's root, the way a barrel's
  // hub caps its spokes.
  _drawPivot() {
    const { PIVOT_RADIUS, BOSS_RADIUS, DETAIL_WIDTH, HAIRLINE_WIDTH, HAIRLINE_ALPHA } = DriveLever;

    const pivot = new Graphics().circle(0, this._pivotY, PIVOT_RADIUS).fill(theme.sheet);
    pivot
      .circle(0, this._pivotY, PIVOT_RADIUS)
      .stroke({ width: DETAIL_WIDTH, color: theme.line });
    pivot
      .circle(0, this._pivotY, BOSS_RADIUS)
      .stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });

    this.addChild(pivot);
  }

  _onTap() {
    if (!this.enabled || this.thrown) return;
    this.throwLever();
    this.emit('driverthrown', this);
  }

  // Swings the handle to its forward detent. Resolves when it gets there, so a
  // caller can start the run on the lever landing rather than on the click.
  throwLever() {
    this.thrown = true;
    this.enabled = false;
    this.cursor = 'default';

    return tween(this._arm, { rotation: DriveLever.SWING }, DriveLever.THROW_DURATION_MS);
  }

  // Back to the idle detent, ready to be thrown again.
  reset() {
    this.thrown = false;
    this.enabled = true;
    this.cursor = 'pointer';

    return tween(this._arm, { rotation: -DriveLever.SWING }, DriveLever.THROW_DURATION_MS);
  }
}
