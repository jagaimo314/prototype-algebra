import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';
import { tween } from '../../utils/animate.js';

// Whoever is at the glass. A blocked silhouette with a rim of the window's light
// on it — hair, a collar and a tie, and no face.
//
// **All of the drawing lives in `_draw()`**, so the art pass is a rewrite of one
// method and no other file ever learns the figure's proportions.
//
// One rule the drawing follows and shouldn't stop: **every mark inside the
// silhouette is a rim line, never a gap.** The reference this figure is built
// from is a badge icon, which states hair, collar and tie as negative space —
// its own ground colour showing through the figure. There is no ground behind
// this one but `theme.outside`, the night, so the same shapes cut as holes read
// as holes punched in the person rather than as a suit.
//
// Local origin is the **floor line at the figure's centre**, so a customer takes
// `CUSTOMER.x, CUSTOMER.floorY` unmodified — the same bottom-centre convention a
// Crate uses to stand in a cell. The floor sits below the window's lower edge,
// so the wall crops them at the waist the way a service window does.
export class Customer extends Container {
  static HEIGHT = 360;
  static HALF_WIDTH = 104;

  // The window's light on them, and now every fold drawn in it too. One style
  // for all of it: the silhouette's edge and the marks inside it are the same
  // light falling on the same coat, so they are the same line.
  static LINE = { width: 2, color: theme.figureEdge, alpha: 0.55 };

  // How far past the silhouette a docket may be released and still count as
  // handed over. The same idea as Dropzone.FORGIVENESS: the target the hand aims
  // at is the person, not their outline.
  static REACH = 52;

  // How far off-centre they walk when arriving and leaving. Past the jamb, so
  // the wall takes them rather than them fading out.
  static WALK = 460;
  static WALK_MS = 520;

  constructor() {
    super();

    this._draw();
  }

  // Everything below here is the art pass's to replace.
  _draw() {
    const { HEIGHT: h, HALF_WIDTH: hw, LINE } = Customer;

    // The head, sunk into the shoulders — a coat collar, not a neck.
    const headY = -h * 0.855;
    const headR = hw * 0.44;

    // Where the coat opens: wide at the neck and converging downward. The apex
    // is put below the sill on purpose, so the wall cuts the V and the button it
    // would close at is never drawn.
    const collarY = -h * 0.73;
    const collarHalf = hw * 0.34;
    const collarApexY = -h * 0.1;

    const figure = new Graphics();

    // Shoulders and torso in one sweep from the sill up to the neck, rather than
    // the chamfered polygon this started as. A shoulder is a curve; the corners
    // only passed because the wall was cutting them off anyway. Drawn up from the
    // base, so y runs from -h at the crown to 0 at the floor.
    figure
      .moveTo(-hw, 0)
      .bezierCurveTo(-hw, -h * 0.52, -hw * 0.7, -h * 0.79, 0, -h * 0.79)
      .bezierCurveTo(hw * 0.7, -h * 0.79, hw, -h * 0.52, hw, 0)
      .closePath();

    figure.circle(0, headY, headR);

    // The rim the window's light puts on them. It is the only thing separating
    // the figure from the night behind, so it is not optional. Stroking straight
    // after the fill re-uses the path the fill was just handed, so the silhouette
    // is only written out once — it used to be spelled twice, on two Graphics.
    figure.fill(theme.figure).stroke(LINE);

    // The hairline. A line and not a parting, for the reason at the top of the
    // file: hair the colour of the night would be a hole in the head.
    figure
      .moveTo(-headR * 0.95, headY - headR * 0.3)
      .quadraticCurveTo(0, headY - headR * 0.02, headR * 0.95, headY - headR * 0.3)
      .stroke(LINE);

    // The lapels, meeting off-frame below the sill.
    figure
      .moveTo(-collarHalf, collarY)
      .lineTo(0, collarApexY)
      .lineTo(collarHalf, collarY)
      .stroke(LINE);

    // The tie: a knot at the neck and a blade below it, both closed so they read
    // as something lying on the shirt rather than as two more folds in the coat.
    // Both stay inside the lapels at every height — the blade is at its widest
    // where the V still has room for it.
    figure
      .poly([
        -hw * 0.055, collarY,
        hw * 0.055, collarY,
        hw * 0.08, collarY + h * 0.055,
        -hw * 0.08, collarY + h * 0.055,
      ])
      .poly([
        -hw * 0.065, collarY + h * 0.055,
        hw * 0.065, collarY + h * 0.055,
        hw * 0.105, collarY + h * 0.24,
        0, collarY + h * 0.28,
        -hw * 0.105, collarY + h * 0.24,
      ])
      .stroke(LINE);

    this.addChild(figure);
  }

  // Where a docket has to be released to count as handed over.
  //
  // A plain overlap test against the figure, and **not** the rounded origin
  // Dropzone reports. Dropzone rounds because machineAdjacency.js compares tile
  // edges with `===`; nothing on the delivery path does an equality test, so
  // there is nothing here for a fractional coordinate to break.
  accepts(item) {
    const centre = item.parent.toGlobal({
      x: item.x + item.unitSize / 2,
      y: item.y + item.unitSize / 2,
    });
    const local = this.toLocal(centre);

    const { HALF_WIDTH, HEIGHT, REACH } = Customer;

    return (
      Math.abs(local.x) <= HALF_WIDTH + REACH &&
      local.y <= REACH &&
      local.y >= -HEIGHT - REACH
    );
  }

  // Walks in from off-frame and stands at the glass. `home` is where they stand,
  // in the parent's coordinates.
  enter(homeX) {
    this.x = homeX - Customer.WALK;
    return tween(this, { x: homeX }, Customer.WALK_MS);
  }

  leave() {
    return tween(this, { x: this.x + Customer.WALK }, Customer.WALK_MS);
  }
}
