import { Container, Graphics } from 'pixi.js';
import { Crate } from './Crate.js';
import { theme } from '../theme.js';

// The machine, drawn as patent-style line art rather than a sprite: hopper,
// hatched body, legs and feet, inlet and outlet stubs, and a blank plate for
// its operator glyph.
//
// Everything is authored in a 128-unit box and scaled to whatever size the
// caller asks for, so the proportions hold at any tile size. Paper-coloured
// fills are load-bearing — they're what hides a carrier that has travelled
// inside the machine.
//
// `legs: false` draws the machine without its legs and feet, for one standing in
// a conveyor cell. A machine is placed so its port line lands on the crate's
// centreline, which puts everything below the body two pixels under the deck —
// so the legs would be inside the conveyor loop, on top of the idlers. Left off,
// the body simply stops at the deck and the chain band closes over it, and the
// machine reads as mounted into the run rather than standing beside it.
export class MachineDrawing extends Container {
  static NOMINAL = 128;

  // Authored geometry, all in NOMINAL units.
  static PORT_Y = 64; // the line a carrier travels along

  // The size a machine is drawn at when it stands in a conveyor cell, and so the
  // conveyor's cell pitch. It lives here rather than on MachineTile because
  // MachineTile imports this file and the dependency can only run one way;
  // `MachineTile.SIZE` reads it back off this.
  static RUN_SIZE = 96;

  // The mouth is cut to the cargo: exactly a Crate tall on the sheet, so a crate
  // reads as fitting the pipe rather than rattling around in it.
  //
  // **Derived, not declared.** NOMINAL units are pixels only while a machine is
  // drawn at NOMINAL size, and one standing in the run is drawn at RUN_SIZE — so
  // authoring the mouth at Crate.HEIGHT would come out three quarters of a crate
  // tall. Scaling up by the reciprocal is what makes the fit survive either part
  // being resized.
  static PORT_HEIGHT = (Crate.HEIGHT * this.NOMINAL) / this.RUN_SIZE;

  static INLET = { x: 4, y: 64 - this.PORT_HEIGHT / 2, width: 24, height: this.PORT_HEIGHT };
  static OUTLET = { x: 100, y: 64 - this.PORT_HEIGHT / 2, width: 24, height: this.PORT_HEIGHT };
  static FLANGE_INSET = 2; // how far the flange sits back from the open end
  static FLANGE_OVERHANG = 4; // how far it stands proud of the stub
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

  constructor({ size = MachineDrawing.NOMINAL, legs = true } = {}) {
    super();
    this.scale.set(size / MachineDrawing.NOMINAL);
    this._draw({ legs });
  }

  // Where the operator plate's centre sits, in NOMINAL units — MachineTile
  // uses this to place the MachineFunction on the plate rather than guessing.
  static plateCentre() {
    const { PLATE } = MachineDrawing;
    return { x: PLATE.x + PLATE.width / 2, y: PLATE.y + PLATE.height / 2 };
  }

  // The outlet's open end, in NOMINAL units: the one place output can leave
  // the machine. MachinationsWindow clips its exit lane to this line so a
  // unit can't appear anywhere else along the machine's edge.
  static outletMouth() {
    const { OUTLET } = MachineDrawing;
    return OUTLET.x + OUTLET.width;
  }

  // Where a carrier travels through the machine, in NOMINAL units. It is the
  // one thing a caller needs to line a machine up with something outside it —
  // see the placement rule in game.js.
  static portLine() {
    return MachineDrawing.PORT_Y;
  }

  _draw({ legs: drawLegs = true } = {}) {
    const { BODY, PLATE, OUTLINE_WIDTH, DETAIL_WIDTH } = MachineDrawing;
    const paper = theme.sheet;
    const ink = theme.line;

    // --- inlet and outlet stubs, with a flange at each open end ---
    const { INLET, OUTLET, FLANGE_INSET, FLANGE_OVERHANG } = MachineDrawing;
    const stubs = new Graphics()
      .rect(INLET.x, INLET.y, INLET.width, INLET.height)
      .rect(OUTLET.x, OUTLET.y, OUTLET.width, OUTLET.height)
      .fill(paper);
    stubs
      .rect(INLET.x, INLET.y, INLET.width, INLET.height)
      .rect(OUTLET.x, OUTLET.y, OUTLET.width, OUTLET.height);

    // Each flange stands at the stub's open end — the inlet's on its left,
    // the outlet's on its right — overhanging the pipe top and bottom.
    for (const [stub, edge] of [
      [INLET, INLET.x + FLANGE_INSET],
      [OUTLET, OUTLET.x + OUTLET.width - FLANGE_INSET],
    ]) {
      stubs
        .moveTo(edge, stub.y - FLANGE_OVERHANG)
        .lineTo(edge, stub.y + stub.height + FLANGE_OVERHANG);
    }

    stubs.stroke({ width: DETAIL_WIDTH, color: ink });
    this.addChild(stubs);

    // --- legs and feet ---
    if (drawLegs) {
      const legs = new Graphics();
      for (const x of [36, 44, 84, 92]) legs.moveTo(x, 92).lineTo(x, 112);
      legs.stroke({ width: DETAIL_WIDTH, color: ink });
      legs.rect(30, 112, 20, 5).rect(78, 112, 20, 5).fill(paper);
      legs.rect(30, 112, 20, 5).rect(78, 112, 20, 5).stroke({ width: DETAIL_WIDTH, color: ink });
      this.addChild(legs);
    }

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

    // --- operator plate, left blank for the MachineFunction to sit on ---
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
