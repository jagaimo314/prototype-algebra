import { Container, Sprite } from 'pixi.js';
import { tween } from '../../utils/animate.js';
import { loadArtwork, withArtwork } from '../../utils/artwork.js';

// Whoever is at the glass. A flat-colour illustration of a man in a suit,
// cropped at the chest by the wall in front of him.
//
// **All of the drawing lives in `_draw()`**, so the art pass is a rewrite of one
// method and no other file ever learns the figure's proportions. It used to be a
// blocked silhouette built from Graphics — hair, a collar and a tie stated as rim
// lines rather than gaps, because the only ground behind the figure is
// `theme.outside` and a hole cut in a person reads as a hole. That constraint
// goes with the drawing: the image carries its own values, and the booth's glass
// (drawn over the opening, in front of whoever is standing in it) is what settles
// it into the room.
//
// **The room is the only part of the board drawn from artwork.** Everything on
// the sheet draws itself from `theme.js`; this and the `Background` behind it are
// fetched. `utils/artwork.js` is the one module that knows how, and the figure
// arrives a frame or two after the scene is built unless someone has preloaded it
// — `booth.js` does, so the customer is there on the first paint.
//
// Local origin is the **floor line at the figure's centre**, so a customer takes
// `CUSTOMER.x, CUSTOMER.floorY` unmodified — the same bottom-centre convention a
// Crate uses to stand in a cell. The floor sits below the window's lower edge, so
// the wall crops the image at the chest the way a service window does — which is
// also what hides the fact that the source is a bust with a cut edge of its own.
export class Customer extends Container {
  // The box the image is fitted into, bottom-centre on the local origin. The fit
  // preserves the source's aspect, so these are a bound rather than a size: the
  // art is square today and lands on both.
  static HEIGHT = 360;
  static HALF_WIDTH = 180;

  // See main.js's SPLASH_TEXTURE comment: BASE_URL, not a bare absolute path —
  // `Assets.load` reads this at runtime, past where Vite's `base` rewriting reaches.
  static TEXTURE = `${import.meta.env.BASE_URL}assets/business_guy.png`;

  // How far past the silhouette a docket may be released and still count as
  // handed over. The same idea as Dropzone.FORGIVENESS: the target the hand aims
  // at is the person, not their outline.
  static REACH = 52;

  // How far off-centre they walk when arriving and leaving. Past the jamb, so
  // the wall takes them rather than them fading out.
  static WALK = 460;
  static WALK_MS = 520;

  static preload() {
    return loadArtwork(Customer.TEXTURE);
  }

  constructor() {
    super();

    withArtwork(this, Customer.TEXTURE, this._draw);
  }

  // Everything below here is the art pass's to replace.
  _draw(texture) {
    const { HEIGHT: h, HALF_WIDTH: hw } = Customer;

    const figure = new Sprite(texture);

    // Bottom-centre, so the image stands on the local origin the way the drawn
    // figure did — and so its lower edge is well below the sill whatever the
    // source's aspect turns out to be.
    figure.anchor.set(0.5, 1);

    // Contain rather than stretch: the box states how much room the figure has,
    // and the art keeps its own proportions inside it.
    figure.scale.set(Math.min((hw * 2) / texture.width, h / texture.height));

    this.addChild(figure);
  }

  // Where a docket has to be released to count as handed over.
  //
  // A plain overlap test against the figure, and **not** the rounded origin
  // Dropzone reports. Dropzone rounds because machineAdjacency.js compares tile
  // edges with `===`; nothing on the delivery path does an equality test, so
  // there is nothing here for a fractional coordinate to break.
  // **`tileHeight` where there is one.** Every tile on this board is square
  // except the two that are not — a mounted `MachineTile`, and the `Parcel` the
  // goods travel in — and both carry their height under that name. Measuring a
  // 116 × 80 tray off its width alone would put its "centre" fourteen pixels
  // below the middle of it, which is a hand's worth of reach on the one gesture
  // that cannot be taken back.
  accepts(item) {
    const centre = item.parent.toGlobal({
      x: item.x + item.unitSize / 2,
      y: item.y + (item.tileHeight ?? item.unitSize) / 2,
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
