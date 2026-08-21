import { Container, Graphics } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { ConveyorBelt } from '../schematics/ConveyorBelt.js';
import { UnitTile } from '../units/UnitTile.js';
import { theme } from '../../theme.js';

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
// centreline, which puts everything below the body under the deck — so the legs
// would be inside the conveyor loop, on top of the idlers.
//
// `mounted: true` goes with it: the body is carried down to the belt's own
// underside instead of stopping just below the deck. A belt-mounted machine
// stands *in* the run, and the run is broken where it stands — so the machine is
// what closes that stretch, and a body floating above the break reads as a hole
// with something hanging over it rather than as a machine plugged into the line.
// Only the body's lower edge moves; the ports, hopper and plate stay exactly
// where they are authored, so the port line still lands on the crate.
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

  // How deep the conveyor hangs below the deck it carries: the underside of the
  // chain band, which is the belt's own visible bottom.
  //
  // **`ConveyorBelt.depth` reports the same line now.** It used to report lower, because
  // return rollers hung under the run — slung beneath it rather than part of its mass,
  // which is why this constant was written out separately instead of reading that getter.
  // Those are deleted; the two agree, and this stays written out because it is authored in
  // the machine's own terms and `MachineDrawing` must not start depending on a belt
  // *instance* to know where its own base is.
  static BELT_DEPTH = ConveyorBelt.OUTER_RADIUS * 2;

  // Where a **mounted** machine's base sits, in NOMINAL units — level with that
  // underside, so the machine and the belt it interrupts stop on the same line.
  //
  // Derived exactly the way PORT_HEIGHT is, and for the same reason. The port
  // line is fixed at PORT_Y; below it the machine has to cover half a crate (to
  // the deck) and then the belt's whole depth, and both of those are sheet
  // pixels — so they scale up by NOMINAL/RUN_SIZE to be authored here. Written
  // flat, this would quietly stop reaching the deck the moment either part is
  // resized.
  static RUN_BASE = this.PORT_Y + ((Crate.HEIGHT / 2 + this.BELT_DEPTH) * this.NOMINAL) / this.RUN_SIZE;

  // The same number in sheet pixels: what a mounted machine's height actually is
  // when it is drawn at RUN_SIZE. MachineTile reads this back off.
  static RUN_HEIGHT = (this.RUN_BASE * this.RUN_SIZE) / this.NOMINAL;

  static INLET = { x: 4, y: 64 - this.PORT_HEIGHT / 2, width: 24, height: this.PORT_HEIGHT };
  static OUTLET = { x: 100, y: 64 - this.PORT_HEIGHT / 2, width: 24, height: this.PORT_HEIGHT };
  static FLANGE_INSET = 2; // how far the flange sits back from the open end
  static FLANGE_OVERHANG = 4; // how far it stands proud of the stub
  // The hopper's open top: where an operand is loaded in, and — during a fold —
  // where it goes back down and comes back up. Named rather than left as a
  // literal in the polygon because the run has to aim at it.
  static HOPPER_MOUTH_Y = 6;

  // ...and how wide that mouth is. **Cut to a unit, exactly the way `PORT_HEIGHT`
  // is cut to a crate** — a `+` or a `−` stands its held units *in* the throat
  // (see `HopperLoad`), so the throat is one carrier wide and a box loaded into it
  // fills it edge to edge. The mouth reads as fitting what goes into it rather
  // than as an opening that happens to be near the right size.
  //
  // **Derived, not declared**, for the reason `PORT_HEIGHT` and `RUN_BASE` are:
  // NOMINAL units are pixels only while a machine is drawn at NOMINAL size, and
  // one standing in the run is drawn at `RUN_SIZE` — so authoring this at
  // `UnitTile.SIZE` flat would come out three quarters of a unit wide. Scaling up
  // by the reciprocal is what makes the fit survive either part being resized.
  static HOPPER_MOUTH_WIDTH = (UnitTile.SIZE * this.NOMINAL) / this.RUN_SIZE;

  // Centred on the machine, which is what the authored 48 always was.
  static HOPPER_MOUTH_X = (this.NOMINAL - this.HOPPER_MOUTH_WIDTH) / 2;

  // How far each hopper wall stands proud of the throat where it meets the body —
  // the taper. Named out of the polygon's literals rather than left in them,
  // because the throat now moves and the flare has to move with it or the funnel
  // inverts. 8 is exactly what the authored numbers had (a 32-wide throat inside a
  // 48-wide flare), so the taper is unchanged; only the opening grew.
  static HOPPER_FLARE = 8;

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

  constructor({ size = MachineDrawing.NOMINAL, legs = true, mounted = false } = {}) {
    super();
    this.scale.set(size / MachineDrawing.NOMINAL);
    this._draw({ legs, mounted });
  }

  // Where the operator plate's centre sits, in NOMINAL units — MachineTile
  // uses this to place the MachineFunction on the plate rather than guessing.
  static plateCentre() {
    const { PLATE } = MachineDrawing;
    return { x: PLATE.x + PLATE.width / 2, y: PLATE.y + PLATE.height / 2 };
  }

  // The hopper's open top, in NOMINAL units: the one place an operand can go in
  // or come out. A fold's boxes are clipped to this line, so they are seen to
  // drop into the mouth rather than through the roof of the body.
  static hopperMouth() {
    return MachineDrawing.HOPPER_MOUTH_Y;
  }

  // How wide a block loaded into that mouth is, in NOMINAL units — **the throat
  // itself**, with no inset. The mouth is cut to a unit, so a unit fills it: the
  // load is the opening. `MachineTile.hopperLoadBox` scales it to the size the
  // machine is actually drawn at, the way it does the port line and the two
  // mouths, and comes back with exactly `UnitTile.SIZE`.
  static hopperLoadWidth() {
    return MachineDrawing.HOPPER_MOUTH_WIDTH;
  }

  // The inlet's open end, in NOMINAL units: the one place cargo can enter the
  // machine. The conveyor run hides each member of a row as it reaches this
  // line, so a row is never drawn lying across the machine's face.
  static inletMouth() {
    return MachineDrawing.INLET.x;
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

  _draw({ legs: drawLegs = true, mounted = false } = {}) {
    const { BODY, PLATE, OUTLINE_WIDTH, DETAIL_WIDTH } = MachineDrawing;
    const paper = theme.sheet;
    const ink = theme.line;

    // The one dimension a mounted machine changes. Everything else is authored
    // where it always was, so the ports stay on the crate's centreline and the
    // plate and hopper do not move.
    const bodyHeight = mounted ? MachineDrawing.RUN_BASE - BODY.y : BODY.height;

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
    // The throat, then the taper out to the body. Every x here is measured off
    // the mouth rather than written down, so widening the opening carries the
    // walls with it — authored flat, the flare would stay where it was and the
    // funnel would invert the moment the throat grew past 48.
    const mouth = MachineDrawing.HOPPER_MOUTH_Y;
    const { HOPPER_MOUTH_X: throat, HOPPER_MOUTH_WIDTH, HOPPER_FLARE } = MachineDrawing;
    const far = throat + HOPPER_MOUTH_WIDTH;
    const hopperPoints = [
      throat, mouth,
      far, mouth,
      far, 12,
      far + HOPPER_FLARE, 28,
      throat - HOPPER_FLARE, 28,
      throat, 12,
    ];
    const hopper = new Graphics().poly(hopperPoints).fill(paper);
    hopper.poly(hopperPoints).stroke({ width: OUTLINE_WIDTH, color: ink, join: 'round' });
    this.addChild(hopper);

    // --- body ---
    const body = new Graphics().roundRect(BODY.x, BODY.y, BODY.width, bodyHeight, 3).fill(paper);
    this.addChild(body);

    this.addChild(this._buildHatching(bodyHeight));

    const bodyOutline = new Graphics()
      .roundRect(BODY.x, BODY.y, BODY.width, bodyHeight, 3)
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
  _buildHatching(height = MachineDrawing.BODY.height) {
    const { BODY, HATCH_WIDTH, HATCH_STEP, HAIRLINE_WIDTH } = MachineDrawing;
    const span = height;

    const hatch = new Graphics();
    for (let x = BODY.x - span; x <= BODY.x + HATCH_WIDTH; x += HATCH_STEP) {
      hatch.moveTo(x, BODY.y).lineTo(x + span, BODY.y + span);
    }
    hatch.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

    const clip = new Graphics().rect(BODY.x, BODY.y, HATCH_WIDTH, height).fill(0xffffff);
    hatch.mask = clip;

    const group = new Container();
    group.addChild(hatch, clip);
    return group;
  }
}
