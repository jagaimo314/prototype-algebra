import { Container, Sprite } from 'pixi.js';
import { loadArtwork, withArtwork } from '../../utils/artwork.js';

// **DEPRECATED: nothing builds a Monitor any more.** The request is a note the
// customer hands through the window and leaves on the desk — a `RequestNote`, the
// same one the schematic pins in the sheet's corner — so the desk carries paper
// and nothing else, and `booth.js` no longer preloads `monitor.png`. `layout.js`
// keeps `MONITOR` marked deprecated beside it, for the derivation rather than the
// numbers.
//
// It is kept whole rather than deleted because the three facts below are
// *measurements off a file* — where the screen is inside the casing, where the
// casing is inside the image's box, and where the art stops and the drop shadow
// starts — and those cost an afternoon to take and nothing to keep. Everything
// below this line describes the live path it used to be on.
//
// ---------------------------------------------------------------------------
//
// The monitor on the desk, and the screen the request is written on.
//
// **This is where the request lives now.** It used to be a speech bubble floating
// over the opening — the customer saying what they wanted — and it is a terminal
// instead: the order has been taken and typed up, and what you read is the
// record of it rather than the person. The bubble's *content* is unchanged and
// still `RequestBubble`, drawn with `bubble: false` so it is the bare row with no
// body and no tail. A screen is already the thing containing it; a speech bubble
// drawn inside one would be saying the monitor was talking.
//
// It stands **in front of the wall and to the left of the customer**, on the desk
// — so it crops the window's left side the way a real object on a real desk
// would, which is most of what sells the room as a room. Local origin is the
// **base at the casing's centre**, the same bottom-centre convention the customer
// and a crate use, so it takes a point on the desk's surface unmodified.
//
// The art is an image (see [`../../utils/artwork.js`](../../utils/artwork.js)),
// which means the screen's position inside the casing is a property of a file
// rather than of this code. `SCREEN` is that measurement, held as fractions of
// the texture so it survives the drawn width changing.
export class Monitor extends Container {
  // See main.js's SPLASH_TEXTURE comment: BASE_URL, not a bare absolute path —
  // `Assets.load` reads this at runtime, past where Vite's `base` rewriting reaches.
  static TEXTURE = `${import.meta.env.BASE_URL}assets/monitor.png`;

  // How wide it is drawn. The height follows from the source's aspect — the box
  // is never stated on both axes, so the casing cannot be stretched.
  static WIDTH = 400;

  // The lit area, as fractions of the texture. **Measured off the source art**,
  // not chosen: the screen is a solid light rectangle at x 221–1314, y 104–678 of
  // a 1536 × 1024 image, with no other light pixels anywhere in it. If the file is
  // ever re-cut these four numbers move with it, and nothing else does.
  static SCREEN = { left: 0.1439, top: 0.1016, right: 0.8561, bottom: 0.6631 };

  // The casing's own left and right edges, as fractions of the texture's width.
  // **The art is inset from the file's box** — 151px of transparent margin on
  // each side of 1536 — so a monitor placed by its texture sits about forty drawn
  // pixels further in than it looks. `layout.js` reads this through
  // `leftEdgeOffset` to put the casing somewhere exact.
  static EDGES = { left: 0.0983, right: 0.9017 };

  // Where the casing's left edge falls relative to the origin, at a drawn width.
  // Negative, because the origin is the casing's centre.
  static leftEdgeOffset(width = Monitor.WIDTH) {
    return (Monitor.EDGES.left - 0.5) * width;
  }

  // Where the casing actually stands, as a fraction of the texture's height —
  // **not its bottom edge.** The solid art ends at y 959 of 1024 and the last
  // 65px are the soft drop shadow. Anchoring at 1.0 would hang the monitor
  // sixteen drawn pixels above the desk with its shadow resting on the surface;
  // anchoring here stands it on the desk and lets the shadow fall across it,
  // which is the whole reason the shadow is in the file.
  static BASE = 0.937;

  // How much of the screen the content may take. A request laid edge to edge on
  // the glass reads as a screenshot of a request rather than as something on a
  // screen; the margin is what makes it a display.
  static FILL = 0.84;

  static preload() {
    return loadArtwork(Monitor.TEXTURE);
  }

  constructor({ width = Monitor.WIDTH } = {}) {
    super();

    this.drawnWidth = width;
    this._display = null;
    this._screenBox = null;

    // Whatever is being displayed. Its origin is the **centre of the screen**
    // once the texture has landed, so a caller shows something by handing it
    // over and never by positioning it.
    this.screen = new Container();
    this.addChild(this.screen);

    withArtwork(this, Monitor.TEXTURE, this._draw);
  }

  _draw(texture) {
    const scale = this.drawnWidth / texture.width;

    const casing = new Sprite(texture);
    casing.anchor.set(0.5, Monitor.BASE); // it stands on the desk
    casing.scale.set(scale);

    // Behind the screen's contents, whatever order they arrived in.
    this.addChildAt(casing, 0);

    const { left, top, right, bottom } = Monitor.SCREEN;
    const width = texture.width * scale;
    const height = texture.height * scale;

    // Measured from the anchor, so both offsets stay right if either half of it
    // moves — the screen's place is a fact about the file and so is the base.
    this._screenBox = {
      x: ((left + right) / 2 - 0.5) * width,
      y: ((top + bottom) / 2 - Monitor.BASE) * height,
      width: (right - left) * width,
      height: (bottom - top) * height,
    };

    this.screen.position.set(this._screenBox.x, this._screenBox.y);
    this.fit();
  }

  // Put something on the screen. Replaces whatever was there.
  show(display) {
    this.screen.removeChildren();

    this._display = display;
    this.screen.addChild(display);
    this.fit();
  }

  // Scale the display to sit inside the glass.
  //
  // **This is the one thing on this board that resizes to its content**, and it
  // is not a reflow — the monitor does not move and neither does anything around
  // it. A screen is a hard edge in a way nothing else in this room is: a request
  // wider than the glass would be cut off by the bezel rather than merely
  // crowded, and how wide a request is depends on how many boxes it names. So it
  // shrinks, and only ever shrinks: a two-box request blown up to fill a monitor
  // would be a different drawing of the same thing.
  //
  // Callers have to say when — the display is somebody else's object and can
  // change under us, which `CounterScene` does on every `setRequest`.
  fit() {
    if (!this._display || !this._screenBox) return;

    this._display.scale.set(1);

    const bounds = this._display.getLocalBounds();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const room = Math.min(
      this._screenBox.width / bounds.width,
      this._screenBox.height / bounds.height,
      1,
    );

    this._display.scale.set(room * Monitor.FILL);
  }
}
