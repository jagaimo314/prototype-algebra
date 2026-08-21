import { Container, Graphics, Sprite } from 'pixi.js';
import { theme } from '../../theme.js';
import { loadArtwork, withArtwork } from '../../utils/artwork.js';

// What is beyond the glass: the room the customer is standing in.
//
// **This is the backmost layer in the counter scene**, added before the `Booth`
// and therefore behind everything — the figure in the opening, the pane over it,
// the wall, the desk. It is also why `Booth` no longer paints the opening: the
// flat `theme.outside` rect it used to fill the window with was the *absence* of
// a place, and there is a place there now. That fill survives here as the
// backstop under the image, for the frame before the texture lands.
//
// **Nothing is masked.** The wall is drawn as four rects around the opening, so
// whatever stands behind it is cropped by the wall in front — the same way the
// `Customer` is. The image is deliberately taller than the window for that
// reason: its lower edge, and the cut edge of the floor with it, is somewhere
// under the sill.
//
// Positioned by its **top centre on the window's top centre**, and scaled to
// cover the opening from there. Top-centre rather than centre because the
// window crops from the bottom: the ceiling line and what hangs near it are
// fixed, and everything the sill takes is taken from the floor.
export class Background extends Container {
  // See main.js's SPLASH_TEXTURE comment: BASE_URL, not a bare absolute path —
  // `Assets.load` reads this at runtime, past where Vite's `base` rewriting reaches.
  static TEXTURE = `${import.meta.env.BASE_URL}assets/office_background.png`;

  static preload() {
    return loadArtwork(Background.TEXTURE);
  }

  constructor({ window: opening }) {
    super();

    this.window = opening;

    // Under the image and never seen once it lands. Kept because a window with
    // nothing behind it should read as a window with nothing behind it, rather
    // than as a hole through the board to the backdrop.
    const { x, y, width, height } = opening;
    this.addChild(new Graphics().rect(x, y, width, height).fill(theme.outside));

    withArtwork(this, Background.TEXTURE, this._draw);
  }

  _draw(texture) {
    const { x, y, width, height } = this.window;

    const room = new Sprite(texture);

    // Top centre of the image on top centre of the opening.
    room.anchor.set(0.5, 0);
    room.position.set(x + width / 2, y);

    // Cover, not contain: the opening has to be full. Scaling both axes by the
    // larger factor keeps the art's proportions and spends the difference off
    // the bottom, where the wall is already taking it.
    room.scale.set(Math.max(width / texture.width, height / texture.height));

    this.addChild(room);
  }
}
