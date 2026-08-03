import { Container, Graphics } from 'pixi.js';
import { theme } from '../theme.js';
import { tween } from '../utils/animate.js';

// Whoever is at the glass. A blocked silhouette with a rim of the window's light
// on it — no face, no detail, no features.
//
// That is deliberate and temporary: the loop has to work before anyone is drawn.
// **All of the drawing lives in `_draw()`**, so the art pass is a rewrite of one
// method and no other file ever learns the figure's proportions.
//
// Local origin is the **floor line at the figure's centre**, so a customer takes
// `CUSTOMER.x, CUSTOMER.floorY` unmodified — the same bottom-centre convention a
// Crate uses to stand in a cell. The floor sits below the window's lower edge,
// so the wall crops them at the waist the way a service window does.
export class Customer extends Container {
  static HEIGHT = 360;
  static HALF_WIDTH = 104;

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
    const { HEIGHT: h, HALF_WIDTH: hw } = Customer;

    const body = new Graphics();

    // Shoulders and torso, widening toward the sill. Drawn up from the base, so
    // y runs from -h at the crown to 0 at the floor.
    body.poly([
      -hw * 0.74, -h * 0.7,
      -hw * 0.52, -h * 0.78,
      hw * 0.52, -h * 0.78,
      hw * 0.74, -h * 0.7,
      hw, 0,
      -hw, 0,
    ]);

    // The head, sunk into the shoulders — a coat collar, not a neck.
    body.circle(0, -h * 0.855, hw * 0.44);

    body.fill(theme.figure);
    this.addChild(body);

    // The rim the window's light puts on them. It is the only thing separating
    // the figure from the night behind, so it is not optional.
    const rim = new Graphics();
    rim.poly([
      -hw * 0.74, -h * 0.7,
      -hw * 0.52, -h * 0.78,
      hw * 0.52, -h * 0.78,
      hw * 0.74, -h * 0.7,
      hw, 0,
      -hw, 0,
    ]);
    rim.circle(0, -h * 0.855, hw * 0.44);
    rim.stroke({ width: 2, color: theme.figureEdge, alpha: 0.55 });
    this.addChild(rim);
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
