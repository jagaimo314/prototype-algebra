import { Container, Graphics } from 'pixi.js';
import { theme } from '../theme.js';

// The one station on the sheet where a machine may be placed, drawn the way an
// unoccupied component reads on a drawing: a dashed outline of what fits, with
// port stubs where the process line crosses it.
//
// It is a target, never a parent — it just reports whether a dropped tile
// landed close enough to count.
export class Dropzone extends Container {
  // How far a tile's top-left corner may miss the station and still count,
  // before the grabbed shape's own overhang is added on top (see `accepts`).
  static FORGIVENESS = 32;

  static FILL_ALPHA = 0.05;
  static BORDER_ALPHA = 0.62;
  static BORDER_WIDTH = 2;
  static DASH_LENGTH = 9;
  static DASH_GAP = 5;
  static INSET = 9;
  static STUB_LENGTH = 9;

  constructor({ size }) {
    super();
    this.size = size;

    const { INSET, FILL_ALPHA, BORDER_ALPHA, BORDER_WIDTH, STUB_LENGTH } = Dropzone;
    const inner = size - INSET * 2;
    const midY = size / 2;

    const graphic = new Graphics()
      .rect(INSET, INSET, inner, inner)
      .fill({ color: theme.line, alpha: FILL_ALPHA });

    traceDashedRect(graphic, INSET, inner, Dropzone.DASH_LENGTH, Dropzone.DASH_GAP);
    graphic.stroke({ width: BORDER_WIDTH, color: theme.line, alpha: BORDER_ALPHA });

    // Port stubs, matching where the machine's inlet and outlet will land.
    const stubs = new Graphics()
      .moveTo(0, midY)
      .lineTo(STUB_LENGTH, midY)
      .moveTo(size - STUB_LENGTH, midY)
      .lineTo(size, midY)
      .stroke({ width: 1.4, color: theme.line, alpha: BORDER_ALPHA });

    this.addChild(graphic, stubs);
  }

  // The zone's top-left corner expressed in `space`'s local coordinates, via a
  // global round-trip so it holds regardless of either object's parents.
  //
  // Rounded on the way out: once the stage is scaled the round-trip comes back
  // a hair off whole pixels, and machineAdjacency.js compares tile edges with
  // === — so an unrounded origin here silently stops the machine from ever
  // reading as adjacent to its input.
  getOriginIn(space) {
    const local = space.toLocal(this.parent.toGlobal(this.position));
    return { x: Math.round(local.x), y: Math.round(local.y) };
  }

  // A tile counts as dropped here when its top-left corner lands within
  // FORGIVENESS pixels of the station's own on both axes — plus however far
  // the shape the player is actually holding overhangs the tile itself.
  //
  // That last part is the difference between a fair target and a fussy one. A
  // machine in the tray is a 128px drawing on a 168px card, and the card is
  // what the hand sees and aims; measuring only the drawing inside it asks for
  // a precision the board never advertised.
  accepts(tile) {
    const origin = this.getOriginIn(tile.parent);
    const reach = Dropzone.FORGIVENESS + grabOverhang(tile);
    return Math.abs(tile.x - origin.x) <= reach && Math.abs(tile.y - origin.y) <= reach;
  }
}

// How far the grabbed shape reaches past the tile's own box. A MachineTile on
// a card sets its hitArea to the card's full bounds (see
// MachineTile.attachCard), so this is exactly the shape under the cursor —
// and it goes back to zero once the card is shed. A tile with no hitArea of
// its own is only ever as big as it looks.
function grabOverhang(tile) {
  const area = tile.hitArea;
  if (!area) return 0;
  return Math.max(-area.x, -area.y, 0);
}

// Pixi has no dashed stroke, so the border is built as a run of short segments
// and stroked in one pass by the caller.
function traceDashedRect(graphic, offset, size, dash, gap) {
  const step = dash + gap;
  const far = offset + size;

  for (let d = 0; d < size; d += step) {
    const near = offset + d;
    const back = far - d;
    graphic.moveTo(near, offset).lineTo(Math.min(near + dash, far), offset);
    graphic.moveTo(back, far).lineTo(Math.max(back - dash, offset), far);
    graphic.moveTo(far, near).lineTo(far, Math.min(near + dash, far));
    graphic.moveTo(offset, back).lineTo(offset, Math.max(back - dash, offset));
  }
}
