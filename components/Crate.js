import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// The thing the conveyor carries: a framed crate with the value stencilled on
// its face. It is the whole of the board's cargo now — one crate holds the
// running value, where the earlier design spread a value across a row of tiles.
//
// It is **not** a `Tile`, because nothing on the belt is draggable — the only
// thing the player places is a machine. (It used to be excluded on the grounds
// that `Tile` demanded a power-of-two `unitSize`; that constraint is gone, so if
// crates ever do need dragging, subclassing Tile is now open.)
//
// Local origin is **bottom-centre**, so `crate.position.set(...belt.cellCentre(i))`
// stands it in the cell with no offset arithmetic: the belt reports its deck at
// y = 0 and the crate is drawn upward from its own base.
export class Crate extends Container {
  // Square, and sized to stand in a conveyor cell with clearance either side.
  // The height is the load-bearing half: a machine's inlet and outlet are cut to
  // exactly this, so the crate reads as fitting the pipe it travels through.
  //
  // **This is the authority and MachineDrawing.PORT_HEIGHT follows it**, so
  // changing it here is the whole change — the mouth is derived. It came down
  // from 42 with the machine, which went to 96 to fit more operations on a run.
  static WIDTH = 32;
  static HEIGHT = 32;

  static FRAME_INSET = 5; // rails and corner posts stand this far in

  static LABEL_FONT_SIZE = 10;
  // Off-centre, in the clear triangle above the diagonal brace. A stencil sits
  // where the boards leave room for it, not in the middle of the panel.
  static LABEL_OFFSET = { x: -0.2, y: -0.67 }; // as fractions of width / height

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.3;

  constructor({ label, width = Crate.WIDTH, height = Crate.HEIGHT } = {}) {
    super();

    this.crateWidth = width;
    this.crateHeight = height;

    this._drawBody();

    // The smallest type on the board at 10px, so it is the label that suffers
    // first if the resolution is left to the renderer's default.
    this._label = new Text({
      text: '',
      style: this._labelStyle(label),
      resolution: textResolution(),
    });
    this._label.anchor.set(0.5);
    this._label.position.set(width * Crate.LABEL_OFFSET.x, height * Crate.LABEL_OFFSET.y);
    this.addChild(this._label);

    this.setLabel(label);
  }

  // A symbol is set in italic and a number upright, the same distinction the
  // ledger draws — so an unknown reads as an unknown wherever it appears.
  _labelStyle(label) {
    return {
      fontFamily: 'Arial',
      fontSize: Crate.LABEL_FONT_SIZE,
      fontWeight: 'bold',
      fontStyle: Crate.isSymbolic(label) ? 'italic' : 'normal',
      fill: theme.line,
    };
  }

  static isSymbolic(label) {
    return label !== null && label !== undefined && Number.isNaN(Number(label));
  }

  setLabel(label) {
    this.label = label;
    this._label.text = label === null || label === undefined ? '' : `${label}`;
    this._label.style.fontStyle = Crate.isSymbolic(label) ? 'italic' : 'normal';
  }

  _drawBody() {
    const { FRAME_INSET: inset, OUTLINE_WIDTH, DETAIL_WIDTH } = Crate;
    const w = this.crateWidth;
    const h = this.crateHeight;

    // Drawn up from the base: x spans ±w/2, y runs from -h at the lid to 0 at
    // the deck.
    const left = -w / 2;
    const top = -h;

    const panel = new Graphics().rect(left, top, w, h).fill(theme.sheet);
    panel.rect(left, top, w, h).stroke({ width: OUTLINE_WIDTH, color: theme.line, join: 'round' });
    this.addChild(panel);

    const frame = new Graphics()
      // top and bottom rails
      .moveTo(left, top + inset)
      .lineTo(left + w, top + inset)
      .moveTo(left, -inset)
      .lineTo(left + w, -inset)
      // corner posts
      .moveTo(left + inset, top)
      .lineTo(left + inset, 0)
      .moveTo(left + w - inset, top)
      .lineTo(left + w - inset, 0)
      // the diagonal brace, which is what makes it read as a crate rather than
      // a box, and which the stencil has to stay clear of
      .moveTo(left + inset, -inset)
      .lineTo(left + w - inset, top + inset)
      .stroke({ width: DETAIL_WIDTH, color: theme.line });

    this.addChild(frame);
  }
}
