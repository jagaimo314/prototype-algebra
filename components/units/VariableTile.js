import { Tile } from '../Tile.js';
import { Crate } from './Crate.js';
import { theme } from '../../theme.js';

// A tile holding an unknown rather than a number. It travels the machine
// exactly like a ValueTile and needs no special handling in the machines: a
// value is a collection of tiles, so `+3` leaves it as [x, 1, 1, 1] and `×3`
// stamps it into [x, x, x]. Both are already correct.
//
// There is deliberately no coefficient here — two of these side by side is
// 2x. See "How value is represented" in CLAUDE.md.
//
// **It is drawn as a `Crate`, because the board already has a drawing of the
// unknown and this is it.** This tile used to be a hollow square with the
// symbol set across the middle, so the same idea had two pictures: a crate on
// the belt, a hollow tile everywhere else. A carrier the player can pick up and
// one standing in a cell are the same object in the player's hands, and the
// crate is the one with a stencil, a frame and a size the run is built around.
// So the tile is a `Tile` for its drag behaviour and a `Crate` for its face; it
// no longer extends `ValueTile`, which exists to write a *number* across a tile
// and would put a second copy of the symbol under the stencil.
export class VariableTile extends Tile {
  static DEFAULT_SYMBOL = 'x';

  // **How the unknown states itself.** The two modes are the same crate with a
  // different face, and the choice is the one `ValueTile` has been carrying as a
  // TODO all along: say it in type, or say it in a mark.
  //
  //   SYMBOLIC  the symbol set in the middle of a clear panel — algebra's own
  //             notation, and what the board has always drawn.
  //   VISUAL    no type at all: the panel is crossed corner to corner, so the
  //             carrier reads as sealed rather than as labelled. A player who
  //             cannot yet read `x` can still see that this one is not a number.
  static DISPLAY = { SYMBOLIC: 'symbolic', VISUAL: 'visual' };
  static DEFAULT_DISPLAY_MODE = VariableTile.DISPLAY.SYMBOLIC;
  // Exactly a crate, in the same way `UnitTile.SIZE` is — read off it rather
  // than written down, so the three carriers can never drift apart.
  static SIZE = Crate.HEIGHT;
  // The ink the crate is already drawn in.
  static DEFAULT_COLOR = theme.carrier;

  // The symbol travels in `value` rather than a field of its own, because
  // MultiplicationWindow stamps copies with
  // `new tile.constructor(stage, { color, value })` — anything not carried by
  // that option bag is silently lost the first time a variable is multiplied.
  // It is also passed down to `super`, so `_createVisual` can stencil it: that
  // runs from Tile's constructor, before any field here has been assigned. The
  // display mode travels the same way and for the same reason.
  constructor(stage, {
    color = VariableTile.DEFAULT_COLOR,
    value = VariableTile.DEFAULT_SYMBOL,
    displayMode = VariableTile.DEFAULT_DISPLAY_MODE,
  } = {}) {
    super(stage, { unitSize: VariableTile.SIZE, color, value, displayMode });
    this.value = value;
    this._displayMode = displayMode;
  }

  get symbol() {
    return this.value;
  }

  get displayMode() {
    return this._displayMode;
  }

  // Switching mode redraws the face and nothing else — same tile, same position,
  // same `value`, so anything holding a reference keeps it. That is what makes a
  // crossed crate that *opens* into a symbol a drawing problem rather than a
  // bookkeeping one.
  set displayMode(mode) {
    if (mode === this._displayMode) return;
    this._displayMode = mode;

    this.removeChild(this._visual);
    this._visual.destroy({ children: true });
    this._visual = this._createVisual({ color: this.color, value: this.value, displayMode: mode });
    this.addChildAt(this._visual, 0);
  }

  // A Crate's origin is bottom-centre and a Tile's is top-left, so the crate is
  // stood on the tile's own base line — the same conversion `Consist` does when
  // it lays crates and tiles out side by side.
  //
  // Each mode leaves the other's mark off entirely rather than hiding it: the
  // cross occupies the middle of the panel, which is exactly where the symbol
  // stands, so the two cannot both be drawn. The braceless panel is why the
  // symbol can sit in the centre at all — a crate's usual diagonal runs straight
  // through it, which is what the stencil placement exists to dodge.
  _createVisual({ color, value = VariableTile.DEFAULT_SYMBOL, displayMode = VariableTile.DEFAULT_DISPLAY_MODE }) {
    const crate = new Crate({
      ...VariableTile.crateFace(displayMode, value),
      width: this.unitSize,
      height: this.unitSize,
    });
    crate.position.set(this.unitSize / 2, this.unitSize);
    crate.tint = VariableTile._tintFor(color);
    return crate;
  }

  // **The one place a display mode turns into a crate's face**, so anything else
  // drawing an unknown as a crate — `Consist`, which carries the run's own
  // unknowns and builds plain `Crate`s rather than tiles — states the crossed
  // face the same way instead of restating the mapping.
  //
  // Note the *symbolic* face here is not the crate the belt has always drawn: a
  // centred symbol needs a clear panel, so this one drops the diagonal, while
  // cargo keeps its brace and its corner stencil. `Consist` therefore takes only
  // the visual face from here and leaves its own drawing alone.
  static crateFace(displayMode, value = VariableTile.DEFAULT_SYMBOL) {
    return displayMode === VariableTile.DISPLAY.VISUAL
      ? { label: null, brace: Crate.BRACE.CROSS }
      : { label: value, brace: Crate.BRACE.NONE, labelPlacement: Crate.LABEL_PLACEMENT.CENTRE };
  }

  // The same choice, for an unknown drawn as **cargo** rather than as a tile:
  // the row on the deck, and the row a customer states a request in.
  //
  // It differs from `crateFace` in the symbolic case only, and deliberately —
  // cargo keeps the brace and the corner stencil it has always been drawn with,
  // which is what makes a crate on the belt read as a crate. Only the crossed
  // face is shared. This exists because two callers now need that rule and a
  // conditional written out twice is one drift away from a bubble and a deck
  // disagreeing about what the same value looks like.
  static cargoFace(displayMode, label = VariableTile.DEFAULT_SYMBOL) {
    return displayMode === VariableTile.DISPLAY.VISUAL
      ? VariableTile.crateFace(displayMode)
      : { label };
  }

  // Tile repaints a fill to change colour; a crate is line art on paper and has
  // no single fill to repaint, so colour lands as a tint over the whole drawing.
  // That is enough for the two things colour is used for on this tile — graying
  // the multiplication template, and Panel's verdict wash.
  setColor(color) {
    this.color = color;
    this._visual.tint = VariableTile._tintFor(color);
  }

  // The default is the ink the crate is drawn in already, so it is left alone
  // rather than multiplied into itself and driven to black.
  static _tintFor(color) {
    return color === VariableTile.DEFAULT_COLOR ? 0xffffff : color;
  }
}
