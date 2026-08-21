import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// A plain button, for controls that are **not part of the game**.
//
// The board carries no words: the drive is a lever, a station is a dashed
// outline, a verdict is a colour. That rule is worth keeping, and the way to
// keep it while still having a way out of the schematic is to put the exit
// somewhere the drawing is not — on the table, off the paper — and to make it
// look like exactly what it is. A rectangle reads as tooling rather than as
// apparatus, which is the honest signal, whether what's on it is a word or a
// wordless mark.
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

  // What "disabled" looks like — the same wash `DriveLever` dims its own button
  // with, since the two controls share this class and should share the state.
  static DISABLED_ALPHA = 0.35;

  // **The caret, `label`'s wordless alternative.** A single `^` stroke, stretched
  // to span most of the button rather than sitting small in the middle of it —
  // the button is still a shape that reads as tooling by where it stands and
  // what it's drawn on, so the mark on it can be as plain as the lever's arm or
  // a station's dashes. `INSET_RATIO` is how far each foot stands in from its
  // own edge and `RISE_RATIO` is how far the peak stands above them, both read
  // off the button's own box so the mark holds its proportions at any size.
  static CARET = { insetRatio: 0.22, riseRatio: 0.22, width: 2.2 };

  constructor({ label, caret = false, width = DebugButton.WIDTH, height = DebugButton.HEIGHT } = {}) {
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

    this.addChild(caret ? this._buildCaret(width, height) : this._buildLabel(label, width, height));

    this._enabled = true;
    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerover', () => { this._hover.alpha = DebugButton.HOVER_ALPHA; });
    this.on('pointerout', () => { this._hover.alpha = 0; });
    this.on('pointertap', () => this.emit('pressed', this));
  }

  // Off by default — a button is a target the moment it exists, on this board.
  // Disabling it stops the pointer reaching it (`eventMode: 'none'`, so hover
  // and tap both fall through rather than firing into a dead handler) and dims
  // it to the same wash `DriveLever` uses for "not yet" — see the rough edges
  // there on why dimming is currently doing two jobs (spent, and unavailable).
  get enabled() {
    return this._enabled;
  }

  set enabled(value) {
    this._enabled = value;
    this.eventMode = value ? 'static' : 'none';
    this.cursor = value ? 'pointer' : 'default';
    this.alpha = value ? 1 : DebugButton.DISABLED_ALPHA;
  }

  _buildLabel(label, width, height) {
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
    return text;
  }

  // One stroke, foot to peak to foot — the same "one bracket, one line" idiom
  // `ParenthesisPylon._drawBracket` uses, because a caret drawn as three
  // segments would read as three marks rather than one.
  _buildCaret(width, height) {
    const { insetRatio, riseRatio, width: strokeWidth } = DebugButton.CARET;

    const inset = width * insetRatio;
    const rise = height * riseRatio;
    const footY = height / 2 + rise / 2;
    const peakY = height / 2 - rise / 2;

    return new Graphics()
      .moveTo(inset, footY)
      .lineTo(width / 2, peakY)
      .lineTo(width - inset, footY)
      .stroke({ width: strokeWidth, color: theme.line, cap: 'round', join: 'round' });
  }
}
