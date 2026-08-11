import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// A station where a machine may be placed, drawn the way an unoccupied
// component reads on a drawing: a dashed outline of what fits, with port stubs
// where the process line crosses it.
//
// It is a target, never a parent — it just reports whether a dropped tile
// landed close enough to count.
//
// `height` is separate from `size` because a station standing in a conveyor cell
// is not square: it runs from the machine's top down to the deck and stops,
// since everything below that is inside the belt. The outline is left open along
// that bottom edge, so an empty cell reads as a gap in the run rather than as a
// box buried in it — and `portY` therefore has to be given rather than assumed
// to be the outline's midpoint.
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

  constructor({ size, height = size, portY = height / 2 }) {
    super();

    // Not `this.width` / `this.height`: those are Pixi's own bounds-derived
    // accessors, and assigning to them rescales the container.
    this.zoneWidth = size;
    this.zoneHeight = height;
    this.portY = portY;

    const { INSET, FILL_ALPHA, BORDER_ALPHA, BORDER_WIDTH, STUB_LENGTH } = Dropzone;
    const near = INSET;
    const far = size - INSET;
    const open = height >= size; // a full-height station is closed all round

    const graphic = new Graphics()
      .rect(near, near, far - near, (open ? far : height) - near)
      .fill({ color: theme.line, alpha: FILL_ALPHA });

    const bottom = open ? far : height;
    traceDashedLine(graphic, near, near, far, near); // top
    traceDashedLine(graphic, near, near, near, bottom); // left
    traceDashedLine(graphic, far, near, far, bottom); // right
    if (open) traceDashedLine(graphic, near, far, far, far); // bottom

    graphic.stroke({ width: BORDER_WIDTH, color: theme.line, alpha: BORDER_ALPHA });

    // Port stubs, matching where the machine's inlet and outlet will land.
    const stubs = new Graphics()
      .moveTo(0, portY)
      .lineTo(STUB_LENGTH, portY)
      .moveTo(size - STUB_LENGTH, portY)
      .lineTo(size, portY)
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

// Pixi has no dashed stroke, so an edge is built as a run of short segments and
// stroked in one pass by the caller. Taking each edge separately is what lets a
// station leave one of them out.
function traceDashedLine(graphic, x1, y1, x2, y2, dash = Dropzone.DASH_LENGTH, gap = Dropzone.DASH_GAP) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length === 0) return;

  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;

  for (let d = 0; d < length; d += dash + gap) {
    const end = Math.min(d + dash, length);
    graphic.moveTo(x1 + ux * d, y1 + uy * d).lineTo(x1 + ux * end, y1 + uy * end);
  }
}
