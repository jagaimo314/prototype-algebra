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

  // **The glyphs, `label`'s wordless alternative.** A button is still a shape
  // that reads as tooling by where it stands and what it is drawn on, so the mark
  // on it can be as plain as the lever's arm or a station's dashes — which is
  // what let the way out of the schematic drop its own last word.
  //
  // Both are read off the **button's own box**, so a mark holds its proportions
  // at any size, and both are one stroke plus at most one filled head — the idiom
  // `DeliveryHint` and `RequestBubble`'s arrow already use.
  //
  // It was a single `caret` boolean while there was one of them. A second flag
  // beside it would have made the two mutually exclusive by convention rather
  // than by construction, so they are now one named choice.
  static GLYPH = { CARET: 'caret', CYCLE: 'cycle' };

  // A single `^` stroke, stretched to span most of the button rather than sitting
  // small in the middle of it. `insetRatio` is how far each foot stands in from
  // its own edge and `riseRatio` is how far the peak stands above them.
  static CARET = { insetRatio: 0.22, riseRatio: 0.22, width: 2.2 };

  // **The cycle: an arc most of the way round, with a head where it comes back.**
  // What it has to say is *put this back the way it was*, and a circle that does
  // not quite close is the whole of it — the gap is what makes it a return rather
  // than a ring, and the head is what says which way round.
  //
  // Clockwise from the right-hand side, because that is the direction this mark
  // is read in everywhere it appears. The head's tip lands at the top of the
  // circle pointing right, which is the shape that reads at 40px.
  //
  // `head` is measured off the box like everything else here; the arc is shortened
  // by the head's own arc-length so the stroke runs *into* the triangle instead of
  // stopping near it.
  static CYCLE = {
    radiusRatio: 0.3,
    from: -Math.PI * 0.15,
    sweep: Math.PI * 1.55,
    head: { lengthRatio: 0.2, halfWidthRatio: 0.125 },
    width: 2.2,
  };

  constructor({ label, glyph = null, width = DebugButton.WIDTH, height = DebugButton.HEIGHT } = {}) {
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

    this.addChild(this._buildFace(glyph, label, width, height));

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

  // One place decides what is on the face, so a button can never end up with both
  // a word and a mark on it — which is a thing a pair of booleans allowed.
  _buildFace(glyph, label, width, height) {
    const { GLYPH } = DebugButton;

    if (glyph === GLYPH.CARET) return this._buildCaret(width, height);
    if (glyph === GLYPH.CYCLE) return this._buildCycle(width, height);

    return this._buildLabel(label, width, height);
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

  // An arc most of the way round with a head where it comes back on itself. The
  // radius is off the **shorter** side, so the mark stays a circle on a button
  // that is not square rather than being cropped by one.
  _buildCycle(width, height) {
    const { radiusRatio, from, sweep, head, width: strokeWidth } = DebugButton.CYCLE;

    const cx = width / 2;
    const cy = height / 2;
    const box = Math.min(width, height);
    const radius = box * radiusRatio;

    const headLength = box * head.lengthRatio;
    const headHalfWidth = box * head.halfWidthRatio;

    // Where the head's tip sits, and where the stroke has to stop for the head to
    // start: the triangle's own length expressed as an angle on this circle.
    const tip = from + sweep;
    const base = tip - headLength / radius;

    const glyph = new Graphics()
      .moveTo(cx + Math.cos(from) * radius, cy + Math.sin(from) * radius)
      .arc(cx, cy, radius, from, base)
      .stroke({ width: strokeWidth, color: theme.line, cap: 'round' });

    // **The tangent is the position vector turned a quarter turn**, which is the
    // direction a point travelling clockwise is going — so the head points the way
    // the stroke was heading rather than at a direction typed in beside it.
    const dx = -Math.sin(tip);
    const dy = Math.cos(tip);

    const tipX = cx + Math.cos(tip) * radius;
    const tipY = cy + Math.sin(tip) * radius;
    const baseX = cx + Math.cos(base) * radius;
    const baseY = cy + Math.sin(base) * radius;

    glyph
      .poly([
        tipX, tipY,
        baseX - dy * headHalfWidth, baseY + dx * headHalfWidth,
        baseX + dy * headHalfWidth, baseY - dx * headHalfWidth,
      ])
      .fill(theme.line);

    return glyph;
  }
}
