import { Container, Graphics } from 'pixi.js';
import { theme } from './theme.js';

// The machine, drawn as patent-style line art rather than a sprite: hopper,
// hatched body, legs and feet, inlet and outlet stubs, and a blank plate for
// its operator glyph.
//
// Everything is authored in a 128-unit box and scaled to whatever size the
// caller asks for, so the proportions hold at any tile size. Paper-coloured
// fills are load-bearing — they're what hides a carrier that has travelled
// inside the machine.
export class MachineDrawing extends Container {
  static NOMINAL = 128;

  // Authored geometry, all in NOMINAL units.
  static PORT_Y = 64; // the line a carrier travels along
  static BODY = { x: 28, y: 28, width: 72, height: 64 };
  static PLATE = { x: 44, y: 44, width: 37, height: 28 };
  static HATCH_WIDTH = 15;
  static HATCH_STEP = 10;

  // Where a Magazine stands: on the body's right flank, between the operator
  // plate and the body wall, growing upward from its floor. At MAX_CHARGES the
  // tube is 59 tall, which is exactly the body's clear inner height — that fit
  // is what caps the magazine at ten rather than any drawing convention.
  static MAGAZINE = { x: 84, floor: 89, width: 13, pitch: 5.5 };

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.4;
  static HAIRLINE_WIDTH = 0.9;

  constructor({ size = MachineDrawing.NOMINAL } = {}) {
    super();
    this.scale.set(size / MachineDrawing.NOMINAL);
    this._draw();
  }

  // Where the operator plate's centre sits, in NOMINAL units — FactoryTile
  // uses this to place the FactoryFunction on the plate rather than guessing.
  static plateCentre() {
    const { PLATE } = MachineDrawing;
    return { x: PLATE.x + PLATE.width / 2, y: PLATE.y + PLATE.height / 2 };
  }

  _draw() {
    const { BODY, PLATE, OUTLINE_WIDTH, DETAIL_WIDTH } = MachineDrawing;
    const paper = theme.sheet;
    const ink = theme.line;

    // --- inlet and outlet stubs, with a flange at each open end ---
    const stubs = new Graphics()
      .rect(4, 56, 24, 16)
      .rect(100, 56, 24, 16)
      .fill(paper);
    stubs
      .rect(4, 56, 24, 16)
      .rect(100, 56, 24, 16)
      .moveTo(6, 52)
      .lineTo(6, 76)
      .moveTo(122, 52)
      .lineTo(122, 76)
      .stroke({ width: DETAIL_WIDTH, color: ink });
    this.addChild(stubs);

    // --- legs and feet ---
    const legs = new Graphics();
    for (const x of [36, 44, 84, 92]) legs.moveTo(x, 92).lineTo(x, 112);
    legs.stroke({ width: DETAIL_WIDTH, color: ink });
    legs.rect(30, 112, 20, 5).rect(78, 112, 20, 5).fill(paper);
    legs.rect(30, 112, 20, 5).rect(78, 112, 20, 5).stroke({ width: DETAIL_WIDTH, color: ink });
    this.addChild(legs);

    // --- hopper ---
    const hopperPoints = [48, 6, 80, 6, 80, 12, 88, 28, 40, 28, 48, 12];
    const hopper = new Graphics().poly(hopperPoints).fill(paper);
    hopper.poly(hopperPoints).stroke({ width: OUTLINE_WIDTH, color: ink, join: 'round' });
    this.addChild(hopper);

    // --- body ---
    const body = new Graphics().roundRect(BODY.x, BODY.y, BODY.width, BODY.height, 3).fill(paper);
    this.addChild(body);

    this.addChild(this._buildHatching());

    const bodyOutline = new Graphics()
      .roundRect(BODY.x, BODY.y, BODY.width, BODY.height, 3)
      .stroke({ width: OUTLINE_WIDTH, color: ink, join: 'round' });
    this.addChild(bodyOutline);

    // --- operator plate, left blank for the FactoryFunction to sit on ---
    const plate = new Graphics().roundRect(PLATE.x, PLATE.y, PLATE.width, PLATE.height, 2).fill(paper);
    plate
      .roundRect(PLATE.x, PLATE.y, PLATE.width, PLATE.height, 2)
      .stroke({ width: DETAIL_WIDTH, color: ink });
    this.addChild(plate);
  }

  // 45° hatching down the body's left edge, the drafting shorthand for a cut
  // or shaded face. Drawn long and clipped, since Pixi has no hatch fill.
  _buildHatching() {
    const { BODY, HATCH_WIDTH, HATCH_STEP, HAIRLINE_WIDTH } = MachineDrawing;
    const span = BODY.height;

    const hatch = new Graphics();
    for (let x = BODY.x - span; x <= BODY.x + HATCH_WIDTH; x += HATCH_STEP) {
      hatch.moveTo(x, BODY.y).lineTo(x + span, BODY.y + span);
    }
    hatch.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

    const clip = new Graphics().rect(BODY.x, BODY.y, HATCH_WIDTH, BODY.height).fill(0xffffff);
    hatch.mask = clip;

    const group = new Container();
    group.addChild(hatch, clip);
    return group;
  }
}
