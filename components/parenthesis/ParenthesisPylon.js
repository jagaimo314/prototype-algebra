import { Container, Graphics } from 'pixi.js';
import { ConveyorBelt } from '../schematics/ConveyorBelt.js';
import { Crate } from '../units/Crate.js';
import { MachineDrawing } from '../machine/MachineDrawing.js';
import { MachineTile } from '../machine/MachineTile.js';
import { theme } from '../../theme.js';

// **A placed parenthesis, drawn as the thing that is in the way.**
//
// A bracket is a **barrier**: precedence has a `×` reaching back over the `+` on
// its left to fold its operand, and a closing bracket standing in the gap between
// them is what stops it. So the drawing is a tower standing in that gap — a coil
// on a plain column, footed well below the belt and standing well above the
// machines.
//
// **Local origin is the deck at the pylon's centreline**, the same datum every
// other thing on the run takes: a `ConveyorBelt`'s origin is its deck, a `Crate`
// stands on a cell centre. So a caller does `pylon.position.set(edge.x, BELT.deckY)`
// and has no arithmetic of its own.
//
// ----------------------------------------------------------------- three states
//
// **`ghost` is the tower as a dropzone.** Where a bracket *may* be placed, the run
// draws the tower that would land there: the same geometry at the same size, stroked
// and not filled, at `GHOST_ALPHA`. It is the board's oldest idiom — `Dropzone` draws
// an unoccupied station as an outline of what fits — applied to the one drawing that
// had been standing in for it. A dashed 30px mark under the belt said *here* about a
// 198px tower; an outline of the tower says *this*.
//
// **The fills are what go.** Every solid part carries `theme.sheet` so a placed pylon
// occludes what it stands in front of; a ghost must not occlude anything, because it
// is a statement about the paper rather than an object on it. Everything else — the
// broken rail, the winding, the flare — is drawn exactly as it will be, which is the
// whole point of showing it.
//
// **A ghost's alpha is on the container**, one assignment, rather than threaded
// through every stroke — which it can be precisely because a ghost has no fills to
// take down with it. A compact pylon fades the other way round; see below.
//
// ----------------------------------------------------------------- two sizes
//
// **`compact` is the pylon as it sits on the card**, before it has been placed — a
// stubby version of the same apparatus: the same sphere, the same winding, the same
// footing, with the **column cut to `COMPACT.columnHeight` and the neck taken out
// altogether**. 61.1 tall against the full 198.6, so two of them stand on a 168px
// card with room around them, and a player is holding a small drawing of exactly the
// thing they are about to put down. **A placed one is always full size** — the card's
// pair is a picture of the pair, not the pair itself.
//
// **A compact pylon's origin is its own base**, not the deck. That is the one place
// this class has two conventions, and it is unavoidable rather than sloppy: a run
// pylon takes the deck because the run *has* a deck and everything on it is measured
// from that line, and a card has no deck at all. `topOffset` and `pylonHeight` report
// the box either way, so a caller centring one on a card never has to know which mode
// it asked for.
//
// A compact pylon also **does not break its inner rail**. The break exists to let the
// shaft pass behind a conveyor, and there is no conveyor on a card — a gap there
// would just be a broken line.
//
// **And it is drawn in lighter ink than a placed one, with the parenthesis around it
// left at full weight.** The card has one job — say that *this tower is a
// parenthesis* — and it only does that if the mark reads first and the apparatus
// reads as what the mark is about. At equal weight the card is two drawings sharing a
// space. See `COMPACT.inkAlpha` against `BRACKET.alpha`, and `_inkAlpha` for why it is
// the **ink** that fades and never the object.
//
// **Everything is drawn in `theme.line`** — the sheet's own ink, the same black the
// belt and the machines are drawn in. Nothing in this family is the notation red any
// more; the card, the tower and the candidate outline are all this one colour, told
// apart by weight and by opacity.
//
// ------------------------------------------------------------------ the extent
//
// **The column is the anchor, and everything else is measured off it.** That is a
// change: the top used to be set from the machine hopper's mouth and the coil
// stretched to fill whatever was left between the two. It cannot be both — the coil
// is a fixed assembly now, so only one end may be independently pinned, and the
// column is the one that carries the meaning.
//
//   - **`COLUMN_RISE` above a machine's port stub** is where the column stops. The
//     stub's top is exactly `Crate.HEIGHT` above the deck, because the port is cut to
//     a crate (`MachineDrawing.PORT_HEIGHT`) and a crate stands on the deck — so the
//     stub runs the deck to one crate up and there is no arithmetic to get wrong.
//   - **The coil assembly sits on that**, as a fixed stack: primary, secondary,
//     neck, sphere. `topY()` is the column's top less `assemblyHeight()`, so the
//     tower's crown follows the column rather than the other way round and the
//     winding never resizes.
//   - **`FOOT_CLEARANCE` below the belt's band underside** is the footing.
//     `ConveyorBelt.OUTER_RADIUS * 2` is that underside — the same line
//     `MachineDrawing.RUN_BASE` takes a mounted machine's body down to, so the
//     pylon's foot, the belt's bottom and the machine's base are all measured from
//     one datum. It was deliberately *not* `ConveyorBelt.depth`, which used to include
//     the return rollers — those were slung under the middle of a span and never at the
//     ends, so a pylon standing at a join had nothing but band above its foot. **The
//     rollers are no longer drawn and `depth` is the band's underside**, so the two now
//     report the same number; this stays written out because the *reason* is still the
//     reason, and it is what makes the line right if the rollers ever come back.
//
// At the board's sizes: **109.6 above the deck, 52 above it for the column's top, 89
// below for the foot — 198.6 tall.**
//
// **The machine hopper no longer sets anything, and that is worth stating.** It used
// to: the top was 25 above the mouth. It now lands 50.1 above it, as a *consequence*
// of the column's rise and the assembly's height. `hopperClearance()` reports the
// number so the relationship stays checkable — the original reason for it holds
// (whatever else happens, the tower has to stand clear of the mouths, and it is the
// **mouth** and not the load standing in it, since a `+3` stacks three boxes 96px out
// of its throat and a pylon sized to those would be three times the height beside a
// `+3` that it is beside a `×2`).
//
// ------------------------------------------------------------------ the column
//
// **Two lines, and one of them is behind the belt.** The column is a plain shaft —
// no lattice, no hatching — drawn as its two edges. The **outer** rail (the left one
// on an opening bracket, the right one on a closing one) runs unbroken from the coil
// to the footing. The **inner** rail is drawn in two pieces with a gap over exactly
// the belt's own depth, from the deck down to the band underside.
//
// That gap is the whole of the depth: the pylon can then be drawn **frontmost**,
// over the belt and over the machines, and still read as a column the run passes
// *through* rather than one laid across it. One rail in front, one behind, and no
// masks, no reparenting and no second layer to keep in step.
//
// The alternative was putting the whole pylon under the machines, which worked for
// the belt and cost the drawing its front-ness everywhere else — a join is about
// three clear pixels wide, so any pylon behind a machine has half its shaft eaten by
// the outlet flange it is supposed to be blocking.
export class ParenthesisPylon extends Container {
  // How far the column stands above a machine's port stub, and how far the footing
  // stands below the belt's underside. These are the two numbers that set the
  // tower's length; everything else is a fixed assembly hanging off them.
  static COLUMN_RISE = 20;
  static FOOT_CLEARANCE = 45;

  // ------------------------------------------------------------- the assembly
  //
  // All in sheet pixels: a pylon is its own drawing at its own scale rather than
  // part of the machine's NOMINAL box.

  // The topload. A sphere rather than a torus — it is the smaller, quieter shape,
  // and at this size the torus's hole was the difference between reading as a ring
  // and reading as a smudge.
  static CROWN = { radius: 8 };

  // The stem under the sphere. Long enough to be a stand-off rather than a joint:
  // the sphere has to read as held clear of the winding, which is what a topload is.
  static NECK = { width: 4, height: 7.5 };

  // The secondary. **A fixed height**, so the winding never resizes when either
  // clearance moves — `topY()` absorbs the difference instead. `turnStep` fixes the
  // pitch and the turn count follows from the height (seven, at these numbers);
  // `bow` is the sag that makes each turn a cylinder rather than a rung.
  static COIL = { width: 13, height: 26, turnStep: 3.6, bow: 1 };

  // The primary: flat turns flaring out under the secondary, standing on the top of
  // the column. `width + spread * (turns - 1) * 2` comes to the footing's width,
  // which is what makes the whole tower one taper.
  static PRIMARY = { turns: 3, step: 2.7, width: 18, spread: 2 };

  // The shaft. Two rails and nothing between them.
  static COLUMN = { width: 10 };

  // The footing: a plate with two hold-down bolts. **The tie between a pair leaves
  // through its side** — see `ParenthesisLink` — so the plate is the last thing this
  // drawing has, and there is nothing below it.
  static FOOT = { width: 26, height: 6, bolt: 1.4, boltInset: 5 };

  // How faint a ghost is. Low enough to read as *not there yet* against the run's own
  // line work, high enough that five of them standing along a seven-cell run are still
  // five towers rather than a smudge.
  static GHOST_ALPHA = 0.2;

  // **The one a dragged card is actually about to land on.** Hover is decided the
  // same way a drop is — the nearest ghost to the card's own centre, in range on
  // both axes — so the highlight never promises an edge the drop itself would
  // refuse. Brighter than `GHOST_ALPHA` by enough to read as singled out among a
  // run of five without reading as a fourth, filled state.
  static GHOST_HOVER_ALPHA = 0.7;

  // **A placed pair, once the expression it encloses has run.** The tie and the
  // arc between a pair say the bracket is bolted apparatus and, while active, that
  // it is doing its job right now — and once the machines inside it are all spent
  // there is no more job to point at. The pair dims rather than vanishing, the
  // same reading `MachineTile.spend` gives a machine that has run: still standing,
  // still part of the expression, just no longer the thing the run's attention is
  // on.
  static RESOLVED_ALPHA = 0.3;

  // **The card's version.** Only the two heights that are *about the run* are cut:
  // the column, which exists to reach a deck that isn't there, and the neck, which is
  // the stand-off that gives the tower its height. Everything that says *what this
  // is* — sphere, winding, primary, footing — is untouched and full size, which is
  // what keeps the card a picture of the thing rather than a smaller different thing.
  // `inkAlpha` is the tower's line work on a card, against the parenthesis's own 0.9 —
  // see `_inkAlpha` for why it is the ink rather than the object, and `BRACKET` for
  // what the pair of numbers is for.
  static COMPACT = { columnHeight: 5, neckHeight: 0, inkAlpha: 0.6 };

  // **The parenthesis drawn around a compact pylon, and only around one.** A
  // stubby tower on a card is a *thing*; a `[` around it is what says the thing is a
  // **parenthesis**. In the run the pair says that for itself — two towers with a tie
  // between them, standing at either end of what they enclose — but a card has one
  // pylon on it and no span to read, so the bracket has to be drawn.
  //
  // **It is a mark now, and it used to be a construction line.** It was drawn thin,
  // squared and at a third opacity, on the argument that it was notation *behind* the
  // apparatus rather than a second object on the card. That argument was right about
  // what it *is* and wrong about what the card has to do: a parenthesis half lies in
  // the same tray row as machine cards carrying a bold operator plate, and a faint
  // hairline loses that competition outright — the one mark that says *this is a
  // parenthesis and not a small machine* was the quietest thing on the paper. It is
  // still behind the tower, and it still never appears on a placed pylon; it is drawn
  // first, so occlusion says "behind" and the ink no longer has to.
  //
  // **And it is a proper curve now, not a squared `[`.** A bracket and a parenthesis
  // are different marks and the run is going to need both eventually; more immediately,
  // a squared bracket around a squared-off tower reads as *more apparatus* — a frame
  // bolted round the thing — where a curve reads as writing laid over it. So one
  // quadratic bow per half: `(` on an opening pylon, `)` on a closing one.
  //
  // Three numbers describe it, all from the centreline:
  //   `reach`  where the curve's belly sits, clearing the widest part of the tower
  //            (the footing and the primary's last turn, both 26 across).
  //   `tuck`   how far the two ends come back **in** from that belly, which is the
  //            whole difference between a parenthesis and an arc. They tuck to inside
  //            the tower's own width, which is fine and is what the mark wants: they
  //            sit above the crown and below the footing, so there is nothing there
  //            to collide with.
  //   `pad`    how far clear of the tower's top and bottom the ends stand.
  static BRACKET = { reach: 21, tuck: 12, pad: 9, width: 2.4, alpha: 0.9 };

  // ------------------------------------------------------------ the three lines

  // **The top of a machine's port stub, which is one crate above the deck.**
  // `MachineDrawing.PORT_HEIGHT` is cut to `Crate.HEIGHT` and centred on the port
  // line, and the port line is half a crate above the deck — so the stub runs from
  // the deck to one crate up, exactly. Written that way rather than as
  // `portOffset() - PORT_HEIGHT / 2` because the two are equal by derivation and this
  // is the half that says why.
  static portTopY() {
    return -Crate.HEIGHT;
  }

  // Where the column stops and the coil begins.
  static columnTopY() {
    return ParenthesisPylon.portTopY() - ParenthesisPylon.COLUMN_RISE;
  }

  // Sphere, neck, secondary, primary — the fixed stack standing on the column.
  static assemblyHeight() {
    const { CROWN, NECK, COIL, PRIMARY } = ParenthesisPylon;
    return CROWN.radius * 2 + NECK.height + COIL.height + PRIMARY.turns * PRIMARY.step;
  }

  static topY() {
    return ParenthesisPylon.columnTopY() - ParenthesisPylon.assemblyHeight();
  }

  // The belt's band underside — the run's base line, the same one a mounted
  // machine's body stops on. The belt's *top* is the deck, which is `y = 0` here.
  static beltBottomY() {
    return ConveyorBelt.OUTER_RADIUS * 2;
  }

  static footY() {
    return ParenthesisPylon.beltBottomY() + ParenthesisPylon.FOOT_CLEARANCE;
  }

  static totalHeight() {
    return ParenthesisPylon.footY() - ParenthesisPylon.topY();
  }

  // A mounted machine's hopper mouth, measured from the deck. Negative: the
  // machine's top is above the deck. Half a crate plus the port line is how far the
  // tile's top stands above the deck (the placement rule in `SchematicScene`), and
  // the mouth is `hopperOffset()` back down from there.
  static hopperTopY() {
    return MachineTile.hopperOffset() - (Crate.HEIGHT / 2 + MachineTile.portOffset());
  }

  // **Reported, not set.** How far the crown stands clear of a machine's hopper
  // mouth. This used to be the input that fixed `topY()`; the column sets that now,
  // so this is the check rather than the cause — it must stay comfortably positive or
  // the tower is standing in a mouth.
  static hopperClearance() {
    return ParenthesisPylon.hopperTopY() - ParenthesisPylon.topY();
  }

  // ---------------------------------------------------- what a pair connects to

  // The centre of the sphere: where the arc between a pair is struck from.
  static crownY() {
    return ParenthesisPylon.topY() + ParenthesisPylon.CROWN.radius;
  }

  static crownRadius() {
    return ParenthesisPylon.CROWN.radius;
  }

  // Mid-height of the footing plate: where the tie between a pair leaves, so it
  // reads as coming *out of* the rectangle rather than hanging under it.
  static tieY() {
    return ParenthesisPylon.footY() - ParenthesisPylon.FOOT.height / 2;
  }

  // **The line weights are the machine's**, read off `MachineDrawing` rather than
  // chosen again — a pylon standing in the same run as a machine has to be drawn by
  // the same hand, and three more literals here is exactly how that stops being true.
  static _weights() {
    return {
      OUTLINE_WIDTH: MachineDrawing.OUTLINE_WIDTH,
      DETAIL_WIDTH: MachineDrawing.DETAIL_WIDTH,
      HAIRLINE_WIDTH: MachineDrawing.HAIRLINE_WIDTH,
    };
  }

  // `side` decides one thing: which of the column's two rails is the unbroken one.
  // The outer rail runs through — the left on an opening bracket, the right on a
  // closing one — so a pair leans away from what it encloses the way `[ ]` does.
  //
  // `compact` is the card's version — see the header.
  constructor({ side = 'left', compact = false, ghost = false } = {}) {
    super();

    this.side = side;
    this.compact = compact;
    this.ghost = ghost;
    this._hovered = false;

    if (ghost) this.alpha = ParenthesisPylon.GHOST_ALPHA;

    this.metrics = this._measure();
    this._draw();
  }

  // **Whether the card in hand is currently over this candidate.** A no-op on a
  // placed or compact pylon — only a ghost has two opacities to be between. The
  // caller decides *which* ghost that is (the same nearest-edge test the drop
  // itself makes); this only ever answers the one question of which alpha to wear.
  get hovered() {
    return this._hovered;
  }

  set hovered(hovered) {
    this._hovered = Boolean(hovered);
    if (!this.ghost) return;
    this.alpha = this._hovered ? ParenthesisPylon.GHOST_HOVER_ALPHA : ParenthesisPylon.GHOST_ALPHA;
  }

  // **A ghost is stroked and not filled**, so it states the shape without hiding what
  // it stands in front of. Every solid part asks this instead of calling `.fill()`
  // itself, which is the whole of the difference between the two states.
  _fill(graphics) {
    if (!this.ghost) graphics.fill(theme.sheet);
    return graphics;
  }

  // **The stroke options every part of the tower asks for**, the way every solid part
  // asks `_fill` — one place decides what the ink is, so a state that changes it does
  // not have to be threaded through nine call sites by hand.
  //
  // Callers pass width and caps and get colour and alpha; anything they set
  // explicitly wins, which is how `_drawBracket` keeps its own opacity while
  // everything else takes the tower's.
  _ink(options) {
    return { color: theme.line, alpha: this._inkAlpha, ...options };
  }

  // **A compact tower is drawn in lighter ink than a placed one, and the parenthesis
  // around it is not.** The card has one job — say that *this tower is a
  // parenthesis* — and it only does that if the mark reads first and the apparatus
  // reads as what the mark is about. At equal weight the card is two drawings sharing
  // a space; at 0.6 against the bracket's 0.9 it is one statement with a subject.
  //
  // **It is the ink and not the object.** Fading the container would take the paper
  // fills with it, and those are what make the tower occlude itself — the crown's
  // sphere covering the neck, the footing covering the column's base — so a faded
  // *object* shows every joint it is supposed to hide. Pixi multiplies a container's
  // alpha into each child rather than compositing the group once, so there is no
  // version of that which works. Lightening the line work and leaving the paper opaque
  // is the same thing a draughtsman would do, and it costs nothing.
  get _inkAlpha() {
    return this.compact ? ParenthesisPylon.COMPACT.inkAlpha : 1;
  }

  // -1 for the left rail, +1 for the right. The outer rail is the one on the
  // bracket's own side.
  get _outerRail() {
    return this.side === 'right' ? 1 : -1;
  }

  // The drawing's own box, whichever mode it is in — so a caller centring one on a
  // card never has to know which origin convention it got.
  get pylonHeight() {
    return this.metrics.footBottom - this.metrics.top;
  }

  get topOffset() {
    return this.metrics.top;
  }

  // **Every line of the layout, in one place, for both modes.** A run pylon is built
  // downward from the deck's derivations; a compact one is built upward from its own
  // base. Nothing in `_draw` knows which it got.
  _measure() {
    const { CROWN, NECK, COIL, PRIMARY, FOOT, COMPACT } = ParenthesisPylon;

    if (this.compact) {
      const neckHeight = COMPACT.neckHeight;
      const footBottom = 0;
      const footTop = footBottom - FOOT.height;
      const columnTop = footTop - COMPACT.columnHeight;
      const coilBottom = columnTop - PRIMARY.turns * PRIMARY.step;
      const coilTop = coilBottom - COIL.height;
      const crownBottom = coilTop - neckHeight;

      return {
        top: crownBottom - CROWN.radius * 2,
        crownBottom,
        coilTop,
        coilBottom,
        columnTop,
        footTop,
        footBottom,
        neckHeight,
        breaks: false,
      };
    }

    const top = ParenthesisPylon.topY();
    const crownBottom = top + CROWN.radius * 2;
    const coilTop = crownBottom + NECK.height;
    const footBottom = ParenthesisPylon.footY();

    // The primary runs from the coil's base to the column's top by construction —
    // `assemblyHeight` is the sum of exactly these parts, so the stack closes on
    // `columnTopY()` and nothing has to be nudged to make it meet.
    return {
      top,
      crownBottom,
      coilTop,
      coilBottom: coilTop + COIL.height,
      columnTop: ParenthesisPylon.columnTopY(),
      footTop: footBottom - FOOT.height,
      footBottom,
      neckHeight: NECK.height,
      breaks: true,
    };
  }

  // Bottom to top, so a paper fill always covers the joint it is standing on.
  _draw() {
    const m = this.metrics;

    // First, so every part of the tower stands in front of it — it is notation behind
    // the apparatus, not a frame around it.
    if (this.compact) this._drawBracket(m);

    this._drawColumn(m.columnTop, m.footTop, m.breaks);
    this._drawFoot(m.footTop);
    this._drawPrimary(m.coilBottom);
    this._drawCoil(m.coilTop, m.coilBottom);
    this._drawNeck(m.crownBottom, m.coilTop);
    this._drawCrown(m.top);
  }

  // **The depth trick.** The outer rail is one line from the coil to the footing.
  // The inner rail is the same line with the belt cut out of it — from the deck (the
  // belt's top surface, which is what `y = 0` is here) down to the band underside.
  // So the pylon can be drawn over everything and one of its two edges still passes
  // behind the run.
  //
  // **`breaks` is off on a compact pylon.** The gap exists to let the shaft pass
  // behind a conveyor; there is no conveyor on a card, so a gap there would just be a
  // broken line — and at a 5px column there is no room for a 44px one anyway.
  _drawColumn(top, bottom, breaks) {
    const { COLUMN } = ParenthesisPylon;
    const { OUTLINE_WIDTH } = ParenthesisPylon._weights();

    const half = COLUMN.width / 2;
    const outer = half * this._outerRail;
    const inner = -outer;

    const beltTop = 0;
    const beltBottom = ParenthesisPylon.beltBottomY();

    const rails = new Graphics();

    rails.moveTo(outer, top).lineTo(outer, bottom);

    if (breaks) {
      rails.moveTo(inner, top).lineTo(inner, beltTop);
      rails.moveTo(inner, beltBottom).lineTo(inner, bottom);
    } else {
      rails.moveTo(inner, top).lineTo(inner, bottom);
    }

    rails.stroke(this._ink({ width: OUTLINE_WIDTH, cap: 'butt' }));

    this.addChild(rails);
  }

  // The footing: a plate and two hold-down bolts. Paper-filled, so the tie running
  // between a pair — drawn *behind* the pylons — is covered at its ends and reads as
  // leaving through the plate's side.
  _drawFoot(top) {
    const { FOOT } = ParenthesisPylon;
    const { OUTLINE_WIDTH, DETAIL_WIDTH } = ParenthesisPylon._weights();

    const half = FOOT.width / 2;

    const plate = this._fill(new Graphics().rect(-half, top, FOOT.width, FOOT.height));
    plate
      .rect(-half, top, FOOT.width, FOOT.height)
      .stroke(this._ink({ width: OUTLINE_WIDTH, join: 'round' }));

    const bolts = new Graphics()
      .circle(-half + FOOT.boltInset, top + FOOT.height / 2, FOOT.bolt)
      .circle(half - FOOT.boltInset, top + FOOT.height / 2, FOOT.bolt)
      .stroke(this._ink({ width: DETAIL_WIDTH }));

    this.addChild(plate, bolts);
  }

  // Flat turns flaring outward as they go down, bridging the coil's width to the
  // column's. `top` is where the flare starts; the last turn lands on the column's
  // own top, which is what closes it off — nothing is drawn for that line, because
  // the column's rails already start there.
  _drawPrimary(top) {
    const { PRIMARY } = ParenthesisPylon;
    const { DETAIL_WIDTH } = ParenthesisPylon._weights();

    const turns = new Graphics();
    for (let i = 0; i < PRIMARY.turns; i++) {
      const y = top + PRIMARY.step * (i + 0.5);
      const half = PRIMARY.width / 2 + PRIMARY.spread * i;
      turns.moveTo(-half, y).lineTo(half, y);
    }
    turns.stroke(this._ink({ width: DETAIL_WIDTH, cap: 'round' }));

    this.addChild(turns);
  }

  // A paper-filled cylinder with its windings drawn as sagging hairlines. The sag is
  // the whole of the cylinder — flat rungs would be a ladder.
  _drawCoil(top, bottom) {
    const { COIL } = ParenthesisPylon;
    const { OUTLINE_WIDTH, HAIRLINE_WIDTH } = ParenthesisPylon._weights();

    const half = COIL.width / 2;

    const body = this._fill(new Graphics().rect(-half, top, COIL.width, bottom - top));
    this.addChild(body);

    const windings = new Graphics();
    for (let y = top + COIL.turnStep; y < bottom; y += COIL.turnStep) {
      windings.moveTo(-half, y).quadraticCurveTo(0, y + COIL.bow, half, y);
    }
    windings.stroke(this._ink({ width: HAIRLINE_WIDTH }));
    this.addChild(windings);

    // The former's own edges last, so the windings stop cleanly on them.
    const walls = new Graphics()
      .moveTo(-half, top)
      .lineTo(-half, bottom)
      .moveTo(half, top)
      .lineTo(half, bottom)
      .stroke(this._ink({ width: OUTLINE_WIDTH }));
    this.addChild(walls);
  }

  // **Nothing at all when the neck is zero.** A compact pylon stands its sphere
  // straight on the winding, so there is no stand-off to draw — and a zero-height
  // rect would still put two coincident hairlines on the joint.
  _drawNeck(top, bottom) {
    if (bottom - top <= 0) return;

    const { NECK } = ParenthesisPylon;
    const { DETAIL_WIDTH } = ParenthesisPylon._weights();

    const half = NECK.width / 2;

    const neck = this._fill(new Graphics().rect(-half, top, NECK.width, bottom - top));
    neck
      .moveTo(-half, top)
      .lineTo(-half, bottom)
      .moveTo(half, top)
      .lineTo(half, bottom)
      .stroke(this._ink({ width: DETAIL_WIDTH }));

    this.addChild(neck);
  }

  // **A curved parenthesis around the tower — compact only.** The belly bows out on
  // the pylon's own side and both ends tuck back in, so an opening pylon wears a `(`
  // and a closing one a `)`: the same `side` that decides which rail runs unbroken.
  //
  // **One quadratic, not two arcs meeting**, because that is one mark — and a curve
  // built from segments would need its joins reasoning about at every size the tower
  // is drawn at.
  //
  // **The control point is derived rather than eyeballed.** A quadratic sits at
  // `(P0 + 2C + P2) / 4` at its midpoint, so for the belly to land exactly on `reach`
  // with both ends at `end`, the control has to be pushed *past* it to `2·reach −
  // end`. That is what keeps `reach` meaning what its comment says it means: move the
  // ends and the belly stays where the tower needs it.
  _drawBracket(metrics) {
    const { BRACKET } = ParenthesisPylon;

    const belly = BRACKET.reach * this._outerRail;
    const end = belly - BRACKET.tuck * this._outerRail;
    const control = belly * 2 - end;

    const top = metrics.top - BRACKET.pad;
    const bottom = metrics.footBottom + BRACKET.pad;

    const bracket = new Graphics()
      .moveTo(end, top)
      .quadraticCurveTo(control, (top + bottom) / 2, end, bottom)
      .stroke({
        width: BRACKET.width,
        color: theme.line,
        alpha: BRACKET.alpha,
        cap: 'round',
      });

    this.addChild(bracket);
  }

  // The topload: a plain sphere, paper-filled so the arc struck between a pair tucks
  // behind it rather than crossing it.
  _drawCrown(top) {
    const { CROWN } = ParenthesisPylon;
    const { OUTLINE_WIDTH } = ParenthesisPylon._weights();

    const cy = top + CROWN.radius;

    const ball = this._fill(new Graphics().circle(0, cy, CROWN.radius));
    ball.circle(0, cy, CROWN.radius).stroke(this._ink({ width: OUTLINE_WIDTH }));

    this.addChild(ball);
  }
}
