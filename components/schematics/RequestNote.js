import { Container, Graphics } from 'pixi.js';
import { RequestBubble } from '../RequestBubble.js';
import { theme } from '../../theme.js';

// A reminder of what the customer asked for, stuck to the table in the
// schematic's bottom-right corner — the same "in → out" row `RequestBubble`
// draws on the monitor's screen, said again here because picking the drawing
// up should not mean putting the request down.
//
// **It is furniture on the table, not a schematic element.** Nothing on the
// sheet reads it and nothing it draws touches the run — it stands off the
// paper the same way RETURN and the machine tray do, the "tooling, not
// apparatus" register, only stated as a note pinned to the desk instead of a
// rectangle with a word on it. `RequestBubble` draws the row; this is the
// square of paper it is stuck to, turned a couple of degrees off true so it
// reads as *placed by hand* rather than printed square with the rest of the
// board.
//
// Local origin is the note's own centre, so the rotation turns it in place —
// a corner origin would swing it round a point that is not on the paper.
export class RequestNote extends Container {
  static WIDTH = 200;
  static HEIGHT = 150;
  static PADDING = 18;
  static CORNER_RADIUS = 3;
  static OUTLINE_WIDTH = 1.6;
  static SHADOW_OFFSET = 4;
  static SHADOW_ALPHA = 0.28;

  // A couple of degrees, not more — enough to read as *placed by hand* rather
  // than drawn square with the rest of the board, not so much it fights the
  // row it's holding.
  static ROTATION = -0.035;

  constructor(stage, { request } = {}) {
    super();

    this.rotation = RequestNote.ROTATION;

    this._body = new Graphics();
    this.addChild(this._body);
    this._drawBody();

    // `bubble: false` is the bare row — no rounded body, no tail — the same
    // face `Monitor` puts on its screen. This square of stock is the body the
    // bare row would otherwise be missing.
    this._bubble = new RequestBubble(stage, { bubble: false });
    this.addChild(this._bubble);

    if (request) this.setRequest(request);
  }

  _drawBody() {
    const { WIDTH: width, HEIGHT: height, CORNER_RADIUS, OUTLINE_WIDTH, SHADOW_OFFSET, SHADOW_ALPHA } = RequestNote;
    const left = -width / 2;
    const top = -height / 2;

    this._body
      .roundRect(left + SHADOW_OFFSET, top + SHADOW_OFFSET, width, height, CORNER_RADIUS)
      .fill({ color: 0x000000, alpha: SHADOW_ALPHA });

    this._body
      .roundRect(left, top, width, height, CORNER_RADIUS)
      .fill(theme.stock)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line });
  }

  // Rebuilds the row and shrinks it to fit the paper. **Never grows it** — a
  // two-box request blown up to fill the square would be a different drawing
  // of the same thing, the rule `Monitor.fit()` follows for the same reason.
  setRequest(request) {
    this._bubble.setRequest(request);
    this._bubble.scale.set(1);

    const bounds = this._bubble.getLocalBounds();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const { WIDTH: width, HEIGHT: height, PADDING } = RequestNote;
    const room = Math.min(
      (width - PADDING * 2) / bounds.width,
      (height - PADDING * 2) / bounds.height,
      1,
    );

    this._bubble.scale.set(room);
  }
}
