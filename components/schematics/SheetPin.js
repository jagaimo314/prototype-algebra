import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';
import { tween } from '../../utils/animate.js';

// The pin holding the drawing down, in the sheet's corner. Pulling it is how you
// put the drawing back on the desk.
//
// A pin rather than a close button for the reason DriveLever is a lever rather
// than a start button: the board carries no words, so the affordance has to be a
// shape. It is also the only honest way to close this view — the schematic is a
// sheet pinned to a table, and the way you stop looking at a pinned sheet is to
// unpin it. Nothing has to be labelled for that to read.
//
// Local origin is the pin's own centre, so it stands on a point the way every
// other part of the drawing does.
//
// Emits `pinpulled` once.
export class SheetPin extends Container {
  static HEAD_RADIUS = 9;
  static COLLAR_RADIUS = 4.5;
  static SHAFT_LENGTH = 7;

  static OUTLINE_WIDTH = 2;
  static DETAIL_WIDTH = 1.1;
  static HAIRLINE_ALPHA = 0.7;

  // How far the head lifts when the pointer is over it. Small — the pin says
  // "pull me" by moving at all, not by moving a lot.
  static HOVER_LIFT = 2;
  static HOVER_MS = 120;
  static PULL_MS = 180;

  constructor() {
    super();

    this.pulled = false;

    this._drawShadowLine();
    this._buildHead();

    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerover', this._onOver, this);
    this.on('pointerout', this._onOut, this);
    this.on('pointertap', this._onTap, this);
  }

  // The shaft, drawn going into the paper at an angle so the head reads as
  // standing off the surface rather than printed on it.
  _drawShadowLine() {
    const { SHAFT_LENGTH, DETAIL_WIDTH, HAIRLINE_ALPHA } = SheetPin;

    const shaft = new Graphics()
      .moveTo(0, 0)
      .lineTo(SHAFT_LENGTH * 0.7, SHAFT_LENGTH)
      .stroke({ width: DETAIL_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });

    this.addChild(shaft);
  }

  // The head is its own container so hovering can lift it off the shaft.
  _buildHead() {
    const { HEAD_RADIUS, COLLAR_RADIUS, OUTLINE_WIDTH, DETAIL_WIDTH, HAIRLINE_ALPHA } = SheetPin;

    this._head = new Container();

    const cap = new Graphics().circle(0, 0, HEAD_RADIUS).fill(theme.sheet);
    cap.circle(0, 0, HEAD_RADIUS).stroke({ width: OUTLINE_WIDTH, color: theme.line });
    this._head.addChild(cap);

    const collar = new Graphics()
      .circle(0, 0, COLLAR_RADIUS)
      .stroke({ width: DETAIL_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });
    this._head.addChild(collar);

    this.addChild(this._head);
  }

  _onOver() {
    if (this.pulled) return;
    tween(this._head, { y: -SheetPin.HOVER_LIFT }, SheetPin.HOVER_MS);
  }

  _onOut() {
    if (this.pulled) return;
    tween(this._head, { y: 0 }, SheetPin.HOVER_MS);
  }

  async _onTap() {
    if (this.pulled) return;
    this.pulled = true;
    this.cursor = 'default';

    // Comes out before anything else moves, so the drawing is visibly released
    // rather than just swapped away.
    await tween(this._head, { y: -SheetPin.HEAD_RADIUS }, SheetPin.PULL_MS);

    this.emit('pinpulled', this);
  }

  // Pushed back in, ready to hold the drawing down again.
  reset() {
    this.pulled = false;
    this.cursor = 'pointer';
    this._head.y = 0;
  }
}
