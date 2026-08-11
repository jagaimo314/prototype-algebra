import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// The room the drawing is looked at in: a wall with a service window cut in it,
// the night beyond the glass, and a lit sill.
//
// Drawn in flat blocked colour — no hatching, no hairlines, none of the sheet's
// drawing conventions. This is the one place in the codebase that deliberately
// does not look like a drawing, because the docket lying on the desk has to be
// visibly a different kind of object from the room holding it.
//
// Full-bleed, like DraftingTable, which is still the model for how a background
// covering the whole board is built.
//
// **The wall is a wall with a hole in it, not a frame laid over a picture.** It
// is drawn as four rects around the opening, so whoever stands in `opening` is
// cropped by the wall in front of them and nothing has to be masked. Callers put
// the customer in `opening`; everything else here is behind them or in front of
// them by construction.
//
// **What is beyond the glass is not drawn here.** This used to fill the opening
// with a flat `theme.outside` — the night, one value, the absence of a place.
// There is a place there now and it is `Background`, which the scene puts behind
// this whole container. Nothing here paints the opening at all, so a backmost
// layer is genuinely visible through it.
export class Booth extends Container {
  // **DEPRECATED (candidate).** The pane is transparent now. It was a half-opaque
  // wash of `theme.glass` over the opening, which was the right call while what
  // was behind it was one flat value of night — it gave the hole a surface. With
  // a lit room back there the wash is only muddying an image, so the tint is off
  // and `_drawGlass` is down to its reflection band.
  //
  // Kept at zero rather than deleted because the pane is a real thing in this
  // room and something may still want to say so — a smear, a grille, a speaker
  // hole. If nothing does, this constant, `_drawGlass` and `theme.glass` go
  // together.
  static GLASS_ALPHA = 0;
  static REVEAL_DEPTH = 9; // the wall's thickness, showing inside the opening
  static SILL_LIP = 5;

  constructor({ width, height, window: opening }) {
    super();

    this.boothWidth = width;
    this.boothHeight = height;
    this.window = opening;

    // In front of whatever is beyond the glass and behind the wall. The customer
    // goes here.
    this.opening = new Container();
    this.addChild(this.opening);

    this._drawGlass();
    this._drawWall();
    this._drawFrame();
  }

  // **DEPRECATED (candidate) — see `GLASS_ALPHA`.** A pane over the opening, in
  // front of whoever is standing at it. The tint is now fully transparent, so
  // all this still draws is one faint diagonal band of reflection; that band is
  // the only thing left saying there is anything between the room out there and
  // the room in here. If it turns out not to be earning that, the whole method
  // goes.
  _drawGlass() {
    const { x, y, width, height } = this.window;

    const glass = new Graphics()
      .rect(x, y, width, height)
      .fill({ color: theme.glass, alpha: Booth.GLASS_ALPHA });

    // A single diagonal band of reflection, because a pane with nothing on it
    // reads as a hole rather than as glass.
    glass
      .poly([x + width * 0.52, y, x + width * 0.74, y, x + width * 0.34, y + height, x + width * 0.12, y + height])
      .fill({ color: theme.roomLight, alpha: 0.05 });

    this.addChild(glass);
  }

  // Four rects around the opening. A genuine hole, not an even-odd fill: exact,
  // cheap, and it leaves the opening's edges available for the reveal below.
  _drawWall() {
    const { x, y, width, height } = this.window;
    const right = x + width;
    const bottom = y + height;

    const wall = new Graphics()
      .rect(0, 0, this.boothWidth, y) // above
      .rect(0, bottom, this.boothWidth, this.boothHeight - bottom) // below
      .rect(0, y, x, height) // left
      .rect(right, y, this.boothWidth - right, height) // right
      .fill(theme.room);

    this.addChild(wall);
  }

  // The thickness of the wall showing inside the opening, and a lit sill under
  // it. This is the only modelling in the room: it is what says you are inside
  // something looking out, rather than looking at a poster of a window.
  _drawFrame() {
    const { x, y, width, height } = this.window;
    const { REVEAL_DEPTH: depth, SILL_LIP } = Booth;
    const right = x + width;
    const bottom = y + height;

    const reveal = new Graphics()
      .rect(x, y, width, depth) // head, in shadow
      .rect(x, y, depth, height) // left jamb
      .rect(right - depth, y, depth, height) // right jamb
      .fill(theme.roomShadow);

    // The sill catches the light the head and jambs do not.
    reveal.rect(x, bottom - depth, width, depth).fill(theme.roomLight);
    this.addChild(reveal);

    // A lip standing proud of the wall below the opening — the ledge a document
    // would be pushed across.
    const sill = new Graphics()
      .rect(x - SILL_LIP, bottom, width + SILL_LIP * 2, SILL_LIP * 2)
      .fill(theme.roomLight);
    sill
      .rect(x - SILL_LIP, bottom + SILL_LIP * 2, width + SILL_LIP * 2, SILL_LIP)
      .fill(theme.roomShadow);

    this.addChild(sill);
  }
}
