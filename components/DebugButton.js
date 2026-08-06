import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A plain labelled button, for controls that are **not part of the game**.
//
// The board carries no words: the drive is a lever, a station is a dashed
// outline, a verdict is a colour. That rule is worth keeping, and the way to
// keep it while still having a way out of the schematic is to put the exit
// somewhere the drawing is not — on the table, off the paper — and to make it
// look like exactly what it is. A rectangle with a word in it reads as tooling
// rather than as apparatus, which is the honest signal.
//
// It takes its colours from the palette like everything else. "Debug" is about
// the *shape* being outside the drawing's language, not about being allowed to
// hardcode a hex.
//
// Local origin is the top-left, like a Tile's.
//
// Events:
//   pressed — the button was clicked or tapped
export class DebugButton extends Container {
  static WIDTH = 120;
  static HEIGHT = 40;
  static CORNER = 3;
  static BORDER_WIDTH = 1.6;
  static FONT_SIZE = 15;
  static LETTER_SPACING = 1.5;

  static HOVER_ALPHA = 0.14;

  constructor({ label, width = DebugButton.WIDTH, height = DebugButton.HEIGHT } = {}) {
    super();

    this.buttonWidth = width;
    this.buttonHeight = height;

    const { CORNER, BORDER_WIDTH } = DebugButton;

    const face = new Graphics().roundRect(0, 0, width, height, CORNER).fill(theme.stock);
    face.roundRect(0, 0, width, height, CORNER).stroke({ width: BORDER_WIDTH, color: theme.line });
    this.addChild(face);

    // A separate overlay rather than a redraw, so hover is one alpha and the
    // button never has to be rebuilt to change state.
    this._hover = new Graphics().roundRect(0, 0, width, height, CORNER).fill(theme.line);
    this._hover.alpha = 0;
    this.addChild(this._hover);

    const text = new Text({
      text: label,
      style: {
        fontFamily: 'Arial',
        fontSize: DebugButton.FONT_SIZE,
        fontWeight: 'bold',
        letterSpacing: DebugButton.LETTER_SPACING,
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    text.anchor.set(0.5);
    text.position.set(width / 2, height / 2);
    this.addChild(text);

    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerover', () => { this._hover.alpha = DebugButton.HOVER_ALPHA; });
    this.on('pointerout', () => { this._hover.alpha = 0; });
    this.on('pointertap', () => this.emit('pressed', this));
  }
}
