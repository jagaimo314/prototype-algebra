import { Container, Graphics, Text } from 'pixi.js';
import { RequestBubble } from './RequestBubble.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// **The request, on a square of paper.** It is what the customer hands through
// the window and leaves lying on the desk, and it is the reminder stuck to the
// table in the schematic's bottom-right corner — *the same note*, in both
// places, which is the whole reason there is one class of it. Picking the
// drawing up should not mean putting the request down, and the note the player
// was handed being there when they get to the board says that better than a
// second object that merely repeats it.
//
// **It is furniture, not a schematic element.** Nothing on the sheet reads it
// and nothing it draws touches the run — it stands off the paper the same way
// RETURN and the machine tray do, the "tooling, not apparatus" register, only
// stated as a note stuck to a desk instead of a rectangle with a word on it.
// `RequestBubble` draws the row; this is the square of paper it is stuck to,
// turned a couple of degrees off true so it reads as *placed by hand* rather
// than printed square with the rest of the board.
//
// **It lives at the top of `components/` for the reason `RequestBubble` does.**
// It sat in `schematics/` while the schematic was the only thing that pinned
// one. The room lays one on the desk now, and a note the booth had to reach into
// `schematics/` for would be filed by where it was first built rather than by
// what it is. It draws no sheet, no run and no room: paper, a tilt, and a row
// somebody else states.
//
// **It is drawn once and shown at one size, in two places.** The schematic pins it
// at its authored 200 × 150 and the room lays that same 200 × 150 on the desk — not
// a scaled copy, the same sheet of paper, which is the strongest form of the claim
// this class exists to make.
//
// The room halved it for a while (`CounterScene.NOTE_SCALE`, now 1), because at
// full size it read as the subject of a desk whose only other object was a 240-wide
// docket. That desk has a 400-wide press standing in the middle of it now, so the
// note is a slip of paper again — it never needed to be smaller, it needed to stop
// competing with something that no longer exists. The constant is kept because the
// arrival scale is a fraction of it.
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

  // ------------------------------------------------------------- the heading
  //
  // **The one caption on the board, and it is a deliberate exception.** The
  // design direction is *almost no words* — no HUD, no instruction, no button
  // copy — and everything else here obeys it: the row below says what is wanted
  // in carriers, and an arrow says "becomes". This says what the *piece of paper*
  // is, which is a different job. A form's heading is not an instruction to the
  // player; it is the printing on the stock, the same way a real docket carries
  // its own name, and it is what makes the note read as a document handed across
  // a counter rather than as a floating panel with boxes on it.
  //
  // It is stated once, here, so both notes carry it: the one the customer hands
  // over and the one pinned in the sheet's corner are the same object, and a
  // heading on only one of them would be the first thing to make them read as
  // two.
  //
  // Set left, at the padding inset, with the colon leading into the row beneath —
  // a field label, not a title. Centring it would make it a title.
  static HEADING = 'WORK ORDER:';
  static HEADING_FONT_SIZE = 13;
  static HEADING_LETTER_SPACING = 0.9;

  // Between the heading's own box and the top of the row's space. The row is
  // then centred in what is left, which is why the heading's height is measured
  // rather than assumed — a font substitution moves it and the row follows.
  static HEADING_GAP = 8;

  constructor(stage, { request } = {}) {
    super();

    this.rotation = RequestNote.ROTATION;

    this._body = new Graphics();
    this.addChild(this._body);
    this._drawBody();

    this._heading = this._buildHeading();
    this.addChild(this._heading);

    // `bubble: false` is the bare row — no rounded body, no tail. This square of
    // stock is the body the bare row would otherwise be missing.
    //
    // **`input: false` is what makes it a work order rather than a statement of
    // the request.** It used to read `in → out` — what you were given, an arrow,
    // what is wanted — and the left-hand half was saying something the player is
    // already holding: the goods are on the desk in the room and standing in the
    // first cell on the drawing, in the same carriers, at the same moment the note
    // is legible. A form that restates what is in front of you is a form with a
    // redundant field on it, and the arrow made it worse by implying the paper
    // knows the transformation. **A work order says what to make.** What went in
    // is the material, and the material is the thing you can see.
    //
    // It is set here rather than exposed, because both notes are the same note:
    // the one handed across the counter and the one pinned in the sheet's corner
    // have to say the same thing or the single class stops being an argument.
    //
    // **Centred in the space under the heading, not on the paper.** The note's
    // own origin is its middle, so a row left at zero would sit level with the
    // heading's baseline and crowd it. The offset is fixed — the heading never
    // changes — so it is set once here rather than recomputed per request.
    this._bubble = new RequestBubble(stage, { bubble: false, input: false });
    this._bubble.position.set(0, this._contentBox().centreY);
    this.addChild(this._bubble);

    if (request) this.setRequest(request);
  }

  _buildHeading() {
    const { WIDTH: width, HEIGHT: height, PADDING, HEADING, HEADING_FONT_SIZE, HEADING_LETTER_SPACING } = RequestNote;

    const heading = new Text({
      text: HEADING,
      style: {
        fontFamily: 'Arial',
        fontSize: HEADING_FONT_SIZE,
        fontWeight: 'bold',
        letterSpacing: HEADING_LETTER_SPACING,
        fill: theme.line,
      },
      resolution: textResolution(),
    });

    // Top-left, so it hangs off the padding inset the way printing on a form
    // does rather than being centred on anything.
    heading.anchor.set(0, 0);
    heading.position.set(-width / 2 + PADDING, -height / 2 + PADDING);

    return heading;
  }

  // The room left for the row once the heading has taken its band off the top:
  // its height, and the y the row centres on. The bottom padding is the paper's
  // own; the top is the heading's box plus `HEADING_GAP`.
  _contentBox() {
    const { HEIGHT: height, PADDING, HEADING_GAP } = RequestNote;

    const top = -height / 2 + PADDING + this._heading.height + HEADING_GAP;
    const bottom = height / 2 - PADDING;

    return { top, bottom, height: bottom - top, centreY: (top + bottom) / 2 };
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
  // of the same thing.
  //
  // It fits into the space **under the heading**, not into the whole paper: the
  // caption is printing on the stock and the row has to clear it, the same way it
  // clears the padding.
  setRequest(request) {
    this._bubble.setRequest(request);
    this._bubble.scale.set(1);

    const bounds = this._bubble.getLocalBounds();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const { WIDTH: width, PADDING } = RequestNote;
    const room = Math.min(
      (width - PADDING * 2) / bounds.width,
      this._contentBox().height / bounds.height,
      1,
    );

    this._bubble.scale.set(room);
  }
}
