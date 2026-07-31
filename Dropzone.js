import { Container, Graphics } from 'pixi.js';
import { theme } from './theme.js';

// The one station on the sheet where a machine may be placed, drawn the way an
// unoccupied component reads on a drawing: a dashed outline of what fits, with
// port stubs where the process line crosses it.
//
// It is a target, never a parent — it just reports whether a dropped tile
// landed close enough to count.
export class Dropzone extends Container {
  // How far a tile's top-left corner may miss the station and still count.
  static FORGIVENESS = 16;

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
  // a hair off whole pixels, and factoryAdjacency.js compares tile edges with
  // === — so an unrounded origin here silently stops the machine from ever
  // reading as adjacent to its input.
  getOriginIn(space) {
    const local = space.toLocal(this.parent.toGlobal(this.position));
    return { x: Math.round(local.x), y: Math.round(local.y) };
  }

  // A tile counts as dropped here when its top-left corner lands within
  // FORGIVENESS pixels of the station's own on both axes.
  accepts(tile) {
    const origin = this.getOriginIn(tile.parent);
    return (
      Math.abs(tile.x - origin.x) <= Dropzone.FORGIVENESS && Math.abs(tile.y - origin.y) <= Dropzone.FORGIVENESS
    );
  }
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
