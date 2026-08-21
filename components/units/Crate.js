import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// The thing the conveyor carries: a framed crate with the value stencilled on
// its face. It is the whole of the board's cargo now — one crate holds the
// running value, where the earlier design spread a value across a row of tiles.
//
// It is **not** a `Tile`, because nothing on the belt is draggable — the only
// thing the player places is a machine. Where a crate does have to be dragged,
// `VariableTile` composes one of these rather than subclassing or redrawing it:
// the drag behaviour is the tile's, the face is this, and the unknown keeps a
// single drawing wherever it appears.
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

  // How the panel is braced. The single diagonal is what makes a box read as a
  // crate; the other two exist because a crate is also the board's drawing of a
  // *value*, and a variable drawn without a symbol needs its face to say
  // something. `NONE` clears the field for a label standing in the middle of it.
  static BRACE = { SINGLE: 'single', CROSS: 'cross', NONE: 'none' };

  static LABEL_FONT_SIZE = 10;
  // Where the label sits. `STENCIL` is off-centre, in the clear triangle above
  // the diagonal brace — a stencil goes where the boards leave room for it, not
  // in the middle of the panel. `CENTRE` is for a braceless crate, which has no
  // diagonal to keep clear of.
  static LABEL_PLACEMENT = { STENCIL: 'stencil', CENTRE: 'centre' };
  // As fractions of width / height, against the bottom-centre origin — so the
  // middle of the panel is half its height up.
  static LABEL_OFFSET = {
    [Crate.LABEL_PLACEMENT.STENCIL]: { x: -0.2, y: -0.67 },
    [Crate.LABEL_PLACEMENT.CENTRE]: { x: 0, y: -0.5 },
  };

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.3;
  // The cross is a statement rather than a detail — it is standing in for a
  // symbol — so it is drawn heavier than the frame it lies inside.
  static CROSS_WIDTH = 3;

  // ------------------------------------------------------------ the sign
  //
  // **A crate worth minus one unknown, drawn the way a minus-one box is.**
  // `NegativeUnitTile` settled how this board states a sign: the same part in
  // `theme.negative`, with **the diagonal leaning the other way** — a positive
  // rises, a negative falls, which is the drafting convention for two parts in
  // section that are not the same part. A crate's single brace is the only
  // diagonal it has, so it is the one that leans, and the corner stencil mirrors
  // with it because a stencil goes in whichever triangle the brace leaves clear.
  //
  // **The panel keeps its paper, and that is the one place the two carriers
  // differ.** A `NegativeUnitTile` is deliberately hollow — it is marks on a
  // field, and the stock behind it is its caller's business. A crate *is* a
  // panel: the sheet fill is the face the frame and the stencil are drawn on, not
  // occlusion behind them, so taking it away would show the belt's chain and
  // idlers through the box rather than make it read as owed.
  //
  // **A crossed face has no lean to give**, so on `VariableTile.DISPLAY.VISUAL`
  // the red carries the sign alone — a cross is symmetric and flipping it is a
  // no-op. See the rough edge in this folder's CLAUDE.md.

  constructor({
    label,
    width = Crate.WIDTH,
    height = Crate.HEIGHT,
    brace = Crate.BRACE.SINGLE,
    labelPlacement = Crate.LABEL_PLACEMENT.STENCIL,
    negative = false,
  } = {}) {
    super();

    this.crateWidth = width;
    this.crateHeight = height;
    this.brace = brace;
    this.negative = negative;

    // One ink for the whole drawing — outline, rails, posts, brace and stencil
    // alike — so the sign is never half-stated. Read before `_drawBody`, which
    // is why it is assigned here rather than derived at each use.
    this.ink = negative ? theme.negative : theme.line;

    this._drawBody();

    // The smallest type on the board at 10px, so it is the label that suffers
    // first if the resolution is left to the renderer's default.
    this._label = new Text({
      text: '',
      style: this._labelStyle(label),
      resolution: textResolution(),
    });
    this._label.anchor.set(0.5);
    const offset = Crate.LABEL_OFFSET[labelPlacement];
    // The stencil sits in the triangle the brace leaves clear, and a falling
    // brace clears the *other* one — so a negative mirrors it across the panel's
    // centreline. A centred label has no triangle to keep out of and does not
    // move.
    const mirror = negative && labelPlacement === Crate.LABEL_PLACEMENT.STENCIL ? -1 : 1;
    this._label.position.set(width * offset.x * mirror, height * offset.y);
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
      fill: this.ink,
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
    panel.rect(left, top, w, h).stroke({ width: OUTLINE_WIDTH, color: this.ink, join: 'round' });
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
      .stroke({ width: DETAIL_WIDTH, color: this.ink });

    this.addChild(frame);
    this._drawBrace(left, top, w, h);
  }

  // The braces run corner to corner of the *framed* field — inside the rails and
  // posts — so whichever is drawn lands on the same four points the single one
  // always has.
  _drawBrace(left, top, w, h) {
    const { FRAME_INSET: inset, DETAIL_WIDTH, CROSS_WIDTH, BRACE } = Crate;
    if (this.brace === BRACE.NONE) return;

    const x1 = left + inset;
    const x2 = left + w - inset;
    const y1 = top + inset;
    const y2 = -inset;

    // Bottom-left to top-right: the one that makes a box read as a crate rather
    // than a box, and the one the stencil has to stay clear of. **A negative
    // falls instead** — the same lean `NegativeUnitTile` hatches at, said with
    // the one diagonal a crate has. A cross draws both and so is unaffected.
    const rising = !this.negative;
    const brace = new Graphics().moveTo(x1, rising ? y2 : y1).lineTo(x2, rising ? y1 : y2);

    if (this.brace === BRACE.CROSS) brace.moveTo(x1, rising ? y1 : y2).lineTo(x2, rising ? y2 : y1);

    brace.stroke({
      width: this.brace === BRACE.CROSS ? CROSS_WIDTH : DETAIL_WIDTH,
      color: this.ink,
      cap: 'round',
    });

    this.addChild(brace);
  }
}
