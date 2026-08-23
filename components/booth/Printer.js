import { Container, Graphics } from 'pixi.js';
import { CutMarks } from '../units/CutMarks.js';
import { UnitTile } from '../units/UnitTile.js';
import { tween, EASE } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **The machine on the desk.** A press with a clamshell case: goods go in the
// hopper, the case swings up on its hinge and the drawing inside it is the
// schematic, and once the plans have been run the plunger prints what they make.
//
// It replaces the `Docket`, and the reason is worth writing down. A docket was a
// *drawing of the board* lying on a desk — tap it and it grew into the board.
// That worked, but it made the schematic a piece of paper the player looks at,
// and nothing in the room ever did anything with what the drawing said. The press
// makes the drawing **the inside of a machine**: what you build on the sheet is
// the machine's plans, the thing the customer handed over is what those plans
// act on, and the output is a physical thing that comes out of a slot. The loop
// closes in the room instead of in the grading.
//
// **The room is flat blocked colour and the drawing is line art**, and that
// contrast is still the whole mechanic — only the register now falls on the
// inside of the case rather than on an object lying beside it. The chassis is
// taupe like the desk and the wall; the platen is paper. Opening the case is what
// crosses the line, which is a better thing for a lid to do than a tap on a card.
//
// **The lid is drawn, not transformed.** Pixi has no third axis, so the swing is
// one number: the plate's angle above the deck, which decides where its front
// edge lands and how deep the platen inside it reads. Flat on the deck the case
// is a shallow band; upright it is the board's own rectangle. See `_drawLid`.
//
// Local origin is the **hinge line at the chassis's left**, so the body hangs
// below the origin and the open lid stands above it — one point places both, and
// `layout.js` never has to know how tall the thing gets when it opens.
//
// Events:
//   caseopened   — the case was tapped while there was something in it
//   printpressed — the plunger was pushed while the press was armed
export class Printer extends Container {
  // ------------------------------------------------------------ the chassis

  static WIDTH = 400;

  // The top surface, seen at a grazing angle — the same shallow three-quarter the
  // `Desk` is drawn in, and the reason the closed lid reads as *lying down*
  // rather than as a rectangle stuck to the front.
  static DECK = 60;

  // The front face, which is the part with controls on it.
  static FACE = 112;

  static HEIGHT = Printer.DECK + Printer.FACE;

  // ------------------------------------------------------------- the platen
  //
  // **The board's own shape, and that is not a taste.** `booth.js` lifts the
  // drawing by scaling the whole 1280 × 800 board down to
  // `PLATEN_WIDTH / BOARD.width` — so at the moment the lift starts, the thing
  // flying out of the case is the board at that scale. Unless the platen is that
  // rectangle exactly, the drawing coming out of the case is a different shape
  // from the one that was lying in it, which is the one claim the whole
  // transition rests on.
  //
  // `ASPECT` is written here rather than imported because no component reads
  // `layout.js`; `booth.js` asserts the two agree at the one place that knows
  // both — the same contract `Docket.ASPECT` carried.
  static ASPECT = 1.6;

  static PLATEN_WIDTH = 368;
  static PLATEN_HEIGHT = Printer.PLATEN_WIDTH / Printer.ASPECT;

  // The case's own frame around the platen. The lid is the platen plus this on
  // every side, which is what makes the open case read as holding the drawing
  // rather than as being it.
  static BEZEL = 16;

  static LID_WIDTH = Printer.PLATEN_WIDTH + Printer.BEZEL * 2;
  static LID_LENGTH = Printer.PLATEN_HEIGHT + Printer.BEZEL * 2;

  // **How flat the deck is seen.** The lid's true length is `LID_LENGTH`; lying
  // shut it reads only this deep, because it is lying in a plane we are looking
  // along. One number states the whole projection — see `_frontEdge`, where it is
  // the `cos` term's coefficient.
  static DECK_FORESHORTEN = 0.122;

  // How far the case opens. Not the full quarter turn: a lid at exactly 90° reads
  // as a screen bolted to the back of the machine, and a couple of degrees past it
  // reads as a lid resting on its own hinge stop.
  static OPEN_ANGLE = Math.PI * 0.53;

  static SWING_MS = 460;

  // ----------------------------------------------------------- the two notches
  //
  // **In at the left end, out at the right, and both are the same cut.** A recess
  // running in from the end of the chassis, dark inside, with a lit lip along its
  // floor and its inner wall — so it reads as a hole in the machine rather than as
  // a rectangle painted on it. Flush with the outside edge is what makes it a
  // *notch*: it breaks the silhouette, which a slot in the middle of a face never
  // does.
  //
  // Two of them and one drawing, mirrored, because what goes in and what comes out
  // ought to be visibly the same kind of opening. The direction is the whole of the
  // difference, and the room states it by where the trays lie: the goods rest to the
  // machine's left and the print lands to its right, which is also the way to the
  // customer.
  static NOTCH = { width: 132, top: 68, height: 38 };

  // How far past the mouth a parcel may be released and still go in. The same
  // idea as `Dropzone.FORGIVENESS` and `Customer.REACH`: what the hand aims at is
  // the machine, not the notch's outline. Measured off the notch and not the
  // chassis — see `accepts`.
  static HOPPER_REACH = 74;

  // -------------------------------------------------------- the control panel
  //
  // A dark inset in the middle of the front face with two lamps and a button on
  // it, which is what the reference machine has. Everything is given in
  // **chassis-local pixels** rather than as fractions of the face, because there
  // are now several things sharing that band and fractions of a fraction are not a
  // layout anybody can check.
  // **It grew when the second lamp arrived.** A 70-tall inset held one lamp and a
  // 23px plunger with nothing to spare; a *row* of lamps above that plunger
  // overlapped its collar outright. Everything below is spaced off this box with
  // four pixels of air at each junction, which is as tight as the panel gets — the
  // clearances are stated in the comments beside each piece so a change to any one
  // of them has somewhere to be checked against.
  //
  // Its ends stand 10 clear of both notches (which end at 132 and start at 268).
  static PANEL = { x: 142, y: 62, width: 116, height: 80, corner: 5 };

  // **The plunger: a press bar, which is the one control shape this board has that
  // carries no word.** `DriveLever`'s `RUN` is a standing debt (see the design
  // direction); a thing that is proud, sunk in a well and lights up when it can be
  // used does not need to be told what it is.
  //
  // **It was a 19px disc and it did not read.** Two concentric circles at one
  // value, inside a flat collar, with nothing standing above the panel — which is a
  // *target* rather than a control, and small enough at the press's true size to be
  // mistaken for a third lamp. What fixed it is not the shape but the **relief**:
  // there is a `body` bolted to the panel and a `cap` standing `lift` above it, so
  // what shows between them is a band of wall. The room states depth with edges and
  // never with shading, so the wall is a hard-edged second *part* in a darker value
  // rather than a gradient down the side of one — and that is also what makes the
  // travel legible, because pressing shortens the wall instead of nudging a disc.
  // Three candidates were drawn against each other in `test/plunger.html`, which is
  // still the place to change this: a bar, a chamfered keycap and a properly
  // modelled dome, each in its real panel at 1:1. The bar won on the one thing the
  // disc lost on — at true size it cannot be mistaken for a lamp.
  //
  // Clearances, all four of them tight and all four checked: the well spans 150–250
  // across (eight clear of the panel's sides) and 91–137 down — **five** clear of
  // the lamps' bezels at 86 and five of the panel's own bottom edge at 142. The cap
  // stands at 95–124 at rest, leaving nine of wall showing, and 98–127 pressed,
  // leaving six.
  //
  // `lift` is the whole of the relief **and** the travel, which is why it is one
  // number: the cap does not move independently of how proud it was.
  static PLUNGER = {
    well: { x: 150, y: 91, width: 100, height: 46, corner: 10 },
    body: { x: 154, y: 98, width: 92, height: 35, corner: 8 },
    capHeight: 29,
    crownInset: 6,
    lift: 3,
  };

  // **Two lamps above it, and the pair is a state machine you can read at a
  // glance.** The left one lights when there is something in the hopper; the right
  // one when there are plans worth running. So one light means *I have your
  // goods*, two mean *and I can make something of them*, and none means the press
  // is waiting.
  //
  // **The order is the meaning, which is why they share one colour.** Giving the
  // two lamps different hues would be inventing a key nobody was handed — the board
  // carries no words and no legend, so a second colour would be a caption in
  // disguise. Filling left to right as the loop advances says the same thing with
  // nothing to learn.
  //
  // The load lamp is the one that was missing, and what it answers is a real gap:
  // a press with a full hopper looked exactly like a press with an empty one, so
  // the only evidence the feed had worked was that the tray was no longer on the
  // desk — an absence, which is the weakest signal a room can give.
  // Bezel included they span 70–86 down, which is eight clear of the panel's top
  // edge and five of the plunger's well. Small on purpose: at this size they read
  // as indicator lamps rather than as two more buttons, which matters on a panel
  // whose only button is the one thing that must not be mistaken for anything else.
  //
  // **They used to sit directly over the edges of the plunger's collar**, which was
  // a nicety of the round drawing and is not one of the bar's — the bar is wider
  // than the pair by a distance, so the lamps now sit over its face rather than
  // over its ends. That is the better relationship anyway: the readout is *on* the
  // control's own width instead of bracketing it, and the reason the lamps are no
  // longer at risk of being read as buttons is that the button is now visibly
  // several times their size.
  static LAMPS = { y: 78, radius: 5, gap: 32 };
  static LAMP_CENTRE = 200;

  // The plinth the machine stands on, and the panel gap above it. Character
  // rather than information — a blocked-colour box with nothing on its face reads
  // as a box — and both are marks rather than shading, which is the rule this
  // whole room is drawn under.
  static PLINTH = { top: 154, height: 18 };

  // Centred in the twelve pixels the panel's bottom edge (142) and the plinth (154)
  // leave between them. It is the last thing on this face with any room, and if
  // anything on the panel grows again this is what goes.
  static SEAM_Y = 148;

  // What the press does while it prints. It is a *machine working*, said the only
  // way a still drawing can say it: the plunger goes down and stays down, the lamp
  // beats, and the whole chassis shivers on its feet.
  static PRINT = { beats: 3, beatMs: 190, shudder: 2.5 };

  // **How much of the machine can be touched to open it: the deck, and nothing
  // else.** The lid lies there, and the front face below it belongs to the notches
  // and the control panel — a grip reaching over those would take taps meant for
  // the machine's own openings. Six past the deck's own edge so the target
  // includes the joint rather than stopping exactly on it.
  static GRIP_HEIGHT = Printer.DECK + 6;

  // The attention ring, for a request that asked to teach. The same statement
  // `VariableLegend` and the retired docket both made — swell outward and fade.
  //
  // **It rings the lid, not the chassis.** It used to surround the whole machine,
  // which said *this thing is what to touch* about an object three-quarters of
  // which does nothing when you touch it — the pulse and the hit area disagreed,
  // and the pulse was the one making the promise. It is drawn off `GRIP_HEIGHT`
  // rather than off a second number, so the ring is the target: move the grip and
  // the ring follows it, and the two can never come apart again.
  static PULSE = { scale: 1.09, ms: 640, gapMs: 340, alpha: 0.8 };
  static PULSE_WIDTH = 2.6;

  // **Two things on this press can be asked for, and the ring is the same drawing
  // round either.** The lid, for a player who has never opened a machine before;
  // and the plunger, which is the one gesture in the room that is a *press* — the
  // ring and the two arrows all teach drags, and until this existed the only thing
  // asking for the button was a lamp beside it and a line of dialogue over it.
  //
  // **A part per ring rather than a second method**, for the reason `DebugButton`
  // takes one `glyph` rather than a flag per mark: two `pulseLid`/`pulsePlunger`
  // pairs would be mutually exclusive by convention, and this way the loop, the
  // timing and the stop are written once.
  //
  // The boxes are the **targets**, not decorations near them. The lid's is
  // `GRIP_HEIGHT` — the same rectangle that opens the case, so the ring cannot
  // drift off what it promises — and the plunger's is the well, which is the
  // visible edge of the control (the cap stands inside it, and a ring drawn round
  // the cap alone would sit *inside* a hole and read as a lamp bezel).
  //
  // `spread` differs because the room around them does: the lid has the whole desk
  // to swell into, while the well has eight pixels of panel each side, five below,
  // and the lamps' bezels five above. **Two**, and the number is measured rather
  // than chosen: the stroke is 2.6 wide and centred on the path, so at two the
  // resting ring runs 87.7–142.3 against bezels ending at 86 and a panel ending at
  // 142 — the tightest it goes without touching either. At four it touched both.
  // The *swell* crosses all of it, and should: it is a mark radiating off the
  // control, not a second outline drawn on the machine.
  static PART = { LID: 'lid', PLUNGER: 'plunger' };

  static RING = {
    [Printer.PART.LID]: {
      x: 0,
      y: 0,
      width: Printer.WIDTH,
      height: Printer.GRIP_HEIGHT,
      spread: 12,
      corner: 6,
    },
    [Printer.PART.PLUNGER]: { ...Printer.PLUNGER.well, spread: 2, corner: 12 },
  };

  // ------------------------------------------------------------ the states
  //
  // Five, and the order is the loop: nothing in it, something in it, standing
  // open on the drawing, shut with plans that have been run, and printed.
  static STATE = {
    EMPTY: 'empty',
    LOADED: 'loaded',
    OPEN: 'open',
    ARMED: 'armed',
    PRINTED: 'printed',
  };

  constructor() {
    super();

    this._state = Printer.STATE.EMPTY;
    this._angle = 0;

    // Which parts are ringing. A set rather than a flag, because there are two of
    // them and `stopPulse` has to be able to end one without ending the other.
    this._pulsing = new Set();

    this._body = new Graphics();
    this.addChild(this._body);
    this._drawBody();

    // **The lid goes on top of the chassis, and it has to.** The obvious reading
    // is that an open lid stands *behind* the machine and should be drawn first —
    // but the same plate lies **on the deck** when the case is shut, and the deck
    // is an opaque fill from the hinge line down. Drawn underneath, a closed lid is
    // simply painted out, and so is every frame of the swing until the plate
    // crosses edge-on. Drawn on top it costs nothing: past edge-on the lid is
    // entirely above the hinge, where there is no chassis to cover.
    this._lid = new Graphics();
    this.addChild(this._lid);

    this._platen = this._buildPlaten();
    this.addChild(this._platen);

    this._controls = this._buildControls();
    this.addChild(this._controls);

    // **Built after the controls and the lid**, so a ring is over whatever it is
    // ringing. Both exist from the first frame at zero alpha; a pulse is a tween
    // on something already there rather than a thing that gets made.
    this._rings = Object.fromEntries(
      Object.entries(Printer.RING).map(([part, box]) => [part, this._buildRing(box)]),
    );

    // The whole case is the target, not a button on it. A machine you open is
    // opened by touching the machine.
    this._lidGrip = this._buildLidGrip();

    this._drawLid(0);
    this._syncControls();
  }

  get state() {
    return this._state;
  }

  get open() {
    return this._state === Printer.STATE.OPEN;
  }

  // Whether the drawing inside the case is currently being shown. Not the same
  // question as `open`: the case passes through edge-on part-way through its
  // swing, and until it is past that the platen has no face turned towards us.
  // Nothing in the game asks — the lift happens at rest — but `test/printer.js`
  // scrubs the angle by hand and needs to know when there is a rectangle to mark.
  get showingPlaten() {
    return this._platen.visible;
  }

  // ------------------------------------------------------------- the drawing

  // The chassis: a deck seen at a grazing angle, a front face under it, a notch
  // cut into each end, and a plinth along the bottom. **Cool gray throughout, and
  // that is the point** — the wall, the sill and the desk are warm taupe, and a
  // machine painted in the room's own browns reads as furniture rather than as the
  // thing you operate. See `PRESS` in `theme.js`.
  //
  // Flat blocked colour, and no shading anywhere: this room states depth with
  // edges, and an appliance is no exception.
  _drawBody() {
    const { WIDTH: w, DECK, FACE, PLINTH, SEAM_Y } = Printer;
    const g = this._body;

    g.clear();

    // A contact shadow on the desk, which is the only thing standing the machine
    // on a surface — nothing on this board has a floor, so weight is stated the
    // way the desk states its own edge: with a mark, not with a gradient.
    g.roundRect(8, DECK + FACE - 6, w - 16, 12, 4).fill({ color: 0x000000, alpha: 0.24 });

    // The deck. The face turned up towards the window, so it takes the lighter of
    // the shell's two values — the same relationship the desk's surface has to its
    // front.
    g.rect(0, 0, w, DECK).fill(theme.pressLight);

    // The front face, a stop below it.
    g.rect(0, DECK, w, FACE).fill(theme.press);

    // Where the deck turns down into the face. The one hard edge on the chassis,
    // for the reason `Desk.BACK_EDGE_WIDTH` exists: two planes close in value need
    // a line to say they are two.
    g.moveTo(0, DECK).lineTo(w, DECK).stroke({ width: 2, color: theme.pressEdge });

    // A panel gap across the lower face. Quieter than the deck's own edge: it is a
    // seam in one surface, not two surfaces meeting.
    g.moveTo(0, SEAM_Y).lineTo(w, SEAM_Y).stroke({ width: 1.2, color: theme.pressEdge, alpha: 0.7 });

    // The plinth the shell sits on, and the feet under it.
    g.rect(0, PLINTH.top, w, PLINTH.height).fill(theme.pressShadow);

    for (const x of [16, w - 16 - 30]) {
      g.rect(x, PLINTH.top + PLINTH.height - 2, 30, 5).fill(theme.pressShadow);
    }

    this._drawNotch(g, true);
    this._drawNotch(g, false);
  }

  // One recess in one end of the chassis, drawn from its **outside** edge inward,
  // so the cut breaks the silhouette. `left` picks which end; everything else is
  // mirrored off that, which is what keeps the two openings the same opening.
  //
  // Square corners rather than rounded: a `roundRect` rounds all four, and the two
  // that meet the outside edge must not be rounded or the notch stops being flush
  // and starts being a rectangle sitting near the end.
  _drawNotch(g, left) {
    const { WIDTH: w, NOTCH } = Printer;

    const x = left ? 0 : w - NOTCH.width;
    const inner = left ? x + NOTCH.width : x;
    const floor = NOTCH.top + NOTCH.height;

    g.rect(x, NOTCH.top, NOTCH.width, NOTCH.height).fill(theme.pressShadow);

    // The lip along the floor, catching the window the way the sill does.
    g.moveTo(x, floor)
      .lineTo(x + NOTCH.width, floor)
      .stroke({ width: 2, color: theme.pressLight, alpha: 0.8 });

    // The inner wall — the one face of the recess turned towards us. It is what
    // gives the cut a depth rather than a hole's worth of black.
    g.moveTo(inner, NOTCH.top)
      .lineTo(inner, floor)
      .stroke({ width: 2, color: theme.pressDeep });

    // And the shadow the shell casts into it from above.
    g.rect(x, NOTCH.top, NOTCH.width, 3).fill({ color: 0x000000, alpha: 0.35 });
  }

  // **One number decides the whole swing**: where the lid's front edge lands.
  //
  // The plate is rigid and hinged at the origin. Shut, it lies in the deck's own
  // plane and so reads only `DECK_FORESHORTEN` of its true length, extending
  // *forward* — down the screen. Upright it faces us square and reads its whole
  // length, extending *up*. Between the two it sweeps through edge-on, which is
  // where the sign flips, and that is exactly what a lid does.
  _frontEdge(angle) {
    const { LID_LENGTH: length, DECK_FORESHORTEN: k } = Printer;
    return k * length * Math.cos(angle) - length * Math.sin(angle);
  }

  _drawLid(angle) {
    if (this.destroyed) return;

    this._angle = angle;

    const { WIDTH, LID_WIDTH, LID_LENGTH, BEZEL } = Printer;
    const left = (WIDTH - LID_WIDTH) / 2;
    const front = this._frontEdge(angle);

    const g = this._lid;
    g.clear();

    // The plate, from the hinge to wherever its front edge currently is. `front`
    // is negative once the case is past edge-on, so the same rectangle is drawn
    // above the hinge without a second case.
    const top = Math.min(0, front);
    const depth = Math.abs(front);

    // Shut, we are looking at the lid's *back*; open, at its inside. They are
    // different surfaces and they take different values — a case that kept one
    // colour through the swing reads as a flap rather than as a lid. Shut it is
    // shell, continuous with the deck it is lying on; open it is the dark bezel
    // holding the paper, which is what makes the platen read as *inside* something.
    const shut = front > 0;

    g.rect(left, top, LID_WIDTH, depth).fill(shut ? theme.pressLight : theme.pressFrame);
    g.rect(left, top, LID_WIDTH, depth).stroke({ width: 2, color: theme.pressEdge });

    // **The grab lip, and only while it is shut.** A closed lid that is exactly the
    // deck's own colour with a seam round it says *panel*; a lip along its front
    // edge says *this comes up*. It is the one affordance on the chassis that is
    // not a control, and it is a shape rather than a caption, which is the rule.
    if (shut && depth > 4) {
      const lipInset = LID_WIDTH * 0.36;
      g.moveTo(left + lipInset, front)
        .lineTo(left + LID_WIDTH - lipInset, front)
        .stroke({ width: 3.5, color: theme.pressEdge });
    }

    // The platen inside it. The bezel foreshortens with the plate, so the frame
    // stays an even margin at every angle instead of the drawing crawling out of
    // it as the case comes up.
    const shrink = depth / LID_LENGTH;
    const inset = BEZEL * shrink;

    this._platen.visible = !shut && depth > 1;

    if (this._platen.visible) {
      this._platen.position.set(left + BEZEL, top + inset);
      this._platen.scale.set(1, Math.max(0.001, shrink));
    }
  }

  // ------------------------------------------------------------- the platen
  //
  // **What is drawn inside the case is the board, in miniature**, and it has to
  // be: the lift grows this rectangle into the whole schematic, and that only
  // reads as opening a case if the small thing and the big thing are the same
  // thing. The composition is the opening board and nothing else — paper, a ruled
  // border, the run, whatever the work order put on it, and an empty station
  // beside the cargo, because that is what an unbuilt chain looks like.
  //
  // Deliberately no machine on it. The player has not placed one yet, and a case
  // showing one would be a picture of an answer.
  _buildPlaten() {
    const platen = new Container();
    platen.eventMode = 'none';

    this._platenInk = new Graphics();
    platen.addChild(this._platenInk);

    this._paintPlaten();

    return platen;
  }

  // Authored against a 128 × 80 box — the board's own proportions — and scaled to
  // whatever `PLATEN_WIDTH` is, the way `MachineDrawing` authors against its
  // NOMINAL. One ratio serves both axes because the box and the platen are the
  // same shape; that is the point of authoring in the board's proportions rather
  // than in a square.
  static NOMINAL = { width: 128, height: 80 };

  static BORDER_INSET = 10;
  static OUTLINE_WIDTH = 1.6;

  // The run, in NOMINAL units. Drawn the way `ConveyorBelt` draws it — a closed
  // stadium wrapped around a barrel at each end, with the **deck as its top
  // edge** — because that is the silhouette the case opens onto.
  static RUN = { left: 16, right: 112, deck: 52, radius: 8, barrel: 5.6 };

  // What stands on it. `max` is a cap on the *drawing*, not on the request: three
  // boxes says "a row of this kind" and a fourth says nothing a third did not.
  static CARGO = { box: 14, max: 3 };

  static STATION = { width: 26, height: 22, gap: 4 };

  // What the case has in it, so the drawing inside is a drawing of *this* job.
  // Takes a `{ crates, units }` collection — the request's `in`, which is exactly
  // what will be standing in the run's first cell when the sheet comes up.
  setCargo(contents) {
    this._cargo = contents ?? null;
    this._paintPlaten();
  }

  _paintPlaten() {
    const { PLATEN_WIDTH: width, PLATEN_HEIGHT: height, NOMINAL, BORDER_INSET, OUTLINE_WIDTH } = Printer;

    const ratio = width / NOMINAL.width;
    const inset = BORDER_INSET * ratio;

    const g = this._platenInk;
    g.clear();

    g.rect(0, 0, width, height).fill(theme.sheet);
    g.rect(0, 0, width, height).stroke({ width: OUTLINE_WIDTH * ratio, color: theme.line });

    // The sheet's own ruled border, at this size just a second rectangle.
    g.rect(inset, inset, width - inset * 2, height - inset * 2)
      .stroke({ width: 0.8 * ratio, color: theme.line, alpha: theme.frameAlpha });

    this._paintRun(g, ratio);
  }

  _paintRun(g, ratio) {
    const { RUN, CARGO, STATION } = Printer;
    const at = (n) => n * ratio;

    const deck = at(RUN.deck);
    const radius = at(RUN.radius);
    const left = at(RUN.left);
    const right = at(RUN.right);

    // Paper-filled for the same reason the real belt is: the loop's interior is
    // frame, not background.
    g.roundRect(left, deck, right - left, radius * 2, radius).fill(theme.sheet);
    g.roundRect(left, deck, right - left, radius * 2, radius)
      .stroke({ width: 0.9 * ratio, color: theme.line, alpha: 0.85 });

    for (const x of [left + radius, right - radius]) {
      g.circle(x, deck + radius, at(RUN.barrel))
        .stroke({ width: 0.7 * ratio, color: theme.line, alpha: 0.7 });
    }

    // The cargo stands in the first cell, which on the board starts a barrel's
    // radius in from the belt's own end — so it does here.
    const box = at(CARGO.box);
    let x = left + radius;

    for (const crate of this._cargoKinds()) {
      this._paintCarrier(g, x, deck - box, box, crate, ratio);
      x += box;
    }

    // The station, if there is still room for one inside the run. A case whose row
    // fills the belt simply does not draw it — a dashed outline hanging off the
    // end would say there is a station there, and there would not be.
    const stationX = x + at(STATION.gap);
    const stationWidth = at(STATION.width);

    if (stationX + stationWidth <= right - radius) {
      this._paintStation(g, stationX, deck - at(STATION.height), stationWidth, at(STATION.height), ratio);
    }
  }

  // `true` for a crate and `false` for a unit — crates first and units after,
  // which is a `Consist`'s own order, so the little row reads the way the big one
  // will. Counts are floored and their signs dropped: the platen is a picture of
  // *what kind of thing this job is about*, and the note lying on the desk is
  // where the value is actually said.
  _cargoKinds() {
    const { crates = 0, units = 0 } = this._cargo ?? {};

    return [
      ...Array(Math.floor(Math.abs(crates))).fill(true),
      ...Array(Math.floor(Math.abs(units))).fill(false),
    ].slice(0, Printer.CARGO.max);
  }

  // One box standing on the deck, told apart by the mark that survives at this
  // size: a crate keeps the single diagonal brace, a unit its hatched face. The
  // same judgement `MultiplicationWindow.paintMark` makes at the same sort of
  // scale, and what the retired docket drew.
  _paintCarrier(g, x, y, size, crate, ratio) {
    const detail = 0.8 * ratio;

    if (crate) {
      g.moveTo(x, y + size)
        .lineTo(x + size, y)
        .stroke({ width: detail, color: theme.line, cap: 'round' });
    } else {
      UnitTile.hatchSquare(g, x, y, size, {
        lean: UnitTile.LEAN.RISING,
        step: size / 3,
        width: detail,
        color: theme.line,
        alpha: 0.6,
      });
    }

    g.rect(x, y, size, size).stroke({ width: 1 * ratio, color: theme.line });
  }

  // An empty station: the dashed outline `Dropzone` draws on the sheet, said in
  // the dashes `CutMarks` already owns rather than in a second dash routine.
  _paintStation(g, x, y, width, height, ratio) {
    CutMarks.dashedLine(g, x, y, x + width, y);
    CutMarks.dashedLine(g, x + width, y, x + width, y + height);
    CutMarks.dashedLine(g, x + width, y + height, x, y + height);
    CutMarks.dashedLine(g, x, y + height, x, y);

    g.stroke({ width: 0.8 * ratio, color: theme.line, alpha: 0.75 });
  }

  // ------------------------------------------------------------- the controls

  // The control panel, in chassis-local coordinates — the container is at the
  // origin and every number in `PANEL`, `LAMP` and `PLUNGER` is absolute.
  _buildControls() {
    const { PANEL, PLUNGER } = Printer;

    const controls = new Container();

    // The inset the two controls are mounted on. Dark, like the notches, because
    // it is the same kind of thing: a place where the shell is cut away.
    const panel = new Graphics()
      .roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, PANEL.corner)
      .fill(theme.pressDeep);
    panel
      .roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, PANEL.corner)
      .stroke({ width: 1.5, color: theme.pressShadow });
    controls.addChild(panel);

    this._lamp = new Graphics();
    controls.addChild(this._lamp);
    this._drawLamps({ loaded: false, ready: false });

    // **The plunger is three parts and only one of them moves.** The well is a
    // hole in the panel and the body is bolted into it; both stay put, and the cap
    // slides down the body — so what a press changes is *how much wall is
    // showing*, which is the whole of why the travel reads. Drawing all three into
    // one Graphics and nudging it would move the hole as well, which is a button
    // sinking into a shell rather than a button being pressed.
    //
    // The container is at the origin and everything in it is authored in the
    // panel's absolute coordinates, like the rest of this face.
    this._plunger = new Container();
    controls.addChild(this._plunger);

    const { well, body } = PLUNGER;

    this._plunger.addChild(
      new Graphics()
        .roundRect(well.x, well.y, well.width, well.height, well.corner)
        .fill(theme.pressShadow)
        .roundRect(body.x, body.y, body.width, body.height, body.corner)
        .fill(theme.pressEdge),
    );

    this._plungerCap = new Graphics()
      .roundRect(body.x, body.y, body.width, PLUNGER.capHeight, body.corner)
      .fill(theme.pressLight)
      .roundRect(body.x, body.y, body.width, PLUNGER.capHeight, body.corner)
      .stroke({ width: 1.5, color: theme.pressShadow });

    // One incised line on the cap, which is what a thing meant to be pushed has on
    // it. It follows the cap's own shape rather than being a circle on a slab. No
    // glyph: a press says what it is by being proud and sunk in a well.
    this._plungerCap
      .roundRect(
        body.x + PLUNGER.crownInset,
        body.y + PLUNGER.crownInset,
        body.width - PLUNGER.crownInset * 2,
        PLUNGER.capHeight - PLUNGER.crownInset * 2,
        body.corner - 3,
      )
      .stroke({ width: 1.2, color: theme.pressEdge, alpha: 0.9 });

    // **Up is `-lift` and pressed is zero**, so the cap is authored where it lands
    // and the rest position is the offset. `print` tweens between the two and has
    // no second opinion about where "down" is.
    this._plungerCap.y = -PLUNGER.lift;
    this._plunger.addChild(this._plungerCap);

    this._plunger.on('pointertap', () => {
      if (this._state === Printer.STATE.ARMED) this.emit('printpressed', this);
    });

    return controls;
  }

  // Both lamps in one `Graphics`, redrawn together, because they are one readout:
  // what the panel says is the *pair*, and a state that set one without the other
  // would be a readout that could be caught half told.
  _drawLamps({ loaded, ready }) {
    const { LAMPS, LAMP_CENTRE } = Printer;
    const g = this._lamp;

    g.clear();

    const half = LAMPS.gap / 2;

    for (const [x, lit] of [[LAMP_CENTRE - half, loaded], [LAMP_CENTRE + half, ready]]) {
      // The bezel first, so an unlit lamp is still visibly a lamp rather than a
      // gap in the panel — dark is a *state* here, not an absence.
      g.circle(x, LAMPS.y, LAMPS.radius + 3).fill(theme.pressShadow);
      g.circle(x, LAMPS.y, LAMPS.radius).fill(lit ? theme.pressLamp : theme.pressEdge);
    }
  }

  // The case as one target: the deck, which is where the lid is lying. Invisible —
  // what says "this can be opened" is the lid's own grab lip, plus the ring when a
  // request asks to teach.
  //
  // **`GRIP_HEIGHT` is the one number for this**, and the ring reads it too. The
  // target used to be stated here and the ring drawn off the whole chassis, which
  // is how they came to disagree — the pulse promised a machine you could touch
  // anywhere and only the deck answered.
  _buildLidGrip() {
    const { WIDTH: w, GRIP_HEIGHT } = Printer;

    const grip = new Graphics().rect(0, 0, w, GRIP_HEIGHT).fill(0xffffff);
    grip.alpha = 0;
    grip.eventMode = 'none';
    grip.cursor = 'pointer';
    this.addChild(grip);

    grip.on('pointertap', () => {
      if (this._state === Printer.STATE.LOADED) this.emit('caseopened', this);
    });

    return grip;
  }

  // Authored about the **grip's** own centre so `scale` grows it outward from the
  // middle of the thing it is about — the same reason `convertVariable` swaps a
  // carrier's pivot before pulsing, solved here by drawing about the centre in the
  // first place.
  //
  // `GRIP_HEIGHT` and not `HEIGHT`: the ring says *touch this*, and what answers a
  // touch is the deck.
  // **Drawn about its own centre and then moved there**, because the swell is a
  // `scale` on the whole object: a ring drawn in place would grow out of its
  // top-left corner and walk off the thing it is ringing.
  _buildRing({ x, y, width, height, spread, corner }) {
    const reachX = width / 2 + spread;
    const reachY = height / 2 + spread;

    const ring = new Graphics()
      .roundRect(-reachX, -reachY, reachX * 2, reachY * 2, corner)
      .stroke({ width: Printer.PULSE_WIDTH, color: theme.pressRing });

    ring.position.set(x + width / 2, y + height / 2);
    ring.alpha = 0;
    ring.eventMode = 'none';
    this.addChild(ring);

    return ring;
  }

  // Which controls are live, in one place, so no transition has to remember to
  // dim something. Built on the same three things `DebugButton.enabled` manages —
  // hit-testing, cursor, and a wash — because a dead control that still lights up
  // under the pointer is worse than one that is merely dim.
  _syncControls() {
    const { STATE } = Printer;

    const canOpen = this._state === STATE.LOADED;
    this._lidGrip.eventMode = canOpen ? 'static' : 'none';

    const armed = this._state === STATE.ARMED;
    this._plunger.eventMode = armed ? 'static' : 'none';
    this._plunger.cursor = armed ? 'pointer' : 'default';
    this._plunger.alpha = armed ? 1 : 0.55;

    // **Loaded is "anything but empty", not "exactly LOADED".** The goods stay in
    // the machine for the whole of a job — through the case being opened, through
    // the print, and through a refusal — so the lamp saying they are in there has
    // to stay lit for all of it. Tying it to the one state that happens to be
    // *called* `LOADED` would blink it off the moment the case came up.
    this._drawLamps({ loaded: this._state !== STATE.EMPTY, ready: armed });
  }

  _setState(state) {
    this._state = state;
    this._syncControls();
  }

  // ---------------------------------------------------------------- the points
  //
  // Three places in the parent's coordinates, because everything that travels to
  // or from this machine is a sibling of it rather than a child.

  // The centre of one of the two notches, in chassis-local coordinates. Both
  // mouths come from here so they cannot drift apart, and so a change to `NOTCH`
  // moves the drawing and the travel together.
  static notchCentre(left) {
    const { WIDTH: w, NOTCH } = Printer;

    return {
      x: left ? NOTCH.width / 2 : w - NOTCH.width / 2,
      y: NOTCH.top + NOTCH.height / 2,
    };
  }

  // The hopper's mouth — the **left** notch, where the goods go in.
  hopperMouth() {
    const local = Printer.notchCentre(true);
    return { x: this.x + local.x, y: this.y + local.y };
  }

  // The delivery mouth — the **right** notch, where the print comes out.
  slotMouth() {
    const local = Printer.notchCentre(false);
    return { x: this.x + local.x, y: this.y + local.y };
  }

  // The centre of the drawing inside the open case. What the lift grows out of,
  // and what it shrinks back into — so the board leaves from and returns to the
  // machine it belongs to.
  //
  // **Read off the platen as it is actually standing**, not recomputed from the
  // angle. The lid opens a couple of degrees past upright, which foreshortens the
  // drawing very slightly *taller* than its authored height, and a second
  // derivation of that would be a second opinion about where the board starts
  // from. Only meaningful while the case is open, which is the only time anything
  // asks.
  platenCentre() {
    const { PLATEN_WIDTH: w, PLATEN_HEIGHT: h } = Printer;

    return {
      x: this.x + this._platen.x + w / 2,
      y: this.y + this._platen.y + (h * this._platen.scale.y) / 2,
    };
  }

  // Where a parcel has to be released to go in the hopper. A plain overlap test
  // against the mouth, like `Customer.accepts` — nothing on this path does an
  // equality check, so there is nothing for a fractional coordinate to break.
  //
  // **Measured off the notch and not off the chassis.** Reaching the full width of
  // the machine and then adding forgiveness on top of *that* leaves the accept box
  // ending within a nudge of where the tray is lying, and a parcel swallowed
  // because the player shifted it sixty pixels is worse than one that has to be
  // aimed. Notch plus reach on both axes is still generous — the whole left half of
  // the machine takes it — and it stops a hundred short of where the goods rest.
  accepts(parcel) {
    if (this._state !== Printer.STATE.EMPTY) return false;

    const centre = parcel.parent.toGlobal(parcel.centre());
    const local = this.toLocal(centre);

    const { NOTCH, HOPPER_REACH } = Printer;
    const mouth = Printer.notchCentre(true);

    return (
      Math.abs(local.x - mouth.x) <= NOTCH.width / 2 + HOPPER_REACH &&
      Math.abs(local.y - mouth.y) <= HOPPER_REACH
    );
  }

  // ---------------------------------------------------------------- the moves

  // Something went in. The parcel is the caller's to animate — it is a sibling,
  // and a machine that reached into the room to move things would be the room's
  // business done in the wrong place — so this is only the state and the
  // drawing's own acknowledgement.
  load(contents) {
    this.setCargo(contents);
    this._setState(Printer.STATE.LOADED);
  }

  // Back to nothing in it. A refusal does not empty the hopper — the goods are
  // still the customer's and still in the machine — so this is only called when
  // the job itself is over.
  reset() {
    this.stopPulse();
    this.setCargo(null);
    this._armed = false;
    this._drawLid(0);
    this._setState(Printer.STATE.EMPTY);
  }

  // **The swing.** `tween` writes numeric properties on whatever it is handed, so
  // the angle is carried on a small object with a setter that redraws — which is
  // how a drawing that is recomputed rather than transformed gets animated by the
  // one tween this codebase has.
  _swingTo(angle, ms) {
    const printer = this;
    const carrier = {
      _angle: this._angle,
      get angle() {
        return this._angle;
      },
      set angle(value) {
        this._angle = value;
        printer._drawLid(value);
      },
    };

    return tween(carrier, { angle }, ms, EASE.out);
  }

  async openCase() {
    if (this._state !== Printer.STATE.LOADED) return;

    this.stopPulse();
    this._setState(Printer.STATE.OPEN);

    await this._swingTo(Printer.OPEN_ANGLE, Printer.SWING_MS);
  }

  // Shut again. What it shuts into is whatever happened while it was open: a case
  // closed on plans that have been run is armed, and one closed on a chain nobody
  // drove is simply loaded again. Read off `arm` rather than passed, so a caller
  // cannot say one thing here and another there.
  async closeCase({ armed = this._armed } = {}) {
    await this._swingTo(0, Printer.SWING_MS);
    this._setState(armed ? Printer.STATE.ARMED : Printer.STATE.LOADED);
  }

  // **There are plans in it now.** Called the moment the chain is driven, which
  // happens while the case is still open — so this only latches, and `closeCase`
  // is what actually lights the plunger. Arming a machine whose lid is up would
  // put a live control under a drawing.
  arm() {
    this._armed = true;
  }

  disarm() {
    this._armed = false;
    if (this._state === Printer.STATE.ARMED) this._setState(Printer.STATE.LOADED);
  }

  // **The print was refused, and the goods were not.** What is undone is the run
  // and the sheet it came off, not the feed: the customer's own unit is still in
  // the hopper and the case is still shut on it, so the machine goes back to
  // exactly the state it was in before the plunger — something in it, nothing
  // worth running. Charging the player for the feed again would be charging them
  // for somebody else's mistake.
  reload() {
    this._armed = false;
    this._setState(Printer.STATE.LOADED);
  }

  get armed() {
    return Boolean(this._armed);
  }

  // **The press working.** The plunger goes down and stays down, the lamp beats,
  // and the chassis shivers — three ways of saying the same thing, because a
  // still drawing has no other way to say it and one of them alone reads as a
  // glitch.
  async print() {
    if (this._state !== Printer.STATE.ARMED) return;

    // **The ring asked for exactly this**, so it stops here rather than at the
    // verdict: a mark still pulsing over a button that has been pressed is asking
    // for something that already happened.
    this.stopPulse(Printer.PART.PLUNGER);

    const { PRINT, PLUNGER } = Printer;

    // **The cap goes down, not the whole control.** The well and the body are
    // bolted to the panel; what a press does is close the gap between the cap and
    // the wall it stands on.
    this._plunger.eventMode = 'none';
    await tween(this._plungerCap, { y: 0 }, 90);

    const home = this.x;

    // **The ready lamp beats; the load lamp does not.** What is flickering is the
    // machine *working*, which is the right-hand light's business — the left one is
    // saying the goods are inside, and that does not stop being true for half a
    // beat at a time.
    for (let beat = 0; beat < PRINT.beats; beat++) {
      this._drawLamps({ loaded: true, ready: false });
      await tween(this, { x: home - PRINT.shudder }, PRINT.beatMs / 2, EASE.linear);
      this._drawLamps({ loaded: true, ready: true });
      await tween(this, { x: home + PRINT.shudder }, PRINT.beatMs / 2, EASE.linear);
    }

    this.x = home;
    await tween(this._plungerCap, { y: -PLUNGER.lift }, 140);

    this._armed = false;
    this._setState(Printer.STATE.PRINTED);
  }

  // ---------------------------------------------------------------- the ring

  // Whether **anything** is ringing. Nothing asks which, and a caller that has to
  // name a part to find out is a caller that already knows.
  get pulsing() {
    return this._pulsing.size > 0;
  }

  // Rings until something stops it. **Deliberately open-ended** — a pulse is
  // asking for an action, so it runs until the action happens rather than for a
  // count of beats nobody chose.
  //
  // **The two parts ring independently**, and nothing stops both running at once —
  // the loop reads its own part's flag and no other. Nothing in the room does it
  // today (the lid's ring is stopped by the case opening, long before the plunger
  // can be armed), and the ordering that keeps that true is the state machine's
  // rather than this method's.
  async pulse(part = Printer.PART.LID) {
    const ring = this._rings[part];
    if (!ring || this._pulsing.has(part)) return;

    this._pulsing.add(part);

    const { scale, ms, gapMs, alpha } = Printer.PULSE;

    while (this._pulsing.has(part) && !this.destroyed) {
      ring.scale.set(1);
      ring.alpha = alpha;

      await Promise.all([
        tween(ring.scale, { x: scale, y: scale }, ms),
        tween(ring, { alpha: 0 }, ms),
      ]);

      if (!this._pulsing.has(part) || this.destroyed) break;
      await wait(gapMs);
    }

    if (!this.destroyed) ring.alpha = 0;
  }

  // **No argument stops everything**, which is what every caller outside this file
  // wants: they are ending the teaching, not silencing one ring.
  stopPulse(part = null) {
    for (const key of part ? [part] : Object.keys(this._rings)) {
      this._pulsing.delete(key);

      if (!this.destroyed) this._rings[key].alpha = 0;
    }
  }
}

// A bare wait. `utils/animate.js` has no equivalent, and one line here is cheaper
// than a second export nothing else asks for — the same call `SignalMast` makes.
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
